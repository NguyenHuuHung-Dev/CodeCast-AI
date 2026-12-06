import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const translations = JSON.parse(fs.readFileSync("src/features/marketing/landing-translations.json", "utf8"));
const files = ["landing.tsx", "about.tsx", "landing-chrome.tsx", "public-layout.tsx", "pricing.tsx", "template-gallery.tsx"];

test("every static landing phrase has a translation for each supported additional language", () => {
  const phrases = new Set();
  for (const file of files) {
    const path = `src/features/marketing/${file}`;
    const source = ts.createSourceFile(path, fs.readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node) {
      if (ts.isCallExpression(node) && node.expression.getText(source) === "t" && node.arguments.length >= 2 && ts.isStringLiteral(node.arguments[1])) phrases.add(node.arguments[1].text);
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  for (const [locale, dictionary] of Object.entries(translations)) {
    for (const phrase of phrases) assert.ok(dictionary[phrase]?.trim(), `${locale}: missing ${phrase}`);
  }
});
