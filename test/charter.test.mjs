// The ha-* charter: no filled button (an outline on a see-through face, the accent outline for the scanner shown),
// tiles with a 10 px radius.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const S = load(["COMMON_STYLE", "PILL_STYLE", "BANNER_STYLE", "FULL_STYLE", "MINI_CHIPS_STYLE", "MINI_STYLE", "MINI_BANNER_STYLE", "ZOOM_STYLE"]);
const css = Object.values(S).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = (sel) =>
  [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].split(",").map((s) => s.trim()).includes(sel)).map((m) => m[2]);

test("charter: no filled button", () => {
  for (const sel of [".btn", ".more", ".pill"]) {
    const base = rules(sel).join(";");
    assert.match(base, /background: transparent/, sel);
    assert.match(base, /border: 1px solid color-mix\(in srgb, var\(--primary-text-color, #212121\) 18%, transparent\)/, sel);
    assert.match(base, /border-radius: 18px/, sel);
    assert.match(base, /font-size: 13px/, sel);
    assert.match(base, /font-weight: 500/, sel);
    // Only hover tints the face, lightly.
    for (const r of rules(`${sel}:hover`)) assert.match(r, /background: color-mix\(in srgb, var\(--bt-accent\) 8%, transparent\)/, sel);
  }
  const on = rules('.pill[aria-pressed="true"]').join(";");
  assert.doesNotMatch(on, /background(-color)?:/);
  assert.doesNotMatch(on, /box-shadow/);
  assert.match(on, /border-color: color-mix\(in srgb, var\(--bt-accent\) 60%, transparent\)/);
});

test("charter: tiles with a 10 px radius", () => {
  assert.match(rules(".tile").join(";"), /border-radius: 10px/);
});
