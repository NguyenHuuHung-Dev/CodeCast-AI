import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import { BILLING_PLANS } from "../src/features/billing/catalog.ts";
import { TEMPLATE_PREVIEW_CATALOG } from "../src/features/studio/template-previews.ts";

const translations = JSON.parse(fs.readFileSync("src/features/marketing/landing-translations.json", "utf8"));
const files = [
  "landing.tsx",
  "about.tsx",
  "credits.tsx",
  "landing-chrome.tsx",
  "public-layout.tsx",
  "pricing.tsx",
  "template-gallery.tsx",
];

test("landing translations match the 5 Settings languages (vi, en + zh, hi, es) with full coverage", () => {
  assert.deepEqual(Object.keys(translations).sort(), ["es", "hi", "zh"]);

  const phrases = new Set();
  for (const file of files) {
    const path = `src/features/marketing/${file}`;
    const source = ts.createSourceFile(path, fs.readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node) {
      if (ts.isCallExpression(node) && node.expression.getText(source) === "t" && node.arguments.length >= 2 && ts.isStringLiteral(node.arguments[1])) {
        phrases.add(node.arguments[1].text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }

  for (const plan of BILLING_PLANS) {
    phrases.add(plan.taglineEn);
  }

  for (const item of TEMPLATE_PREVIEW_CATALOG) {
    phrases.add(item.descriptionEn);
    phrases.add(item.audioLabelEn);
    if (item.name !== item.nameEn) phrases.add(item.nameEn);
    if (item.ratioLabelVi !== item.ratioLabelEn) phrases.add(item.ratioLabelEn);
  }

  for (const [locale, dictionary] of Object.entries(translations)) {
    for (const phrase of phrases) {
      assert.ok(dictionary[phrase]?.trim(), `${locale}: missing ${phrase}`);
    }
  }
});
