import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const websiteRoot = path.resolve("website");
const sitemapPath = path.join(websiteRoot, "sitemap.xml");
const robotsPath = path.join(websiteRoot, "robots.txt");
const errors = [];

function attribute(tag, name) {
  const match = tag.match(new RegExp(\`\\b\${name}\\s*=\\s*(["'])(.*?)\\1\`, "i"));
  return match?.[2]?.trim() ?? null;
}

function fail(message) {
  errors.push(message);
}

const sitemap = await readFile(sitemapPath, "utf8");
const robots = await readFile(robotsPath, "utf8");

if (!/<urlset\b[^>]*xmlns=["']https?:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9["'][^>]*>/i.test(sitemap)) {
  fail("sitemap.xml: missing or invalid sitemap namespace/root element");
}

const urlBlocks = [...sitemap.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)];
if (!urlBlocks.length) fail("sitemap.xml: no <url> entries found");
if ((sitemap.match(/<url\b/gi) ?? []).length !== urlBlocks.length) {
  fail("sitemap.xml: malformed or unclosed <url> entry");
}

const seen = new Set();
for (const [index, block] of urlBlocks.entries()) {
  const entry = block[1];
  const locs = [...entry.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)];
  const label = \`sitemap.xml URL #\${index + 1}\`;

  if (locs.length !== 1) {
    fail(\`\${label}: expected exactly one <loc>\`);
    continue;
  }

  const rawUrl = locs[0][1].trim();
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    fail(\`\${label}: invalid URL "\${rawUrl}"\`);
    continue;
  }

  if (url.protocol !== "https:" || url.hostname !== "xn--d1abbl2ben.online") {
    fail(\`\${label}: URL must use the canonical HTTPS foundation domain: \${rawUrl}\`);
    continue;
  }
  if (url.search || url.hash) fail(\`\${label}: query strings and fragments are not allowed: \${rawUrl}\`);
  if (seen.has(url.href)) fail(\`\${label}: duplicate URL \${url.href}\`);
  seen.add(url.href);

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    fail(\`\${label}: invalid URL path encoding\`);
    continue;
  }

  const relativePath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  const target = path.resolve(websiteRoot, relativePath);
  if (target !== websiteRoot && !target.startsWith(websiteRoot + path.sep)) {
    fail(\`\${label}: URL resolves outside the website directory\`);
    continue;
  }

  try {
    const info = await stat(target);
    if (!info.isFile()) {
      fail(\`\${label}: target is not a file (\${relativePath})\`);
      continue;
    }
  } catch {
    fail(\`\${label}: target file does not exist (\${relativePath})\`);
    continue;
  }

  if (!target.endsWith(".html")) continue;
  const html = await readFile(target, "utf8");
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => match[0]);
  const canonicals = links.filter(tag => (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/).includes("canonical"));
  if (canonicals.length !== 1) {
    fail(\`\${relativePath}: expected exactly one canonical link, found \${canonicals.length}\`);
  } else if (attribute(canonicals[0], "href") !== url.href) {
    fail(\`\${relativePath}: canonical URL does not match sitemap location (\${attribute(canonicals[0], "href")})\`);
  }

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, "").trim();
  if (!title) fail(\`\${relativePath}: missing or empty <title>\`);

  const descriptions = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => match[0])
    .filter(tag => (attribute(tag, "name") ?? "").toLowerCase() === "description");
  if (descriptions.length !== 1 || !attribute(descriptions[0] ?? "", "content")) {
    fail(\`\${relativePath}: expected exactly one non-empty meta description\`);
  }

  const robotsTags = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => match[0])
    .filter(tag => (attribute(tag, "name") ?? "").toLowerCase() === "robots");
  if (robotsTags.some(tag => /noindex/i.test(attribute(tag, "content") ?? ""))) {
    fail(\`\${relativePath}: sitemap page is marked noindex\`);
  }

  const lastmod = entry.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/i)?.[1]?.trim();
  if (lastmod && !/^\d{4}-\d{2}-\d{2}$/.test(lastmod)) {
    fail(\`\${label}: lastmod must use YYYY-MM-DD format\`);
  } else if (lastmod && Number.isNaN(Date.parse(\`\${lastmod}T00:00:00Z\`))) {
    fail(\`\${label}: lastmod is not a valid calendar date\`);
  }

  const priority = entry.match(/<priority>\s*([^<]+?)\s*<\/priority>/i)?.[1]?.trim();
  if (priority && (!Number.isFinite(Number(priority)) || Number(priority) < 0 || Number(priority) > 1)) {
    fail(\`\${label}: priority must be between 0.0 and 1.0\`);
  }
}

const sitemapDirective = robots.match(/^\s*Sitemap:\s*(\S+)\s*$/im)?.[1];
if (sitemapDirective !== "https://xn--d1abbl2ben.online/sitemap.xml") {
  fail("robots.txt: Sitemap directive must point to the canonical HTTPS sitemap");
}
if (!/^User-agent:\s*\*\s*$/im.test(robots)) {
  fail("robots.txt: missing wildcard User-agent declaration");
}
if (!/^Allow:\s*\/\s*$/im.test(robots)) {
  fail("robots.txt: missing site-wide Allow: / directive");
}

if (errors.length) {
  console.error("Public discovery validation failed:");
  for (const error of errors) console.error(\` - \${error}\`);
  process.exitCode = 1;
} else {
  console.log(\`Public discovery validation passed: \${seen.size} sitemap URLs resolve to local files and have consistent canonical/indexability metadata.\`);
}
