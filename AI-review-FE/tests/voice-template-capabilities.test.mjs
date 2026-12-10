import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { templateCapability } from "../src/features/p1-local/modular-config.ts";
import { videoVoices } from "../src/features/studio/model.ts";

const EIGHT_NON_CLASSIC_VOICE_TEMPLATES = [
  "modular-saas",
  "stomp-typo",
  "swiss-lab",
  "kinetic-promo",
  "modular-composer",
  "explainer-host",
  "brand-ribbon",
  "light-grunge",
];

test("all 8 non-classic templates (except music-mv) expose TTS voiceover + audio mode toggle", () => {
  for (const id of EIGHT_NON_CLASSIC_VOICE_TEMPLATES) {
    const cap = templateCapability(id);
    assert.equal(cap.usesTtsVoice, true, `${id} must set usesTtsVoice=true`);
    assert.equal(cap.audioModeToggle, true, `${id} must set audioModeToggle=true`);
  }

  const mvCap = templateCapability("music-mv");
  assert.equal(mvCap.usesTtsVoice, false, "music-mv stays vocal song mode without TTS voice");
  assert.notEqual(mvCap.audioModeToggle, true);
});

test("videoVoices defaults to ElevenLabs and keeps exactly 1 Edge voice", () => {
  assert.equal(videoVoices[0].id, "auto");
  const edgeVoices = videoVoices.filter(v => v.id.startsWith("vi-VN-"));
  assert.deepEqual(edgeVoices.map(v => v.id), ["vi-VN-HoaiMyNeural"]);
  assert.ok(videoVoices.some(v => v.id.startsWith("el:")));
});

test("studio and landing composer use dual-choice AudioConfigPopover and pass independent sfx_source", () => {
  const flowSrc = fs.readFileSync(path.resolve("src/features/p1-local/flow.tsx"), "utf8");
  const creatorSrc = fs.readFileSync(path.resolve("src/features/studio/creator.tsx"), "utf8");
  const popoverSrc = fs.readFileSync(path.resolve("src/features/studio/audio-config-popover.tsx"), "utf8");

  assert.match(flowSrc, /useState<KineticAudioMode>\("voiceover"\)/);
  assert.match(creatorSrc, /useState<"music-sfx" \| "voiceover">\("voiceover"\)/);
  assert.match(flowSrc, /<AudioConfigPopover\b/);
  assert.match(creatorSrc, /<AudioConfigPopover\b/);
  assert.match(popoverSrc, /popover="auto"/);
  assert.match(popoverSrc, /supportsMusicSfxToggle && \(/);
  assert.match(popoverSrc, /onSfxSourceChange\(opt\.id\)/);
  assert.match(flowSrc, /\.\.\.\(tpl === "modular-saas" \? \{\s*audio_mode: resolvedAudioMode/);
  assert.match(flowSrc, /\.\.\.\(tpl === "stomp-typo" \? \{\s*audio_mode: resolvedAudioMode/);
  assert.match(flowSrc, /\.\.\.\(tpl === "swiss-lab" \? \{\s*audio_mode: resolvedAudioMode/);
});
