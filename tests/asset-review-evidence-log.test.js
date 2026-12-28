import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const markup = readFileSync(new URL("../website/prototype/asset-review-workflow.html", import.meta.url), "utf8");
const analyticsMarkup = readFileSync(new URL("../website/prototype/analytics-dashboard.html", import.meta.url), "utf8");

describe("asset review evidence and decision log", () => {
  it("provides evidence references, decision states, reviewer roles and timestamps", () => {
    expect(markup).toContain("Идентификатор источника *");
    expect(markup).toContain("Ответственная роль");
    expect(markup).toContain("createdAt:new Date().toISOString()");
    expect(markup).toContain("Подтверждено ответственным");
    expect(markup).toContain("Независимый проверяющий");
  });

  it("appends entries to the existing review record without replacing earlier events", () => {
    expect(markup).toContain("events:[...(Array.isArray(record.events)?record.events:[]),entry]");
    expect(markup).toContain("if(save(next))render()");
  });

  it("renders user-supplied evidence and notes through textContent", () => {
    expect(markup).toContain('title.textContent=entry.type+" · "+entry.decision');
    expect(markup).toContain('detail.textContent="Источник: "+entry.reference');
    expect(markup).toContain('meta.textContent="Добавлено: "+');
  });

  it("exports the local evidence and decision history separately as CSV", () => {
    expect(markup).toContain('id="rv-export-events"');
    expect(markup).toContain("userdie-asset-evidence-decision-log-local.csv");
    expect(markup).toContain('["reviewId","assetRegisterId","assetName","id","type","reference","decision","role","note","createdAt"]');
  });

  it("normalizes persisted checklist values to exactly nine strict booleans and filters malformed events", () => {
    expect(markup).toContain("done:checks.map((_,index)=>record.done[index]===true)");
    expect(markup).toContain("events:(Array.isArray(record.events)?record.events:[]).filter(entry=>entry&&typeof entry===\"object\"");
    expect(markup).toContain("const progress=x=>x.done.filter(Boolean).length");
  });

  it("uses strict boolean completion semantics in the analytics asset bridge", () => {
    expect(analyticsMarkup).toContain("item.done[index]===true");
    expect(analyticsMarkup).not.toContain("item.done.slice(0,requiredChecks).filter(Boolean).length");
  });

  it("keeps the append-only demonstration boundary and prohibits confidential uploads", () => {
    expect(markup).toContain("Записи журнала добавляются последовательно и не редактируются в этом прототипе.");
    expect(markup).toContain("Не прикрепляйте файлы и не вносите персональные или конфиденциальные сведения.");
    expect(markup).toContain("Локальная демонстрационная модель");
  });
});
