import fs from "node:fs";

const allowedTaskLabels = new Set(["robot:docs", "robot:copy", "robot:a11y", "robot:tests"]);
const blockedTerms = /legal|lawyer|юрид|contract|agreement|договор|контракт|финанс|бюджет|плат[её]ж|bank|банк|tax|налог|donor|донор|beneficiar|благополуч|заявител|персональн|personal data|personal|medical|health|patient|медицин|здоров|пациент|asset valuation|оценка активов|credential|secret|dns|mx|production data|real user data|investment|инвестиц|loan|credit|кредит|займ|пожертв/i;
const DEFAULT_MAX_PAGES = 5;
const DEFAULT_MAX_RETRIES = 2;

const labelNames = issue => (issue.labels || []).map(label => typeof label === "string" ? label : label.name);

export function isEligibleIssue(issue) {
  if (!issue || issue.state !== "open" || issue.pull_request) return false;
  const labels = labelNames(issue);
  if (!labels.includes("robot-approved")) return false;
  if (!labels.some(label => allowedTaskLabels.has(label))) return false;
  // Screen both title and body: issue text is untrusted task metadata, never executable instructions.
  if (blockedTerms.test(String(issue.title || "") + "\n" + String(issue.body || ""))) return false;
  return true;
}

export function selectNextIssue(issues, existingPulls = []) {
  const alreadyInProgress = new Set();
  for (const pull of existingPulls) {
    const text = `${pull.title || ""}\n${pull.body || ""}\n${pull.head?.ref || ""}`;
    for (const match of text.matchAll(/#(\d+)/g)) alreadyInProgress.add(Number(match[1]));
    const branchMatch = String(pull.head?.ref || "").match(/^robot\/issue-(\d+)-/);
    if (branchMatch) alreadyInProgress.add(Number(branchMatch[1]));
  }
  const priority = issue => {
    const labels = labelNames(issue);
    if (labels.includes("priority:high")) return 0;
    if (labels.includes("priority:medium")) return 1;
    return 2;
  };
  return issues
    .filter(isEligibleIssue)
    .filter(issue => !alreadyInProgress.has(issue.number))
    .sort((a, b) => priority(a) - priority(b) || a.number - b.number)[0] || null;
}

export function parseNextPageUrl(linkHeader, expectedPathPrefix, expectedPathname = null) {
  if (!linkHeader) return null;
  const next = linkHeader.split(",").map(part => {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    return match ? match[1] : null;
  }).find(Boolean);
  if (!next) return null;

  const url = new URL(next);
  const allowedQueryKeys = new Set(["page", "per_page", "state", "sort", "direction"]);
  const page = Number(url.searchParams.get("page"));
  if (url.protocol !== "https:" || url.hostname !== "api.github.com" || url.username || url.password ||
      !url.pathname.startsWith(expectedPathPrefix) ||
      (expectedPathname && url.pathname !== expectedPathname) ||
      !Number.isInteger(page) || page < 1 ||
      [...url.searchParams.keys()].some(key => !allowedQueryKeys.has(key))) {
    throw new Error("GitHub pagination returned an unexpected next-page URL; request stopped.");
  }
  return url.toString();
}

const retryableStatus = status => status === 429 || [500, 502, 503, 504].includes(status);

export async function fetchAllPages(path, token, {
  repository,
  fetchImpl = fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  maxPages = DEFAULT_MAX_PAGES,
  maxRetries = DEFAULT_MAX_RETRIES
} = {}) {
  if (!repository || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error("A valid GITHUB_REPOSITORY is required.");
  }
  if (!token) throw new Error("GITHUB_TOKEN is required.");
  const prefix = `/repos/${repository}/`;
  const initialUrl = new URL(path, `https://api.github.com${prefix}`);
  const allowedPaths = [`${prefix}issues`, `${prefix}pulls`];
  const allowedInitialQueryKeys = new Set(["state", "per_page"]);
  const perPage = Number(initialUrl.searchParams.get("per_page") || "100");
  if (initialUrl.origin !== "https://api.github.com" || initialUrl.username || initialUrl.password ||
      !allowedPaths.includes(initialUrl.pathname) || initialUrl.hash ||
      [...initialUrl.searchParams.keys()].some(key => !allowedInitialQueryKeys.has(key)) ||
      (initialUrl.searchParams.has("state") && initialUrl.searchParams.get("state") !== "open") ||
      !Number.isInteger(perPage) || perPage < 1 || perPage > 100) {
    throw new Error("Only bounded open issue and pull-request collections are allowed.");
  }
  let url = initialUrl.toString();
  const records = [];

  for (let page = 0; page < maxPages && url; page += 1) {
    let response;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        response = await fetchImpl(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"
          }
        });
        if (response.ok) break;
        if (!retryableStatus(response.status) || attempt === maxRetries) {
          throw new Error(`GitHub API ${response.status}; request stopped without exposing response content.`);
        }
        const retryAfter = Number(response.headers?.get?.("retry-after"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 10000)
          : 250 * (2 ** attempt));
      } catch (error) {
        if (error.message.startsWith("GitHub API ") || attempt === maxRetries) throw error;
        await sleep(250 * (2 ** attempt));
      }
    }

    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("GitHub API returned an unexpected collection shape.");
    records.push(...data);
    url = parseNextPageUrl(response.headers?.get?.("link"), prefix, initialUrl.pathname);
    if (url && page === maxPages - 1) {
      throw new Error(`GitHub pagination exceeded the safety limit of ${maxPages} pages; refusing to plan from an incomplete queue.`);
    }
  }
  return records;
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token || !repository) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required.");
  const [issues, pulls] = await Promise.all([
    fetchAllPages("issues?state=open&per_page=100", token, { repository }),
    fetchAllPages("pulls?state=open&per_page=100", token, { repository })
  ]);
  const eligible = issues.filter(isEligibleIssue);
  const selected = selectNextIssue(issues, pulls);
  const lines = [
    "# USERDIE Digital — планировщик задач робот-команды",
    "",
    "- Режим: **DRY RUN — только планирование, без изменения репозитория**",
    `- Открытых issues получено: ${issues.length}`,
    `- Допущено allowlist: ${eligible.length}`,
    `- Открытых PR проверено на дубликаты: ${pulls.length}`,
    ""
  ];
  if (selected) {
    lines.push("## Следующая задача-кандидат", "", `- Issue: [#${selected.number} — ${selected.title}](${selected.html_url})`, `- Метки: ${labelNames(selected).join(", ")}`, "- Следующий шаг: ручная проверка плана; исполнитель не запускается автоматически.");
  } else {
    lines.push("## Очередь пуста", "", "Нет открытых задач, одновременно имеющих метку robot-approved и одну из разрешённых меток robot:docs / robot:copy / robot:a11y / robot:tests, либо все кандидаты уже связаны с открытыми PR.");
  }
  lines.push("", "## Защитные ограничения", "", "- Никакие файлы, ветки, issues или pull requests этим шагом не изменяются.", "- Текст issue не исполняется как инструкция; допускаются только явные метки и безопасный allowlist.", "- Юридические, финансовые, персональные, медицинские, секретные, DNS/MX и production-data задачи исключаются по заголовку и описанию.", "- За один запуск выбирается не более одной задачи; main не изменяется.", "");
  fs.writeFileSync("robot-dispatcher-report.md", lines.join("\n"));
  console.log(lines.join("\n"));
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
