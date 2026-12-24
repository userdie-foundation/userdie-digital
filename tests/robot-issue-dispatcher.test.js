import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchAllPages,
  isEligibleIssue,
  parseNextPageUrl,
  selectNextIssue
} from "../.github/scripts/robot-issue-dispatcher.mjs";

const issue = (number, labels, title = "Improve accessible page labels", body = "") => ({
  number, title, body, state: "open", labels: labels.map(name => ({ name })),
  html_url: `https://github.com/userdie-foundation/userdie-digital/issues/${number}`
});

test("requires explicit robot approval and an allowlisted task label", () => {
  assert.equal(isEligibleIssue(issue(1, ["robot:a11y"])), false);
  assert.equal(isEligibleIssue(issue(2, ["robot-approved", "backend"])), false);
  assert.equal(isEligibleIssue(issue(3, ["robot-approved", "robot:a11y"])), true);
});

test("rejects sensitive work in either the title or body", () => {
  assert.equal(isEligibleIssue(issue(4, ["robot-approved", "robot:docs"], "Update legal agreement")), false);
  assert.equal(isEligibleIssue(issue(5, ["robot-approved", "robot:copy"], "Improve page copy", "This task contains personal data.")), false);
  assert.equal(isEligibleIssue(issue(6, ["robot-approved", "robot:tests"], "Improve tests", "Use only synthetic test fixtures.")), true);
});

test("rejects finance, asset valuation, donor and healthcare work", () => {
  assert.equal(isEligibleIssue(issue(21, ["robot-approved", "robot:docs"], "Prepare asset valuation summary")), false);
  assert.equal(isEligibleIssue(issue(22, ["robot-approved", "robot:copy"], "Update partner page", "Includes beneficiary personal data.")), false);
  assert.equal(isEligibleIssue(issue(23, ["robot-approved", "robot:tests"], "Update tests", "Covers patient health records.")), false);
  assert.equal(isEligibleIssue(issue(24, ["robot-approved", "robot:docs"], "Refresh page copy", "Use only synthetic fixtures.")), true);
});

test("rejects closed issues and pull-request objects", () => {
  assert.equal(isEligibleIssue({ ...issue(7, ["robot-approved", "robot:docs"]), state: "closed" }), false);
  assert.equal(isEligibleIssue({ ...issue(8, ["robot-approved", "robot:docs"]), pull_request: { url: "x" } }), false);
});

test("selects one highest-priority eligible issue and skips duplicate PRs", () => {
  const issues = [
    issue(8, ["robot-approved", "robot:docs"]),
    issue(7, ["robot-approved", "robot:a11y", "priority:high"]),
    issue(6, ["robot-approved", "robot:copy", "priority:medium"])
  ];
  const pulls = [{ title: "Work on #7", body: "Closes #7", head: { ref: "robot/issue-7-a11y" } }];
  assert.equal(selectNextIssue(issues, pulls)?.number, 6);
});

test("skips an issue identified only by its robot branch name", () => {
  const issues = [
    issue(10, ["robot-approved", "robot:a11y", "priority:high"]),
    issue(11, ["robot-approved", "robot:docs"])
  ];
  const pulls = [{ title: "Routine work", body: "No issue reference in text", head: { ref: "robot/issue-10-a11y" } }];
  assert.equal(selectNextIssue(issues, pulls)?.number, 11);
});

test("returns null for an empty or fully blocked queue", () => {
  assert.equal(selectNextIssue([]), null);
  assert.equal(selectNextIssue([issue(9, ["robot-approved", "backend"])]), null);
});

test("parses a GitHub next-page link and ignores other relations", () => {
  const header = '<https://api.github.com/repos/userdie-foundation/userdie-digital/issues?page=2>; rel="next", <https://api.github.com/repos/userdie-foundation/userdie-digital/issues?page=4>; rel="last"';
  assert.equal(
    parseNextPageUrl(header, "/repos/userdie-foundation/userdie-digital/"),
    "https://api.github.com/repos/userdie-foundation/userdie-digital/issues?page=2"
  );
  assert.equal(parseNextPageUrl(null, "/repos/userdie-foundation/userdie-digital/"), null);
});

