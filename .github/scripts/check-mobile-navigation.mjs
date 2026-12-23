import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const publicPages = [
  "website/index.html",
  "website/prototype/aid-directions.html",
  "website/prototype/platform.html",
  "website/prototype/project-portfolio.html",
  "website/prototype/assets-and-intellectual-capital.html",
  "website/prototype/arbor-ai-city.html"
];

class Element {
  constructor() {
    this.attributes = new Map();
    this.listeners = new Map();
    this.hidden = false;
    this.focused = false;
    this.classes = new Set();
    this.classList = { add: (name) => this.classes.add(name) };
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(name, callback) {
    const list = this.listeners.get(name) ?? [];
    list.push(callback);
    this.listeners.set(name, list);
  }
  dispatch(name, event = {}) {
    for (const callback of this.listeners.get(name) ?? []) callback(event);
  }
  focus() { this.focused = true; }
}

function createEnvironment(source, isMobile) {
  const header = new Element();
  const toggle = new Element();
  const navigation = new Element();
  const documentListeners = new Map();
  const windowListeners = new Map();
  const mediaListeners = new Map();
  const media = {
    matches: isMobile,
    addEventListener(name, callback) {
      const list = mediaListeners.get(name) ?? [];
      list.push(callback);
      mediaListeners.set(name, list);
    },
    change(next) {
      media.matches = next;
      for (const callback of mediaListeners.get("change") ?? []) callback({ matches: next });
    }
  };
  const document = {
    querySelector(selector) {
      return ({
        ".header": header,
        ".menu-toggle": toggle,
        "#primary-navigation": navigation
      })[selector] ?? null;
    },
    addEventListener(name, callback) {
      const list = documentListeners.get(name) ?? [];
      list.push(callback);
      documentListeners.set(name, list);
    },
    dispatch(name, event = {}) {
      for (const callback of documentListeners.get(name) ?? []) callback(event);
    }
  };
  const window = {
    matchMedia: () => media,
    addEventListener(name, callback) {
      const list = windowListeners.get(name) ?? [];
      list.push(callback);
      windowListeners.set(name, list);
    },
    dispatch(name, event = {}) {
      for (const callback of windowListeners.get(name) ?? []) callback(event);
    }
  };
  vm.runInNewContext(source, { document, window });
  return { header, toggle, navigation, document, window, media };
}

for (const page of publicPages) {
  const html = fs.readFileSync(page, "utf8");
  const buttons = [...html.matchAll(/<button\b[^>]*class=["'][^"']*\bmenu-toggle\b[^"']*["'][^>]*>/gi)];
  const navs = [...html.matchAll(/<nav\b[^>]*id=["']primary-navigation["'][^>]*>/gi)];
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script(?:\s[^>]*)?>/gi)]
    .map((match) => match[1])
    .filter((source) => source.includes('querySelector(".menu-toggle")'));

  assert.equal(buttons.length, 1, page + ": expected one menu toggle");
  assert.equal(navs.length, 1, page + ": expected one primary navigation");
  assert.match(buttons[0][0], /aria-controls=["']primary-navigation["']/, page + ": aria-controls must target primary navigation");
  assert.equal(scripts.length, 1, page + ": expected one mobile-navigation controller");

  const mobile = createEnvironment(scripts[0], true);
  assert.equal(mobile.header.classes.has("menu-enhanced"), true, page + ": header enhancement class is applied");
  assert.equal(mobile.navigation.hidden, true, page + ": mobile navigation starts collapsed");
  assert.equal(mobile.toggle.getAttribute("aria-expanded"), "false", page + ": initial aria-expanded is false");

  mobile.toggle.dispatch("click");
  assert.equal(mobile.navigation.hidden, false, page + ": toggle opens mobile navigation");
  assert.equal(mobile.toggle.getAttribute("aria-expanded"), "true", page + ": opening updates aria-expanded");

  mobile.document.dispatch("keydown", { key: "Escape" });
  assert.equal(mobile.navigation.hidden, true, page + ": Escape closes mobile navigation");
  assert.equal(mobile.toggle.getAttribute("aria-expanded"), "false", page + ": Escape resets aria-expanded");
  assert.equal(mobile.toggle.focused, true, page + ": Escape restores focus to the menu button");

  mobile.toggle.dispatch("click");
  mobile.navigation.dispatch("click", {
    target: { closest: (selector) => selector === "a" ? {} : null }
  });
  assert.equal(mobile.navigation.hidden, true, page + ": selecting a link closes the menu");

  mobile.media.change(false);
  assert.equal(mobile.navigation.hidden, false, page + ": desktop navigation remains visible");
  assert.equal(mobile.toggle.getAttribute("aria-expanded"), "false", page + ": desktop resets expanded state");

  mobile.media.change(true);
  assert.equal(mobile.navigation.hidden, true, page + ": returning to mobile collapses navigation");

  const desktop = createEnvironment(scripts[0], false);
  assert.equal(desktop.navigation.hidden, false, page + ": desktop navigation starts visible");
  desktop.window.dispatch("resize");
  assert.equal(desktop.navigation.hidden, false, page + ": desktop resize keeps navigation visible");
}

// The platform map must use the collapsible-menu CSS contract. A class mismatch
// previously left all 13 navigation links visible on narrow screens despite the
// controller setting the native hidden attribute.
const platformHtml = fs.readFileSync("website/prototype/platform.html", "utf8");
const platformCss = fs.readFileSync("website/prototype/styles.css", "utf8");
assert.ok(platformHtml.includes('<body class="platform-page prototype-menu-enhanced">'),
  "platform map must enable the responsive prototype navigation styles");
assert.ok(platformHtml.includes('class="menu-toggle prototype-menu-toggle"'),
  "platform menu button must use the shared prototype toggle styling");
assert.ok(platformCss.includes(".prototype-menu-enhanced .primary-navigation[hidden]{display:none}"),
  "collapsed platform navigation must remain hidden on mobile");
assert.ok(platformCss.includes(".prototype-menu-enhanced .primary-navigation{"),
  "platform navigation must receive the responsive menu layout");
const navStart = platformHtml.indexOf('<nav id="primary-navigation"');
const navEnd = platformHtml.indexOf("</nav>", navStart);
const primaryNavigation = navStart >= 0 && navEnd > navStart ? platformHtml.slice(navStart, navEnd) : "";
assert.equal((primaryNavigation.match(/<a /g) ?? []).length, 5,
  "platform primary navigation must stay focused on five user-facing destinations");
assert.ok(platformHtml.includes('id="directory"'),
  "the full technical module directory must remain directly reachable from the compact navigation");
console.log("Platform map mobile navigation contract passed: collapsed state, shared toggle styling and responsive menu CSS.");

const workspaceCss = fs.readFileSync("website/prototype/workspace-visual-refinement.css", "utf8");
assert.match(workspaceCss, /@media\s*\(max-width:\s*720px\)[\s\S]*?body\.workspace \.app-nav button,[\s\S]*?flex-direction:\s*row\s*;/,
  "workspace mobile navigation must keep each icon and label on a horizontal row");
assert.match(workspaceCss, /body\.workspace \.app-nav \.app-nav-link[\s\S]*?flex-direction:\s*row\s*;/,
  "workspace mobile navigation links must use the same horizontal layout");

assert.match(workspaceCss, /body\.workspace \.leadership-signal-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;/,
  "director dashboard secondary signals must render as a single-column register, not a two-column tile menu");
assert.match(workspaceCss, /body\.workspace \.leadership-signal\s*\{[\s\S]*?align-items:\s*center[\s\S]*?padding:\s*11px 14px/,
  "director dashboard signals must use compact, horizontally aligned rows");
assert.match(workspaceCss, /body\.workspace \.leadership-signal:hover\s*\{[\s\S]*?transform:\s*none/,
  "executive signal rows must not lift like decorative tiles on hover");
assert.match(workspaceCss, /@media\s*\(max-width:\s*720px\)[\s\S]*?body\.workspace \.leadership-signal\s*\{[\s\S]*?display:\s*grid[\s\S]*?grid-template-columns:\s*34px minmax\(0,\s*1fr\)/,
  "director dashboard signal rows must reflow into a readable mobile layout");
const workspaceHtml = fs.readFileSync("website/prototype/workspace.html", "utf8");
assert.ok(workspaceHtml.includes('<details class="app-sidebar-menu">'),
  "workspace navigation must use a native disclosure on mobile");
assert.ok(workspaceHtml.includes('<summary>Разделы рабочего пространства'),
  "mobile navigation disclosure must have a clear accessible label");
assert.ok(workspaceHtml.includes("Панель директора</h2>"),
  "the executive dashboard must be explicitly identified as the director panel");
assert.match(workspaceCss, /body\.workspace \.app-sidebar-menu:not\(\[open\]\) > :not\(summary\)\s*\{\s*display:\s*block\s*;/,
  "desktop workspace navigation must remain expanded when the native disclosure is closed");
assert.match(workspaceCss, /@media\s*\(max-width:\s*720px\)[\s\S]*?body\.workspace \.app-sidebar-menu:not\(\[open\]\) > :not\(summary\)\s*\{\s*display:\s*none\s*;/,
  "mobile workspace navigation must collapse until the user opens it");
assert.match(workspaceCss, /body\.workspace \.leadership-signal-state\s*\{[\s\S]*?grid-column:\s*2[\s\S]*?justify-self:\s*start/,
  "mobile status labels must move below the signal description instead of squeezing it");

console.log("Mobile navigation checks passed on all 5 sitemap pages and workspace horizontal navigation: markup, aria-controls, open/close, Escape, focus restore, link close, and responsive transitions.");

// Homepage assistant status badge: verify cascade, WCAG AA contrast and mobile wrapping.
const homepageHtml = fs.readFileSync("website/index.html", "utf8");
const homepageBaseCss = fs.readFileSync("website/styles.css", "utf8");
const homepagePolishCss = fs.readFileSync("website/homepage-polish.css", "utf8");
const homepageFinishCss = fs.readFileSync("website/institutional-finish.css", "utf8");
const baseStylesheetLink = homepageHtml.indexOf('href="styles.css"');
const polishStylesheetLink = homepageHtml.indexOf('href="homepage-polish.css"');
const finishStylesheetLink = homepageHtml.indexOf('href="institutional-finish.css"');
assert.ok(baseStylesheetLink >= 0 && polishStylesheetLink > baseStylesheetLink
  && finishStylesheetLink > polishStylesheetLink,
  "homepage polish must load after the shared stylesheet and before the final institutional layer");
assert.match(homepageHtml, /class="robot-panel"[\s\S]*?class="robot-status"[\s\S]*?Концепция модулей/,
  "homepage must retain the assistant status badge and its visible label");
assert.match(homepageBaseCss, /\.robot-status\{[^}]*background:#fff[^}]*color:#59685d/s,
  "shared stylesheet baseline for the status badge must be present");
assert.match(homepageBaseCss, /\.robot-status\{border-color:[^}]*color:#e0e8dd\}/,
  "the later shared rule that requires a scoped homepage override must remain detectable");

const statusRule = homepagePolishCss.match(
  /body:has\(> \.header \.brand\[href="#top"\]\) #workspace \.robot-status\s*\{([^}]*)\}/s
);
assert.ok(statusRule, "homepage status badge must have a scoped contrast override");
const foreground = statusRule[1].match(/color\s*:\s*(#[0-9a-f]{6})/i)?.[1];
const background = statusRule[1].match(/background\s*:\s*(#[0-9a-f]{6})/i)?.[1];
assert.ok(foreground && background, "status badge foreground and background colors must be explicit");

function relativeLuminance(hex) {
  const channels = hex.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((value) => value <= 0.04045
    ? value / 12.92
    : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
const luminanceValues = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
const contrastRatio = (luminanceValues[0] + 0.05) / (luminanceValues[1] + 0.05);
assert.ok(contrastRatio >= 4.5,
  "assistant status badge text must meet WCAG AA 4.5:1 normal-text contrast");

assert.match(homepagePolishCss,
  /@media\(max-width:760px\)\s*\{[\s\S]*?body:has\(> \.header \.brand\[href="#top"\]\) #workspace \.robot-status\s*\{[^}]*white-space:\s*normal/s,
  "assistant status badge must wrap rather than overflow on narrow screens");
assert.ok(!homepageFinishCss.includes(".robot-status"),
  "the final institutional stylesheet must not override the homepage status badge fix");

console.log("Homepage assistant status badge checks passed: markup, cascade order, WCAG AA contrast, and narrow-screen wrapping.");


// Prototype cabinet navigation uses a separate controller and must be covered
// independently from the public-site primary-navigation implementation.
const prototypePages = [
  "website/prototype/applicant-cabinet.html",
  "website/prototype/partner-space.html",
  "website/prototype/asset-register.html",
  "website/prototype/robots.html",
  "website/prototype/analytics-dashboard.html",
  "website/prototype/case-management.html",
  "website/prototype/intellectual-resources.html",
  "website/prototype/valuation-intelligence.html"
];

class PrototypeElement {
  constructor() {
    this.attributes = new Map();
    this.listeners = new Map();
    this.hidden = false;
    this.focused = false;
    this.classes = new Set();
    this.classList = {
      add: (name) => this.classes.add(name),
      toggle: (name, force) => {
        const enabled = force === undefined ? !this.classes.has(name) : Boolean(force);
        if (enabled) this.classes.add(name);
        else this.classes.delete(name);
        return enabled;
      }
    };
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(name, callback) {
    const list = this.listeners.get(name) ?? [];
    list.push(callback);
    this.listeners.set(name, list);
  }
  dispatch(name, event = {}) {
    for (const callback of this.listeners.get(name) ?? []) callback(event);
  }
  focus() { this.focused = true; }
}

function createPrototypeEnvironment(source, isMobile) {
  const header = new PrototypeElement();
  const button = new PrototypeElement();
  const navigation = new PrototypeElement();
  const documentListeners = new Map();
  const mediaListeners = new Map();
  const media = {
    matches: isMobile,
    addEventListener(name, callback) {
      const list = mediaListeners.get(name) ?? [];
      list.push(callback);
      mediaListeners.set(name, list);
    },
    change(next) {
      media.matches = next;
      for (const callback of mediaListeners.get("change") ?? []) callback({ matches: next });
    }
  };
  const document = {
    querySelector(selector) {
      return ({ ".header": header, ".prototype-menu-toggle": button })[selector] ?? null;
    },
    getElementById(id) {
      return id === "prototype-navigation" ? navigation : null;
    },
    querySelectorAll() { return []; },
    addEventListener(name, callback) {
      const list = documentListeners.get(name) ?? [];
      list.push(callback);
      documentListeners.set(name, list);
    },
    dispatch(name, event = {}) {
      for (const callback of documentListeners.get(name) ?? []) callback(event);
    }
  };
  const window = { matchMedia: () => media };
  vm.runInNewContext(source, { document, window });
  return { header, button, navigation, document, media };
}

for (const page of prototypePages) {
  const html = fs.readFileSync(page, "utf8");
  const buttons = [...html.matchAll(/<button\b[^>]*class=["'][^"']*\bprototype-menu-toggle\b[^"']*["'][^>]*>/gi)];
  const navs = [...html.matchAll(/<nav\b[^>]*id=["']prototype-navigation["'][^>]*>/gi)];
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script(?:\s[^>]*)?>/gi)]
    .map((match) => match[1])
    .filter((source) => source.includes("prototype-menu-toggle"));

  assert.equal(buttons.length, 1, page + ": expected one prototype menu toggle");
  assert.equal(navs.length, 1, page + ": expected one prototype navigation");
  assert.match(buttons[0][0], /aria-controls=["']prototype-navigation["']/, page + ": aria-controls must target prototype navigation");
  assert.equal(scripts.length, 1, page + ": expected one prototype navigation controller");

  const mobile = createPrototypeEnvironment(scripts[0], true);
  assert.equal(mobile.header.classes.has("prototype-menu-enhanced"), true, page + ": enhancement class is applied");
  assert.equal(mobile.navigation.hidden, true, page + ": mobile navigation starts collapsed");
  assert.equal(mobile.button.getAttribute("aria-expanded"), "false", page + ": initial aria-expanded is false");

  mobile.button.dispatch("click");
  assert.equal(mobile.navigation.hidden, false, page + ": toggle opens mobile navigation");
  assert.equal(mobile.button.getAttribute("aria-expanded"), "true", page + ": opening updates aria-expanded");

  mobile.document.dispatch("keydown", { key: "Escape" });
  assert.equal(mobile.navigation.hidden, true, page + ": Escape closes mobile navigation");
  assert.equal(mobile.button.getAttribute("aria-expanded"), "false", page + ": Escape resets aria-expanded");
  assert.equal(mobile.button.focused, true, page + ": Escape restores focus to the menu button");

  mobile.button.dispatch("click");
  mobile.navigation.dispatch("click", {
    target: { closest: (selector) => selector === "a" ? {} : null }
  });
  assert.equal(mobile.navigation.hidden, true, page + ": selecting a link closes the menu");

  mobile.media.change(false);
  assert.equal(mobile.navigation.hidden, false, page + ": desktop navigation remains visible");
  assert.equal(mobile.button.getAttribute("aria-expanded"), "false", page + ": desktop resets expanded state");

  mobile.media.change(true);
  assert.equal(mobile.navigation.hidden, true, page + ": returning to mobile collapses navigation");

  const desktop = createPrototypeEnvironment(scripts[0], false);
  assert.equal(desktop.navigation.hidden, false, page + ": desktop navigation starts visible");
  assert.equal(desktop.button.getAttribute("aria-expanded"), "false", page + ": desktop starts with collapsed toggle state");
}

console.log("Prototype cabinet navigation checks passed on applicant and partner screens: markup, aria-controls, open/close, Escape, focus restore, link close, and responsive transitions.");
