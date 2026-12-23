import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homepage = readFileSync(new URL("../../website/index.html", import.meta.url), "utf8");
const heroVideo = homepage.match(/<video\\b[^>]*class="[^"]*\\barbor-home-video\\b[^"]*"[^>]*>/i);

assert.ok(heroVideo, "Homepage must retain the ARBOR hero video.");
assert.doesNotMatch(heroVideo[0], /\\bautoplay\\b/i, "The hero video must not autoplay before motion preferences are checked.");
assert.match(homepage, /matchMedia\\("\\(prefers-reduced-motion: reduce\\)"\\)/, "Homepage must read the reduced-motion preference.");
assert.match(homepage, /if \\(motionPreference\\.matches\\) \\{\\s*heroVideo\\.pause\\(\\);/s, "The hero video must pause when reduced motion is requested.");

console.log("ARBOR hero video respects reduced-motion preferences.");