test("rejects pagination that changes collection or omits a numeric page", () => {
  assert.throws(
    () => parseNextPageUrl('<https://api.github.com/repos/userdie-foundation/userdie-digital/pulls?page=2>; rel="next"', "/repos/userdie-foundation/userdie-digital/", "/repos/userdie-foundation/userdie-digital/issues"),
    /unexpected next-page URL/
  );
  assert.throws(
    () => parseNextPageUrl('<https://api.github.com/repos/userdie-foundation/userdie-digital/issues?page=all>; rel="next"', "/repos/userdie-foundation/userdie-digital/", "/repos/userdie-foundation/userdie-digital/issues"),
    /unexpected next-page URL/
  );
});

test("rejects pagination links outside the repository API path", () => {
  assert.throws(
    () => parseNextPageUrl('<https://attacker.example/steal>; rel="next"', "/repos/userdie-foundation/userdie-digital/"),
    /unexpected next-page URL/
  );
});

test("rejects API paths outside the open issue and pull-request collections", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; throw new Error("must not be called"); };
  await assert.rejects(
    fetchAllPages("../user/repos", "test-token", { repository: "userdie-foundation/userdie-digital", fetchImpl }),
    /Only bounded open issue and pull-request collections/
  );
  await assert.rejects(
    fetchAllPages("issues?state=all&per_page=100", "test-token", { repository: "userdie-foundation/userdie-digital", fetchImpl }),
    /Only bounded open issue and pull-request collections/
  );
  assert.equal(calls, 0);
});

test("rejects a non-retryable GitHub API response without exposing its body", async () => {
  await assert.rejects(
    fetchAllPages("issues?per_page=100", "test-token", {
      repository: "userdie-foundation/userdie-digital",
      fetchImpl: async () => ({ ok: false, status: 403, headers: { get: () => null }, json: async () => ({ message: "private detail" }) })
    }),
    error => error.message.includes("GitHub API 403") && !error.message.includes("private detail")
  );
});

test("fetches all bounded pages and preserves the authorization header", async () => {
  const requested = [];
  const pages = [
    { data: [{ number: 1 }], link: '<https://api.github.com/repos/userdie-foundation/userdie-digital/issues?page=2>; rel="next"' },
    { data: [{ number: 2 }], link: null }
  ];
  const result = await fetchAllPages("issues?per_page=100", "test-token", {
    repository: "userdie-foundation/userdie-digital",
    fetchImpl: async (url, options) => {
      requested.push({ url, authorization: options.headers.Authorization });
      const page = pages.shift();
      return { ok: true, headers: { get: name => name === "link" ? page.link : null }, json: async () => page.data };
    }
  });
  assert.deepEqual(result.map(item => item.number), [1, 2]);
  assert.equal(requested.length, 2);
  assert.ok(requested.every(item => item.authorization === "Bearer test-token"));
});

test("fails closed when pagination exceeds the configured page limit", async () => {
  await assert.rejects(
    fetchAllPages("issues?per_page=100", "test-token", {
      repository: "userdie-foundation/userdie-digital",
      maxPages: 1,
      fetchImpl: async () => ({
        ok: true,
        headers: { get: name => name === "link" ? '<https://api.github.com/repos/userdie-foundation/userdie-digital/issues?page=2>; rel="next"' : null },
        json: async () => [{ number: 1 }]
      })
    }),
    /exceeded the safety limit/
  );
});

test("retries a transient GitHub API response once", async () => {
  let calls = 0;
  const result = await fetchAllPages("issues?per_page=100", "test-token", {
    repository: "userdie-foundation/userdie-digital",
    sleep: async () => {},
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return { ok: false, status: 503, headers: { get: () => null } };
      return { ok: true, headers: { get: () => null }, json: async () => [{ number: 9 }] };
    }
  });
  assert.equal(calls, 2);
  assert.deepEqual(result.map(item => item.number), [9]);
});
