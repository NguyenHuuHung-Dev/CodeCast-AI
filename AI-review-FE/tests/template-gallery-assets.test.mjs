import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { TEMPLATE_PREVIEW_CATALOG } from "../src/features/studio/template-previews.ts";

test("landing gallery templates have their own preview videos and posters", () => {
  for (const id of ["swiss-lab", "kinetic-promo", "modular-saas", "stomp-typo", "offset-shadow", "review-pro"]) {
    const item = TEMPLATE_PREVIEW_CATALOG.find(candidate => candidate.id === id);
    assert.ok(item, `missing preview catalog item ${id}`);
    for (const asset of [item.videoUrl, item.posterUrl]) {
      assert.ok(asset.startsWith("/media/template-previews/"), `${id}: unexpected preview path`);
      const path = `public${asset}`;
      assert.ok(existsSync(path) && statSync(path).size > 1000, `${id}: missing ${path}`);
    }
  }
});
