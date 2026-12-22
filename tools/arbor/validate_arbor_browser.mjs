import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { chromium, webkit, devices } from "playwright";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const WEB_ROOT = resolve(ROOT, "website");
const ARTIFACTS = resolve(ROOT, "artifacts");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".mp4": "video/mp4"
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    const target = resolve(WEB_ROOT, "." + pathname);
    if (target !== WEB_ROOT && !target.startsWith(WEB_ROOT + sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    const info = await stat(target);
    const file = info.isDirectory() ? resolve(target, "index.html") : target;
    const body = await readFile(file);
    response.writeHead(200, {
      "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store"
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

async function verifyScene(page, label, screenshotPath) {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const response = await page.goto("http://127.0.0.1:4173/prototype/arbor-ai-city.html", {
    waitUntil: "domcontentloaded",
    timeout: 30000
  });
  if (!response || !response.ok()) {
    throw new Error(`${label}: ARBOR page did not load successfully.`);
  }

  await page.locator(".arbor-tree").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(
    () => document.querySelector(".arbor-tree")?.dataset.arbor3d === "ready",
    null,
    { timeout: 60000 }
  );

  const scene = await page.locator(".arbor-tree").evaluate(element => {
    const rect = element.getBoundingClientRect();
    const canvas = element.querySelector("canvas");
    const orbit = document.querySelector(".arbor-orbit")?.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      canvasWidth: canvas?.width || 0,
      canvasHeight: canvas?.height || 0,
      districtCount: document.querySelectorAll("[data-arbor-district]").length,
      orbitTop: orbit?.top ?? 0,
      treeBottom: rect.bottom
    };
  });
  if (scene.width < 220 || scene.height < 180 || scene.canvasWidth < 1 || scene.canvasHeight < 1) {
    throw new Error(`${label}: WebGL canvas has invalid dimensions: ${JSON.stringify(scene)}`);
  }
  if (scene.districtCount !== 6) {
    throw new Error(`${label}: expected six district controls, found ${scene.districtCount}.`);
  }
  if (scene.orbitTop < scene.treeBottom - 1) {
    throw new Error(`${label}: district navigation overlaps the tree.`);
  }

  await page.locator('[data-arbor-district="humanity"]').click();
  const status = await page.locator("#arbor-3d-status").innerText();
  if (!status.includes("HUMANITY")) {
    throw new Error(`${label}: district interaction did not update the accessible status.`);
  }

  await page.locator(".arbor-world").scrollIntoViewIfNeeded();
  await page.locator(".arbor-world").screenshot({ path: screenshotPath, animations: "disabled" });
  const mobileLauncherOverlap = await page.evaluate(() => {
    const launcher = document.querySelector(".arbor-launcher")?.getBoundingClientRect();
    const districts = [...document.querySelectorAll("[data-arbor-district]")].map(element => element.getBoundingClientRect());
    return Boolean(launcher && districts.some(district =>
      launcher.left < district.right && launcher.right > district.left &&
      launcher.top < district.bottom && launcher.bottom > district.top));
  });
  if (label.includes("iPhone") && mobileLauncherOverlap) {
    throw new Error(`${label}: floating guide overlaps the final district control.`);
  }
  if (pageErrors.length) {
    throw new Error(`${label}: browser page errors: ${pageErrors.join(" | ")}`);
  }
  console.log(`${label}: WebGL ready; canvas ${scene.canvasWidth}×${scene.canvasHeight}; six districts; controls clear; interaction passed.`);
}

await mkdir(ARTIFACTS, { recursive: true });
await new Promise((resolveListen, reject) => {
  server.once("error", reject);
  server.listen(4173, "127.0.0.1", resolveListen);
});

let desktopBrowser;
let mobileBrowser;
try {
  desktopBrowser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader"]
  });
  const desktop = await desktopBrowser.newPage({ viewport: { width: 1440, height: 1000 } });
  await verifyScene(desktop, "Desktop Chromium 1440×1000", resolve(ARTIFACTS, "arbor-desktop-chromium.png"));

  mobileBrowser = await webkit.launch({ headless: true });
  const mobile = await mobileBrowser.newContext({ ...devices["iPhone 13"] });
  const mobilePage = await mobile.newPage();
  await verifyScene(mobilePage, "iPhone 13 WebKit viewport", resolve(ARTIFACTS, "arbor-iphone-webkit.png"));
} finally {
  await desktopBrowser?.close();
  await mobileBrowser?.close();
  server.close();
}
