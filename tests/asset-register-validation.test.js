import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateAssetValuationEntry } from "../website/prototype/asset-register-validation.js";

const complete = {
  value: "1250000",
  basis: "Отчёт оценщика № 12",
  valuationSource: "Отчёт оценщика от 2026-12-10",
  valuationMethod: "Сравнительный",
  valuationDate: "2026-12-10",
  asOfDate: "2026-12-18",
  status: "Документы получены",
  currency: "RUB",
};

describe("asset register valuation evidence gate", () => {
  it("requires confirmation before deleting a local asset record", () => {
    const markup = readFileSync(new URL("../website/prototype/asset-register.html", import.meta.url), "utf8");
    expect(markup).toContain('if(!item||!confirm("Удалить локальную запись из этого браузера? Это действие нельзя отменить."))return;');
  });

  it("passes the selected currency from the form into the validation gate", () => {
    const markup = readFileSync(new URL("../website/prototype/asset-register.html", import.meta.url), "utf8");
    expect(markup).toContain('currency:String(d.get("currency")||"")');
  });
  it("allows inventory records without a monetary estimate", () => {
    expect(validateAssetValuationEntry({ value: "", status: "Не проверено" }).valid).toBe(true);
  });
  it("allows an amount only when evidence, method and both dates are present", () => {
    expect(validateAssetValuationEntry(complete)).toEqual({ valid: true, field: null, message: "" });
  });
  it("rejects an amount without a documentary basis", () => {
    expect(validateAssetValuationEntry({ ...complete, basis: "" }).field).toBe("awb-basis");
  });
  it("rejects an amount without a valuation source or method", () => {
    expect(validateAssetValuationEntry({ ...complete, valuationSource: "" }).field).toBe("awb-source");
    expect(validateAssetValuationEntry({ ...complete, valuationMethod: "" }).field).toBe("awb-method");
  });
  it("rejects impossible or missing valuation dates", () => {
    expect(validateAssetValuationEntry({ ...complete, valuationDate: "2026-02-30" }).field).toBe("awb-valuation-date");
    expect(validateAssetValuationEntry({ ...complete, asOfDate: "" }).field).toBe("awb-date");
  });
  it("rejects valuation dates later than the as-of date", () => {
    expect(validateAssetValuationEntry({ ...complete, valuationDate: "2026-12-19" }).field).toBe("awb-valuation-date");
  });
  it("requires a defined currency for a monetary estimate", () => {
    expect(validateAssetValuationEntry({ ...complete, currency: "Не определена" }).field).toBe("awb-currency");
    expect(validateAssetValuationEntry({ ...complete, currency: "" }).field).toBe("awb-currency");
  });
  it("rejects monetary values while evidence is being checked or independent review is pending", () => {
    expect(validateAssetValuationEntry({ ...complete, status: "Проверяется" }).field).toBe("awb-status");
    expect(validateAssetValuationEntry({ ...complete, status: "Требуется независимая проверка" }).field).toBe("awb-status");
  });
  it("rejects unknown confirmation states instead of treating them as approval", () => {
    expect(validateAssetValuationEntry({ ...complete, status: "Статус не определён" }).field).toBe("awb-status");
  });
  it("accepts only the two evidence-ready states for a monetary entry", () => {
    expect(validateAssetValuationEntry({ ...complete, status: "Документы получены" }).valid).toBe(true);
    expect(validateAssetValuationEntry({ ...complete, status: "Подтверждено ответственным" }).valid).toBe(true);
  });
  it("rejects negative and non-numeric amounts", () => {
    expect(validateAssetValuationEntry({ ...complete, value: "-1" }).field).toBe("awb-value");
    expect(validateAssetValuationEntry({ ...complete, value: "не число" }).field).toBe("awb-value");
  });
  it("flags legacy monetary records without complete evidence for review", async () => {
    const { getAssetValuationDisplay } = await import("../website/prototype/asset-register-validation.js");
    expect(getAssetValuationDisplay({ value: "950000", status: "Не проверено" })).toEqual({
      hasValue: true,
      verified: false,
      label: "Не подтверждена — требует проверки",
    });
  });
  it("keeps a legacy inventory-only record without a monetary amount", async () => {
    const { getAssetValuationDisplay } = await import("../website/prototype/asset-register-validation.js");
    expect(getAssetValuationDisplay({ value: "", status: "Не проверено" })).toEqual({
      hasValue: false,
      verified: false,
      label: "Не указана",
    });
  });
  it("exports unverified legacy amounts only in the explicitly flagged column", async () => {
    const { getAssetValuationExportFields } = await import("../website/prototype/asset-register-validation.js");
    expect(getAssetValuationExportFields({ value: "950000", status: "Не проверено" })).toEqual({
      value: "",
      unverifiedLegacyValue: "950000",
      valuationValidation: "Требует проверки",
    });
  });
  it("exports a valuation amount in the verified column only after the evidence gate passes", async () => {
    const { getAssetValuationExportFields } = await import("../website/prototype/asset-register-validation.js");
    expect(getAssetValuationExportFields(complete)).toEqual({
      value: "1250000",
      unverifiedLegacyValue: "",
      valuationValidation: "Поля прошли проверку прототипа",
    });
  });
});
