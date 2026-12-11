import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const stylesheet = "website/prototype/premium-cabinet-refinement.css";
const pages = [
  "workspace.html",
  "analytics-dashboard.html",
  "valuation-intelligence.html",
  "applicant-cabinet.html",
  "partner-space.html",
  "office.html",
  "legal-intelligence.html",
  "robots.html",
  "resource-base.html",
  "bfu-treasury.html",
  "bfu.html",
];

const errors = [];
if (!existsSync(resolve(root, stylesheet))) {
  errors.push(`Missing shared stylesheet: ${stylesheet}`);
} else {
  const css = readFileSync(resolve(root, stylesheet), "utf8");
  for (const token of ["--ud-green:", "--ud-gold:", "@media(max-width:760px)", "prefers-reduced-motion:reduce"]) {
    if (!css.includes(token)) errors.push(`Shared stylesheet is missing required design rule: ${token}`);
  }
}

for (const page of pages) {
  const path = `website/prototype/${page}`;
  if (!existsSync(resolve(root, path))) {
    errors.push(`Missing cabinet page: ${path}`);
    continue;
  }
  const html = readFileSync(resolve(root, path), "utf8");
  if (!html.includes('href="premium-cabinet-refinement.css"')) {
    errors.push(`Shared refinement stylesheet is not linked from ${path}`);
  }
}

if (errors.length) {
  console.error("USERDIE cabinet asset validation failed:");
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}

console.log(`USERDIE cabinet asset validation passed: ${pages.length} workspaces reference the shared stylesheet; responsive and reduced-motion rules are present.`);
