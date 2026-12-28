import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const markup = readFileSync(new URL("../website/prototype/asset-review-workflow.html", import.meta.url), "utf8");

describe("asset review linked register context", () => {
  it("reads the associated local asset record using its register ID", () => {
    expect(markup).toContain('localStorage.getItem("userdie.asset-register.local.v1")');
    expect(markup).toContain('x.id===item.assetRegisterId');
  });

  it("renders linked evidence and valuation context as text, not HTML", () => {
    expect(markup).toContain('Связанная карточка реестра');
    expect(markup).toContain('description.textContent=String(value)');
    expect(markup).toContain('Контекст показан из локальной карточки этого браузера.');
  });

  it("explains when the linked record is unavailable and provides a return path", () => {
    expect(markup).toContain('Связанная запись не найдена в локальном реестре этого браузера.');
    expect(markup).toContain('back.href="asset-register.html"');
  });

  it("keeps the browser-local and non-authoritative boundary explicit", () => {
    expect(markup).toContain('не подтверждает подлинность документов, права или результаты оценки');
    expect(markup).toContain('Демонстрационный локальный прототип');
  });
});
