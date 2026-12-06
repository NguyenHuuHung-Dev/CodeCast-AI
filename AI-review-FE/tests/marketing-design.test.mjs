import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../src/features/marketing/design-foundation.css", import.meta.url), "utf8");
const blocks = [...css.matchAll(/(?:\.dark )?\.public-app \{([^}]+)\}/g)];
const tokens = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})/gi)].map(m => [m[1], m[2]]));
const light = tokens(blocks[0][1]);
const dark = { ...light, ...tokens(blocks[1][1]) };

function luminance(hex) {
  const rgb = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = rgb.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return linear.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}

for (const [mode, values] of [["light", light], ["dark", dark]]) {
  test(`public ${mode}: body, muted text, buttons, hover and midnight text meet AA`, () => {
    for (const [fg, bg] of [
      ["--s-fg", "--s-bg"], ["--s-muted", "--s-bg"], ["--s-muted", "--s-panel"],
      ["--s-accent", "--s-bg"], ["--rl-on-accent", "--s-accent"],
      ["--rl-on-accent", "--rl-accent-hover"], ["--rl-gold-text", "--s-bg"],
      ["--rl-night-fg", "--rl-night"], ["--rl-night-muted", "--rl-night"],
      ["--rl-night-accent", "--rl-night"],
    ]) {
      const [lo, hi] = [luminance(values[fg]), luminance(values[bg])].sort((a, b) => a - b);
      const ratio = (hi + 0.05) / (lo + 0.05);
      assert.ok(ratio >= 4.5, `${fg} on ${bg}: ${ratio.toFixed(3)} < 4.5`);
    }
  });
}
