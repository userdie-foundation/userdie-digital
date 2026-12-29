import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { quoteCsvCell } from "../website/prototype/csv-export-safety.js";

const reviewMarkup = readFileSync(new URL("../website/prototype/asset-review-workflow.html", import.meta.url), "utf8");
const registerMarkup = readFileSync(new URL("../website/prototype/asset-register.html", import.meta.url), "utf8");

describe("spreadsheet-safe CSV export", () => {
  it.each([
    "=1+1", "+SUM(A1:A2)", "-2+3", "@SUM(A1:A2)",
    "  =1+1", "\t=1+1", "\r=1+1", "\n=1+1",
    "\u0000=1+1", "\u000B=1+1", "\u000C=1+1",
    "\u00A0=1+1", "\u2007=1+1", "\u202F=1+1", "\uFEFF=1+1"
  ])("neutralizes formula-like text beginning with %s", value => {
    expect(quoteCsvCell(value)).toBe(`"'${value.replace(/"/g, '""')}"`);
  });

  it("preserves ordinary text, CSV quotes and numeric values", () => {
    expect(quoteCsvCell('ordinary; text "quoted"')).toBe('"ordinary; text ""quoted"""');
    expect(quoteCsvCell(-125)).toBe('"-125"');
    expect(quoteCsvCell(0)).toBe('"0"');
    expect(quoteCsvCell(12.5)).toBe('"12.5"');
    expect(quoteCsvCell(null)).toBe('""');
    expect(quoteCsvCell("\tordinary text")).toBe('"\tordinary text"');
  });

  it("uses the shared safe-cell encoder for both asset review exports", () => {
    expect(reviewMarkup).toContain('import { quoteCsvCell } from "./csv-export-safety.js";');
    expect(reviewMarkup.match(/quote=quoteCsvCell/g)).toHaveLength(2);
  });

  it("uses the shared safe-cell encoder for asset register export", () => {
    expect(registerMarkup).toContain('import { quoteCsvCell } from "./csv-export-safety.js";');
    expect(registerMarkup).toContain("quote=quoteCsvCell");
  });
});
