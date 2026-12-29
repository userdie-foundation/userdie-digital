import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("research register CSV export", () => {
  it("uses the shared spreadsheet-safe CSV serializer", () => {
    const markup = readFileSync(new URL("../website/prototype/research-register.html", import.meta.url), "utf8");
    expect(markup).toContain('import { quoteCsvCell } from "./csv-export-safety.js";');
    expect(markup).toContain("q=quoteCsvCell,csv=");
  });
});
