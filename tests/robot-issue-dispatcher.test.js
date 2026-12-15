import test from "node:test";
import assert from "node:assert/strict";
import { isEligibleIssue, selectNextIssue } from "../.github/scripts/robot-issue-dispatcher.mjs";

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
