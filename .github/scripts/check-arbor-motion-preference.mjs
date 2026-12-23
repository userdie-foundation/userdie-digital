import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homepage = readFileSync(new URL("../../website/index.html", import.meta.url), "utf8");
const videoStart = homepage.indexOf('<video class="arbor-home-video"');
const videoEnd = videoStart >= 0 ? homepage.indexOf(">", videoStart) : -1;
const videoTag = videoStart >= 0 && videoEnd >= 0 ? homepage.slice(videoStart, videoEnd + 1) : "";

assert.ok(videoTag, "Homepage must retain the ARBOR hero video.");
assert.ok(!videoTag.includes("autoplay"), "The hero video must not autoplay before motion preferences are checked.");
assert.ok(homepage.includes('window.matchMedia("(prefers-reduced-motion: reduce)")'), "Homepage must read the reduced-motion preference.");
assert.ok(homepage.includes("heroVideo.pause();"), "The hero video must pause when reduced motion is requested.");

console.log("ARBOR hero video respects reduced-motion preferences.");
