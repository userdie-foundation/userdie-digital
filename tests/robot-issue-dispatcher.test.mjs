import { describe, expect, it } from "vitest";
import { isEligibleIssue, selectNextIssue } from "../.github/scripts/robot-issue-dispatcher.mjs";

const issue = (number, labels, title = "Improve accessible page labels") => ({
  number, title, state: "open", labels: labels.map(name => ({ name })),
  html_url: `https://github.com/userdie-foundation/userdie-digital/issues/${number}`
});

describe("robot issue dispatcher dry-run", () => {
  it("rejects issues without explicit robot approval", () => {
    expect(isEligibleIssue(issue(1, ["robot:a11y"]))).toBe(false);
  });

  it("accepts only approved low-risk allowlisted tasks", () => {
    expect(isEligibleIssue(issue(2, ["robot-approved", "robot:a11y"]))).toBe(true);
    expect(isEligibleIssue(issue(3, ["robot-approved", "backend"]))).toBe(false);
  });

  it("rejects legal and personal-data work even when labelled", () => {
    expect(isEligibleIssue(issue(4, ["robot-approved", "robot:docs"], "Update legal agreement"))).toBe(false);
    expect(isEligibleIssue(issue(5, ["robot-approved", "robot:copy"], "Process personal data"))).toBe(false);
  });

  it("selects one highest-priority eligible issue and skips duplicate PRs", () => {
    const issues = [
      issue(8, ["robot-approved", "robot:docs"]),
      issue(7, ["robot-approved", "robot:a11y", "priority:high"]),
      issue(6, ["robot-approved", "robot:copy"])
    ];
    const pulls = [{ title: "Work on #7", body: "Closes #7", head: { ref: "robot/issue-7-a11y" } }];
    expect(selectNextIssue(issues, pulls)?.number).toBe(6);
  });

  it("skips an issue identified only by its robot branch name", () => {
    const issues = [
      issue(10, ["robot-approved", "robot:a11y", "priority:high"]),
      issue(11, ["robot-approved", "robot:docs"])
    ];
    const pulls = [{ title: "Routine work", body: "No issue reference in text", head: { ref: "robot/issue-10-a11y" } }];
    expect(selectNextIssue(issues, pulls)?.number).toBe(11);
  });

  it("returns null for an empty or fully blocked queue", () => {
    expect(selectNextIssue([])).toBe(null);
    expect(selectNextIssue([issue(9, ["robot-approved", "backend"])] )).toBe(null);
  });
});
