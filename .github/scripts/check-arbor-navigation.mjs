import assert from "node:assert/strict";
import fs from "node:fs";

const page = fs.readFileSync("website/prototype/arbor-ai-city.html", "utf8");
const css = fs.readFileSync("website/prototype/styles.css", "utf8");

assert.match(page, /<header class="header site-header">/,
  "ARBOR header must use the shared sticky header contract");
assert.match(page, /<button class="menu-toggle prototype-menu-toggle"[^>]*aria-controls="primary-navigation"/,
  "ARBOR menu toggle must use the shared responsive toggle styling and control the primary navigation");
assert.match(page, /<nav id="primary-navigation" class="primary-navigation"/,
  "ARBOR primary navigation must retain its accessible landmark and stable ID");

const controller = [...page.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script(?:\\s[^>]*)?>/gi)]
  .map((match) => match[1])
  .find((source) => source.includes('querySelector(".site-header")'));
assert.ok(controller, "ARBOR must have one explicit responsive navigation controller");
assert.match(controller, /classList\\.add\\("menu-enhanced"\\)/,
  "navigation controller must activate the tested menu enhancement state");
assert.match(controller, /classList\\.add\\("prototype-menu-enhanced"\\)/,
  "navigation controller must activate the responsive prototype CSS contract");
assert.match(controller, /navigation\\.hidden = mobile\\.matches/,
  "mobile navigation must collapse through the native hidden state");
assert.match(controller, /toggle\\.setAttribute\\("aria-expanded", "false"\\)/,
  "closing the menu must synchronize aria-expanded");
assert.match(controller, /event\\.key === "Escape"[\\s\\S]*?toggle\\.focus\\(\\)/,
  "Escape must close the menu and restore keyboard focus");

assert.ok(css.includes(".prototype-menu-enhanced .primary-navigation[hidden]{display:none}"),
  "collapsed navigation must remain hidden under author CSS");
assert.ok(css.includes(".prototype-menu-enhanced .primary-navigation{"),
  "ARBOR must reuse the existing responsive navigation layout");

const expected = {
  humanity: "01 · HUMANITY",
  assets: "02 · ASSETS",
  research: "03 · RESEARCH",
  partners: "04 · PARTNERS",
  education: "05 · EDUCATION",
  creative: "06 · CREATIVE"
};
for (const [id, code] of Object.entries(expected)) {
  assert.match(page, new RegExp('id="district-' + id + '"[^>]*>[\\s\\S]*?<small>' + code.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&") + '<\\/small>'),
    "district card " + id + " must use canonical numbering " + code);
  assert.ok(page.includes('anchor:"#district-' + id + '",code:"' + code + '"'),
    "route search index for " + id + " must use canonical numbering " + code);
}
assert.match(page, /href="#district-research"><small>03 · RESEARCH<\\/small>/,
  "initial route results must show RESEARCH as district 03");
assert.match(page, /href="#district-assets"><small>02 · ASSETS<\\/small>/,
  "initial route results must show ASSETS as district 02");

console.log("ARBOR navigation and district numbering checks passed.");
