import { describe, expect, it } from "vitest";
import { quoteCsvCell } from "../website/prototype/csv-export-safety.js";

describe("CSV spreadsheet formula neutralization", () => {
  it.each(["=1+1", "+SUM(A1:A2)", "-1+2", "@SUM(A1)"]) (
    "prefixes formula-like text %s with an apostrophe",
    value => expect(quoteCsvCell(value)).toBe('"\'' + value + '"'),
  );

  it("neutralizes formulas preceded by whitespace or control characters", () => {
    expect(quoteCsvCell("\\t=1+1")).toBe('"\\'\\t=1+1"');
    expect(quoteCsvCell("  @SUM(A1)")).toBe('"\\'  @SUM(A1)"');
  });

  it("escapes embedded quotes without changing ordinary text", () => {
    expect(quoteCsvCell('Asset "A"')).toBe('"Asset ""A"""');
    expect(quoteCsvCell("ordinary text")).toBe('"ordinary text"');
  });

  it("keeps numeric values as numeric text without a formula prefix", () => {
    expect(quoteCsvCell(1250)).toBe('"1250"');
    expect(quoteCsvCell(-1250)).toBe('"-1250"');
  });
});
