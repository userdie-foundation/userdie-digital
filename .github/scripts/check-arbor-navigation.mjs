import assert from "node:assert/strict";
import fs from "node:fs";

const page = fs.readFileSync("website/prototype/arbor-ai-city.html", "utf8");
const css = fs.readFileSync("website/prototype/styles.css", "utf8");

assert.ok(page.includes('<header class="header site-header">'),
  "ARBOR header must use the shared sticky header contract");
assert.ok(page.includes('<button class="menu-toggle prototype-menu-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation">'),
  "ARBOR menu toggle must use the shared responsive styling and control the primary navigation");
assert.ok(page.includes('<nav id="primary-navigation" class="primary-navigation"'),
  "ARBOR primary navigation must retain its accessible landmark and stable ID");

const controllerStart = page.indexOf('querySelector(".header")');
assert.ok(controllerStart >= 0, "ARBOR must have an explicit responsive navigation controller");
const controllerEnd = page.indexOf("</script>", controllerStart);
const controller = page.slice(controllerStart, controllerEnd);
for (const fragment of [
  'classList.add("menu-enhanced")',
  'classList.add("prototype-menu-enhanced")',
  'navigation.hidden = mobile.matches',
  'toggle.setAttribute("aria-expanded", "false")',
  'event.key === "Escape"',
  'toggle.focus()',
  'navigation.addEventListener("click"'
]) {
  assert.ok(controller.includes(fragment), "navigation controller must include: " + fragment);
}
assert.ok(css.includes(".prototype-menu-enhanced .primary-navigation[hidden]{display:none}"),
  "collapsed navigation must remain hidden under author CSS");
assert.ok(css.includes(".prototype-menu-enhanced .primary-navigation{"),
  "ARBOR must reuse the existing responsive navigation layout");

const orbitOrder = [...page.matchAll(/<button class="arbor-district"[^>]*data-arbor-district="([^"]+)"/g)]
  .map((match) => match[1]);
assert.deepEqual(orbitOrder, ["humanity", "assets", "research", "partners", "education", "creative"],
  "interactive tree buttons must follow canonical district numbering in keyboard and reading order");
for (const id of orbitOrder) {
  assert.ok(page.includes('.arbor-district[data-arbor-district="' + id + '"]'),
    "district layout must use stable data selectors rather than DOM-position selectors");
}
assert.ok(!/\\.arbor-district:nth-child\\(\\d+\\)/.test(page),
  "responsive district positioning must not depend on DOM order");

const expected = {
  humanity: "01 · HUMANITY",
  assets: "02 · ASSETS",
  research: "03 · RESEARCH",
  partners: "04 · PARTNERS",
  education: "05 · EDUCATION",
  creative: "06 · CREATIVE"
};
for (const [id, code] of Object.entries(expected)) {
  assert.ok(page.includes('id="district-' + id + '"><small>' + code + "</small>"),
    "district card " + id + " must use canonical numbering " + code);
  assert.ok(page.includes('anchor:"#district-' + id + '",code:"' + code + '"'),
    "route search index for " + id + " must use canonical numbering " + code);
}
assert.ok(page.includes('href="#district-research"><small>03 · RESEARCH</small>'),
  "initial route results must show RESEARCH as district 03");
assert.ok(page.includes('href="#district-assets"><small>02 · ASSETS</small>'),
  "initial route results must show ASSETS as district 02");

console.log("ARBOR navigation and district numbering checks passed.");
