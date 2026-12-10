"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, AudioLines, Camera, Check, Download, Globe, Layers, Lock, Pause, Play, RotateCcw, Search, SlidersHorizontal, Sparkles, Square, Trash2, Video, Zap } from "lucide-react";
import "./local-p1.css";
import { Wave3DCanvas } from "./wave-3d";
import { getP1AccessToken, p1AuthHeaders, p1MediaUrl, recoverOrClearStaleP1Session } from "./auth";
import { getSupabase } from "@/lib/supabase/client";
import { ensureMerchant } from "@/lib/api/pipeline-data";
import { useAuth } from "@/features/auth/provider";
import { P1_OPEN_EVENT, P1_PENDING_OPEN_KEY, P1_SESSIONS_EVENT, P1_SESSION_HISTORY_KEY, P1_SESSION_KEY, P1_TITLE_EVENT, ensureP1StorageOwner, readP1Sessions, type P1Session } from "./sessions";
import { bgmPresets, captionStylePresets, estimateP1VideoTokens, normalizeSource, p1AspectRatios, sceneLayoutOptions, sfxPresets, transitionPresets, videoTemplates, videoVoices } from "@/features/studio/model";
import { usePreferences } from "@/features/studio/preferences";
import {
  getScriptLanguageOptions,
  getUiLanguageLabel,
  normalizeUiLanguage,
  resolveEffectiveScriptLanguage,
  scriptLanguagePromptDirective,
  type UiLanguage,
} from "@/features/studio/i18n";
import { useStudio } from "@/features/studio/provider";
import { TemplatePickerTray, TemplatePickerTrigger, TemplateSummaryCard } from "@/features/studio/template-picker-modal";
import { AudioConfigPopover } from "@/features/studio/audio-config-popover";
import {
  DEFAULT_FREE_TEMPLATE,
  checkExportEntitlement,
  type EntitlementViolation,
} from "@/features/billing/entitlements";
import { UpgradeGateModal } from "@/features/billing/upgrade-gate-modal";
import {
  MODULAR_FORMAT_LENGTHS,
  MODULAR_INTRO_STYLES,
  MODULAR_OUTRO_STYLES,
  MODULAR_PALETTE_PRESETS,
  MODULAR_SCENE_LABELS,
  MODULAR_STORY_ANGLES,
  MODULAR_TEMPOS,
  MODULAR_TEXTURES,
  defaultIncludeProductDemo,
  readModularSceneSummary,
  resolveTemplateDuration,
  resolveTemplateFormatLength,
  templateCapability,
  updateModularScenePrimaryText,
  updateModularSceneSecondaryText,
  type ModularFormatLength,
  type ModularGridTexture,
  type ModularIntroStyle,
  type ModularOutroStyle,
  type ModularPalettePresetId,
  type ModularSceneItem,
  type ModularStoryAngle,
  type ModularTempo,
} from "./modular-config";
import {
  KINETIC_FORMAT_LENGTHS,
  KINETIC_SCENE_LABELS,
  KINETIC_STORY_ANGLES,
  KINETIC_THEME_PRESETS,
  KINETIC_WHITE_BEAT_TYPES,
  readKineticBeatSummary,
  updateKineticBeatPrimary,
  type KineticAudioMode,
  type KineticFormatLength,
  type KineticSceneItem,
  type KineticStoryAngle,
  type KineticThemePresetId,
} from "./kinetic-config";
import {
  STOMP_FORMAT_LENGTHS,
  STOMP_LANGUAGES,
  STOMP_PALETTE_PRESETS,
  STOMP_SCENE_LABELS,
  STOMP_STORY_ANGLES,
  STOMP_TEMPOS,
  STOMP_VISUAL_STYLE_LABELS,
  readStompBeatSummary,
  updateStompBeatPrimary,
  type StompFormatLength,
  type StompLanguage,
  type StompPalettePresetId,
  type StompSceneItem,
  type StompStoryAngle,
  type StompTempo,
  type StompVariationMeta,
} from "./stomp-config";
import {
  SWISS_FORMAT_LENGTHS,
  SWISS_LANGUAGES,
  SWISS_PALETTE_PRESETS,
  SWISS_SCENE_LABELS,
  SWISS_STORY_ANGLES,
  SWISS_TEMPOS,
  readSwissSceneSummary,
  updateSwissScenePrimary,
  type SwissFormatLength,
  type SwissLanguage,
  type SwissPalettePresetId,
  type SwissSceneItem,
  type SwissStoryAngle,
  type SwissTempo,
} from "./swiss-config";

type Json = Record<string, unknown>;
type Stage = "intake" | "crawl" | "pkb" | "script" | "production" | "done";
type SceneDraft = {
  id: string;
  headline: string;
  badge: string;
  highlights: string[];
  subtitle: string;
  assetId: string;
  motion: string;
  layout?: string;
  statValue?: string;
};
type DesignPalette = {
  id: string;
  name: string;
  reason: string;
  bg_color: string;
  accent_color: string;
  card_color: string;
  text_color: string;
};
type SfxSourceMode = "elevenlabs-fresh" | "default";

type VideoPreferences = {
  template: string;
  ratio: string;
  resolution: string;
  transition: string;
  captionStyle?: string;
  voice?: string;
  sfxPreset?: string;
  bgmPreset?: string;
  bgColor?: string;
  accentColor?: string;
  cardColor?: string;
};
type Session = P1Session;

const STORAGE_KEY = P1_SESSION_KEY;
const SESSION_HISTORY_KEY = P1_SESSION_HISTORY_KEY;
const VIDEO_PREFS_KEY = "reviewlab.p1-local.video-preferences.v1";
const INTAKE_KEY = "reviewlab.p1-local.intake.v1";
const TEMPLATE_DEFAULT_COLORS: Record<string, { bg: string; accent: string; card: string }> = {
  "offset-shadow": { bg: "#FAF3EC", accent: "#E44332", card: "#FFFFFF" },
  "offset-shadow-lite": { bg: "#0F766E", accent: "#FACC15", card: "#FFFFFF" },
  "social-media": { bg: "#FFFFFF", accent: "#E1306C", card: "#FFFFFF" },
  "kinetic-promo": { bg: "#DC0A14", accent: "#6B0206", card: "#FFFFFF" },
  "modular-saas": { bg: "#F3F4F4", accent: "#16A85C", card: "#FFFFFF" },
  "stomp-typo": { bg: "#1D0E4B", accent: "#3AE873", card: "#FFFFFF" },
  "swiss-lab": { bg: "#111111", accent: "#E53E22", card: "#EAE8E1" },
  "modular-composer": { bg: "#F4F6FA", accent: "#16A85C", card: "#FFFFFF" },
  "music-mv": { bg: "#141722", accent: "#E85848", card: "#FFFFFF" },
  "explainer-host": { bg: "#F9F7F2", accent: "#E85D2A", card: "#FFFFFF" },
  "brand-ribbon": { bg: "#F5F4F2", accent: "#FF3008", card: "#4B0436" },
  "light-grunge": { bg: "#F6F5F1", accent: "#E03A2E", card: "#141414" },
  "dem-nguoc": { bg: "#1F3A93", accent: "#FFD60A", card: "#FFFFFF" },
  "ban-tin": { bg: "#0A1530", accent: "#FF4B55", card: "#0A1530" },
  "neon": { bg: "#07040F", accent: "#FF2BD6", card: "#100628" },
  "pixel": { bg: "#14142B", accent: "#FFCC00", card: "#1D1D3F" },
  "chia-doi": { bg: "#0E1116", accent: "#B8F13A", card: "#1B212C" },
  "short-countdown": { bg: "#FACC15", accent: "#111827", card: "#FFFFFF" },
  "reels-aurora": { bg: "#160D35", accent: "#FF9A3D", card: "#30205F" },
  "reels-editorial": { bg: "#EFE9DF", accent: "#E6372F", card: "#FFFFFF" },
  "reels-neon": { bg: "#070912", accent: "#22D3EE", card: "#171B2D" },
  "reels-comparison": { bg: "#071918", accent: "#34E0C0", card: "#123432" },
  "review-pro": { bg: "#07110D", accent: "#8EE8BC", card: "#15231D" },
  animation: { bg: "#180D2B", accent: "#E879F9", card: "#2C1B46" },
  cinematic: { bg: "#111827", accent: "#8EE8BC", card: "#1F2937" },
  vintage: { bg: "#3F2D20", accent: "#E8D5B7", card: "#2C1E14" },
};
const TEMPLATE_DEFAULT_EFFECTS: Record<string, { transition: string; captionStyle: string; bgmPreset: string; sfxPreset?: string }> = {
  "offset-shadow": { transition: "slide", captionStyle: "highlight-box", bgmPreset: "lofi-tech" },
  "offset-shadow-lite": { transition: "wipeup", captionStyle: "highlight-box", bgmPreset: "lofi-tech" },
  "social-media": { transition: "smoothup", captionStyle: "karaoke-pop", bgmPreset: "upbeat-social" },
  "review-pro": { transition: "zoomin", captionStyle: "clean-minimal", bgmPreset: "corporate-clean" },
  "kinetic-promo": { transition: "fadewhite", captionStyle: "karaoke-pop", bgmPreset: "kinetic-funk", sfxPreset: "dramatic" },
  "modular-saas": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "minimal-tech", sfxPreset: "ui-minimal" },
  "stomp-typo": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "stomp-percussion", sfxPreset: "dramatic" },
  "swiss-lab": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "minimal-tech", sfxPreset: "dramatic" },
  "modular-composer": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "upbeat-social", sfxPreset: "ui-minimal" },
  "music-mv": { transition: "none", captionStyle: "karaoke-pop", bgmPreset: "stomp-percussion", sfxPreset: "dramatic" },
  "explainer-host": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "upbeat-social", sfxPreset: "ui-minimal" },
  "brand-ribbon": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "kinetic-funk", sfxPreset: "dramatic" },
  "light-grunge": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "kinetic-funk", sfxPreset: "dramatic" },
  "dem-nguoc": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "kinetic-funk", sfxPreset: "ui-minimal" },
  "ban-tin": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "corporate-clean", sfxPreset: "none" },
  "neon": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "minimal-tech", sfxPreset: "ui-minimal" },
  "pixel": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "upbeat-social", sfxPreset: "ui-minimal" },
  "chia-doi": { transition: "none", captionStyle: "clean-minimal", bgmPreset: "lofi-tech", sfxPreset: "none" },
};
const DEFAULT_VIDEO_PREFS: VideoPreferences = {
  template: "offset-shadow",
  ratio: "9:16",
  resolution: "1080p",
  transition: "slide",
  captionStyle: "highlight-box",
  voice: "auto",
  sfxPreset: "subtle",
  bgmPreset: "lofi-tech",
  bgColor: "#FAF3EC",
  accentColor: "#E44332",
  cardColor: "#FFFFFF",
};
// Thư viện template preset (HTML/CSS + scene_renderer): dùng kịch bản M2 chung, giọng đọc TTS, màu cố định theo preset.
const PRESET_LIBRARY_TEMPLATES = new Set<string>(["dem-nguoc", "ban-tin", "neon", "pixel", "chia-doi"]);
const TEMPLATE_CATALOG = [
  { id: "offset-shadow", name: "Offset Shadow", use: "Thẻ viền đậm, bóng cứng lệch góc, tự phối màu theo web", badge: "OFFSET" },
  { id: "offset-shadow-lite", name: "Offset Shadow Lite", use: "Số lớn rỗng viền, 1 thẻ trắng tâm điểm bóng cứng hút mắt", badge: "LITE" },
  { id: "social-media", name: "Social Media", use: "Instagram Story Poster nền ô vuông, khung Post nổi ♥ & editorial", badge: "SOCIAL" },
  { id: "review-pro", name: "Review Pro", use: "Khung trình duyệt macOS tối giản, tập trung vào ảnh & clip thao tác", badge: "DEMO" },
  { id: "kinetic-promo", name: "Kinetic Promo", use: "Motion graphics cường điệu, nền mesh động, chạy chữ kinetic, dải sóng KPI & kịch bản riêng", badge: "MOTION" },
  { id: "modular-saas", name: "Modular SaaS", use: "Bauhaus / Composer: Bento Grid, Prompt AI, biểu đồ, giọng đọc hoặc nhạc + SFX", badge: "SAAS" },
  { id: "stomp-typo", name: "Stomp Typo", use: "Cắt siêu nhanh theo nhịp trống/vỗ tay ElevenLabs: chữ đơn IN HOA, chém chéo /, 6 hàng viền rỗng & 3 khối màu phẳng", badge: "STOMP" },
  { id: "swiss-lab", name: "Swiss Motion Lab", use: "Showreel kỹ thuật kiểu Thụy Sĩ 9:16: khung ngắm timecode, hạt 3D, băng chuyền thẻ 3D ảnh web, Bento KPI & nhịp 120 BPM", badge: "SWISS" },
  { id: "modular-composer", name: "Modular Composer", use: "Kho 14 scene xoay vòng chống trùng lặp (Text Punch, UI Showcase, Bento, Typing, Bar Chart, Overlay Clip WebM) + màu thương hiệu động & khóa nhịp TTS", badge: "MODULAR" },
  { id: "music-mv", name: "Music MV · Rap Review", use: "Bài hát rap/pop tự sáng tác bằng ElevenLabs Music (hoặc upload .mp3/.wav) + nhân vật 2D nhún nhịp, Karaoke từng từ & flashcard ảnh sản phẩm thật", badge: "MUSIC MV" },
  { id: "explainer-host", name: "Explainer Host 2D", use: "Nhân vật Host 2D biến hóa độc nhất mỗi video (nam/nữ, tóc, kính, phụ kiện) + nền giấy hạt, chữ nhấn nghiêng & chuỗi thẻ UI nổi (9:16 & 16:9)", badge: "HOST 2D" },
  { id: "brand-ribbon", name: "Brand Ribbon Anthem", use: "Phim thương hiệu ruy-băng đa sắc: tự đổi 6 bảng màu, họa tiết nền, khung thẻ, hướng quét & xoay 12 phân cảnh kinetic mỗi video (16:9 & 9:16)", badge: "RIBBON" },
  { id: "light-grunge", name: "Light Grunge Editorial", use: "Giấy grunge stop-motion, chữ Serif báo chí, nét cọ sơn, khung [ ] quét cọ & ảnh cắt mảnh — hỗ trợ 1 giọng đọc TTS hoặc nhạc nhịp nhanh (9:16 & 16:9)", badge: "GRUNGE" },
  { id: "dem-nguoc", name: "Đếm ngược", use: "Top N kiểu đếm ngược: nền màu phẳng đổi mỗi cảnh, thẻ viền đen bóng cứng, chữ Anton, quét chéo & tiếng pop (9:16 & 16:9)", badge: "COUNTDOWN" },
  { id: "ban-tin", name: "Bản tin", use: "Kiểu thời sự: nền navy, khối đỏ chéo, nhãn TIN NHANH, thẻ vuông gạch đỏ, từ khoá tô vàng (9:16 & 16:9)", badge: "NEWS" },
  { id: "neon", name: "Neon Synthwave", use: "Synthwave: sàn lưới hồng–lục lam, mặt trời vạch ngang, viền neon phát sáng, chuyển cảnh nhiễu hình & tiếng pop (9:16 & 16:9)", badge: "NEON" },
  { id: "pixel", name: "Pixel 8-bit", use: "Kiểu game cũ: font VT323, vạch quét CRT, khung hộp thoại góc khía, mở cảnh từ giữa & tiếng pop (9:16 & 16:9)", badge: "PIXEL" },
  { id: "chia-doi", name: "Chia đôi màn hình", use: "Split screen: nửa trên là clip/ảnh thao tác thật, nửa dưới là tiêu đề, bước đang nói và thanh giọng đọc (9:16 & 16:9)", badge: "SPLIT" },
] as const;

const LIGHT_GRUNGE_PALETTE_OPTIONS = [
  { id: "auto", label: "Tự động xoay vòng (6 bảng màu + giấy grunge + nét cọ + bố cục)" },
  { id: "vermilion-paper", label: "Vermilion Paper · Giấy sáng & Đỏ chu sa" },
  { id: "cream-cobalt", label: "Cream Cobalt · Giấy kem & Xanh cobalt" },
  { id: "newsprint-emerald", label: "Newsprint Emerald · Giấy báo & Xanh ngọc" },
  { id: "sand-terracotta", label: "Sand Terracotta · Giấy cát & Cam đất" },
  { id: "blush-plum", label: "Blush Plum · Giấy phấn & Hồng mận" },
  { id: "ink-noir", label: "Ink Noir · Đen mực & Đỏ rực" },
] as const;
const LIGHT_GRUNGE_LEN_OPTIONS = [
  { id: "short", label: "~14–22s · 6 cảnh gọn" },
  { id: "standard", label: "~22–36s · 8 cảnh chuẩn" },
  { id: "full", label: "~28–45s · 10 cảnh đầy đủ" },
] as const;

const BRAND_RIBBON_PALETTE_OPTIONS = [
  { id: "auto", label: "Tự động đổi mỗi video (6 bảng màu + nền + khung)" },
  { id: "doordash-plum", label: "Deep Plum · Tím rượu & Đỏ cam" },
  { id: "studio-indigo", label: "Studio Indigo · Chàm sâu & Cyan" },
  { id: "editorial-emerald", label: "Editorial Emerald · Xanh ngọc sâu" },
  { id: "warm-burgundy", label: "Warm Burgundy · Đỏ đô ấm" },
  { id: "cobalt-pop", label: "Cobalt Pop · Xanh dương rực & Vàng" },
  { id: "terracotta-noir", label: "Terracotta Noir · Đen tuyền & Cam đất" },
] as const;
const BRAND_RIBBON_LEN_OPTIONS = [
  { id: "short", label: "~22s · 5 cảnh gọn" },
  { id: "standard", label: "~36s · 8 cảnh chuẩn" },
  { id: "full", label: "~45s · 8 cảnh nhịp chậm" },
] as const;

const EXPLAINER_HOST_GENDER_OPTIONS = [
  { id: "auto", label: "Tự động đổi mỗi video (Nam / Nữ / Trung tính)" },
  { id: "female", label: "Host Nữ (xoay kiểu tóc, kính & phụ kiện)" },
  { id: "male", label: "Host Nam (xoay kiểu tóc, kính & phụ kiện)" },
  { id: "neutral", label: "Host Trung tính (xoay ngoại hình & phụ kiện)" },
] as const;
const EXPLAINER_HOST_LEN_OPTIONS = [
  { id: "short", label: "~26s · 6 cảnh gọn" },
  { id: "standard", label: "~36s · 8 cảnh chuẩn" },
  { id: "full", label: "~45s · 9 cảnh đầy đủ" },
] as const;

const MUSIC_MV_GENRE_OPTIONS = [
  { id: "street-pop-rap", label: "Street Pop Rap (120 BPM)" },
  { id: "lofi-chill-rap", label: "Lo-fi Chill Rap (96 BPM)" },
  { id: "edm-hype", label: "EDM Electro-Pop (126 BPM)" },
  { id: "acoustic-jingle", label: "Acoustic Pop Jingle (114 BPM)" },
  { id: "kpop-bounce", label: "K-Pop Synth Bounce (124 BPM)" },
] as const;
const MUSIC_MV_LANG_OPTIONS = [
  { id: "bilingual", label: "Song ngữ Anh–Việt" },
  { id: "en", label: "English" },
  { id: "vi", label: "Tiếng Việt" },
  { id: "zh", label: "中文" },
  { id: "hi", label: "हिन्दी" },
  { id: "es", label: "Español" },
] as const;
const MUSIC_MV_LEN_OPTIONS = [
  { id: "short", label: "Nhanh 30s (~480 credits)" },
  { id: "full", label: "Đầy đủ 60s (~900 credits)" },
] as const;

type MusicMvSectionDraft = {
  id: string;
  section_name: string;
  duration_ms: number;
  bg_scene: string;
  character_mode: string;
  lines: string[];
  flashcard: { title: string; subtitle: string; highlight: string; show_product_image?: boolean };
  speech_bubbles: Array<{ speaker: string; text: string }>;
};
type MusicMvScriptDraft = {
  song_title: string;
  summary: string;
  music_genre: string;
  custom_music_prompt: string;
  bpm: number;
  format_length: string;
  language: string;
  detected_brand_color?: string;
  sections: MusicMvSectionDraft[];
  recap_items: Array<{ label: string; detail: string }>;
};

type ExplainerHostSceneDraft = {
  scene_id: string;
  scene_type: string;
  headline: string;
  accent_word: string;
  narration: string;
  pose: string;
  duration_s: number;
  data: Json;
};
type ExplainerHostScriptDraft = {
  template: string;
  product_name: string;
  domain: string;
  language: string;
  format_length: string;
  aspect_ratio: string;
  detected_brand_color?: string;
  character?: Json;
  character_label?: string;
  summary: string;
  scenes: ExplainerHostSceneDraft[];
};

type BrandRibbonSceneDraft = {
  scene_id: string;
  scene_type: string;
  narration: string;
  duration_s: number;
  data: Json;
};
type BrandRibbonScriptDraft = {
  template: string;
  product_name: string;
  domain: string;
  language: string;
  format_length: string;
  aspect_ratio: string;
  detected_brand_color?: string;
  palette?: Json;
  summary: string;
  scenes: BrandRibbonSceneDraft[];
};

type LightGrungeSceneDraft = {
  scene_id: string;
  scene_type: string;
  narration: string;
  duration_s: number;
  data: Json;
};
type LightGrungeScriptDraft = {
  template: string;
  product_name: string;
  domain: string;
  language: string;
  format_length: string;
  aspect_ratio: string;
  audio_mode?: string;
  detected_brand_color?: string;
  palette?: Json;
  visual_style?: Json;
  summary: string;
  scenes: LightGrungeSceneDraft[];
};

function summarizeGrungeSceneVisual(data: Json): string {
  if (!data || typeof data !== "object") return "";
  const parts: string[] = [];
  for (const key of [
    "title_main",
    "title_accent",
    "marquee_text",
    "keyword",
    "lead_text",
    "accent_text",
    "stack_word",
    "wall_word",
    "top_word",
    "bottom_word",
    "headline",
    "closing_line",
    "brand_name",
  ]) {
    const val = data[key];
    if (typeof val === "string" && val.trim()) parts.push(val.trim());
  }
  if (!parts.length && Array.isArray(data.words)) {
    const words = data.words.map(item => String(item ?? "").trim()).filter(Boolean);
    if (words.length) parts.push(words.join(" "));
  }
  return parts.join(" · ");
}

function buildSampleModularScriptJson(brandName: string, websiteUrl: string): string {
  const brand = (brandName || "Reviewlab").trim();
  let host = "reviewlab.app";
  try { if (websiteUrl) host = new URL(websiteUrl).hostname.replace(/^www\./, ""); } catch {}
  return JSON.stringify({
    scenes: [
      { id: "m01", type: "minimal_story", duration_s: 5.0, data: { lines: ["Là người xây sản phẩm, bạn luôn có ý tưởng.", "Nhưng để biến ý tưởng thành tăng trưởng...", "Bạn cần một hệ thống."] } },
      { id: "m02", type: "brand_intro", duration_s: 4.0, data: { kicker: "Giới thiệu", brand } },
      { id: "m03", type: "hero_modal", duration_s: 3.0, data: { title: "Nền tảng tự động hóa bằng AI" } },
      { id: "m04", type: "bento_showcase", duration_s: 4.5, data: { top_left: "Đưa quy trình", center: "sản xuất nội dung", bottom_right: "trong tầm tay." } },
      { id: "m05", type: "ai_prompt_modal", duration_s: 4.5, data: { label: `Tùy biến bằng AI · ${brand}`, phrase1: "Dùng ngôn ngữ tự nhiên để", phrase2: "biến ý tưởng thành video AI." } },
      { id: "m06", type: "venn_chart_split", duration_s: 4.5, data: { line1: "Kiểm chứng hiệu quả", line2: "bằng dữ liệu thực tế." } },
      { id: "m07", type: "ai_tree_builder", duration_s: 5.5, data: { header: "Trợ lý AI giúp tinh chỉnh dễ dàng (và đầy hứng thú).", prompt: `Tạo quy trình tăng trưởng tự động cho ${brand}.`, tag1: "PHÂN TÍCH TỰ ĐỘNG", tag2: "TỐI ƯU 90 NGÀY", nodes: [{ code: "AI 01", title: "Phân tích dữ liệu sản phẩm" }, { code: "AI 02", title: "Dựng bố cục & hiệu ứng theo nhịp" }, { code: "AI 03", title: "Xuất bản đồng bộ đa nền tảng" }] } },
      { id: "m08", type: "one_click_ripple", duration_s: 3.5, data: { pre: "Kích hoạt chiến dịch chỉ với một", button: "click" } },
      { id: "m09", type: "bauhaus_trio", duration_s: 4.5, data: { words: ["Chia sẻ,", "tùy biến,", "và bứt phá."] } },
      { id: "m10", type: "persona_roller", duration_s: 4.0, data: { prefix: "Dù bạn là:", personas: ["Founder", "Marketer", "Designer", "Agency", "Creator"] } },
      { id: "m11", type: "skyline_outro", duration_s: 5.0, data: { skyline1: "Sức mạnh sản xuất chuẩn Studio", skyline2: "nay nằm trong tay bạn.", brand, domain: host, tagline1: "Chiến lược bài bản.", tagline2: "Đơn giản hóa bằng AI." } },
    ],
  }, null, 2);
}

function buildSampleKineticScriptJson(brandName: string, websiteUrl: string): string {
  const brand = (brandName || "NOVA STUDIO").trim();
  let host = "nova-studio.app";
  try { if (websiteUrl) host = new URL(websiteUrl).hostname.replace(/^www\./, ""); } catch {}
  const parts = brand.split(/\s+/).filter(Boolean);
  const word1 = (parts[0] || "NOVA").toUpperCase().slice(0, 10);
  const word2 = (parts[1] || "STUDIO").toUpperCase().slice(0, 10);
  return JSON.stringify({
    theme: { primary: "#DC0A14", primary_dark: "#6B0206", dark: "#070102", light: "#FFFFFF" },
    scenes: [
      { id: "k01", type: "cursor_pill_headline", narration: "Mỗi thương hiệu lớn đều bắt đầu", min_duration_s: 2.4, data: { prefix: "Mỗi thương hiệu", highlight: "Bắt Đầu" } },
      { id: "k02", type: "blank_flash", narration: "từ một trang giấy trắng.", min_duration_s: 1.6, data: { line1: "Trang Giấy", line2: "Trắng" } },
      { id: "k03", type: "trash_painpoints", narration: "Thông điệp mờ nhạt. Hình ảnh rời rạc. Tương tác tụt dốc.", min_duration_s: 4.2, data: { items: ["Thông điệp mờ nhạt", "Hình ảnh thiếu đồng nhất", "Tương tác tụt dốc"] } },
      { id: "k04", type: "cursor_select_zoom", narration: "Rồi bản sắc thật sự xuất hiện.", min_duration_s: 2.3, data: { before: "Khi", selected: "Bản Sắc", after: "lên tiếng" } },
      { id: "k05", type: "eye_pillars", narration: "Nhận diện rõ nét. Chuyển động cuốn hút. Câu chuyện chạm cảm xúc. Và dấu ấn khó quên.", min_duration_s: 5.4, data: { pillars: [{ label: "Nhận diện", icon: "fingerprint", pos: "tr" }, { label: "Chuyển động", icon: "move", pos: "tl" }, { label: "Câu chuyện", icon: "book", pos: "bl" }, { label: "Dấu ấn", icon: "award", pos: "br" }] } },
      { id: "k06", type: "kinetic_beats", narration: `Đó là lúc ${brand} thực sự bừng sáng.`, min_duration_s: 2.8, data: { beats: [{ text: "Đó là lúc", style: "sub" }, { text: brand.toUpperCase(), style: "mega" }, { text: "Bừng sáng", style: "sub" }] } },
      { id: "k07", type: "wave_metrics", narration: "Hơn hai nghìn năm trăm khách hàng mới, tỷ lệ nhấp tăng ba phẩy ba lần và bốn trăm phần trăm tương tác.", min_duration_s: 5.8, data: { metrics: [{ value: "+2500", label: "Followers mới", icon: "users" }, { value: "3.3x", label: "CTR tăng vọt", icon: "percent" }, { value: "+400%", label: "Tương tác thật", icon: "sync" }] } },
      { id: "k08", type: "kinetic_pan_trio", narration: "Thêm tiếp cận. Thêm giữ chân. Thêm tin tưởng.", min_duration_s: 3.0, data: { prefix: "Thêm", words: ["Tiếp Cận", "Giữ Chân", "Tin Tưởng"] } },
      { id: "k09", type: "cta_move", narration: "Muốn bứt phá năm 2026, hãy để thương hiệu chuyển động.", min_duration_s: 4.0, data: { line1_pre: "Muốn", line1_bold: "Bứt Phá", line2: "trong năm 2026", prompt_pre: "Hãy để thương hiệu", prompt_bold: "Của Bạn", giant_top: "MO", giant_bottom: "VE" } },
      { id: "k10", type: "outro_cursor", narration: brand, min_duration_s: 2.4, data: { word1, word2, tagline: host } },
    ],
  }, null, 2);
}

function hexLuminance(hex: string): number {
  const clean = hex.replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0;
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastOn(hex: string): string {
  return hexLuminance(hex) > 0.42 ? "#111827" : "#FFFFFF";
}

function mixHex(hexA: string, hexB: string, weight: number): string {
  const parse = (h: string): [number, number, number] => {
    const c = h.replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(c)) return [17, 24, 39];
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const toH = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${toH(r1 * (1 - weight) + r2 * weight)}${toH(g1 * (1 - weight) + g2 * weight)}${toH(b1 * (1 - weight) + b2 * weight)}`.toUpperCase();
}

const VALID_PV_LAYOUTS = new Set(["hero-hook", "browser-focus", "split-checklist", "stat-callout", "compare-pricing", "cta-closer"]);
const PV_STAT_RE = /(\$\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:M|K|B)\+|\d+(?:[.,]\d+)?\s*(?:triệu|nghìn|tỷ)\+?|\d+(?:[.,]\d+)?\s*%|\d+\+|24\/7)/i;
const PV_COMPARE_RE = /\b(vs|versus|so sánh|trước|sau|miễn phí|gói pro|bảng giá|chi phí|pricing|free)\b/i;
const LAYOUT_SHORT_LABELS: Record<string, string> = {
  "hero-hook": "Hero",
  "browser-focus": "Demo lớn",
  "split-checklist": "Checklist",
  "stat-callout": "Số liệu",
  "compare-pricing": "2 cột",
  "cta-closer": "CTA",
};

const PREVIEW_UI_LABELS: Record<
  UiLanguage,
  {
    try: string;
    explore: string;
    exploreNow: string;
    metric: string;
    starter: string;
    pro: string;
    highlight: string;
    starterDesc: string;
    proDesc: string;
    productFallback: string;
  }
> = {
  vi: {
    try: "TRẢI NGHIỆM",
    explore: "Khám phá",
    exploreNow: "Khám phá ngay",
    metric: "SỐ LIỆU THẬT",
    starter: "GÓI BẮT ĐẦU",
    pro: "NÂNG CẤP PRO",
    highlight: "ĐIỂM NỔI BẬT",
    starterDesc: "Dùng thử miễn phí ngay",
    proDesc: "Mở khóa toàn bộ tính năng",
    productFallback: "Sản phẩm của bạn",
  },
  en: {
    try: "TRY NOW",
    explore: "Explore",
    exploreNow: "Explore now",
    metric: "KEY METRIC",
    starter: "STARTER",
    pro: "PRO PLAN",
    highlight: "HIGHLIGHT",
    starterDesc: "Start free in seconds",
    proDesc: "Unlock the full workflow",
    productFallback: "Your product",
  },
  zh: {
    try: "立即体验",
    explore: "立即体验",
    exploreNow: "立即体验",
    metric: "核心数据",
    starter: "入门版",
    pro: "专业版",
    highlight: "核心亮点",
    starterDesc: "免费开始体验",
    proDesc: "解锁全部高级功能",
    productFallback: "您的产品",
  },
  hi: {
    try: "अभी आज़माएं",
    explore: "जानें",
    exploreNow: "अभी जानें",
    metric: "मुख्य आंकड़ा",
    starter: "स्टार्टर",
    pro: "प्रो प्लान",
    highlight: "मुख्य विशेषता",
    starterDesc: "मुफ़्त में तुरंत शुरू करें",
    proDesc: "सभी एडवांस फ़ीचर अनलॉक करें",
    productFallback: "आपका उत्पाद",
  },
  es: {
    try: "PRUÉBALO",
    explore: "Explora",
    exploreNow: "Explora ahora",
    metric: "DATO CLAVE",
    starter: "INICIAL",
    pro: "PLAN PRO",
    highlight: "DESTACADO",
    starterDesc: "Empieza gratis ahora",
    proDesc: "Desbloquea todo el flujo",
    productFallback: "Tu producto",
  },
};

function hexDistance(hexA: string, hexB: string): number {
  const parse = (h: string): [number, number, number] => {
    const c = h.replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(c)) return [17, 24, 39];
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function contrastRatioHex(hexA: string, hexB: string): number {
  const la = hexLuminance(hexA);
  const lb = hexLuminance(hexB);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

type PreviewSurface = "base" | "swap" | "tinted" | "inverted";

function resolvePreviewScenePlans(drafts: SceneDraft[]): Array<{ layout: string; surface: PreviewSurface; statValue: string | null }> {
  let prevLayout = "";
  let prevSurface: PreviewSurface = "base";
  const cycle = ["browser-focus", "split-checklist", "compare-pricing", "stat-callout"];
  return drafts.map((scene, idx) => {
    const textPool = `${scene.headline} ${scene.highlights.join(" ")} ${scene.subtitle}`;
    const explicitStat = (scene.statValue || "").trim();
    const statMatch = explicitStat || (PV_STAT_RE.exec(textPool)?.[1]?.replace(/triệu/i, "M").replace(/nghìn/i, "K") ?? "");
    const explicit = (scene.layout || "").trim().toLowerCase();
    const isLast = drafts.length > 1 && idx === drafts.length - 1;
    let layout = "hero-hook";
    if (explicit && explicit !== "auto" && VALID_PV_LAYOUTS.has(explicit)) {
      layout = explicit;
    } else if (idx === 0) {
      layout = scene.assetId ? "hero-hook" : "stat-callout";
    } else if (isLast) {
      layout = "cta-closer";
    } else if (PV_COMPARE_RE.test(textPool) && prevLayout !== "compare-pricing") {
      layout = "compare-pricing";
    } else if (statMatch && prevLayout !== "stat-callout") {
      layout = "stat-callout";
    } else {
      const pref = cycle[(idx - 1) % cycle.length];
      layout = pref !== prevLayout ? pref : cycle[idx % cycle.length];
    }
    let surface: PreviewSurface = "base";
    if (layout === "cta-closer") surface = "inverted";
    else if (layout === "stat-callout") surface = prevSurface !== "inverted" ? "inverted" : "tinted";
    else if (layout === "hero-hook") surface = "base";
    else if (layout === "compare-pricing") surface = prevSurface !== "swap" ? "swap" : "tinted";
    else if (layout === "split-checklist") surface = prevSurface !== "tinted" ? "tinted" : "swap";
    else surface = prevSurface === "base" ? "swap" : prevSurface === "swap" ? "tinted" : "base";
    prevLayout = layout;
    prevSurface = surface;
    return { layout, surface, statValue: statMatch || null };
  });
}

function resolvePreviewSurface(bg: string, accent: string, card: string, surface: PreviewSurface) {
  if (surface === "base") return { bg, accent, card };
  const isLightCard = hexLuminance(card) > 0.42;
  const bgCardDistinct = hexDistance(bg, card) >= 20;
  if (surface === "tinted") {
    return { bg, accent, card: mixHex(card, accent, isLightCard ? 0.16 : 0.24) };
  }
  if (surface === "swap") {
    if (bgCardDistinct) return { bg: card, accent, card: bg };
    return { bg, accent, card: mixHex(card, accent, isLightCard ? 0.25 : 0.32) };
  }
  let chosenBg = bg;
  if (hexDistance(bg, accent) < 55 && hexDistance(card, accent) > hexDistance(bg, accent)) {
    chosenBg = card;
  } else if (bgCardDistinct && hexDistance(card, accent) >= 55) {
    chosenBg = card;
  }
  if (hexDistance(chosenBg, accent) < 40) {
    return { bg: chosenBg, accent, card: chosenBg === card ? bg : card };
  }
  return { bg: chosenBg, accent, card: accent };
}

function defaultBadgeForRole(role: string, lang: string = "vi"): string {
  const norm = lang.toLowerCase().slice(0, 2);
  const byLang: Record<string, Record<string, string>> = {
    vi: {
      hook: "MỞ ĐẦU",
      problem: "VẤN ĐỀ",
      demo: "THAO TÁC",
      feature: "TÍNH NĂNG",
      result: "HIỆU QUẢ",
      proof: "BẰNG CHỨNG",
      cta: "TRẢI NGHIỆM",
      default: "ĐIỂM NỔI BẬT",
    },
    en: {
      hook: "OVERVIEW",
      problem: "CHALLENGE",
      demo: "LIVE DEMO",
      feature: "FEATURE",
      result: "IMPACT",
      proof: "PROOF",
      cta: "TRY NOW",
      default: "HIGHLIGHT",
    },
    zh: {
      hook: "概览",
      problem: "痛点",
      demo: "实操演示",
      feature: "核心功能",
      result: "成效",
      proof: "实测",
      cta: "立即体验",
      default: "核心亮点",
    },
    hi: {
      hook: "परिचय",
      problem: "समस्या",
      demo: "लाइव डेमो",
      feature: "मुख्य फीचर",
      result: "परिणाम",
      proof: "प्रमाण",
      cta: "अभी आज़माएं",
      default: "मुख्य विशेषता",
    },
    es: {
      hook: "RESUMEN",
      problem: "DESAFÍO",
      demo: "DEMO EN VIVO",
      feature: "FUNCIÓN",
      result: "IMPACTO",
      proof: "PRUEBA",
      cta: "PRUÉBALO",
      default: "DESTACADO",
    },
  };
  const table = byLang[norm] ?? byLang.vi;
  return table[role.toLowerCase()] ?? table.default;
}

function fallbackSceneHeadline(scene: Json, scriptContent: Json, lang: string = "vi"): string {
  const norm = lang.toLowerCase().slice(0, 2);
  const fallbackByLang: Record<string, string> = {
    vi: "Khám phá sản phẩm",
    en: "Explore the product",
    zh: "探索核心亮点",
    hi: "प्रोडक्ट जानें",
    es: "Explora el producto",
  };
  const role = text(scene.role).toLowerCase();
  const conceptTitle = text(record(scriptContent.concept).title);
  const hookText = text(record(scriptContent.hook).text);
  const ctaText = text(record(scriptContent.cta).text);
  const firstClaim = text(list(scene.claims)[0]?.text);
  const narration = list(scene.narration_segments).map(segment => text(segment.text)).join(" ");
  const raw =
    (role === "hook" ? conceptTitle || hookText : "") ||
    (role === "cta" ? ctaText : "") ||
    firstClaim ||
    text(scene.subtitle_text) ||
    narration ||
    (fallbackByLang[norm] ?? fallbackByLang.vi);
  const words = raw.trim().split(/\s+/u).filter(Boolean);
  return words.slice(0, 8).join(" ").slice(0, 56);
}
const stages: Array<[Stage, string, string]> = [
  ["intake", "Sản phẩm", "Product"],
  ["crawl", "Thu thập", "Collect"],
  ["pkb", "Thông tin", "Info"],
  ["script", "Kịch bản", "Script"],
  ["production", "Giao diện", "Style"],
  ["done", "Tải video", "Export"],
];

const P1_DURATION_INSTRUCTION =
  "Độ dài lời đọc phải phù hợp lượng thông tin sản phẩm đã xác minh, khoảng 80–150 từ tiếng Việt và tuyệt đối để TTS/video hoàn chỉnh dưới 60 giây. Không kéo dài cho đủ thời gian, ưu tiên đủ ý, câu ngắn, không lặp và không thêm claim ngoài PKB.";
const P1_DURATION_REVISION_FEEDBACK =
  "Rút lời đọc vừa đủ giới thiệu sản phẩm và bảo đảm TTS/video hoàn chỉnh dưới 60 giây. Giữ đủ ý chính, claim có nguồn và tối thiểu hai tư liệu sản phẩm; bỏ câu lặp hoặc từ đệm.";
const VIDEO_DESCRIPTION_LIMIT = 1900;

function record(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Json : {};
}

function list(value: unknown): Json[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function factValue(value: unknown): string {
  if (typeof value === "string") return value;
  const item = record(value);
  return text(item.value);
}

function suggestedProductDescription(data: Json): string {
  const identity = record(data.identity);
  const productName = factValue(identity.name) || "Sản phẩm";
  const featureSummaries = list(data.features).map(feature => (
    text(feature.description) || text(feature.name)
  )).map(value => value.trim()).filter(Boolean).slice(0, 3);
  if (!featureSummaries.length) return "";
  const joined = featureSummaries.join(" ").replace(/\s+/gu, " ").trim();
  return `${productName} cung cấp ${joined.charAt(0).toLocaleLowerCase("vi")}${joined.slice(1)}`.slice(0, 900);
}

const DEFAULT_CTA_TEMPLATES: Record<
  string,
  { both: (n: string, d: string) => string; domain: (d: string) => string; name: (n: string) => string }
> = {
  vi: {
    both: (n, d) => `Xem thêm thông tin về ${n} tại ${d}.`,
    domain: d => `Xem thêm thông tin tại ${d}.`,
    name: n => `Xem thêm thông tin về ${n}.`,
  },
  en: {
    both: (n, d) => `Learn more about ${n} at ${d}.`,
    domain: d => `Learn more at ${d}.`,
    name: n => `Learn more about ${n}.`,
  },
  zh: {
    both: (n, d) => `在 ${d} 了解更多关于 ${n} 的信息。`,
    domain: d => `在 ${d} 了解更多信息。`,
    name: n => `了解更多关于 ${n} 的信息。`,
  },
  hi: {
    both: (n, d) => `${d} पर ${n} के बारे में और जानें।`,
    domain: d => `${d} पर और जानें।`,
    name: n => `${n} के बारे में और जानें।`,
  },
  es: {
    both: (n, d) => `Más información sobre ${n} en ${d}.`,
    domain: d => `Más información en ${d}.`,
    name: n => `Más información sobre ${n}.`,
  },
};

function defaultProductCta(
  productName: string,
  websiteUrl: string,
  language?: string,
): { text: string; destination: string | null } | undefined {
  const cleanName = productName.trim();
  let domain = "";
  let cleanUrl = "";
  try {
    if (websiteUrl.trim()) {
      const parsed = new URL(websiteUrl.trim());
      domain = parsed.hostname.replace(/^www\./i, "");
      cleanUrl = parsed.origin + (parsed.pathname === "/" ? "" : parsed.pathname);
    }
  } catch {}
  const lang = (language ?? "vi").trim().toLowerCase().slice(0, 2);
  const tpl = DEFAULT_CTA_TEMPLATES[lang] ?? DEFAULT_CTA_TEMPLATES.vi;
  if (cleanName && domain && cleanName.toLowerCase() !== domain.toLowerCase()) {
    return { text: tpl.both(cleanName, domain), destination: cleanUrl || null };
  }
  if (domain) {
    return { text: tpl.domain(domain), destination: cleanUrl || null };
  }
  if (cleanName) {
    return { text: tpl.name(cleanName), destination: null };
  }
  return undefined;
}

function isVideoAsset(asset: Json | undefined): boolean {
  return text(asset?.kind) === "screen_recording" || /\.(webm|mp4|mov)$/iu.test(text(asset?.path));
}

function narrationWordCount(script: Json): number {
  return list(record(script.content).scenes).reduce((total, scene) => (
    total + list(scene.narration_segments).reduce((sceneTotal, segment) => (
      sceneTotal + text(segment.text).trim().split(/\s+/u).filter(Boolean).length
    ), 0)
  ), 0);
}

function boundedVideoDescription(parts: string[]): string {
  const normalized = parts.filter(Boolean).join("\n").replace(/\s+/gu, " ").trim();
  if (normalized.length <= VIDEO_DESCRIPTION_LIMIT) return normalized;
  const clipped = normalized.slice(0, VIDEO_DESCRIPTION_LIMIT - 1);
  const boundary = Math.max(clipped.lastIndexOf(". "), clipped.lastIndexOf("; "), clipped.lastIndexOf(" "));
  return `${clipped.slice(0, boundary > 1200 ? boundary : clipped.length).trim()}…`;
}

function scriptIntent(goal: string): string {
  if (goal === "education") return "education";
  if (goal === "sales") return "conversion";
  if (goal === "traffic" || goal === "follow") return "consideration";
  return "awareness";
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Có lỗi không xác định.";
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const send = (authHeaders: Record<string, string>) =>
    fetch(`/api/p1/${path}`, {
      ...init,
      cache: "no-store",
      headers: { "content-type": "application/json", ...authHeaders, ...init?.headers },
    });

  const authHeaders = await p1AuthHeaders();
  let response = await send(authHeaders);
  if (response.status === 401 && authHeaders.Authorization) {
    const freshToken = await recoverOrClearStaleP1Session();
    if (freshToken) {
      response = await send({ Authorization: `Bearer ${freshToken}` });
    } else {
      throw new Error("Phiên đăng nhập đã hết hạn hoặc bị đăng xuất ở nơi khác. Vui lòng đăng nhập lại.");
    }
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(text(record(body).detail, `Yêu cầu thất bại (${response.status}).`));
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

async function post<T>(path: string, body: Json): Promise<T> {
  return api<T>(path, { method: "POST", body: JSON.stringify(body) });
}

class RunCancelledError extends Error {
  constructor(msg = "Đã dừng dự án theo yêu cầu.") {
    super(msg);
    this.name = "RunCancelledError";
  }
}

async function waitForJob(
  jobId: string,
  onTick: (job: Json) => void,
  signal?: AbortSignal,
): Promise<Json> {
  for (let attempt = 0; attempt < 900; attempt += 1) {
    if (signal?.aborted) throw new RunCancelledError();
    const job = await api<Json>(`jobs/${jobId}`);
    if (signal?.aborted) throw new RunCancelledError();
    onTick(job);
    if (job.status === "completed") return job;
    if (job.status === "failed") {
      const errText = text(job.error, "Tác vụ thất bại.");
      if (errText.includes("Đã dừng bởi người dùng")) throw new RunCancelledError(errText);
      throw new Error(errText);
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, 2000);
      function onAbort() {
        clearTimeout(timer);
        reject(new RunCancelledError());
      }
      if (signal) {
        if (signal.aborted) {
          clearTimeout(timer);
          reject(new RunCancelledError());
        } else {
          signal.addEventListener("abort", onAbort, { once: true });
        }
      }
    });
  }
  throw new Error("Tác vụ chạy quá 30 phút. Có thể mở lại trang để tiếp tục theo dõi.");
}

function idempotency(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

const MAX_AUTO_VIDEO_COUNT = 10;

type AutoPhase = "product" | "crawl" | "pkb" | "script" | "render" | "done";
const AUTO_PHASE_META: Record<AutoPhase, { range: readonly [number, number]; captionVi: string; captionEn: string }> = {
  product: { range: [8, 16], captionVi: "Đang khởi tạo không gian dựng video…", captionEn: "Initializing video workspace…" },
  crawl: { range: [18, 44], captionVi: "Đang phân tích sản phẩm và hình ảnh thực tế…", captionEn: "Analyzing product & capturing real visuals…" },
  pkb: { range: [46, 56], captionVi: "Đang tổng hợp điểm nổi bật của sản phẩm…", captionEn: "Summarizing product highlights…" },
  script: { range: [58, 74], captionVi: "Đang sáng tạo kịch bản và phối cảnh…", captionEn: "Writing script & scene plan…" },
  render: { range: [76, 96], captionVi: "Đang tạo giọng đọc và kết xuất video MP4…", captionEn: "Generating voiceover & rendering MP4 video…" },
  done: { range: [100, 100], captionVi: "Video đã sẵn sàng.", captionEn: "Video is ready." },
};

type AutoPromptStep = "none" | "ask_login";
type PendingAutoConfig = {
  targetUrl: string;
  targetTemplate: string;
  targetRatio: string;
  targetResolution: string;
  targetDuration: number;
  targetCount: number;
  targetVoice: string;
  targetAudioMode?: KineticAudioMode;
  targetSfxSource?: SfxSourceMode;
  targetScriptLanguage?: UiLanguage;
  targetIncludeProductDemo?: boolean;
  targetGoal?: string;
  targetAudience?: string;
  targetOwnerContext?: string;
};

type TourPlaybookId = "auto" | "ai-workspace" | "saas-dashboard" | "creative-editor" | "landing-product";
type SceneClipSummary = {
  id: string;
  label: string;
  scene_role: string;
  zone: string;
  zoom_mode: string;
  duration_s: number;
  playback_speed?: number;
  video_filename: string;
  image_filename: string;
};

const AI_TOUR_PLAYBOOK_OPTIONS: readonly { id: TourPlaybookId; label: string }[] = [
  { id: "auto", label: "Tự động nhận diện (Khuyên dùng)" },
  { id: "ai-workspace", label: "AI Workspace / Chat Studio" },
  { id: "saas-dashboard", label: "SaaS Dashboard / Quản trị" },
  { id: "creative-editor", label: "Creative / Editor Tool" },
  { id: "landing-product", label: "Landing Page / Showcase" },
];

const AI_TOUR_SPEED_OPTIONS = [
  { value: 1.0, label: "1.0x — Tốc độ thực (tự nhiên)" },
  { value: 1.25, label: "1.25x — Tua nhẹ mượt" },
  { value: 1.35, label: "1.35x — Nhịp review nhanh (Khuyên dùng)" },
  { value: 1.5, label: "1.5x — Tua nhanh gọn" },
] as const;

const AI_TOUR_PLAYBOOK_LABELS: Record<string, string> = {
  "ai-workspace": "AI Workspace",
  "saas-dashboard": "SaaS Dashboard",
  "creative-editor": "Creative Editor",
  "landing-product": "Landing Page",
  "view-only": "Mở trang & cuộn",
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function LocalP1Flow({ onReset }: { onReset?: () => void }) {
  void onReset;
  const { account } = useAuth();
  const { t, number, language: uiLanguage, workflowMode, setWorkflowMode, theme } = usePreferences();
  const [scriptLanguageChoice, setScriptLanguageChoice] = useState<UiLanguage | null>(null);
  const scriptLanguageOptions = getScriptLanguageOptions(uiLanguage);
  const effectiveScriptLanguage = resolveEffectiveScriptLanguage(scriptLanguageChoice, uiLanguage);
  const { users: studioUsers, ready: studioReady, commit: commitStudio, syncAction: syncStudioAction } = useStudio();
  const studioUser = studioUsers.find(item => item.id === "demo");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [upgradeGate, setUpgradeGate] = useState<{
    requiredPlan: "creator" | "pro";
    violations: EntitlementViolation[];
  } | null>(null);
  const [stage, setStage] = useState<Stage>("intake");
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoPhase, setAutoPhase] = useState<AutoPhase>("product");
  const [autoElapsedSec, setAutoElapsedSec] = useState(0);
  const [autoMotionPaused, setAutoMotionPaused] = useState(false);
  const [autoVideoCount, setAutoVideoCount] = useState(1);
  const [autoVideoCountInput, setAutoVideoCountInput] = useState<string | null>(null);
  const [autoBatchTotal, setAutoBatchTotal] = useState(1);
  const [autoBatchCurrent, setAutoBatchCurrent] = useState(1);
  const [autoSubmittedUrl, setAutoSubmittedUrl] = useState("");
  const [autoCompletedVideos, setAutoCompletedVideos] = useState<{ jobId: string; templateName: string; ratio: string; resolution: string; duration: string }[]>([]);
  const [deletingVideoJobId, setDeletingVideoJobId] = useState<string | null>(null);
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<string | null>(null);
  const autoScrollRef = useRef<HTMLDivElement>(null);
  const autoRunStartedRef = useRef(false);
  const [session, setSession] = useState<Session>({});
  const sessionRef = useRef<Session>({});
  const [url, setUrl] = useState("");
  const [ownerContext, setOwnerContext] = useState("");
  const [preferences, setPreferences] = useState("");
  const [audience, setAudience] = useState("");
  const [videoGoal, setVideoGoal] = useState("brand");
  const [manualLogin, setManualLogin] = useState(false);
  const [discoveryMode, setDiscoveryMode] = useState<"public" | "authenticated">("public");
  const [autoPromptStep, setAutoPromptStep] = useState<AutoPromptStep>("none");
  const [pendingAutoConfig, setPendingAutoConfig] = useState<PendingAutoConfig | null>(null);
  const [enableResearch, setEnableResearch] = useState(true);
  const [researchFocus, setResearchFocus] = useState("");
  const [researchUrlsText, setResearchUrlsText] = useState("");
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchReport, setResearchReport] = useState<Json | null>(null);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserMode, setBrowserMode] = useState("");
  const [browserUrl, setBrowserUrl] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasRawRecording, setHasRawRecording] = useState(false);
  const [rawRecordingVersion, setRawRecordingVersion] = useState(0);
  const [rawRecordingDuration, setRawRecordingDuration] = useState(0);
  const [aiTourRunning, setAiTourRunning] = useState(false);
  const [aiTourAutoStop, setAiTourAutoStop] = useState(true);
  const [aiTourSliceClips, setAiTourSliceClips] = useState(true);
  const [aiTourSmartZoom, setAiTourSmartZoom] = useState(true);
  const [aiTourPlaybackSpeed, setAiTourPlaybackSpeed] = useState<number>(1.0);
  const [aiTourPlaybook, setAiTourPlaybook] = useState<TourPlaybookId>("auto");
  const [aiTourFocus, setAiTourFocus] = useState("");
  const [aiStepsCompleted, setAiStepsCompleted] = useState(0);
  const [capturedScreenshots, setCapturedScreenshots] = useState(0);
  const [sceneClips, setSceneClips] = useState<SceneClipSummary[]>([]);
  const [privacyBlur, setPrivacyBlur] = useState(true);
  const [useChromeProfile, setUseChromeProfile] = useState(true);
  const [customCdpUrl, setCustomCdpUrl] = useState("");
  const [showAdvancedChrome, setShowAdvancedChrome] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [crawlJob, setCrawlJob] = useState<Json | null>(null);
  const [pkb, setPkb] = useState<Json | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionSuggested, setDescriptionSuggested] = useState(false);
  const [script, setScript] = useState<Json | null>(null);
  const [feedback, setFeedback] = useState("");
  const [template, setTemplate] = useState(DEFAULT_VIDEO_PREFS.template);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [ratio, setRatio] = useState(DEFAULT_VIDEO_PREFS.ratio);
  const [resolution, setResolution] = useState(DEFAULT_VIDEO_PREFS.resolution);
  const [transition, setTransition] = useState(DEFAULT_VIDEO_PREFS.transition);
  const [captionStyle, setCaptionStyle] = useState(DEFAULT_VIDEO_PREFS.captionStyle ?? "highlight-box");
  const [voice, setVoice] = useState(DEFAULT_VIDEO_PREFS.voice ?? "auto");
  const [sfxPreset, setSfxPreset] = useState(DEFAULT_VIDEO_PREFS.sfxPreset ?? "subtle");
  const [sfxSource, setSfxSource] = useState<SfxSourceMode>("elevenlabs-fresh");
  const [bgmPreset, setBgmPreset] = useState(DEFAULT_VIDEO_PREFS.bgmPreset ?? "lofi-tech");
  const [bgColor, setBgColor] = useState(DEFAULT_VIDEO_PREFS.bgColor ?? "#FAF3EC");
  const [accentColor, setAccentColor] = useState(DEFAULT_VIDEO_PREFS.accentColor ?? "#E44332");
  const [cardColor, setCardColor] = useState(DEFAULT_VIDEO_PREFS.cardColor ?? "#FFFFFF");
  const [designPalettes, setDesignPalettes] = useState<DesignPalette[]>([]);
  const [designSummary, setDesignSummary] = useState("");
  const [detectedColors, setDetectedColors] = useState<string[]>([]);
  const [designLoading, setDesignLoading] = useState(false);
  const [previewSceneIndex, setPreviewSceneIndex] = useState(0);
  const designSuggestedForRef = useRef<string>("");
  const [requestedDuration, setRequestedDuration] = useState(42);
  const [entryUrl, setEntryUrl] = useState(false);
  const [sceneDrafts, setSceneDrafts] = useState<SceneDraft[]>([]);
  const [kineticScriptJson, setKineticScriptJson] = useState("");
  const [modularAngle, setModularAngle] = useState<ModularStoryAngle>("launch");
  const [modularLength, setModularLength] = useState<ModularFormatLength>("standard");
  const [modularSeed, setModularSeed] = useState(1);
  const [modularPalette, setModularPalette] = useState<ModularPalettePresetId>("swiss-classic");
  const [modularTexture, setModularTexture] = useState<ModularGridTexture>("grid");
  const [modularIntro, setModularIntro] = useState<ModularIntroStyle>("tunnel");
  const [modularOutro, setModularOutro] = useState<ModularOutroStyle>("skyline");
  const [modularTempo, setModularTempo] = useState<ModularTempo>(120);
  const [modularAllowPortrait, setModularAllowPortrait] = useState(false);
  const [modularMediaIds, setModularMediaIds] = useState<string[]>([]);
  const [modularScenes, setModularScenes] = useState<ModularSceneItem[]>([]);
  const [modularSummary, setModularSummary] = useState("");
  const [modularSource, setModularSource] = useState("");
  const [modularBrandColor, setModularBrandColor] = useState("");
  const [modularLoading, setModularLoading] = useState(false);
  const [modularPreviewIdx, setModularPreviewIdx] = useState(0);
  const modularAutoKeyRef = useRef<string>("");
  const [kineticAngle, setKineticAngle] = useState<KineticStoryAngle>("brand-impact");
  const [kineticLength, setKineticLength] = useState<KineticFormatLength>("standard");
  const [kineticSeed, setKineticSeed] = useState(1);
  const [kineticTheme, setKineticTheme] = useState<KineticThemePresetId>("crimson-agency");
  const [kineticAudioMode, setKineticAudioMode] = useState<KineticAudioMode>("voiceover");
  const [kineticMediaIds, setKineticMediaIds] = useState<string[]>([]);
  const [kineticScenes, setKineticScenes] = useState<KineticSceneItem[]>([]);
  const [kineticSummary, setKineticSummary] = useState("");
  const [kineticSource, setKineticSource] = useState("");
  const [kineticBrandColor, setKineticBrandColor] = useState("");
  const [kineticLoading, setKineticLoading] = useState(false);
  const [kineticPreviewIdx, setKineticPreviewIdx] = useState(0);
  const kineticAutoKeyRef = useRef<string>("");
  const [stompAngle, setStompAngle] = useState<StompStoryAngle>("launch-punch");
  const [stompLength, setStompLength] = useState<StompFormatLength>("ads");
  const [stompLanguage, setStompLanguage] = useState<StompLanguage>("en");
  const [stompVocalTag, setStompVocalTag] = useState(true);
  const [productDemoOverrides, setProductDemoOverrides] = useState<Record<string, boolean>>({});
  const resolveIncludeProductDemo = (tplId: string) =>
    productDemoOverrides[tplId] ?? defaultIncludeProductDemo(tplId);
  const setTemplateIncludeProductDemo = (tplId: string, enabled: boolean) =>
    setProductDemoOverrides(prev => ({ ...prev, [tplId]: enabled }));
  const currentIncludeProductDemo = resolveIncludeProductDemo(template);
  const [stompSeed, setStompSeed] = useState(1);
  const [stompPalette, setStompPalette] = useState<StompPalettePresetId>("cyber-mint");
  const [stompTempo, setStompTempo] = useState<StompTempo>(128);
  const [stompMediaIds, setStompMediaIds] = useState<string[]>([]);
  const [stompScenes, setStompScenes] = useState<StompSceneItem[]>([]);
  const [stompVariation, setStompVariation] = useState<StompVariationMeta | null>(null);
  const [stompSeenFingerprints, setStompSeenFingerprints] = useState<string[]>([]);
  const [stompSummary, setStompSummary] = useState("");
  const [stompSource, setStompSource] = useState("");
  const [stompBrandColor, setStompBrandColor] = useState("");
  const [stompLoading, setStompLoading] = useState(false);
  const [stompPreviewIdx, setStompPreviewIdx] = useState(0);
  const stompAutoKeyRef = useRef<string>("");
  const [swissAngle, setSwissAngle] = useState<SwissStoryAngle>("product-showreel");
  const [swissLength, setSwissLength] = useState<SwissFormatLength>("standard");
  const [swissLanguage, setSwissLanguage] = useState<SwissLanguage>("en");
  const [swissVocalTag, setSwissVocalTag] = useState(false);
  const [swissSeed, setSwissSeed] = useState(1);
  const [swissPalette, setSwissPalette] = useState<SwissPalettePresetId>("vermilion-carbon");
  const [swissTempo, setSwissTempo] = useState<SwissTempo>(120);
  const [swissMediaIds, setSwissMediaIds] = useState<string[]>([]);
  const [swissScenes, setSwissScenes] = useState<SwissSceneItem[]>([]);
  const [swissSummary, setSwissSummary] = useState("");
  const [swissSource, setSwissSource] = useState("");
  const [swissBrandColor, setSwissBrandColor] = useState("");
  const [swissLoading, setSwissLoading] = useState(false);
  const [swissPreviewIdx, setSwissPreviewIdx] = useState(0);
  const swissAutoKeyRef = useRef<string>("");
  const [musicMvSource, setMusicMvSource] = useState<"elevenlabs" | "upload">("elevenlabs");
  const [musicMvGenre, setMusicMvGenre] = useState<string>("street-pop-rap");
  const [musicMvCustomPrompt, setMusicMvCustomPrompt] = useState<string>("");
  const [musicMvLanguage, setMusicMvLanguage] = useState<"bilingual" | UiLanguage>("bilingual");
  const [musicMvLength, setMusicMvLength] = useState<"short" | "full">("short");
  const [musicMvSeed, setMusicMvSeed] = useState<number>(1);
  const [musicMvScript, setMusicMvScript] = useState<MusicMvScriptDraft | null>(null);
  const [musicMvBrandColor, setMusicMvBrandColor] = useState<string>("");
  const [musicMvLoading, setMusicMvLoading] = useState<boolean>(false);
  const [musicMvAudioPath, setMusicMvAudioPath] = useState<string>("");
  const [musicMvAudioName, setMusicMvAudioName] = useState<string>("");
  const [musicMvAudioDur, setMusicMvAudioDur] = useState<number | null>(null);
  const [musicMvAudioUploading, setMusicMvAudioUploading] = useState<boolean>(false);
  const [musicMvPreferAudioLyrics, setMusicMvPreferAudioLyrics] = useState<boolean>(false);
  const [explainerHostGender, setExplainerHostGender] = useState<"auto" | "female" | "male" | "neutral">("auto");
  const [explainerHostLength, setExplainerHostLength] = useState<"short" | "standard" | "full">("standard");
  const [explainerHostLanguage, setExplainerHostLanguage] = useState<UiLanguage>("vi");
  const [explainerHostSeed, setExplainerHostSeed] = useState<number>(1);
  const [explainerHostScript, setExplainerHostScript] = useState<ExplainerHostScriptDraft | null>(null);
  const [explainerHostBrandColor, setExplainerHostBrandColor] = useState<string>("");
  const [explainerHostLoading, setExplainerHostLoading] = useState<boolean>(false);
  const [brandRibbonPalette, setBrandRibbonPalette] = useState<string>("auto");
  const [brandRibbonLength, setBrandRibbonLength] = useState<"short" | "standard" | "full">("standard");
  const [brandRibbonLanguage, setBrandRibbonLanguage] = useState<UiLanguage>("vi");
  const [brandRibbonSeed, setBrandRibbonSeed] = useState<number>(1);
  const [brandRibbonScript, setBrandRibbonScript] = useState<BrandRibbonScriptDraft | null>(null);
  const [brandRibbonBrandColor, setBrandRibbonBrandColor] = useState<string>("");
  const [brandRibbonLoading, setBrandRibbonLoading] = useState<boolean>(false);
  const [lightGrungePalette, setLightGrungePalette] = useState<string>("auto");
  const [lightGrungeLength, setLightGrungeLength] = useState<"short" | "standard" | "full">("standard");
  const [lightGrungeLanguage, setLightGrungeLanguage] = useState<UiLanguage>("vi");
  const [lightGrungeSeed, setLightGrungeSeed] = useState<number>(1);
  const [lightGrungeScript, setLightGrungeScript] = useState<LightGrungeScriptDraft | null>(null);
  const [lightGrungeBrandColor, setLightGrungeBrandColor] = useState<string>("");
  const [lightGrungeLoading, setLightGrungeLoading] = useState<boolean>(false);
  const [videoJob, setVideoJob] = useState<Json | null>(null);
  const [resumingProject, setResumingProject] = useState(false);
  const [stoppingRun, setStoppingRun] = useState(false);
  const activeRunAbortRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string>("");
  const viewEpochRef = useRef<number>(0);

  function beginAbortableRun(): AbortSignal {
    activeRunAbortRef.current?.abort();
    const controller = new AbortController();
    activeRunAbortRef.current = controller;
    return controller.signal;
  }

  async function stopActiveRun() {
    if (stoppingRun) return;
    setStoppingRun(true);
    try {
      activeRunAbortRef.current?.abort();
      activeRunAbortRef.current = null;
      const targetJobId =
        activeJobIdRef.current
        || sessionRef.current.videoJobId
        || sessionRef.current.crawlJobId
        || "";
      activeJobIdRef.current = "";
      if (targetJobId) {
        await post<Json>(`jobs/${targetJobId}/cancel`, {}).catch(() => undefined);
      }
      save({
        crawlJobId: sessionRef.current.pkbVersion ? sessionRef.current.crawlJobId : undefined,
        videoJobId: undefined,
      });
      setAutoRunning(false);
      setAutoPromptStep("none");
      setPendingAutoConfig(null);
      setAutoBatchTotal(1);
      setAutoBatchCurrent(1);
      setBusy(false);
      setError("");
      setStatus("Đã dừng dự án theo yêu cầu.");
    } finally {
      setStoppingRun(false);
    }
  }

  const parsedKineticScript = useMemo(() => {
    const raw = kineticScriptJson.trim();
    if (!raw) return { ok: true as const, value: null as Json | null, count: 0, error: "" };
    try {
      const obj = JSON.parse(raw) as Json;
      const sc = Array.isArray(obj?.scenes) ? obj.scenes : [];
      if (!sc.length) return { ok: false as const, value: null, count: 0, error: "JSON cần có mảng scenes (ít nhất 1 cảnh)." };
      return { ok: true as const, value: obj, count: sc.length, error: "" };
    } catch {
      return { ok: false as const, value: null, count: 0, error: "JSON không hợp lệ — kiểm tra lại dấu phẩy hoặc ngoặc." };
    }
  }, [kineticScriptJson]);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const didMountStageRef = useRef(false);

  useEffect(() => {
    let alive = true;
    void getP1AccessToken().then(token => { if (alive) setAccessToken(token); });
    const supabase = getSupabase();
    if (!supabase) return () => { alive = false; };
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (alive) setAccessToken(nextSession?.access_token ?? null);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const el = autoScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [autoRunning, autoCompletedVideos.length]);

  useEffect(() => {
    if (!autoRunning) return;
    const timer = window.setInterval(() => {
      setAutoElapsedSec(prev => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoRunning]);

  useEffect(() => {
    if (!didMountStageRef.current) {
      didMountStageRef.current = true;
      return;
    }
    stepHeadingRef.current?.focus({ preventScroll: false });
  }, [stage]);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        ensureP1StorageOwner(localStorage, account?.id);
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Session;
        const history = readP1Sessions(localStorage);
        const sessions = saved.productId
          ? (history.some(item => item.productId === saved.productId)
            ? history.map(item => item.productId === saved.productId ? { ...item, ...saved } : item)
            : [saved, ...history])
          : history;
        if (sessions.length) localStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(sessions));
        window.dispatchEvent(new Event(P1_SESSIONS_EVENT));
        sessionRef.current = saved;
        setSession(saved);
        setUrl(saved.url ?? "");
        if (!saved.productId) {
          const intake = JSON.parse(localStorage.getItem(INTAKE_KEY) ?? "null") as {
            url?: string;
            template?: string;
            ratio?: string;
            resolution?: string;
            duration?: number;
            count?: number;
            voice?: string;
            audioMode?: KineticAudioMode;
            sfxSource?: SfxSourceMode;
            scriptLanguage?: UiLanguage;
            includeProductDemo?: boolean;
            ownerContext?: string;
            autoRun?: boolean;
          } | null;
          if (intake?.url) {
            setUrl(intake.url);
            setEntryUrl(true);
            setRequestedDuration(intake.duration || 42);
            const resolvedCount = Math.max(1, Math.min(MAX_AUTO_VIDEO_COUNT, Math.floor(Number(intake.count) || 1)));
            setAutoVideoCount(resolvedCount);
            const resolvedTpl = intake.template && TEMPLATE_CATALOG.some(item => item.id === intake.template) ? intake.template : DEFAULT_VIDEO_PREFS.template;
            const resolvedCap = templateCapability(resolvedTpl);
            const resolvedRatio = resolvedCap.lockedRatio ?? intake.ratio ?? resolvedCap.defaultRatio ?? DEFAULT_VIDEO_PREFS.ratio;
            const resolvedRes = intake.resolution || DEFAULT_VIDEO_PREFS.resolution;
            const resolvedVoice = intake.voice || DEFAULT_VIDEO_PREFS.voice || "auto";
            if (intake.audioMode) setKineticAudioMode(intake.audioMode);
            if (intake.sfxSource === "elevenlabs-fresh" || intake.sfxSource === "default") {
              setSfxSource(intake.sfxSource);
            }
            if (typeof intake.includeProductDemo === "boolean") {
              setProductDemoOverrides(prev => ({ ...prev, [resolvedTpl]: intake.includeProductDemo as boolean }));
            }
            const resolvedIntakeLang = intake.scriptLanguage ? normalizeUiLanguage(intake.scriptLanguage) : undefined;
            if (resolvedIntakeLang) {
              setScriptLanguageChoice(resolvedIntakeLang);
              setSwissLanguage(resolvedIntakeLang);
              setStompLanguage(resolvedIntakeLang);
              setBrandRibbonLanguage(resolvedIntakeLang);
              setLightGrungeLanguage(resolvedIntakeLang);
              setExplainerHostLanguage(resolvedIntakeLang);
              if (resolvedTpl === "music-mv") setMusicMvLanguage(resolvedIntakeLang);
            }
            if (intake.ownerContext) {
              setOwnerContext(intake.ownerContext);
            }
            localStorage.setItem(VIDEO_PREFS_KEY, JSON.stringify({ template: resolvedTpl, ratio: resolvedRatio, resolution: resolvedRes, transition: DEFAULT_VIDEO_PREFS.transition, voice: resolvedVoice }));
            if (intake.autoRun && !autoRunStartedRef.current) {
              autoRunStartedRef.current = true;
              localStorage.setItem(INTAKE_KEY, JSON.stringify({ ...intake, autoRun: false }));
              setAutoSubmittedUrl(intake.url);
              setStage("crawl");
              setPendingAutoConfig({
                targetUrl: intake.url,
                targetTemplate: resolvedTpl,
                targetRatio: resolvedRatio,
                targetResolution: resolvedRes,
                targetDuration: intake.duration || 42,
                targetCount: resolvedCount,
                targetVoice: resolvedVoice,
                targetAudioMode: intake.audioMode,
                targetSfxSource: intake.sfxSource,
                targetScriptLanguage: resolvedIntakeLang,
                targetIncludeProductDemo: intake.includeProductDemo,
                targetOwnerContext: intake.ownerContext,
              });
              setAutoPromptStep("ask_login");
            }
          }
        }
        setOwnerContext(saved.ownerContext ?? "");
        setPreferences(saved.preferences ?? "");
        setAudience(saved.audience ?? "");
        setVideoGoal(saved.videoGoal ?? "brand");
        setManualLogin(saved.manualLogin ?? false);
        setDiscoveryMode(saved.discoveryMode ?? (saved.manualLogin ? "authenticated" : "public"));
        setEnableResearch(saved.enableResearch ?? true);
        setResearchFocus(saved.researchFocus ?? "");
        setResearchUrlsText(saved.researchUrlsText ?? "");
        setFeedback(saved.revisionFeedback ?? "");
        const videoPreferences = JSON.parse(
          localStorage.getItem(VIDEO_PREFS_KEY) ?? JSON.stringify(DEFAULT_VIDEO_PREFS),
        ) as VideoPreferences;
        const rawTpl = videoPreferences.template || DEFAULT_VIDEO_PREFS.template;
        const tpl = TEMPLATE_CATALOG.some(item => item.id === rawTpl) ? rawTpl : DEFAULT_VIDEO_PREFS.template;
        const tplColors = TEMPLATE_DEFAULT_COLORS[tpl] ?? TEMPLATE_DEFAULT_COLORS["offset-shadow"];
        const tplFx = TEMPLATE_DEFAULT_EFFECTS[tpl] ?? TEMPLATE_DEFAULT_EFFECTS["offset-shadow"];
        setTemplate(tpl);
        setRatio(videoPreferences.ratio || DEFAULT_VIDEO_PREFS.ratio);
        setResolution(videoPreferences.resolution || DEFAULT_VIDEO_PREFS.resolution);
        setTransition(videoPreferences.transition || tplFx.transition);
        setCaptionStyle(videoPreferences.captionStyle || tplFx.captionStyle);
        setVoice(videoPreferences.voice || DEFAULT_VIDEO_PREFS.voice || "auto");
        setSfxPreset(videoPreferences.sfxPreset || DEFAULT_VIDEO_PREFS.sfxPreset || "subtle");
        setBgmPreset(videoPreferences.bgmPreset || tplFx.bgmPreset);
        setBgColor(videoPreferences.bgColor || tplColors.bg);
        setAccentColor(videoPreferences.accentColor || tplColors.accent);
        setCardColor(videoPreferences.cardColor || tplColors.card);
        if (saved.videoJobId || saved.scriptApproved) setStage("production");
        else if (saved.scriptRevision) setStage("script");
        else if (saved.pkbVersion) setStage("pkb");
        else if (saved.crawlJobId || saved.loginRequired) setStage("crawl");
        const pendingId = localStorage.getItem(P1_PENDING_OPEN_KEY);
        if (pendingId) {
          const target = sessions.find(item => item.productId === pendingId) ?? readP1Sessions(localStorage).find(item => item.productId === pendingId);
          localStorage.removeItem(P1_PENDING_OPEN_KEY);
          if (target) openSavedProject(target);
        } else if (saved.productId) {
          void resume(saved);
        }
      } catch { localStorage.removeItem(STORAGE_KEY); }
    });
  }, []);

  useEffect(() => {
    const handleOpen = (event: Event) => {
      const target = (event as CustomEvent<Session>).detail;
      if (target?.productId) openSavedProject(target);
    };
    window.addEventListener(P1_OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(P1_OPEN_EVENT, handleOpen);
  }, []);

  const pkbData = record(pkb?.data);
  const features = list(pkbData.features);
  const pricingPlans = list(record(pkbData.pricing).plans);
  const useCases = list(pkbData.use_cases);
  const audiencesList = list(pkbData.audiences);
  const usps = list(pkbData.usp);
  const sources = list(pkb?.sources);
  const sourceTypeById = useMemo(() => {
    const map = new Map<string, string>();
    for (const src of sources) {
      const id = text(src.id);
      if (id) map.set(id, text(src.page_type, "other"));
    }
    return map;
  }, [sources]);
  const directSourceCount = useMemo(
    () => sources.filter(src => !text(src.page_type).startsWith("research")).length,
    [sources],
  );
  const researchSourceCount = useMemo(
    () => sources.filter(src => text(src.page_type).startsWith("research")).length,
    [sources],
  );
  function isResearchOrigin(item: Json) {
    const sid = text(item.source_id);
    if (!sid) return false;
    return (sourceTypeById.get(sid) ?? "").startsWith("research");
  }
  function parseResearchUrls(raw: string): string[] {
    return raw
      .split(/[\r\n,]+/)
      .map(item => item.trim())
      .filter(item => /^https?:\/\/.+/i.test(item))
      .slice(0, 5);
  }
  const scriptContent = record(script?.content);
  const scenes = list(scriptContent.scenes);
  const scriptNarrationWords = script ? narrationWordCount(script) : 0;
  const manifest = record(videoJob?.result_manifest);
  const qa = record(manifest.qa);
  const stageIndex = stages.findIndex(([key]) => key === stage);
  const assets = useMemo(() => list(record(crawlJob?.result_manifest).assets), [crawlJob]);

  function save(patch: Partial<Session>, expectedEpoch?: number) {
    if (expectedEpoch !== undefined && viewEpochRef.current !== expectedEpoch) return;
    const current = sessionRef.current;
    const next = { ...current, ...patch, ...(current.productId || patch.productId ? { savedAt: new Date().toISOString() } : {}) };
    sessionRef.current = next;
    setSession(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    if (next.productId) {
      // Luôn đọc danh sách MỚI NHẤT từ localStorage để không bị closure cũ xóa mất dự án khác,
      // và giữ nguyên vị trí trong sidebar nếu dự án đã tồn tại (tránh nhảy/nháy tên dự án).
      const latestList = readP1Sessions(localStorage);
      const existsIdx = latestList.findIndex(item => item.productId === next.productId);
      const prevEntry = existsIdx >= 0 ? latestList[existsIdx] : undefined;
      const mergedEntry: Session = {
        ...prevEntry,
        ...next,
        projectName: next.projectName || prevEntry?.projectName,
      };
      const history = existsIdx >= 0
        ? latestList.map((item, i) => i === existsIdx ? mergedEntry : item).slice(0, 50)
        : [mergedEntry, ...latestList].slice(0, 50);
      localStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(history));
      const sidebarChanged =
        existsIdx < 0 ||
        prevEntry?.projectName !== mergedEntry.projectName ||
        prevEntry?.url !== mergedEntry.url ||
        prevEntry?.pkbVersion !== mergedEntry.pkbVersion ||
        prevEntry?.scriptRevision !== mergedEntry.scriptRevision ||
        prevEntry?.videoJobId !== mergedEntry.videoJobId ||
        prevEntry?.videoCount !== mergedEntry.videoCount;
      if (sidebarChanged) {
        window.dispatchEvent(new Event(P1_SESSIONS_EVENT));
      }
    }
    if ("projectName" in patch || "url" in patch || "productId" in patch) {
      window.dispatchEvent(new Event(P1_TITLE_EVENT));
    }
  }

  function clearError() { setError(""); }

  async function loadPkb(productId: string, version: number) {
    const value = await api<Json>(`products/${productId}/pkb/${version}`);
    setPkb(value);
    const data = record(value.data);
    const item = record(data.identity);
    const pkbName = factValue(item.name);
    setName(pkbName);
    if (pkbName && sessionRef.current.projectName !== pkbName) {
      save({ projectName: pkbName });
    }
    const verifiedDescription = factValue(item.description);
    const suggestion = verifiedDescription || suggestedProductDescription(data);
    setDescription(suggestion);
    setDescriptionSuggested(!verifiedDescription && Boolean(suggestion));
    setStage("pkb");
  }

  async function loadScript(productId: string, revision: number, fallbackLang: string = "vi") {
    const value = await api<Json>(`products/${productId}/scripts/${revision}`);
    setScript(value);
    const content = record(value.content);
    const scriptLang =
      text(record(record(record(value.validation_report).stages).final).output_language) ||
      text(record(value.validation_report).output_language) ||
      fallbackLang;
    setSceneDrafts(list(content.scenes).map((scene, index) => ({
      id: text(scene.scene_id, `s${String(index + 1).padStart(2, "0")}`),
      headline: fallbackSceneHeadline(scene, content, scriptLang),
      badge: defaultBadgeForRole(text(scene.role, "feature"), scriptLang),
      highlights: list(scene.claims).map(c => text(c.text).trim().slice(0, 64)).filter(Boolean).slice(0, 2),
      subtitle: text(scene.subtitle_text) || list(scene.narration_segments).map(segment => text(segment.text)).join(" "),
      assetId: text(record(scene.visual_plan).asset_id),
      motion: ["zoom_in", "pan_right", "zoom_out", "pan_left"][index % 4],
    })));
    setPreviewSceneIndex(0);
    if (narrationWordCount(value) > 150) {
      setFeedback(current => current.trim() ? current : P1_DURATION_REVISION_FEEDBACK);
    }
    setStage("script");
  }

  async function runDesignSuggest(
    productId: string | undefined = session.productId,
    revision: number | undefined = session.scriptRevision,
    crawlJobId: string | undefined = session.crawlJobId,
    targetTemplate: string = template,
  ) {
    if (!productId || !revision) return;
    setDesignLoading(true);
    try {
      const result = await post<Json>(`products/${productId}/scripts/${revision}/design-suggest`, {
        template: targetTemplate,
        crawl_job_id: crawlJobId ?? null,
        language: effectiveScriptLanguage,
      });
      const aiScenes = list(result.scenes);
      const byId = new Map(aiScenes.map(item => [text(item.scene_id), item]));
      if (byId.size > 0) {
        setSceneDrafts(current => current.map(scene => {
          const suggested = byId.get(scene.id);
          if (!suggested) return scene;
          const aiHighlights = Array.isArray(suggested.highlights)
            ? suggested.highlights.filter((h): h is string => typeof h === "string" && Boolean(h.trim())).slice(0, 2)
            : [];
          return {
            ...scene,
            headline: text(suggested.headline, scene.headline),
            badge: text(suggested.badge, scene.badge),
            highlights: aiHighlights.length ? aiHighlights : scene.highlights,
            layout: text(suggested.layout, scene.layout ?? "auto") || "auto",
            motion: text(suggested.motion, scene.motion) || scene.motion,
            statValue: text(suggested.stat_value, scene.statValue ?? ""),
          };
        }));
      }
      const palettes = list(result.palettes).map(item => ({
        id: text(item.id),
        name: text(item.name),
        reason: text(item.reason),
        bg_color: text(item.bg_color, "#FAF3EC"),
        accent_color: text(item.accent_color, "#E44332"),
        card_color: text(item.card_color, "#FFFFFF"),
        text_color: text(item.text_color, "#111827"),
      })).filter(item => Boolean(item.id));
      setDesignPalettes(palettes);
      setDesignSummary(text(result.site_summary));
      const detected = record(result.detected_colors);
      const accents = Array.isArray(detected.detected_accents)
        ? detected.detected_accents.filter((c): c is string => typeof c === "string")
        : [];
      setDetectedColors(accents);
      const recId = text(result.recommended_palette_id);
      const recommended = palettes.find(item => item.id === recId) ?? palettes[0];
      if (recommended) {
        applyColors(recommended.bg_color, recommended.accent_color, recommended.card_color, targetTemplate);
      }
      designSuggestedForRef.current = `${productId}:${revision}`;
    } catch (cause) {
      setError(message(cause));
    } finally {
      setDesignLoading(false);
    }
  }

  useEffect(() => {
    if (autoRunning || stage !== "production" || session.videoJobId) return;
    if (!session.productId || !session.scriptRevision || !sceneDrafts.length) return;
    const key = `${session.productId}:${session.scriptRevision}`;
    if (designSuggestedForRef.current === key || designLoading) return;
    designSuggestedForRef.current = key;
    void runDesignSuggest(session.productId, session.scriptRevision, session.crawlJobId, template);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunning, stage, session.productId, session.scriptRevision, session.videoJobId, sceneDrafts.length]);

  function chargeTokens(cost: number, reason: string, opts?: { skipSnapshotBalanceCheck?: boolean }): boolean {
    if (!studioReady || !studioUser) return true;
    if (!studioUser.active) {
      setError("Tài khoản đang tạm dừng, không thể tạo video.");
      return false;
    }
    if (!opts?.skipSnapshotBalanceCheck && studioUser.tokens < cost) {
      setError(`Không đủ token (cần ${cost.toLocaleString("vi-VN")} token, hiện còn ${studioUser.tokens.toLocaleString("vi-VN")} token).`);
      return false;
    }
    try {
      commitStudio(s => {
        const current = s.users.find(item => item.id === "demo");
        if (!current || !current.active || current.tokens < cost) throw new Error("balance");
        return {
          ...s,
          users: s.users.map(item => item.id === "demo" ? { ...item, tokens: item.tokens - cost } : item),
          transactions: [
            { id: crypto.randomUUID(), userId: "demo", amount: -cost, reason, createdAt: new Date().toISOString() },
            ...s.transactions,
          ],
        };
      });
      void syncStudioAction({ action: "consume_tokens", amount: cost, reason }).catch(() => undefined);
      return true;
    } catch {
      setError("Không đủ token hoặc chưa thể trừ số dư token. Hãy thử lại.");
      return false;
    }
  }

  async function runAutomationPipeline(opts: {
    targetUrl: string;
    targetTemplate: string;
    targetRatio: string;
    targetResolution: string;
    targetDuration: number;
    targetCount?: number;
    targetVoice: string;
    targetAudioMode?: KineticAudioMode;
    targetSfxSource?: SfxSourceMode;
    targetScriptLanguage?: UiLanguage;
    targetIncludeProductDemo?: boolean;
    targetGoal?: string;
    targetAudience?: string;
    targetOwnerContext?: string;
    targetAuthSessionId?: string | null;
  }) {
    const cleanUrl = opts.targetUrl.trim();
    if (!cleanUrl) return;
    const totalCount = Math.max(1, Math.min(MAX_AUTO_VIDEO_COUNT, Math.floor(Number(opts.targetCount) || 1)));
    const tpl = TEMPLATE_CATALOG.some(item => item.id === opts.targetTemplate)
      ? opts.targetTemplate
      : DEFAULT_VIDEO_PREFS.template;
    const tplCap = templateCapability(tpl);
    const resolvedTargetRatio = tplCap.lockedRatio ?? opts.targetRatio;
    const resolvedDuration = resolveTemplateDuration(tpl, opts.targetDuration);
    const resolvedFmtLen = resolveTemplateFormatLength(tpl, resolvedDuration);
    const resolvedKineticLen: KineticFormatLength =
      tpl === "kinetic-promo" && (resolvedFmtLen === "fast" || resolvedFmtLen === "standard" || resolvedFmtLen === "full")
        ? resolvedFmtLen
        : kineticLength;
    const resolvedModularLen: ModularFormatLength =
      tpl === "modular-saas" && (resolvedFmtLen === "short" || resolvedFmtLen === "standard" || resolvedFmtLen === "full")
        ? resolvedFmtLen
        : modularLength;
    const resolvedStompLen: StompFormatLength =
      tpl === "stomp-typo" && (resolvedFmtLen === "teaser" || resolvedFmtLen === "ads" || resolvedFmtLen === "showcase")
        ? resolvedFmtLen
        : stompLength;
    const resolvedSwissLen: SwissFormatLength =
      tpl === "swiss-lab" && (resolvedFmtLen === "fast" || resolvedFmtLen === "standard" || resolvedFmtLen === "full")
        ? resolvedFmtLen
        : swissLength;
    const resolvedAudioMode: KineticAudioMode = opts.targetAudioMode ?? kineticAudioMode;
    const resolvedSfxSource: SfxSourceMode = opts.targetSfxSource ?? sfxSource;
    const resolvedScriptLang: UiLanguage = opts.targetScriptLanguage ?? effectiveScriptLanguage;
    const resolvedIncludeProductDemo: boolean =
      typeof opts.targetIncludeProductDemo === "boolean"
        ? opts.targetIncludeProductDemo
        : resolveIncludeProductDemo(tpl);
    const resolvedStompLang: StompLanguage = resolvedScriptLang;
    const resolvedSwissLang: SwissLanguage = resolvedScriptLang;
    const tplDefaults = TEMPLATE_DEFAULT_COLORS[tpl] ?? TEMPLATE_DEFAULT_COLORS["offset-shadow"];
    const goal = opts.targetGoal ?? videoGoal;
    const aud = (opts.targetAudience ?? audience).trim();
    const ownerNote = (opts.targetOwnerContext ?? ownerContext).trim();
    const tplLabel = TEMPLATE_CATALOG.find(item => item.id === tpl)?.name ?? tpl;
    const perVideoCost = estimateP1VideoTokens({
      template: tpl,
      duration: resolvedDuration,
      resolution: opts.targetResolution,
      count: 1,
    });
    const totalBatchCost = perVideoCost * totalCount;

    clearError();
    if (studioReady && studioUser) {
      if (!studioUser.active) {
        setError("Tài khoản đang tạm dừng, không thể tạo video.");
        return;
      }
      if (studioUser.tokens < totalBatchCost) {
        setError(
          totalCount > 1
            ? `Không đủ token (cần ${totalBatchCost.toLocaleString("vi-VN")} token cho ${totalCount} video, hiện còn ${studioUser.tokens.toLocaleString("vi-VN")} token).`
            : `Không đủ token (cần ${totalBatchCost.toLocaleString("vi-VN")} token, hiện còn ${studioUser.tokens.toLocaleString("vi-VN")} token).`,
        );
        return;
      }
    }
    setAutoVideoCount(totalCount);
    setAutoBatchTotal(totalCount);
    setAutoBatchCurrent(1);
    setBusy(true);
    setAutoRunning(true);
    setAutoPhase("product");
    setAutoElapsedSec(0);
    setAutoSubmittedUrl(cleanUrl);
    const runEpoch = viewEpochRef.current;
    const runSignal = beginAbortableRun();
    activeJobIdRef.current = "";
    setStage("crawl");
    setUrl(cleanUrl);
    setTemplate(tpl);
    setRatio(resolvedTargetRatio);
    setResolution(opts.targetResolution);
    setRequestedDuration(resolvedDuration);
    setVoice(opts.targetVoice);
    if (tpl === "kinetic-promo") setKineticLength(resolvedKineticLen);
    if (tpl === "modular-saas") setModularLength(resolvedModularLen);
    if (tpl === "stomp-typo") setStompLength(resolvedStompLen);
    if (tpl === "swiss-lab") setSwissLength(resolvedSwissLen);
    if (opts.targetAudioMode) setKineticAudioMode(opts.targetAudioMode);
    setScriptLanguageChoice(resolvedScriptLang);
    setSwissLanguage(resolvedScriptLang);
    setStompLanguage(resolvedScriptLang);
    setBrandRibbonLanguage(resolvedScriptLang);
    setLightGrungeLanguage(resolvedScriptLang);
    setExplainerHostLanguage(resolvedScriptLang);
    if (tpl === "music-mv") setMusicMvLanguage(resolvedScriptLang);
    setBgColor(tplDefaults.bg);
    setAccentColor(tplDefaults.accent);
    setCardColor(tplDefaults.card);

    try {
      // 1. Tạo hoặc tái sử dụng Product + kiểm tra preflight
      setStatus("Automation: Đang khởi tạo sản phẩm và kiểm tra quyền truy cập…");
      await ensureMerchant(account?.name || "Creator").catch(() => undefined);
      let product: Json;
      try {
        product = await post<Json>("products", { website_url: cleanUrl });
      } catch (cause) {
        if (!message(cause).includes("website_url đã tồn tại")) throw cause;
        product = await api<Json>(`products/by-url?website_url=${encodeURIComponent(cleanUrl)}`);
      }
      const productId = text(product.id);
      let crawlJobId = "";
      let version = 0;
      let captured: Json[] = [];

      // Luôn kiểm tra trên DB/Supabase để tái sử dụng kết quả crawl + PKB + ảnh/clip đã có của cùng sản phẩm
      // (trừ khi vừa đăng nhập phiên mới qua targetAuthSessionId thì bắt buộc cào mới với phiên đã đăng nhập).
      if (!opts.targetAuthSessionId) {
        try {
          const hist = await api<Json>(`products/${productId}/history`);
          const histJobs = list(hist.jobs);
          const histPkbs = list(hist.pkb_versions);
          const completedCrawl = histJobs.find(
            j => text(j.job_type) === "crawl" && text(j.status) === "completed" && list(record(j.result_manifest).assets).length > 0,
          );
          const bestPkb = histPkbs.find(p => text(p.status) === "approved") ?? histPkbs[0];
          const existingVersion = Number(completedCrawl?.pkb_version || bestPkb?.version || 0);
          if (completedCrawl && Number.isInteger(existingVersion) && existingVersion >= 1) {
            crawlJobId = text(completedCrawl.id);
            version = existingVersion;
            captured = list(record(completedCrawl.result_manifest).assets);
            setCrawlJob(completedCrawl);
          }
          const existingVideos = histJobs
            .filter(j => text(j.job_type) === "video" && text(j.status) === "completed" && Boolean(record(record(j.result_manifest).qa).passed))
            .reverse()
            .map(j => {
              const m = record(j.result_manifest);
              const tplId = text(m.template, text(j.render_profile, "offset-shadow"));
              return {
                jobId: text(j.id),
                templateName: TEMPLATE_CATALOG.find(item => item.id === tplId)?.name ?? tplId,
                ratio: text(m.aspect_ratio, text(m.ratio, "16:9")),
                resolution: text(m.resolution, "1080p"),
                duration: String(m.duration_s ?? "—"),
              };
            })
            .filter(item => Boolean(item.jobId));
          if (existingVideos.length) {
            setAutoCompletedVideos(existingVideos);
          }
        } catch {
          // Chưa có lịch sử trên server thì chạy crawl mới bên dưới
        }
      }

      if (viewEpochRef.current !== runEpoch) return;
      if (!crawlJobId) {
        save({
          productId,
          url: cleanUrl,
          ownerContext: ownerNote,
          audience: aud,
          videoGoal: goal,
          manualLogin: Boolean(opts.targetAuthSessionId),
          discoveryMode: opts.targetAuthSessionId ? "authenticated" : "public",
          authSessionId: opts.targetAuthSessionId ?? undefined,
          autoContinueAfterLogin: false,
          crawlJobId: undefined,
          pkbVersion: undefined,
          scriptRevision: undefined,
          scriptApproved: false,
          videoJobId: undefined,
          loginRequired: false,
        }, runEpoch);

        // Automation luôn cào trực tiếp (Crawl4AI + tự động fallback Firecrawl nếu bị chặn/trắng),
        // hoặc dùng auth_session_id vừa đăng nhập nếu người dùng chọn "Cần đăng nhập".
        // 2. Crawl & thu tư liệu thật (M1 — hỗ trợ cào 2 lần: trực tiếp từ máy + AI Research)
        setAutoPhase("crawl");
        setStatus(
          enableResearch
            ? "Automation: Đang cào 2 lần (Lần 1 trực tiếp từ máy → Lần 2 AI Research bổ sung)…"
            : "Automation: Đang thu thập nội dung website và chụp ảnh sản phẩm…",
        );
        const createdCrawl = await post<Json>(`products/${productId}/crawl`, {
          idempotency_key: idempotency("crawl"),
          owner_context: [
            aud ? `Đối tượng khán giả chủ sở hữu xác định: ${aud}` : "",
            ownerNote,
          ].filter(Boolean).join("\n") || null,
          creative_preferences: `Mục tiêu video: ${goal}`,
          auth_session_id: opts.targetAuthSessionId ?? null,
          enable_research: enableResearch,
          research_focus: researchFocus.trim() || null,
          research_urls: parseResearchUrls(researchUrlsText),
        });
        if (viewEpochRef.current !== runEpoch) return;
        crawlJobId = text(createdCrawl.job_id);
        activeJobIdRef.current = crawlJobId;
        save({ crawlJobId, loginRequired: false, enableResearch, researchFocus, researchUrlsText }, runEpoch);
        const finishedCrawl = await waitForJob(crawlJobId, value => {
          if (viewEpochRef.current !== runEpoch) return;
          setCrawlJob(value);
          setStatus(
            value.status === "running"
              ? enableResearch
                ? "Automation: Đang cào trực tiếp từ máy, chạy AI Research bổ sung và chụp màn hình…"
                : "Automation: Đang đọc nội dung, trích xuất tính năng và chụp màn hình…"
              : "Automation: Đang chờ runner local bắt đầu thu thập…",
          );
        }, runSignal);
        if (viewEpochRef.current !== runEpoch) return;
        activeJobIdRef.current = "";
        setCrawlJob(finishedCrawl);
        const finishedResearch = record(record(finishedCrawl.result_manifest).research);
        if (Object.keys(finishedResearch).length) setResearchReport(finishedResearch);
        version = Number(finishedCrawl.pkb_version);
        if (!Number.isInteger(version) || version < 1) {
          throw new Error("M1 hoàn tất nhưng chưa tạo PKB.");
        }
        captured = list(record(finishedCrawl.result_manifest).assets);
        if (!captured.length) {
          throw new Error("M1 chưa thu được ảnh sản phẩm hợp lệ; không thể dựng video.");
        }
        save({ pkbVersion: version }, runEpoch);
      } else {
        save({
          productId,
          url: cleanUrl,
          ownerContext: ownerNote,
          audience: aud,
          videoGoal: goal,
          crawlJobId,
          pkbVersion: version,
          videoJobId: undefined,
          loginRequired: false,
        }, runEpoch);
      }

      if (viewEpochRef.current !== runEpoch) return;
      // 3. Tự động chuẩn hóa & duyệt PKB
      setAutoPhase("pkb");
      setStatus("Automation: Đang chuẩn hóa & duyệt hồ sơ sản phẩm (PKB)…");
      const currentPkb = await api<Json>(`products/${productId}/pkb/${version}`);
      if (viewEpochRef.current !== runEpoch) return;
      setPkb(currentPkb);
      const pkbDataObj = record(currentPkb.data);
      const identity = record(pkbDataObj.identity);
      const pkbName = factValue(identity.name);
      const verifiedDesc = factValue(identity.description);
      setName(pkbName);
      setDescription(verifiedDesc || suggestedProductDescription(pkbDataObj));
      if (pkbName) save({ projectName: pkbName }, runEpoch);

      if (currentPkb.status === "draft") {
        await post(`products/${productId}/pkb/${version}/review`, { decision: "submit", note: null });
        await post(`products/${productId}/pkb/${version}/review`, { decision: "approve", note: "Tự động duyệt ở chế độ Automation." });
      } else if (currentPkb.status === "in_review") {
        await post(`products/${productId}/pkb/${version}/review`, { decision: "approve", note: "Tự động duyệt ở chế độ Automation." });
      } else if (currentPkb.status !== "approved") {
        throw new Error(`PKB đang ở trạng thái ${String(currentPkb.status)}.`);
      }

      if (viewEpochRef.current !== runEpoch) return;
      // 4. Chuẩn bị kịch bản & vòng lặp tạo từng biến thể video
      const isSpecializedTemplate = [
        "kinetic-promo",
        "modular-saas",
        "stomp-typo",
        "swiss-lab",
        "modular-composer",
        "brand-ribbon",
        "light-grunge",
        "explainer-host",
        "music-mv",
      ].includes(tpl);
      const permitted = captured.map(asset => ({
        asset_id: asset.asset_id,
        product_id: productId,
        kind: asset.kind,
        allowed_use: asset.allowed_use,
        rights_basis: asset.rights_basis,
      }));
      const ctaContext = defaultProductCta(pkbName, cleanUrl, resolvedScriptLang);
      const cap = templateCapability(tpl);
      const capturedImageIds = captured
        .filter(asset => !isVideoAsset(asset) && Boolean(text(asset.asset_id)))
        .map(asset => text(asset.asset_id));
      const autoMediaIds = (limit: number) => {
        const picked = (capturedImageIds.length ? capturedImageIds : captured.map(a => text(a.asset_id)).filter(Boolean)).slice(0, limit);
        return picked.length ? picked : undefined;
      };

      async function generateAndApproveBaseScript(extraInstruction?: string): Promise<{ revision: number; drafts: SceneDraft[] }> {
        const generated = await post<Json>(`products/${productId}/scripts/generate`, {
          knowledge_version: version,
          idempotency_key: idempotency("script"),
          parent_revision: null,
          permitted_assets: permitted,
          language: resolvedScriptLang,
          content_context: {
            platform: "shorts",
            intent: scriptIntent(goal),
            audience: aud || null,
            ...(ctaContext ? { cta: ctaContext } : {}),
            video_description: boundedVideoDescription([
              ownerNote ? `Thông tin chủ sở hữu cung cấp để định hướng, không tự xem là fact: ${ownerNote}` : "",
              captured.length >= 2 ? "Dùng tối thiểu hai permitted_assets khác nhau ở các cảnh để video thật sự giới thiệu sản phẩm; không lặp một ảnh cho toàn video." : "",
              tpl === "short-countdown" ? "Phong cách short đếm ngược: mở bằng vấn đề thật của sản phẩm, chọn tối đa ba điểm nổi bật có nguồn trong PKB, mỗi cảnh một ý và một thao tác/tư liệu phù hợp. Lời đọc ngắn, tự nhiên, giàu nhịp, không thêm tính năng hay con số chưa xác minh; kết bằng lời mời hành động. Không đưa số thứ tự vào lời đọc." : "",
              scriptLanguagePromptDirective(resolvedScriptLang),
              P1_DURATION_INSTRUCTION,
              `Thời lượng người dùng chọn lúc bắt đầu: khoảng ${opts.targetDuration} giây; đây là mục tiêu biên tập, video hoàn chỉnh vẫn phải dưới 60 giây và không được thêm claim để kéo dài.`,
              extraInstruction ?? "",
            ]) || "Tạo video giới thiệu sản phẩm trung thực, dễ hiểu.",
          },
        });
        if (runSignal.aborted || viewEpochRef.current !== runEpoch) throw new RunCancelledError();
        const rev = Number(generated.revision);
        save({ pkbVersion: version, scriptRevision: rev }, runEpoch);

        const scriptVal = await api<Json>(`products/${productId}/scripts/${rev}`);
        if (runSignal.aborted || viewEpochRef.current !== runEpoch) throw new RunCancelledError();
        setScript(scriptVal);
        const content = record(scriptVal.content);
        const nextDrafts: SceneDraft[] = list(content.scenes).map((scene, index) => ({
          id: text(scene.scene_id, `s${String(index + 1).padStart(2, "0")}`),
          headline: fallbackSceneHeadline(scene, content, resolvedScriptLang),
          badge: defaultBadgeForRole(text(scene.role, "feature"), resolvedScriptLang),
          highlights: list(scene.claims).map(c => text(c.text).trim().slice(0, 64)).filter(Boolean).slice(0, 2),
          subtitle: text(scene.subtitle_text) || list(scene.narration_segments).map(segment => text(segment.text)).join(" "),
          assetId: text(record(scene.visual_plan).asset_id),
          motion: ["zoom_in", "pan_right", "zoom_out", "pan_left"][index % 4],
        }));
        setSceneDrafts(nextDrafts);

        if (scriptVal.status === "draft") {
          await post(`products/${productId}/scripts/${rev}/review`, { decision: "submit", note: null });
          await post(`products/${productId}/scripts/${rev}/review`, { decision: "approve", note: "Tự động duyệt kịch bản ở chế độ Automation." });
        } else if (scriptVal.status === "in_review") {
          await post(`products/${productId}/scripts/${rev}/review`, { decision: "approve", note: "Tự động duyệt kịch bản ở chế độ Automation." });
        } else if (scriptVal.status !== "approved") {
          throw new Error(`Kịch bản đang ở trạng thái ${String(scriptVal.status)}.`);
        }
        if (runSignal.aborted || viewEpochRef.current !== runEpoch) throw new RunCancelledError();
        save({ scriptApproved: true }, runEpoch);
        return { revision: rev, drafts: nextDrafts };
      }

      let baseRevision = 0;
      let baseDrafts: SceneDraft[] = [];
      if (isSpecializedTemplate) {
        setAutoPhase("script");
        setStatus("Automation: Đang khởi tạo kịch bản nền từ dữ kiện sản phẩm…");
        const baseScript = await generateAndApproveBaseScript();
        if (viewEpochRef.current !== runEpoch) return;
        baseRevision = baseScript.revision;
        baseDrafts = baseScript.drafts;
      }

      let completedInBatch = 0;
      let batchStoppedWithError = false;
      let prevVariantSummary: string | null = null;
      let seenStompFingerprints = [...stompSeenFingerprints];

      for (let variantIdx = 0; variantIdx < totalCount; variantIdx += 1) {
        if (runSignal.aborted) throw new RunCancelledError();
        if (viewEpochRef.current !== runEpoch) return;
        const variantNum = variantIdx + 1;
        const batchPrefix = totalCount > 1 ? `[${variantNum}/${totalCount}] ` : "";
        setAutoBatchCurrent(variantNum);
        if (variantIdx > 0) {
          setAutoElapsedSec(0);
          setVideoJob(null);
        }

        const chargeReason = totalCount > 1
          ? `Tạo video tự động (${variantNum}/${totalCount}) · ${tplLabel} (${resolvedDuration}s · ${opts.targetResolution})`
          : `Tạo video tự động · ${tplLabel} (${resolvedDuration}s · ${opts.targetResolution})`;
        if (!chargeTokens(perVideoCost, chargeReason, { skipSnapshotBalanceCheck: variantIdx > 0 })) {
          batchStoppedWithError = true;
          break;
        }

        setAutoPhase("script");
        let revision = baseRevision;
        let drafts: SceneDraft[] = baseDrafts;
        let finalBg = tplDefaults.bg;
        let finalAccent = tplDefaults.accent;
        let finalCard = tplDefaults.card;

        let autoKineticPayload: Json | undefined;
        let autoModularPayload: Json | undefined;
        let autoStompPayload: Json | undefined;
        let autoSwissPayload: Json | undefined;
        let autoComposerPayload: Json | undefined;
        let autoMusicMvPayload: Json | undefined;
        let autoExplainerPayload: Json | undefined;
        let autoBrandRibbonPayload: Json | undefined;
        let autoLightGrungePayload: Json | undefined;
        let autoKineticTheme: KineticThemePresetId = kineticTheme;
        let autoModularPalette: ModularPalettePresetId = modularPalette;
        let autoModularTexture: ModularGridTexture = modularTexture;
        let autoModularIntro: ModularIntroStyle = modularIntro;
        let autoModularOutro: ModularOutroStyle = modularOutro;
        let autoStompPalette: StompPalettePresetId = stompPalette;
        let autoSwissPalette: SwissPalettePresetId = swissPalette;
        let autoBrandAccent = detectedColors[0] || "";

      if (tpl === "kinetic-promo") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang tạo kịch bản beat Kinetic Promo từ dữ liệu sản phẩm…`);
          const res: Json = await post<Json>(`products/${productId}/kinetic-script`, {
            pkb_version: version,
            story_angle: kineticAngle,
            format_length: resolvedKineticLen,
            language: resolvedScriptLang,
            variation_seed: (kineticSeed || 1) + variantIdx,
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
          const mapped: KineticSceneItem[] = rawScenes.map((item, idx) => ({
            id: text(item.id, `k${String(idx + 1).padStart(2, "0")}`),
            type: text(item.type, "kinetic_beats"),
            narration: text(item.narration),
            min_duration_s: Number(item.min_duration_s) || 2.2,
            pad_after_s: Number(item.pad_after_s) || 0.12,
            data: record(item.data),
            enabled: true,
          }));
          const rawKineticVar = record(res.variation);
          if (mapped.length) {
            setKineticScenes(mapped);
            setKineticSummary(text(res.summary));
            setKineticSource(text(res.source, "ai"));
            autoKineticPayload = {
              scenes: mapped.map(({ id, type, narration, min_duration_s, pad_after_s, data }) => ({
                id, type, narration, min_duration_s, pad_after_s, data,
              })),
              ...(text(rawKineticVar.fingerprint) ? { variation: rawKineticVar } : {}),
            };
          }
          const hasWebBrand = Boolean(res.has_detected_brand_color) && Boolean(text(res.detected_brand_color));
          const recTheme = text(res.recommended_theme_preset) as KineticThemePresetId;
          if (KINETIC_THEME_PRESETS.some(t => t.id === recTheme)) {
            autoKineticTheme = recTheme;
            setKineticTheme(recTheme);
          } else if (hasWebBrand) {
            autoKineticTheme = "brand-glow";
            setKineticTheme("brand-glow");
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setKineticBrandColor(autoBrandAccent);
          }
          kineticAutoKeyRef.current = `${productId}:${version}`;
        } catch {
          // Non-fatal: backend vẫn có thể tự dựng từ script M2
        }
      } else if (tpl === "modular-saas") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang tạo kịch bản Modular SaaS từ dữ liệu sản phẩm…`);
          const res: Json = await post<Json>(`products/${productId}/modular-script`, {
            pkb_version: version,
            story_angle: modularAngle,
            format_length: resolvedModularLen,
            language: resolvedScriptLang,
            variation_seed: (modularSeed || 1) + variantIdx,
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
          const mapped: ModularSceneItem[] = rawScenes.map((item, idx) => ({
            id: text(item.id, `m${String(idx + 1).padStart(2, "0")}`),
            type: text(item.type, "hero_modal"),
            duration_s: Number(item.duration_s) || 4.0,
            data: record(item.data),
            enabled: true,
          }));
          const rawModVar = record(res.variation);
          if (mapped.length) {
            setModularScenes(mapped);
            setModularSummary(text(res.summary));
            setModularSource(text(res.source, "ai"));
            autoModularPayload = {
              scenes: mapped.map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })),
              ...(text(rawModVar.fingerprint) ? { variation: rawModVar } : {}),
            };
          }
          const hasWebBrand = Boolean(res.has_detected_brand_color) && Boolean(text(res.detected_brand_color));
          const recPal = text(res.recommended_palette_preset) as ModularPalettePresetId;
          const recIntro = text(res.recommended_intro_style) as ModularIntroStyle;
          const recOutro = text(res.recommended_outro_style) as ModularOutroStyle;
          const recTex = text(res.recommended_grid_texture) as ModularGridTexture;
          if (MODULAR_PALETTE_PRESETS.some(p => p.id === recPal)) {
            autoModularPalette = recPal;
            setModularPalette(recPal);
          } else if (hasWebBrand) {
            autoModularPalette = "brand-adaptive";
            setModularPalette("brand-adaptive");
          }
          if (MODULAR_TEXTURES.some(t => t.id === recTex)) { autoModularTexture = recTex; setModularTexture(recTex); }
          if (MODULAR_INTRO_STYLES.some(i => i.id === recIntro)) { autoModularIntro = recIntro; setModularIntro(recIntro); }
          if (MODULAR_OUTRO_STYLES.some(o => o.id === recOutro)) { autoModularOutro = recOutro; setModularOutro(recOutro); }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setModularBrandColor(autoBrandAccent);
          }
          modularAutoKeyRef.current = `${productId}:${version}`;
        } catch {
          // Non-fatal: backend vẫn có thể tự dựng fallback
        }
      } else if (tpl === "stomp-typo") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang tạo kịch bản nhịp Stomp Typo từ dữ liệu sản phẩm…`);
          const res: Json = await post<Json>(`products/${productId}/stomp-script`, {
            pkb_version: version,
            story_angle: stompAngle,
            format_length: resolvedStompLen,
            language: resolvedStompLang,
            variation_seed: (stompSeed || 1) + variantIdx,
            previous_summary: prevVariantSummary,
            exclude_fingerprints: seenStompFingerprints,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
          const mapped: StompSceneItem[] = rawScenes.map((item, idx) => ({
            id: text(item.id, `st${String(idx + 1).padStart(2, "0")}`),
            type: text(item.type, "curtain_word"),
            duration_s: Number(item.duration_s) || 1.2,
            data: record(item.data),
            enabled: true,
          }));
          const rawVar = record(res.variation);
          const parsedVar: StompVariationMeta | null = text(rawVar.fingerprint)
            ? {
              fingerprint: text(rawVar.fingerprint),
              archetype: text(rawVar.archetype, "classic-stomp"),
              archetype_label: text(rawVar.archetype_label) || undefined,
              visual_style: text(rawVar.visual_style, "clean-flat"),
              groove_pattern: text(rawVar.groove_pattern, "classic-stomp"),
              lockup_variant: text(rawVar.lockup_variant, "flash"),
              color_polarity: text(rawVar.color_polarity, "light-first"),
              palette_preset: text(rawVar.palette_preset) || undefined,
              avoided_history_count: typeof rawVar.avoided_history_count === "number" ? rawVar.avoided_history_count : undefined,
            }
            : null;
          if (mapped.length) {
            setStompScenes(mapped);
            setStompVariation(parsedVar);
            if (parsedVar?.fingerprint) {
              seenStompFingerprints = Array.from(new Set([parsedVar.fingerprint, ...seenStompFingerprints])).slice(0, 24);
              setStompSeenFingerprints(prev => Array.from(new Set([parsedVar.fingerprint, ...prev])).slice(0, 24));
            }
            setStompSummary(text(res.summary));
            setStompSource(text(res.source, "ai"));
            autoStompPayload = {
              scenes: mapped.map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })),
              ...(parsedVar ? { variation: parsedVar } : {}),
            };
          }
          const hasWebBrand = Boolean(res.has_detected_brand_color) && Boolean(text(res.detected_brand_color));
          const recPal = (parsedVar?.palette_preset || text(res.recommended_palette_preset)) as StompPalettePresetId;
          if (STOMP_PALETTE_PRESETS.some(p => p.id === recPal)) {
            autoStompPalette = recPal;
            setStompPalette(recPal);
          } else if (hasWebBrand) {
            autoStompPalette = "brand-stomp";
            setStompPalette("brand-stomp");
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setStompBrandColor(autoBrandAccent);
          }
          stompAutoKeyRef.current = `${productId}:${version}`;
        } catch {
          // Non-fatal: backend vẫn có thể tự dựng fallback
        }
      } else if (tpl === "swiss-lab") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang tạo kịch bản Swiss Motion Lab từ dữ liệu sản phẩm…`);
          const res: Json = await post<Json>(`products/${productId}/swiss-script`, {
            pkb_version: version,
            story_angle: swissAngle,
            format_length: resolvedSwissLen,
            language: resolvedSwissLang,
            variation_seed: (swissSeed || 1) + variantIdx,
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
          const mapped: SwissSceneItem[] = rawScenes.map((item, idx) => ({
            id: text(item.id, `sw${String(idx + 1).padStart(2, "0")}`),
            type: text(item.type, "init_radar"),
            duration_s: Number(item.duration_s) || 1.5,
            data: record(item.data),
            enabled: true,
          }));
          const rawSwissVar = record(res.variation);
          if (mapped.length) {
            setSwissScenes(mapped);
            setSwissSummary(text(res.summary));
            setSwissSource(text(res.source, "ai"));
            autoSwissPayload = {
              scenes: mapped.map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })),
              ...(text(rawSwissVar.fingerprint) ? { variation: rawSwissVar } : {}),
            };
          }
          const hasWebBrand = Boolean(res.has_detected_brand_color) && Boolean(text(res.detected_brand_color));
          const recPal = text(res.recommended_palette_preset) as SwissPalettePresetId;
          if (SWISS_PALETTE_PRESETS.some(p => p.id === recPal)) {
            autoSwissPalette = recPal;
            setSwissPalette(recPal);
          } else if (hasWebBrand) {
            autoSwissPalette = "brand-lab";
            setSwissPalette("brand-lab");
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setSwissBrandColor(autoBrandAccent);
          }
          swissAutoKeyRef.current = `${productId}:${version}`;
        } catch {
          // Non-fatal: backend vẫn có thể tự dựng fallback
        }
      } else if (tpl === "modular-composer") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang chọn tổ hợp cảnh chống lặp & sinh kịch bản Modular Composer…`);
          const compFmt = resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard";
          const res: Json = await post<Json>(`products/${productId}/composer-script`, {
            pkb_version: version,
            format_length: compFmt,
            aspect_ratio: resolvedTargetRatio,
            language: resolvedScriptLang,
            variation_seed: Math.max(1, ((Date.now() + variantIdx * 31) % 97) + 1),
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          if (Array.isArray(res.scenes) && res.scenes.length > 0) {
            autoComposerPayload = res;
          }
          const th = record(res.theme);
          if (text(th.accent_color)) {
            autoBrandAccent = text(th.accent_color);
          }
        } catch {
          // Non-fatal: backend tự fallback từ PKB + xoay vòng cảnh
        }
      } else if (tpl === "brand-ribbon") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang biên đạo dải ruy-băng & kịch bản Brand Ribbon Anthem…`);
          const brFmt = resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard";
          const brLang = resolvedScriptLang;
          const res: Json = await post<Json>(`products/${productId}/brand-ribbon-script`, {
            pkb_version: version,
            format_length: brFmt,
            aspect_ratio: resolvedTargetRatio,
            language: brLang,
            palette_preset: brandRibbonPalette,
            variation_seed: Math.max(1, ((Date.now() + variantIdx * 137) % 991) + 1),
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          if (Array.isArray(res.scenes) && res.scenes.length > 0) {
            autoBrandRibbonPayload = res;
            setBrandRibbonScript(res as unknown as BrandRibbonScriptDraft);
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setBrandRibbonBrandColor(autoBrandAccent);
          }
        } catch {
          // Non-fatal: backend tự fallback từ PKB
        }
      } else if (tpl === "light-grunge") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang biên đạo kịch bản tạp chí giấy Light Grunge Editorial…`);
          const lgFmt = resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard";
          const lgLang = resolvedScriptLang;
          const res: Json = await post<Json>(`products/${productId}/light-grunge-script`, {
            pkb_version: version,
            format_length: lgFmt,
            aspect_ratio: resolvedTargetRatio,
            language: lgLang,
            audio_mode: resolvedAudioMode,
            palette_preset: lightGrungePalette,
            variation_seed: Math.max(1, ((Date.now() + variantIdx * 137) % 991) + 1),
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          if (Array.isArray(res.scenes) && res.scenes.length > 0) {
            autoLightGrungePayload = res;
            setLightGrungeScript(res as unknown as LightGrungeScriptDraft);
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setLightGrungeBrandColor(autoBrandAccent);
          }
        } catch {
          // Non-fatal: backend tự fallback từ PKB
        }
      } else if (tpl === "explainer-host") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang tạo nhân vật Host 2D độc nhất & kịch bản Explainer Host…`);
          const ehFmt = resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard";
          const ehLang = resolvedScriptLang;
          const res: Json = await post<Json>(`products/${productId}/explainer-host-script`, {
            pkb_version: version,
            format_length: ehFmt,
            aspect_ratio: resolvedTargetRatio,
            language: ehLang,
            host_gender: explainerHostGender,
            variation_seed: Math.max(1, ((Date.now() + variantIdx * 137) % 991) + 1),
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          if (Array.isArray(res.scenes) && res.scenes.length > 0) {
            autoExplainerPayload = res;
            setExplainerHostScript(res as unknown as ExplainerHostScriptDraft);
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setExplainerHostBrandColor(autoBrandAccent);
          }
        } catch {
          // Non-fatal: backend tự fallback từ PKB & tự xoay nhân vật
        }
      } else if (tpl === "music-mv") {
        try {
          setStatus(`Automation: ${batchPrefix}Đang viết lời bài hát & storyboard Music MV từ dữ liệu sản phẩm…`);
          const mvFmt = resolvedFmtLen === "full" ? "full" : "short";
          const res: Json = await post<Json>(`products/${productId}/music-mv-script`, {
            pkb_version: version,
            music_genre: musicMvGenre,
            custom_music_prompt: musicMvCustomPrompt.trim() || null,
            format_length: mvFmt,
            language: resolvedScriptLang,
            variation_seed: Math.max(1, ((Date.now() + variantIdx * 29) % 97) + 1),
            previous_summary: prevVariantSummary,
            crawl_job_id: crawlJobId,
          });
          prevVariantSummary = text(res.summary) || prevVariantSummary;
          if (Array.isArray(res.sections) && res.sections.length > 0) {
            autoMusicMvPayload = res;
            setMusicMvScript(res as unknown as MusicMvScriptDraft);
          }
          if (text(res.detected_brand_color)) {
            autoBrandAccent = text(res.detected_brand_color);
            setMusicMvBrandColor(autoBrandAccent);
          }
        } catch {
          // Non-fatal: backend tự fallback từ PKB
        }
      } else {
        setStatus(`Automation: ${batchPrefix}AI đang viết kịch bản tiếng Việt từ dữ kiện sản phẩm…`);
        const extraVariantNote = variantIdx > 0
          ? `Đây là biến thể thứ ${variantNum}/${totalCount}: hãy thay đổi góc mở đầu (hook), cách diễn đạt và điểm nhấn khác với biến thể trước.`
          : undefined;
        const baseScript = await generateAndApproveBaseScript(extraVariantNote);
        if (viewEpochRef.current !== runEpoch) return;
        revision = baseScript.revision;
        drafts = baseScript.drafts;
        try {
          setStatus(`Automation: ${batchPrefix}Đang tự phối màu và tối ưu tiêu đề các cảnh…`);
          const design = await post<Json>(`products/${productId}/scripts/${revision}/design-suggest`, {
            template: tpl,
            crawl_job_id: crawlJobId,
            language: resolvedScriptLang,
          });
          const aiScenes = list(design.scenes);
          const byId = new Map(aiScenes.map(item => [text(item.scene_id), item]));
          if (byId.size > 0) {
            drafts = drafts.map(scene => {
              const suggested = byId.get(scene.id);
              if (!suggested) return scene;
              const aiHighlights = Array.isArray(suggested.highlights)
                ? suggested.highlights.filter((h): h is string => typeof h === "string" && Boolean(h.trim())).slice(0, 2)
                : [];
              return {
                ...scene,
                headline: text(suggested.headline, scene.headline),
                badge: text(suggested.badge, scene.badge),
                highlights: aiHighlights.length ? aiHighlights : scene.highlights,
                layout: text(suggested.layout, scene.layout ?? "auto") || "auto",
                motion: text(suggested.motion, scene.motion) || scene.motion,
                statValue: text(suggested.stat_value, scene.statValue ?? ""),
              };
            });
            setSceneDrafts(drafts);
          }
          const palettes = list(design.palettes).map(item => ({
            id: text(item.id),
            name: text(item.name),
            reason: text(item.reason),
            bg_color: text(item.bg_color, tplDefaults.bg),
            accent_color: text(item.accent_color, tplDefaults.accent),
            card_color: text(item.card_color, tplDefaults.card),
            text_color: text(item.text_color, "#111827"),
          })).filter(item => Boolean(item.id));
          setDesignPalettes(palettes);
          setDesignSummary(text(design.site_summary));
          const detectedObj = record(design.detected_colors);
          const webAccents = Array.isArray(detectedObj.detected_accents)
            ? detectedObj.detected_accents.filter((c): c is string => typeof c === "string" && Boolean(c.trim()))
            : [];
          if (webAccents.length) setDetectedColors(webAccents);
          const recId = text(design.recommended_palette_id);
          const recIdx = Math.max(0, palettes.findIndex(item => item.id === recId));
          const recommended = palettes.length > 1
            ? (palettes[(recIdx + variantIdx) % palettes.length] ?? palettes[0])
            : (palettes.find(item => item.id === recId) ?? palettes[0]);
          if (recommended) {
            finalBg = recommended.bg_color;
            finalAccent = recommended.accent_color;
            finalCard = tpl === "offset-shadow" || tpl === "offset-shadow-lite" || tpl === "social-media"
              ? "#FFFFFF"
              : recommended.card_color;
          } else if (tpl === "review-pro") {
            finalBg = tplDefaults.bg;
            finalAccent = webAccents[variantIdx % Math.max(1, webAccents.length)] || tplDefaults.accent;
            finalCard = tplDefaults.card;
          }
          setBgColor(finalBg);
          setAccentColor(finalAccent);
          setCardColor(finalCard);
          designSuggestedForRef.current = `${productId}:${revision}`;
        } catch {
          // Non-fatal: tiếp tục dựng với bảng màu mặc định của template
        }
      }

        if (runSignal.aborted) throw new RunCancelledError();
        if (viewEpochRef.current !== runEpoch) return;

        // 5. Dựng video MP4 & chạy QA
        setAutoPhase("render");
        setStatus(`Automation: ${batchPrefix}Đang tạo âm thanh và kết xuất video MP4…`);
      const assetPaths = Object.fromEntries(
        captured.filter(asset => text(asset.asset_id) && text(asset.path)).map(asset => [text(asset.asset_id), text(asset.path)]),
      );
      const tplFx = TEMPLATE_DEFAULT_EFFECTS[tpl] ?? TEMPLATE_DEFAULT_EFFECTS["offset-shadow"];
      const effectiveAutoRatio = cap.lockedRatio ?? (tpl === "modular-saas" && !modularAllowPortrait ? "16:9" : resolvedTargetRatio);
      const autoMedia3 = autoMediaIds(3);
      const autoMedia4 = autoMediaIds(4);
      if (tpl === "kinetic-promo" && autoMedia3) setKineticMediaIds(autoMedia3);
      if (tpl === "modular-saas" && autoMedia3) setModularMediaIds(autoMedia3);
      if (tpl === "stomp-typo" && autoMedia3) setStompMediaIds(autoMedia3);
      if (tpl === "swiss-lab" && autoMedia4) setSwissMediaIds(autoMedia4);

      const usesVoiceoverNow = cap.usesTtsVoice && (!cap.audioModeToggle || resolvedAudioMode === "voiceover");
      const createdVideo = await post<Json>(`products/${productId}/videos`, {
        pkb_version: version,
        script_revision: revision,
        idempotency_key: idempotency("video"),
        render_profile: tpl,
        n8n_execution_id: "local-direct-runner",
        options: {
          template: tpl,
          language: resolvedScriptLang,
          transition: cap.usesTransition ? tplFx.transition : "none",
          caption_style: cap.usesCaptionStyle ? tplFx.captionStyle : "clean-minimal",
          aspect_ratio: effectiveAutoRatio,
          resolution: opts.targetResolution,
          tts_voice: usesVoiceoverNow && opts.targetVoice && opts.targetVoice !== "auto" ? opts.targetVoice : undefined,
          sfx_preset: tplFx.sfxPreset || (tpl === "modular-saas" ? "ui-minimal" : (tpl === "kinetic-promo" || tpl === "stomp-typo" || tpl === "swiss-lab") ? "dramatic" : sfxPreset || "subtle"),
          bgm_preset: tplFx.bgmPreset,
          use_elevenlabs_audio: (tpl === "modular-saas" || tpl === "stomp-typo" || tpl === "swiss-lab" || tpl === "kinetic-promo") ? resolvedSfxSource === "elevenlabs-fresh" : undefined,
          sfx_source: (tpl === "modular-saas" || tpl === "stomp-typo" || tpl === "swiss-lab" || tpl === "kinetic-promo") ? resolvedSfxSource : undefined,
          template_effects: true,
          include_product_demo: resolvedIncludeProductDemo,
          bg_color: cap.usesGenericColors ? finalBg : undefined,
          accent_color: cap.usesGenericColors ? finalAccent : undefined,
          card_color: cap.usesGenericColors ? finalCard : undefined,
          product_name: pkbName || undefined,
          website_url: cleanUrl,
          asset_paths: assetPaths,
          kinetic_script: autoKineticPayload,
          modular_script: autoModularPayload,
          stomp_script: autoStompPayload,
          swiss_script: autoSwissPayload,
          composer_script: autoComposerPayload,
          music_mv_script: autoMusicMvPayload,
          explainer_script: autoExplainerPayload,
          brand_ribbon_script: autoBrandRibbonPayload,
          light_grunge_script: autoLightGrungePayload,
          ...(tpl === "light-grunge" ? {
            audio_mode: resolvedAudioMode,
            format_length: resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard",
            language: resolvedScriptLang,
            palette_preset: lightGrungePalette,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "brand-ribbon" ? {
            audio_mode: resolvedAudioMode,
            format_length: resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard",
            language: resolvedScriptLang,
            palette_preset: brandRibbonPalette,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "explainer-host" ? {
            audio_mode: resolvedAudioMode,
            format_length: resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard",
            language: resolvedScriptLang,
            host_gender: explainerHostGender,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "music-mv" ? {
            music_source: musicMvSource,
            music_genre: musicMvGenre,
            custom_music_prompt: musicMvCustomPrompt.trim() || undefined,
            format_length: resolvedFmtLen === "full" ? "full" : "short",
            language: resolvedScriptLang,
            custom_audio_path: musicMvAudioPath || undefined,
            prefer_uploaded_lyrics_from_audio: musicMvPreferAudioLyrics,
            use_elevenlabs_audio: musicMvSource === "elevenlabs",
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "modular-composer" ? {
            audio_mode: resolvedAudioMode,
            format_length: resolvedFmtLen === "short" || resolvedFmtLen === "full" ? resolvedFmtLen : "standard",
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "swiss-lab" ? {
            audio_mode: resolvedAudioMode,
            palette_preset: autoSwissPalette,
            tempo: swissTempo,
            format_length: resolvedSwissLen,
            language: resolvedSwissLang,
            vocal_tag: swissVocalTag,
            media_asset_ids: autoMedia4,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "stomp-typo" ? {
            audio_mode: resolvedAudioMode,
            palette_preset: autoStompPalette,
            tempo: stompTempo,
            format_length: resolvedStompLen,
            language: resolvedStompLang,
            vocal_tag: stompVocalTag,
            media_asset_ids: autoMedia3,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "kinetic-promo" ? {
            theme_preset: autoKineticTheme,
            audio_mode: resolvedAudioMode,
            format_length: resolvedKineticLen,
            media_asset_ids: autoMedia3,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          ...(tpl === "modular-saas" ? {
            audio_mode: resolvedAudioMode,
            palette_preset: autoModularPalette,
            grid_texture: autoModularTexture,
            intro_style: autoModularIntro,
            outro_style: autoModularOutro,
            tempo: modularTempo,
            format_length: resolvedModularLen,
            media_asset_ids: autoMedia3,
            brand_accent: autoBrandAccent || undefined,
          } : {}),
          scene_order: drafts.map(scene => scene.id),
          scene_overrides: Object.fromEntries(drafts.map(scene => [scene.id, {
            headline: scene.headline,
            badge: scene.badge,
            highlights: scene.highlights,
            subtitle: scene.subtitle,
            asset_id: scene.assetId,
            motion: scene.motion,
            layout: scene.layout && scene.layout !== "auto" ? scene.layout : undefined,
            stat_value: scene.statValue || undefined,
          }])),
        },
      });
      const videoJobId = text(createdVideo.job_id);
      if (viewEpochRef.current !== runEpoch) return;
      activeJobIdRef.current = videoJobId;
      save({ videoJobId }, runEpoch);
      const finishedVideo = await waitForJob(videoJobId, value => {
        if (viewEpochRef.current !== runEpoch) return;
        setVideoJob(value);
        setStatus(
          value.status === "running"
            ? (usesVoiceoverNow
              ? `Automation: ${batchPrefix}Đang đọc thuyết minh, dựng từng cảnh FFmpeg và kiểm tra QA…`
              : `Automation: ${batchPrefix}Đang phối nhạc, hiệu ứng âm thanh, dựng từng cảnh FFmpeg và kiểm tra QA…`)
            : `Automation: ${batchPrefix}Đang chờ runner local nhận tác vụ dựng video…`,
        );
      }, runSignal);
      if (viewEpochRef.current !== runEpoch) return;
      activeJobIdRef.current = "";
      setVideoJob(finishedVideo);
      const doneManifest = record(finishedVideo.result_manifest);
      const doneQa = record(doneManifest.qa);
      if (doneQa.passed) {
        completedInBatch += 1;
        const tplName = TEMPLATE_CATALOG.find(item => item.id === tpl)?.name ?? tpl;
        setAutoCompletedVideos(prev => {
          const nextList = [
            ...prev.filter(item => item.jobId !== videoJobId),
            {
              jobId: videoJobId,
              templateName: tplName,
              ratio: text(doneManifest.aspect_ratio, text(doneManifest.ratio, effectiveAutoRatio)),
              resolution: text(doneManifest.resolution, opts.targetResolution),
              duration: String(doneManifest.duration_s ?? opts.targetDuration),
            },
          ];
          save({ videoCount: nextList.length }, runEpoch);
          return nextList;
        });
      } else if (totalCount > 1) {
        setError(`Biến thể ${variantNum}/${totalCount} chưa đạt kiểm tra QA.`);
        setStatus("Automation tạm dừng do biến thể chưa đạt QA.");
        batchStoppedWithError = true;
        break;
      }
    }

      setAutoPhase("done");
      setAutoRunning(false);
      setStage("done");
      if (!batchStoppedWithError) {
        setStatus(
          totalCount > 1
            ? `Automation hoàn tất! Đã tạo xong ${completedInBatch}/${totalCount} biến thể video.`
            : "Automation hoàn tất! Video đã dựng xong và đã chạy QA.",
        );
      }
    } catch (cause) {
      if (viewEpochRef.current !== runEpoch) return;
      setAutoRunning(false);
      if (cause instanceof RunCancelledError) {
        setError("");
        setStatus("Đã dừng dự án theo yêu cầu.");
      } else {
        setError(message(cause));
        setStatus("Automation tạm dừng do lỗi. Bạn có thể chỉnh tiếp ở chế độ thủ công.");
      }
    } finally {
      if (viewEpochRef.current === runEpoch) {
        activeJobIdRef.current = "";
        setBusy(false);
      }
    }
  }

  async function runCrawl(productId: string, authSessionId?: string) {
    setStage("crawl");
    setResearchReport(null);
    setStatus(
      enableResearch
        ? "M1 đang cào 2 lần: Lần 1 cào trực tiếp từ máy (ưu tiên) → Lần 2 AI Research bổ sung…"
        : "M1 đang nhận phiên truy cập, crawl dữ kiện và chụp tư liệu thật…",
    );
    const created = await post<Json>(`products/${productId}/crawl`, {
      idempotency_key: idempotency("crawl"),
      owner_context: [
        audience.trim() ? `Đối tượng khán giả chủ sở hữu xác định: ${audience.trim()}` : "",
        ownerContext.trim(),
      ].filter(Boolean).join("\n") || null,
      creative_preferences: [
        `Mục tiêu video: ${videoGoal}`,
        preferences.trim(),
      ].filter(Boolean).join("\n") || null,
      auth_session_id: authSessionId ?? null,
      enable_research: enableResearch,
      research_focus: researchFocus.trim() || null,
      research_urls: parseResearchUrls(researchUrlsText),
    });
    const crawlJobId = text(created.job_id);
    const runSignal = beginAbortableRun();
    activeJobIdRef.current = crawlJobId;
    save({ crawlJobId, loginRequired: false, authSessionId, enableResearch, researchFocus, researchUrlsText });
    const job = await waitForJob(crawlJobId, value => {
      setCrawlJob(value);
      setStatus(
        value.status === "running"
          ? enableResearch
            ? "M1 đang cào trực tiếp từ máy, chạy AI Research bổ sung (ưu tiên dữ liệu máy) và chụp màn hình…"
            : "M1 đang crawl, trích xuất dữ kiện, chụp ảnh và quay clip thao tác đọc-only…"
          : "M1 đang chờ runner local…",
      );
    }, runSignal);
    activeJobIdRef.current = "";
    setCrawlJob(job);
    const manifestResearch = record(record(job.result_manifest).research);
    if (Object.keys(manifestResearch).length) setResearchReport(manifestResearch);
    const version = Number(job.pkb_version);
    if (!Number.isInteger(version) || version < 1) throw new Error("M1 hoàn tất nhưng chưa tạo PKB.");
    const captured = list(record(job.result_manifest).assets);
    if (!captured.length) throw new Error("M1 chưa thu được ảnh sản phẩm hợp lệ; không cho tạo video chỉ có nền trắng.");
    save({ pkbVersion: version });
    await loadPkb(productId, version);
    const addedCount = Number(manifestResearch.total_added_items || 0);
    setStatus(
      enableResearch && addedCount > 0
        ? `Hoàn tất cào 2 lần: giữ nguyên dữ liệu cào trực tiếp từ máy + AI Research bổ sung ${addedCount} dữ kiện mới (${captured.length} tư liệu).`
        : `M1 đã tạo PKB và thu ${captured.length} tư liệu. Chủ sản phẩm cần kiểm tra trước khi tạo kịch bản.`,
    );
  }

  async function runPkbResearch() {
    if (!session.productId || !session.pkbVersion) return;
    clearError();
    setResearchLoading(true);
    setBusy(true);
    try {
      setStatus("Đang chạy Research Lần 2 (ưu tiên giữ nguyên dữ liệu đã cào trực tiếp từ máy)…");
      const res = await post<Json>(`products/${session.productId}/pkb/${session.pkbVersion}/research`, {
        research_focus: researchFocus.trim() || null,
        research_urls: parseResearchUrls(researchUrlsText),
        crawl_job_id: session.crawlJobId ?? null,
      });
      const nextVersion = Number(res.version);
      const rep = record(res.report);
      setResearchReport(rep);
      if (Number.isInteger(nextVersion) && nextVersion >= 1) {
        save({ pkbVersion: nextVersion, researchFocus, researchUrlsText });
        await loadPkb(session.productId, nextVersion);
      }
      const addedTotal = Number(rep.total_added_items || 0);
      const resSources = Number(rep.research_sources_count || 0);
      setStatus(
        addedTotal > 0
          ? `Research Lần 2 hoàn tất (bản v${nextVersion}): giữ nguyên dữ liệu cào từ máy và bổ sung thêm ${addedTotal} dữ kiện từ ${resSources} nguồn Research.`
          : `Research Lần 2 đã quét ${resSources} nguồn bổ sung — toàn bộ dữ kiện chính đã đầy đủ từ bản cào trực tiếp trên máy (bản v${nextVersion}).`,
      );
    } catch (cause) {
      setError(message(cause));
    } finally {
      setResearchLoading(false);
      setBusy(false);
    }
  }

  async function openLogin() {
    if (!session.productId || !session.loginUrl) return;
    clearError(); setBusy(true);
    try {
      const result = await post<Json>(`products/${session.productId}/login/browser`, {
        login_url: session.loginUrl,
        use_chrome_profile: useChromeProfile,
        cdp_url: customCdpUrl.trim() || null,
      });
      applyChromeStatus(result);
      setStatus(
        text(result.last_message) ||
        "Chrome thật đã mở. Hãy đăng nhập (nếu cần), rồi bắt đầu ghi thao tác.",
      );
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  function resetChromeSessionState() {
    setBrowserOpen(false);
    setBrowserMode("");
    setBrowserUrl("");
    setIsRecording(false);
    setRecordingSeconds(0);
    setHasRawRecording(false);
    setRawRecordingVersion(0);
    setRawRecordingDuration(0);
    setAiTourRunning(false);
    setAiTourFocus("");
    setAiStepsCompleted(0);
    setCapturedScreenshots(0);
    setSceneClips([]);
  }

  function applyChromeStatus(data: Json) {
    const st = text(data.status);
    setBrowserOpen(st === "browser_open");
    setBrowserMode(text(data.mode));
    setBrowserUrl(text(data.current_url));
    setIsRecording(Boolean(data.recording));
    setRecordingSeconds(Number(data.recording_seconds) || 0);
    const nextHasRec = Boolean(data.has_recording);
    setHasRawRecording(nextHasRec);
    if (nextHasRec) setRawRecordingDuration(Number(data.recording_duration_s) || 0);
    setAiTourRunning(Boolean(data.ai_tour_running));
    setAiStepsCompleted(Number(data.ai_steps_completed) || 0);
    setCapturedScreenshots(Number(data.captured_screenshots) || 0);
    if (Array.isArray(data.scene_clips)) {
      setSceneClips(data.scene_clips as SceneClipSummary[]);
    }
    if (text(data.last_message)) setStatus(text(data.last_message));
  }

  async function startRecording() {
    if (!session.productId) return;
    clearError(); setBusy(true);
    try {
      const result = await post<Json>(`products/${session.productId}/login/record/start`, {
        privacy_blur: privacyBlur,
      });
      applyChromeStatus(result);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function stopRecording() {
    if (!session.productId) return;
    clearError(); setBusy(true);
    try {
      const result = await post<Json>(`products/${session.productId}/login/record/stop`, {});
      setIsRecording(false);
      setRecordingSeconds(0);
      setHasRawRecording(Boolean(result.has_recording));
      setRawRecordingDuration(Number(result.duration_s) || 0);
      setCapturedScreenshots(Number(result.captured_screenshots) || 0);
      if (Array.isArray(result.scene_clips)) {
        setSceneClips(result.scene_clips as SceneClipSummary[]);
      }
      setRawRecordingVersion(v => v + 1);
      const clipNote = Number(result.scene_clips_count) > 0
        ? ` và tách ${Number(result.scene_clips_count)} phân cảnh (clip + ảnh)`
        : "";
      setStatus(`Đã xuất video thô thao tác (${(Number(result.duration_s) || 0).toFixed(1)}s)${clipNote}. Bạn có thể xem trước bên dưới hoặc quay lại.`);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function runAiTour() {
    if (!session.productId) return;
    clearError(); setBusy(true); setAiTourRunning(true);
    try {
      setStatus("AI đang chụp màn hình & lên lộ trình click trước khi bấm máy quay…");
      const result = await post<Json>(`products/${session.productId}/login/ai-tour`, {
        focus: aiTourFocus.trim() || null,
        max_steps: 10,
        playbook: aiTourPlaybook,
        auto_stop: aiTourAutoStop,
        privacy_blur: privacyBlur,
        enable_smart_zoom: aiTourSmartZoom,
        slice_clips: aiTourSliceClips,
        playback_speed: aiTourPlaybackSpeed,
      });
      setIsRecording(Boolean(result.recording));
      setAiStepsCompleted(prev => prev + (Number(result.steps_executed) || 0));
      setCapturedScreenshots(Number(result.captured_screenshots) || 0);
      if (Array.isArray(result.scene_clips)) {
        setSceneClips(result.scene_clips as SceneClipSummary[]);
      }
      if (result.has_recording) {
        setHasRawRecording(true);
        if (Number(result.duration_s) > 0) setRawRecordingDuration(Number(result.duration_s));
        setRawRecordingVersion(v => v + 1);
      }
      const modeRaw = text(result.planner_mode);
      const modeLabel = modeRaw === "gemini_vision"
        ? "Gemini Vision"
        : modeRaw === "text_llm"
          ? "LLM"
          : "Tự động";
      const pbRaw = text(result.playbook);
      const pbLabel = AI_TOUR_PLAYBOOK_LABELS[pbRaw] || pbRaw;
      const modeFull = pbLabel ? `${modeLabel} · ${pbLabel}` : modeLabel;
      const durText = Number(result.duration_s) > 0 ? ` (${Number(result.duration_s).toFixed(1)}s)` : "";
      const clipsCount = Number(result.scene_clips_count) || 0;
      const sliceText = clipsCount > 0 ? `, tách ${clipsCount} phân cảnh (video + ảnh)` : "";
      const nextHint = result.recording
        ? "Bạn có thể thao tác tiếp bằng tay rồi bấm Dừng ghi."
        : "Đã xuất video thô sẵn sàng xem trước bên dưới.";
      setStatus(
        `AI (${modeFull}) đã thực hiện ${Number(result.steps_executed) || 0} bước${durText}${sliceText}: ${text(result.summary) || "khám phá giao diện"}. ${nextHint}`,
      );
    } catch (cause) { setError(message(cause)); }
    finally { setAiTourRunning(false); setBusy(false); }
  }

  async function captureSnapshot() {
    if (!session.productId) return;
    clearError(); setBusy(true);
    try {
      const result = await post<Json>(`products/${session.productId}/login/snapshot`, {
        label: aiTourFocus.trim() || null,
        privacy_blur: privacyBlur,
      });
      setCapturedScreenshots(Number(result.captured_screenshots) || 0);
      setStatus(`Đã chụp mốc giao diện: ${text(result.label) || "Ảnh mới"}.`);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function startAuthenticatedAutomation(targetUrl: string, note: string) {
    const cleanUrl = targetUrl.trim();
    if (!cleanUrl) return;
    clearError();
    setBusy(true);
    setStage("crawl");
    setDiscoveryMode("authenticated");
    setManualLogin(true);
    setAutoPromptStep("none");
    setUrl(cleanUrl);
    if (note) setOwnerContext(note);
    try {
      setStatus("Đang khởi tạo dự án cho website cần đăng nhập…");
      await ensureMerchant(account?.name || "Creator").catch(() => undefined);
      let product: Json;
      try {
        product = await post<Json>("products", { website_url: cleanUrl });
      } catch (cause) {
        if (!message(cause).includes("website_url đã tồn tại")) throw cause;
        product = await api<Json>(`products/by-url?website_url=${encodeURIComponent(cleanUrl)}`);
      }
      const productId = text(product.id);
      save({
        productId,
        url: cleanUrl,
        ownerContext: note || ownerContext,
        preferences,
        audience,
        videoGoal,
        manualLogin: true,
        discoveryMode: "authenticated",
        enableResearch,
        researchFocus,
        researchUrlsText,
        crawlJobId: undefined,
        loginRequired: true,
        loginUrl: cleanUrl,
        loginReason: "owner_requested",
        autoContinueAfterLogin: true,
      });
      setStatus("Website cần đăng nhập. Đang mở Chrome thật…");
      try {
        const opened = await post<Json>(`products/${productId}/login/browser`, {
          login_url: cleanUrl,
          use_chrome_profile: useChromeProfile,
          cdp_url: customCdpUrl.trim() || null,
        });
        applyChromeStatus(opened);
      } catch (openErr) {
        setError(message(openErr));
      }
    } catch (cause) {
      setAutoPromptStep("ask_login");
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function finishLogin() {
    if (!session.productId) return;
    clearError(); setBusy(true);
    try {
      const shouldAutoContinue = workflowMode === "automation" || Boolean(session.autoContinueAfterLogin);
      if (shouldAutoContinue && !hasRawRecording && browserOpen) {
        const looksLikeLogin =
          /(^|\/)(log-?in|sign-?in|signin|auth|account\/login|dang-?nhap)(\/|$|\.)/i.test(browserUrl) ||
          /accounts\.google\.com|login\.microsoftonline\.com|auth0\.com/i.test(browserUrl);
        if (!looksLikeLogin) {
          setAiTourRunning(true);
          try {
            await post<Json>(`products/${session.productId}/login/ai-tour`, {
              focus: aiTourFocus.trim() || null,
              max_steps: 10,
              playbook: "auto",
              auto_stop: true,
              privacy_blur: privacyBlur,
              enable_smart_zoom: true,
              slice_clips: true,
              playback_speed: aiTourPlaybackSpeed,
            });
          } catch {
            // Tiếp tục hoàn tất đăng nhập kể cả khi trang chặn tour tự động
          } finally {
            setAiTourRunning(false);
          }
        }
      }
      const result = await post<Json>(`products/${session.productId}/login/finish`, {});
      if (!result.authenticated) throw new Error("Trang vẫn đang ở màn hình đăng nhập. Hãy đăng nhập xong rồi xác nhận lại.");
      const authSessionId = text(result.auth_session_id);
      resetChromeSessionState();
      save({ authSessionId, loginRequired: false, autoContinueAfterLogin: false });
      if (shouldAutoContinue) {
        const cap = templateCapability(template);
        const cfg = pendingAutoConfig;
        setPendingAutoConfig(null);
        setAutoPromptStep("none");
        setBusy(false);
        await runAutomationPipeline(
          cfg
            ? {
                ...cfg,
                targetAuthSessionId: authSessionId,
              }
            : {
                targetUrl: session.url || url,
                targetTemplate: template,
                targetRatio: cap.lockedRatio ?? ratio,
                targetResolution: resolution,
                targetDuration: resolveTemplateDuration(template, requestedDuration),
                targetCount: autoVideoCount,
                targetVoice: voice,
                targetAudioMode: cap.audioModeToggle ? kineticAudioMode : undefined,
                targetSfxSource: cap.audioModeToggle ? sfxSource : undefined,
                targetScriptLanguage: effectiveScriptLanguage,
                targetGoal: videoGoal,
                targetAudience: audience,
                targetOwnerContext: session.ownerContext ?? ownerContext,
                targetAuthSessionId: authSessionId,
              },
        );
        return;
      }
      await runCrawl(session.productId, authSessionId);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (autoRunning || stage !== "crawl" || !session.loginRequired || !session.productId) return;
    let alive = true;
    const pid = session.productId;
    const pollStatus = async () => {
      try {
        const headers = await p1AuthHeaders();
        const res = await fetch(`/api/p1/products/${pid}/login/browser`, { headers, cache: "no-store" });
        if (!res.ok || !alive) return;
        const data = (await res.json()) as Json;
        if (!alive) return;
        const st = text(data.status);
        setBrowserOpen(st === "browser_open");
        setBrowserMode(text(data.mode));
        setBrowserUrl(text(data.current_url));
        setIsRecording(Boolean(data.recording));
        setRecordingSeconds(Number(data.recording_seconds) || 0);
        if (data.has_recording) {
          setHasRawRecording(true);
          setRawRecordingDuration(Number(data.recording_duration_s) || 0);
        }
        setAiTourRunning(Boolean(data.ai_tour_running));
        setAiStepsCompleted(Number(data.ai_steps_completed) || 0);
        setCapturedScreenshots(Number(data.captured_screenshots) || 0);
        if (Array.isArray(data.scene_clips)) {
          setSceneClips(data.scene_clips as SceneClipSummary[]);
        }
      } catch {
        // Bỏ qua lỗi mạng tạm khi polling trạng thái Chrome
      }
    };
    void pollStatus();
    if (!browserOpen) return () => { alive = false; };
    const timer = window.setInterval(() => { void pollStatus(); }, 2000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [autoRunning, stage, session.loginRequired, session.productId, browserOpen]);

  async function restartDiscovery() {
    if (!session.productId) return;
    clearError(); setBusy(true);
    try {
      setCrawlJob(null); setPkb(null); setScript(null); setVideoJob(null); setStage("crawl");
      resetChromeSessionState();
      save({
        crawlJobId: undefined, pkbVersion: undefined, scriptRevision: undefined,
        scriptApproved: false, videoJobId: undefined, loginRequired: false,
      });
      setStatus("Đang kiểm tra lại quyền truy cập trước khi thu tư liệu mới…");
      const preflight = await post<Json>(`products/${session.productId}/discovery/preflight`, {});
      if (preflight.requires_login) {
        save({
          loginRequired: true,
          loginUrl: text(preflight.login_url, session.url),
          loginReason: text(preflight.reason),
        });
        setStatus("M1 cần chủ sản phẩm đăng nhập trước khi khám phá lại.");
        return;
      }
      await runCrawl(session.productId, session.authSessionId);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function resume(target: Session = session) {
    const myEpoch = viewEpochRef.current;
    const resumeSignal = beginAbortableRun();
    clearError();
    setResumingProject(true);
    try {
      if (target.loginRequired) {
        setStage("crawl");
        setStatus("Website cần đăng nhập. Hệ thống đang chờ chủ sản phẩm mở phiên truy cập.");
        return;
      }
      let hydratedTarget: Session = target;
      let histVideoJobs: Json[] = [];
      let histCrawlJobs: Json[] = [];
      let completedVideos: { jobId: string; templateName: string; ratio: string; resolution: string; duration: string }[] = [];
      if (target.productId) {
        try {
          const history = await api<Json>(`products/${target.productId}/history`);
          if (viewEpochRef.current !== myEpoch) return;
          const histJobs = list(history.jobs);
          const histPkbs = list(history.pkb_versions);
          const histScripts = list(history.script_revisions);
          histCrawlJobs = histJobs.filter(j => text(j.job_type) === "crawl");
          histVideoJobs = histJobs.filter(j => text(j.job_type) === "video");
          completedVideos = histVideoJobs
            .filter(j => text(j.status) === "completed" && Boolean(record(record(j.result_manifest).qa).passed))
            .reverse()
            .map(j => {
              const m = record(j.result_manifest);
              const tplId = text(m.template, text(j.render_profile, "offset-shadow"));
              return {
                jobId: text(j.id),
                templateName: TEMPLATE_CATALOG.find(item => item.id === tplId)?.name ?? tplId,
                ratio: text(m.aspect_ratio, text(m.ratio, "16:9")),
                resolution: text(m.resolution, "1080p"),
                duration: String(m.duration_s ?? "—"),
              };
            })
            .filter(item => Boolean(item.jobId));
          setAutoCompletedVideos(completedVideos);
          const latestCrawl = histCrawlJobs.find(j => text(j.status) === "completed") ?? histCrawlJobs[0];
          const activeVideo = histVideoJobs.find(j => {
            const st = text(j.status);
            return st === "queued" || st === "running";
          });
          const latestVideo = activeVideo ?? histVideoJobs.find(j => text(j.status) === "completed") ?? histVideoJobs[0];
          const latestPkb = histPkbs[0];
          const latestScript = histScripts[0];
          hydratedTarget = {
            ...target,
            crawlJobId: target.crawlJobId || (latestCrawl ? text(latestCrawl.id) : undefined),
            pkbVersion: target.pkbVersion || (latestPkb ? Number(latestPkb.version) : undefined),
            scriptRevision: target.scriptRevision || (latestScript ? Number(latestScript.revision) : undefined),
            scriptApproved: target.scriptApproved ?? Boolean(latestScript && text(latestScript.status) === "approved"),
            videoJobId:
              (activeVideo ? text(activeVideo.id) : undefined)
              || completedVideos[completedVideos.length - 1]?.jobId
              || (latestVideo && text(latestVideo.status) !== "failed" ? text(latestVideo.id) : undefined),
            videoCount: completedVideos.length,
          };
          save(hydratedTarget, myEpoch);
        } catch {
          // Tiếp tục resume theo target cục bộ nếu endpoint history chưa sẵn sàng
        }
      }
      if (viewEpochRef.current !== myEpoch) return;
      if (hydratedTarget.crawlJobId) {
        const cachedCrawl = histCrawlJobs.find(j => text(j.id) === hydratedTarget.crawlJobId);
        const sourceJob = cachedCrawl ?? await api<Json>(`jobs/${hydratedTarget.crawlJobId}`);
        if (viewEpochRef.current !== myEpoch) return;
        setCrawlJob(sourceJob);
      }
      if (hydratedTarget.videoJobId) {
        if (hydratedTarget.scriptRevision && hydratedTarget.productId) {
          await loadScript(hydratedTarget.productId, hydratedTarget.scriptRevision);
          if (viewEpochRef.current !== myEpoch) return;
        }
        const matchedVideo = histVideoJobs.find(j => text(j.id) === hydratedTarget.videoJobId)
          ?? await api<Json>(`jobs/${hydratedTarget.videoJobId}`);
        if (viewEpochRef.current !== myEpoch) return;
        const vidStatus = text(matchedVideo.status);
        if (vidStatus === "completed") {
          setVideoJob(matchedVideo);
          setStage("done");
          setStatus("Video đã dựng xong và đã chạy QA.");
        } else if (vidStatus === "queued" || vidStatus === "running") {
          setVideoJob(matchedVideo);
          setStage("production");
          setStatus(vidStatus === "running" ? "Đang dựng video trên runner local…" : "Đang chờ runner local nhận tác vụ video…");
          const job = await waitForJob(hydratedTarget.videoJobId, value => {
            if (viewEpochRef.current !== myEpoch) return;
            setVideoJob(value);
          }, resumeSignal);
          if (viewEpochRef.current !== myEpoch) return;
          setVideoJob(job);
          setStage("done");
          setStatus("Video đã dựng xong và đã chạy QA.");
        } else {
          // Video cũ bị failed: hiển thị lại các video đã hoàn thành (nếu có) hoặc quay về production
          save({ videoJobId: completedVideos[completedVideos.length - 1]?.jobId }, myEpoch);
          setVideoJob(null);
          setStage(completedVideos.length > 0 ? "done" : "production");
          setStatus(completedVideos.length > 0 ? "Đã tải các video hoàn tất của dự án." : "Bạn có thể chọn cấu hình và dựng video mới.");
        }
      } else if (hydratedTarget.scriptApproved) {
        if (hydratedTarget.scriptRevision && hydratedTarget.productId) {
          await loadScript(hydratedTarget.productId, hydratedTarget.scriptRevision);
          if (viewEpochRef.current !== myEpoch) return;
        }
        setStage("production");
        setStatus("Kịch bản đã duyệt. Có thể tiếp tục chọn cấu hình dựng video.");
      } else if (hydratedTarget.scriptRevision && hydratedTarget.productId) {
        await loadScript(hydratedTarget.productId, hydratedTarget.scriptRevision);
      } else if (hydratedTarget.pkbVersion && hydratedTarget.productId) {
        await loadPkb(hydratedTarget.productId, hydratedTarget.pkbVersion);
      } else if (hydratedTarget.crawlJobId && hydratedTarget.productId) {
        const cachedCrawl = histCrawlJobs.find(j => text(j.id) === hydratedTarget.crawlJobId);
        const crawlStatus = text(cachedCrawl?.status);
        if (crawlStatus === "queued" || crawlStatus === "running" || !cachedCrawl) {
          setStage("crawl");
          setStatus("Đang tiếp tục theo dõi M1…");
          const job = await waitForJob(hydratedTarget.crawlJobId, value => {
            if (viewEpochRef.current !== myEpoch) return;
            setCrawlJob(value);
          }, resumeSignal);
          if (viewEpochRef.current !== myEpoch) return;
          const version = Number(job.pkb_version);
          if (!Number.isInteger(version) || version < 1) throw new Error("M1 hoàn tất nhưng chưa tạo PKB.");
          save({ pkbVersion: version }, myEpoch);
          await loadPkb(hydratedTarget.productId, version);
        } else {
          setStage("crawl");
          setStatus("M1 chưa hoàn tất. Bạn có thể thu thập lại.");
        }
      }
    } catch (cause) {
      if (viewEpochRef.current !== myEpoch || cause instanceof RunCancelledError) return;
      setError(message(cause));
      if (target.videoJobId) {
        save({ videoJobId: undefined }, myEpoch);
        setVideoJob(null); setStage("production");
        setStatus("Video job đã dừng. Bạn có thể dựng lại mà không làm lại PKB/kịch bản.");
      } else {
        setStage("crawl");
        setStatus("M1 chưa hoàn tất. Có thể tải lại trạng thái sau khi xử lý lỗi truy cập.");
      }
    }
    finally {
      if (viewEpochRef.current === myEpoch) {
        setResumingProject(false);
      }
    }
  }

  async function start(event: FormEvent) {
    event.preventDefault();
    if (workflowMode === "automation") {
      const cap = templateCapability(template);
      clearError();
      setAutoSubmittedUrl(url.trim());
      setPendingAutoConfig({
        targetUrl: url.trim(),
        targetTemplate: template,
        targetRatio: cap.lockedRatio ?? ratio,
        targetResolution: resolution,
        targetDuration: resolveTemplateDuration(template, requestedDuration),
        targetCount: effectiveAutoCount,
        targetVoice: voice,
        targetAudioMode: cap.audioModeToggle ? kineticAudioMode : undefined,
        targetSfxSource: cap.audioModeToggle ? sfxSource : undefined,
        targetScriptLanguage: effectiveScriptLanguage,
        targetGoal: videoGoal,
        targetAudience: audience,
        targetOwnerContext: ownerContext,
      });
      setAutoPromptStep("ask_login");
      setStage("crawl");
      return;
    }
    clearError(); setBusy(true); setStage("crawl");
    try {
      setStatus("Đang tạo Product và kiểm tra website có yêu cầu đăng nhập hay không…");
      await ensureMerchant(account?.name || "Creator").catch(() => undefined);
      let product: Json;
      try {
        product = await post<Json>("products", { website_url: url.trim() });
      } catch (cause) {
        if (!message(cause).includes("website_url đã tồn tại")) throw cause;
        product = await api<Json>(`products/by-url?website_url=${encodeURIComponent(url.trim())}`);
        setStatus("URL đã có trong dữ liệu local. Hệ thống đang tiếp tục Product cũ…");
      }
      const productId = text(product.id);
      const needsLogin = discoveryMode === "authenticated" || manualLogin;
      save({ productId, url: url.trim(), ownerContext, preferences, audience, videoGoal, manualLogin: needsLogin, discoveryMode, enableResearch, researchFocus, researchUrlsText, crawlJobId: undefined, loginRequired: needsLogin });
      if (needsLogin) {
        save({ loginRequired: true, loginUrl: url.trim(), loginReason: "owner_requested" });
        setStatus("Chủ sản phẩm yêu cầu đăng nhập trước. M1 đang chờ bạn mở phiên truy cập.");
        return;
      }
      // Chỉ mở đăng nhập khi người dùng chủ động chọn Thủ công + Cần đăng nhập;
      // chế độ Trang công khai đi thẳng vào crawl (Crawl4AI + fallback Firecrawl).
      await runCrawl(productId);
    } catch (cause) {
      setStage("crawl");
      setStatus("Chưa thể bắt đầu khám phá sản phẩm.");
      setError(message(cause));
    }
    finally { setBusy(false); }
  }

  async function approvePkb() {
    if (!session.productId || !session.pkbVersion || !pkb) return;
    clearError(); setBusy(true);
    try {
      let version = session.pkbVersion;
      const original = record(record(pkb.data).identity);
      if (name.trim() !== factValue(original.name) || description.trim() !== factValue(original.description)) {
        setStatus("Đang lưu chỉnh sửa của chủ sản phẩm thành PKB version mới…");
        const revised = await post<Json>(`products/${session.productId}/pkb/${version}/revise`, { name: name.trim(), description: description.trim() });
        version = Number(revised.version);
        save({ pkbVersion: version });
        await loadPkb(session.productId, version);
      }
      const currentPkb = await api<Json>(`products/${session.productId}/pkb/${version}`);
      if (currentPkb.status === "draft") {
        await post(`products/${session.productId}/pkb/${version}/review`, { decision: "submit", note: null });
        await post(`products/${session.productId}/pkb/${version}/review`, { decision: "approve", note: "Chủ sản phẩm đã xác nhận PKB trên FE local." });
      } else if (currentPkb.status === "in_review") {
        await post(`products/${session.productId}/pkb/${version}/review`, { decision: "approve", note: "Chủ sản phẩm đã xác nhận PKB trên FE local." });
      } else if (currentPkb.status !== "approved") {
        throw new Error(`PKB đang ở trạng thái ${String(currentPkb.status)}; cần tạo version mới trước khi tiếp tục.`);
      }
      setStatus("PKB đã duyệt. AI đang tạo concept và kịch bản chỉ từ dữ kiện đã xác nhận…");
      const permitted = assets.map(asset => ({
        asset_id: asset.asset_id,
        product_id: session.productId,
        kind: asset.kind,
        allowed_use: asset.allowed_use,
        rights_basis: asset.rights_basis,
      }));
      const ctaContext = defaultProductCta(name, url || session.url || "", effectiveScriptLanguage);
      const generated = await post<Json>(`products/${session.productId}/scripts/generate`, {
        knowledge_version: version,
        idempotency_key: idempotency("script"),
        parent_revision: null,
        permitted_assets: permitted,
        language: effectiveScriptLanguage,
        content_context: {
          platform: "shorts",
          intent: scriptIntent(videoGoal),
          audience: audience.trim() || null,
          ...(ctaContext ? { cta: ctaContext } : {}),
          video_description: boundedVideoDescription([
            ownerContext.trim() ? `Thông tin chủ sở hữu cung cấp để định hướng, không tự xem là fact: ${ownerContext.trim()}` : "",
            preferences.trim() ? `Mong muốn sáng tạo: ${preferences.trim()}` : "",
            assets.length >= 2 ? "Dùng tối thiểu hai permitted_assets khác nhau ở các cảnh để video thật sự giới thiệu sản phẩm; không lặp một ảnh cho toàn video." : "",
            template === "short-countdown" ? "Phong cách short đếm ngược: mở bằng vấn đề thật của sản phẩm, chọn tối đa ba điểm nổi bật có nguồn trong PKB, mỗi cảnh một ý và một thao tác/tư liệu phù hợp. Lời đọc ngắn, tự nhiên, giàu nhịp, không thêm tính năng hay con số chưa xác minh; kết bằng lời mời hành động. Không đưa số thứ tự vào lời đọc." : "",
            scriptLanguagePromptDirective(effectiveScriptLanguage),
            P1_DURATION_INSTRUCTION,
            `Thời lượng người dùng chọn lúc bắt đầu: khoảng ${requestedDuration} giây; đây là mục tiêu biên tập, video hoàn chỉnh vẫn phải dưới 60 giây và không được thêm claim để kéo dài.`,
          ]) || "Tạo video giới thiệu sản phẩm trung thực, dễ hiểu.",
        },
      });
      const revision = Number(generated.revision);
      save({ pkbVersion: version, scriptRevision: revision });
      await loadScript(session.productId, revision);
      setStatus("Concept và kịch bản đã sẵn sàng để chủ sản phẩm duyệt.");
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function reviseScript() {
    if (!session.productId || !session.pkbVersion || !session.scriptRevision || !feedback.trim()) return;
    clearError(); setBusy(true);
    try {
      setStatus("AI đang tạo revision mới theo phản hồi; bản cũ vẫn được giữ nguyên…");
      const ctaContext = defaultProductCta(name, url || session.url || "", effectiveScriptLanguage);
      const generated = await post<Json>(`products/${session.productId}/scripts/generate`, {
        knowledge_version: session.pkbVersion,
        idempotency_key: idempotency("script-revision"),
        parent_revision: session.scriptRevision,
        language: effectiveScriptLanguage,
        permitted_assets: assets.map(asset => ({
          asset_id: asset.asset_id,
          product_id: session.productId,
          kind: asset.kind,
          allowed_use: asset.allowed_use,
          rights_basis: asset.rights_basis,
        })),
        content_context: {
          platform: "shorts",
          intent: scriptIntent(videoGoal),
          audience: audience.trim() || null,
          ...(ctaContext ? { cta: ctaContext } : {}),
          video_description: boundedVideoDescription([
            `Phản hồi bắt buộc cho revision tiếp theo: ${feedback.trim()}`,
            scriptLanguagePromptDirective(effectiveScriptLanguage),
            P1_DURATION_INSTRUCTION,
            "Nếu có từ hai permitted_assets, phải dùng tối thiểu hai tư liệu khác nhau.",
          ]),
        },
      });
      const revision = Number(generated.revision);
      save({ scriptRevision: revision, revisionFeedback: undefined }); setFeedback("");
      await loadScript(session.productId, revision);
      setStatus(`Đã tạo kịch bản revision ${revision}.`);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function approveScript() {
    if (!session.productId || !session.scriptRevision) return;
    clearError(); setBusy(true);
    try {
      const current = await api<Json>(`products/${session.productId}/scripts/${session.scriptRevision}`);
      if (current.status === "draft") {
        await post(`products/${session.productId}/scripts/${session.scriptRevision}/review`, { decision: "submit", note: null });
        await post(`products/${session.productId}/scripts/${session.scriptRevision}/review`, { decision: "approve", note: "Chủ sản phẩm đã duyệt concept và kịch bản trên FE local." });
      } else if (current.status === "in_review") {
        await post(`products/${session.productId}/scripts/${session.scriptRevision}/review`, { decision: "approve", note: "Chủ sản phẩm đã duyệt concept và kịch bản trên FE local." });
      } else if (current.status !== "approved") {
        throw new Error(`Kịch bản đang ở trạng thái ${String(current.status)}; hãy tạo revision mới trước khi tiếp tục.`);
      }
      save({ scriptApproved: true });
      setStage("production"); setStatus("Kịch bản đã khóa. Hãy chọn cấu hình dựng nhẹ cho máy local.");
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function generateModularAiScript(opts?: {
    angle?: ModularStoryAngle;
    length?: ModularFormatLength;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const nextAngle = opts?.angle ?? modularAngle;
    const nextLength = opts?.length ?? modularLength;
    const nextSeed = opts?.nextVariation ? modularSeed + 1 : modularSeed;
    clearError();
    setModularLoading(true);
    try {
      const res = await post<Json>(`products/${session.productId}/modular-script`, {
        pkb_version: session.pkbVersion,
        story_angle: nextAngle,
        format_length: nextLength,
        language: effectiveScriptLanguage,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && modularSummary ? modularSummary : null,
        crawl_job_id: session.crawlJobId || null,
      });
      const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
      const mapped: ModularSceneItem[] = rawScenes.map((item, idx) => ({
        id: text(item.id, `m${String(idx + 1).padStart(2, "0")}`),
        type: text(item.type, "hero_modal"),
        duration_s: Number(item.duration_s) || 4.0,
        data: record(item.data),
        enabled: true,
      }));
      setModularAngle(nextAngle);
      setModularLength(nextLength);
      setModularSeed(nextSeed);
      setModularScenes(mapped);
      setModularSummary(text(res.summary));
      setModularSource(text(res.source, "ai"));
      if (text(res.detected_brand_color)) setModularBrandColor(text(res.detected_brand_color));
      if (opts?.nextVariation) {
        const recPal = text(res.recommended_palette_preset) as ModularPalettePresetId;
        const recIntro = text(res.recommended_intro_style) as ModularIntroStyle;
        const recOutro = text(res.recommended_outro_style) as ModularOutroStyle;
        if (MODULAR_PALETTE_PRESETS.some(p => p.id === recPal)) setModularPalette(recPal);
        if (MODULAR_INTRO_STYLES.some(i => i.id === recIntro)) setModularIntro(recIntro);
        if (MODULAR_OUTRO_STYLES.some(o => o.id === recOutro)) setModularOutro(recOutro);
      }
      setModularPreviewIdx(0);
      setStatus(`Đã tạo kịch bản Modular SaaS phiên bản #${nextSeed} (${mapped.length} cảnh) từ dữ liệu PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setModularLoading(false);
    }
  }

  function toggleModularMedia(assetId: string) {
    setModularMediaIds(prev => {
      if (prev.includes(assetId)) return prev.filter(id => id !== assetId);
      if (prev.length >= 3) return [...prev.slice(1), assetId];
      return [...prev, assetId];
    });
  }

  async function generateKineticAiScript(opts?: {
    angle?: KineticStoryAngle;
    length?: KineticFormatLength;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const nextAngle = opts?.angle ?? kineticAngle;
    const nextLength = opts?.length ?? kineticLength;
    const nextSeed = opts?.nextVariation ? kineticSeed + 1 : kineticSeed;
    clearError();
    setKineticLoading(true);
    try {
      const res = await post<Json>(`products/${session.productId}/kinetic-script`, {
        pkb_version: session.pkbVersion,
        story_angle: nextAngle,
        format_length: nextLength,
        language: effectiveScriptLanguage,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && kineticSummary ? kineticSummary : null,
        crawl_job_id: session.crawlJobId || null,
      });
      const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
      const mapped: KineticSceneItem[] = rawScenes.map((item, idx) => ({
        id: text(item.id, `k${String(idx + 1).padStart(2, "0")}`),
        type: text(item.type, "kinetic_beats"),
        narration: text(item.narration),
        min_duration_s: Number(item.min_duration_s) || 2.2,
        pad_after_s: Number(item.pad_after_s) || 0.12,
        data: record(item.data),
        enabled: true,
      }));
      setKineticAngle(nextAngle);
      setKineticLength(nextLength);
      setKineticSeed(nextSeed);
      setKineticScenes(mapped);
      setKineticSummary(text(res.summary));
      setKineticSource(text(res.source, "ai"));
      if (text(res.detected_brand_color)) setKineticBrandColor(text(res.detected_brand_color));
      if (opts?.nextVariation) {
        const recTheme = text(res.recommended_theme_preset) as KineticThemePresetId;
        if (KINETIC_THEME_PRESETS.some(t => t.id === recTheme)) setKineticTheme(recTheme);
      }
      setKineticPreviewIdx(0);
      setStatus(`Đã tạo kịch bản từ ngắn Kinetic Promo #${nextSeed} (${mapped.length} beat) từ dữ liệu PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setKineticLoading(false);
    }
  }

  function toggleKineticMedia(assetId: string) {
    setKineticMediaIds(prev => {
      if (prev.includes(assetId)) return prev.filter(id => id !== assetId);
      if (prev.length >= 3) return [...prev.slice(1), assetId];
      return [...prev, assetId];
    });
  }

  useEffect(() => {
    if (stage !== "production" || session.videoJobId || template !== "kinetic-promo") return;
    if (!session.productId || !session.pkbVersion) return;
    const key = `${session.productId}:${session.pkbVersion}`;
    if (kineticAutoKeyRef.current === key) return;
    kineticAutoKeyRef.current = key;
    if (!kineticLoading) {
      queueMicrotask(() => {
        void generateKineticAiScript({ angle: kineticAngle, length: kineticLength, nextVariation: false });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, session.videoJobId, template, session.productId, session.pkbVersion]);

  useEffect(() => {
    if (stage !== "production" || session.videoJobId || template !== "modular-saas") return;
    if (!session.productId || !session.pkbVersion) return;
    const key = `${session.productId}:${session.pkbVersion}`;
    if (modularAutoKeyRef.current === key) return;
    modularAutoKeyRef.current = key;
    if (!modularLoading) {
      queueMicrotask(() => {
        void generateModularAiScript({ angle: modularAngle, length: modularLength, nextVariation: false });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, session.videoJobId, template, session.productId, session.pkbVersion]);

  async function generateStompAiScript(opts?: {
    angle?: StompStoryAngle;
    length?: StompFormatLength;
    language?: StompLanguage;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const nextAngle = opts?.angle ?? stompAngle;
    const nextLength = opts?.length ?? stompLength;
    const nextLang = opts?.language ?? stompLanguage;
    const nextSeed = opts?.nextVariation ? stompSeed + 1 : stompSeed;
    clearError();
    setStompLoading(true);
    try {
      const res = await post<Json>(`products/${session.productId}/stomp-script`, {
        pkb_version: session.pkbVersion,
        story_angle: nextAngle,
        format_length: nextLength,
        language: nextLang,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && stompSummary ? stompSummary : null,
        exclude_fingerprints: opts?.nextVariation ? stompSeenFingerprints : [],
        crawl_job_id: session.crawlJobId || null,
      });
      const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
      const mapped: StompSceneItem[] = rawScenes.map((item, idx) => ({
        id: text(item.id, `st${String(idx + 1).padStart(2, "0")}`),
        type: text(item.type, "curtain_word"),
        duration_s: Number(item.duration_s) || 1.2,
        data: record(item.data),
        enabled: true,
      }));
      const rawVar = record(res.variation);
      const parsedVar: StompVariationMeta | null = text(rawVar.fingerprint)
        ? {
          fingerprint: text(rawVar.fingerprint),
          archetype: text(rawVar.archetype, "classic-stomp"),
          archetype_label: text(rawVar.archetype_label) || undefined,
          visual_style: text(rawVar.visual_style, "clean-flat"),
          groove_pattern: text(rawVar.groove_pattern, "classic-stomp"),
          lockup_variant: text(rawVar.lockup_variant, "flash"),
          color_polarity: text(rawVar.color_polarity, "light-first"),
          palette_preset: text(rawVar.palette_preset) || undefined,
          avoided_history_count: typeof rawVar.avoided_history_count === "number" ? rawVar.avoided_history_count : undefined,
        }
        : null;
      setStompAngle(nextAngle);
      setStompLength(nextLength);
      setStompLanguage(nextLang);
      setStompSeed(nextSeed);
      setStompScenes(mapped);
      setStompVariation(parsedVar);
      if (parsedVar?.fingerprint) {
        setStompSeenFingerprints(prev => Array.from(new Set([parsedVar.fingerprint, ...prev])).slice(0, 24));
      }
      setStompSummary(text(res.summary));
      setStompSource(text(res.source, "ai"));
      if (text(res.detected_brand_color)) setStompBrandColor(text(res.detected_brand_color));
      if (opts?.nextVariation) {
        const recPal = text(res.recommended_palette_preset) as StompPalettePresetId;
        if (STOMP_PALETTE_PRESETS.some(p => p.id === recPal)) setStompPalette(recPal);
      }
      setStompPreviewIdx(0);
      setStatus(`Đã tạo kịch bản Stomp Typo #${nextSeed} (${mapped.length} beat) từ dữ liệu PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setStompLoading(false);
    }
  }

  function toggleStompMedia(assetId: string) {
    setStompMediaIds(prev => {
      if (prev.includes(assetId)) return prev.filter(id => id !== assetId);
      if (prev.length >= 3) return [...prev.slice(1), assetId];
      return [...prev, assetId];
    });
  }

  useEffect(() => {
    if (stage !== "production" || session.videoJobId || template !== "stomp-typo") return;
    if (!session.productId || !session.pkbVersion) return;
    const key = `${session.productId}:${session.pkbVersion}`;
    if (stompAutoKeyRef.current === key) return;
    stompAutoKeyRef.current = key;
    if (!stompLoading) {
      queueMicrotask(() => {
        void generateStompAiScript({ angle: stompAngle, length: stompLength, nextVariation: false });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, session.videoJobId, template, session.productId, session.pkbVersion]);

  async function generateSwissAiScript(opts?: {
    angle?: SwissStoryAngle;
    length?: SwissFormatLength;
    language?: SwissLanguage;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const nextAngle = opts?.angle ?? swissAngle;
    const nextLength = opts?.length ?? swissLength;
    const nextLang = opts?.language ?? swissLanguage;
    const nextSeed = opts?.nextVariation ? swissSeed + 1 : swissSeed;
    clearError();
    setSwissLoading(true);
    try {
      const res = await post<Json>(`products/${session.productId}/swiss-script`, {
        pkb_version: session.pkbVersion,
        story_angle: nextAngle,
        format_length: nextLength,
        language: nextLang,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && swissSummary ? swissSummary : null,
        crawl_job_id: session.crawlJobId || null,
      });
      const rawScenes = Array.isArray(res.scenes) ? (res.scenes as Json[]) : [];
      const mapped: SwissSceneItem[] = rawScenes.map((item, idx) => ({
        id: text(item.id, `sw${String(idx).padStart(2, "0")}`),
        type: text(item.type, "init_radar"),
        duration_s: Number(item.duration_s) || 1.5,
        data: record(item.data),
        enabled: true,
      }));
      setSwissAngle(nextAngle);
      setSwissLength(nextLength);
      setSwissLanguage(nextLang);
      setSwissSeed(nextSeed);
      setSwissScenes(mapped);
      setSwissSummary(text(res.summary));
      setSwissSource(text(res.source, "ai"));
      if (text(res.detected_brand_color)) setSwissBrandColor(text(res.detected_brand_color));
      if (opts?.nextVariation) {
        const recPal = text(res.recommended_palette_preset) as SwissPalettePresetId;
        if (SWISS_PALETTE_PRESETS.some(p => p.id === recPal)) setSwissPalette(recPal);
      }
      setSwissPreviewIdx(0);
      setStatus(`Đã tạo kịch bản Swiss Motion Lab #${nextSeed} (${mapped.length} cảnh) từ dữ liệu PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setSwissLoading(false);
    }
  }

  function toggleSwissMedia(assetId: string) {
    setSwissMediaIds(prev => {
      if (prev.includes(assetId)) return prev.filter(id => id !== assetId);
      if (prev.length >= 4) return [...prev.slice(1), assetId];
      return [...prev, assetId];
    });
  }

  async function generateBrandRibbonAiScript(opts?: {
    palette?: string;
    length?: "short" | "standard" | "full";
    language?: UiLanguage;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const palette = opts?.palette ?? brandRibbonPalette;
    const length = opts?.length ?? brandRibbonLength;
    const language = opts?.language ?? resolveEffectiveScriptLanguage(brandRibbonLanguage, uiLanguage);
    const nextSeed = opts?.nextVariation ? brandRibbonSeed + 1 : brandRibbonSeed;
    setBrandRibbonPalette(palette);
    setBrandRibbonLength(length);
    setBrandRibbonLanguage(language);
    setBrandRibbonSeed(nextSeed);
    setBrandRibbonLoading(true);
    clearError();
    try {
      const res = await post<Json>(`products/${session.productId}/brand-ribbon-script`, {
        pkb_version: session.pkbVersion,
        format_length: length,
        aspect_ratio: ratio === "9:16" ? "9:16" : "16:9",
        language,
        palette_preset: palette,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && brandRibbonScript?.summary ? brandRibbonScript.summary : null,
        crawl_job_id: session.crawlJobId ?? null,
      });
      if (Array.isArray(res.scenes) && res.scenes.length > 0) {
        setBrandRibbonScript(res as unknown as BrandRibbonScriptDraft);
      }
      if (text(res.detected_brand_color)) {
        setBrandRibbonBrandColor(text(res.detected_brand_color));
      }
      setStatus(`Đã tạo kịch bản Brand Ribbon Anthem #${nextSeed} từ PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBrandRibbonLoading(false);
    }
  }

  async function generateLightGrungeAiScript(opts?: {
    palette?: string;
    length?: "short" | "standard" | "full";
    language?: UiLanguage;
    audioMode?: KineticAudioMode;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const palette = opts?.palette ?? lightGrungePalette;
    const length = opts?.length ?? lightGrungeLength;
    const language = opts?.language ?? resolveEffectiveScriptLanguage(lightGrungeLanguage, uiLanguage);
    const audioMode = opts?.audioMode ?? kineticAudioMode;
    const nextSeed = opts?.nextVariation ? lightGrungeSeed + 1 : lightGrungeSeed;
    setLightGrungePalette(palette);
    setLightGrungeLength(length);
    setLightGrungeLanguage(language);
    setLightGrungeSeed(nextSeed);
    setLightGrungeLoading(true);
    clearError();
    try {
      const res = await post<Json>(`products/${session.productId}/light-grunge-script`, {
        pkb_version: session.pkbVersion,
        format_length: length,
        aspect_ratio: ratio === "16:9" ? "16:9" : "9:16",
        language,
        audio_mode: audioMode,
        palette_preset: palette,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && lightGrungeScript?.summary ? lightGrungeScript.summary : null,
        crawl_job_id: session.crawlJobId ?? null,
      });
      if (Array.isArray(res.scenes) && res.scenes.length > 0) {
        setLightGrungeScript(res as unknown as LightGrungeScriptDraft);
      }
      if (text(res.detected_brand_color)) {
        setLightGrungeBrandColor(text(res.detected_brand_color));
      }
      setStatus(`Đã tạo kịch bản Light Grunge Editorial #${nextSeed} từ PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLightGrungeLoading(false);
    }
  }

  async function generateExplainerHostAiScript(opts?: {
    gender?: "auto" | "female" | "male" | "neutral";
    length?: "short" | "standard" | "full";
    language?: UiLanguage;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const gender = opts?.gender ?? explainerHostGender;
    const length = opts?.length ?? explainerHostLength;
    const language = opts?.language ?? resolveEffectiveScriptLanguage(explainerHostLanguage, uiLanguage);
    const nextSeed = opts?.nextVariation ? explainerHostSeed + 1 : explainerHostSeed;
    setExplainerHostGender(gender);
    setExplainerHostLength(length);
    setExplainerHostLanguage(language);
    setExplainerHostSeed(nextSeed);
    setExplainerHostLoading(true);
    clearError();
    try {
      const res = await post<Json>(`products/${session.productId}/explainer-host-script`, {
        pkb_version: session.pkbVersion,
        format_length: length,
        aspect_ratio: ratio === "16:9" ? "16:9" : "9:16",
        language,
        host_gender: gender,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && explainerHostScript?.summary ? explainerHostScript.summary : null,
        crawl_job_id: session.crawlJobId ?? null,
      });
      if (Array.isArray(res.scenes) && res.scenes.length > 0) {
        setExplainerHostScript(res as unknown as ExplainerHostScriptDraft);
      }
      if (text(res.detected_brand_color)) {
        setExplainerHostBrandColor(text(res.detected_brand_color));
      }
      const charLabel = text(res.character_label);
      setStatus(`Đã tạo kịch bản Explainer Host #${nextSeed}${charLabel ? ` (${charLabel})` : ""}.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setExplainerHostLoading(false);
    }
  }

  async function generateMusicMvAiScript(opts?: {
    genre?: string;
    customPrompt?: string;
    length?: "short" | "full";
    language?: "bilingual" | UiLanguage;
    nextVariation?: boolean;
  }) {
    if (!session.productId || !session.pkbVersion) return;
    const genre = opts?.genre ?? musicMvGenre;
    const customPrompt = opts?.customPrompt ?? musicMvCustomPrompt;
    const length = opts?.length ?? musicMvLength;
    const language = opts?.language ?? musicMvLanguage;
    const nextSeed = opts?.nextVariation ? musicMvSeed + 1 : musicMvSeed;
    setMusicMvGenre(genre);
    setMusicMvLength(length);
    setMusicMvLanguage(language);
    setMusicMvSeed(nextSeed);
    setMusicMvLoading(true);
    clearError();
    try {
      const res = await post<Json>(`products/${session.productId}/music-mv-script`, {
        pkb_version: session.pkbVersion,
        music_genre: genre,
        custom_music_prompt: customPrompt.trim() || null,
        format_length: length,
        language,
        variation_seed: nextSeed,
        previous_summary: opts?.nextVariation && musicMvScript?.summary ? musicMvScript.summary : null,
        crawl_job_id: session.crawlJobId ?? null,
      });
      if (Array.isArray(res.sections) && res.sections.length > 0) {
        setMusicMvScript(res as unknown as MusicMvScriptDraft);
      }
      if (text(res.detected_brand_color)) {
        setMusicMvBrandColor(text(res.detected_brand_color));
      }
      setStatus(`Đã viết lời bài hát Music MV #${nextSeed} (${length === "full" ? "60s" : "30s"}) từ PKB.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setMusicMvLoading(false);
    }
  }

  async function uploadMusicMvAudioFile(file: File | null) {
    if (!file || !session.productId) return;
    setMusicMvAudioUploading(true);
    clearError();
    try {
      const headers: Record<string, string> = {
        "Content-Type": file.type || "application/octet-stream",
      };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch(
        `/api/p1/products/${session.productId}/music-mv-audio?filename=${encodeURIComponent(file.name)}`,
        { method: "POST", headers, body: file },
      );
      const data = await res.json().catch(() => ({} as Json));
      if (!res.ok) {
        throw new Error(typeof data?.detail === "string" ? data.detail : `Upload nhạc thất bại (${res.status})`);
      }
      setMusicMvAudioPath(text(data.audio_path));
      setMusicMvAudioName(text(data.filename, file.name));
      setMusicMvAudioDur(typeof data.duration_s === "number" ? data.duration_s : null);
      setMusicMvSource("upload");
      setStatus(`Đã tải lên file nhạc "${file.name}"${typeof data.duration_s === "number" ? ` (${data.duration_s}s)` : ""}.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setMusicMvAudioUploading(false);
    }
  }

  useEffect(() => {
    if (stage !== "production" || session.videoJobId || template !== "swiss-lab") return;
    if (!session.productId || !session.pkbVersion) return;
    const key = `${session.productId}:${session.pkbVersion}`;
    if (swissAutoKeyRef.current === key) return;
    swissAutoKeyRef.current = key;
    if (!swissLoading) {
      queueMicrotask(() => {
        void generateSwissAiScript({ angle: swissAngle, length: swissLength, language: swissLanguage, nextVariation: false });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, session.videoJobId, template, session.productId, session.pkbVersion]);

  async function render() {
    if (!session.productId || !session.pkbVersion || !session.scriptRevision) return;
    const cap = templateCapability(template);
    if ((template === "kinetic-promo" || template === "modular-saas" || template === "stomp-typo" || template === "swiss-lab") && kineticScriptJson.trim() && !parsedKineticScript.ok) {
      setError(`Kịch bản riêng JSON lỗi: ${parsedKineticScript.error}`);
      return;
    }
    const enabledModular = modularScenes.filter(sc => sc.enabled !== false);
    if (template === "modular-saas" && modularScenes.length > 0 && enabledModular.length === 0) {
      setError("Cần bật ít nhất 1 cảnh Modular SaaS trước khi xuất video.");
      return;
    }
    const enabledKinetic = kineticScenes.filter(sc => sc.enabled !== false);
    if (template === "kinetic-promo" && kineticScenes.length > 0 && enabledKinetic.length === 0) {
      setError("Cần bật ít nhất 1 beat Kinetic Promo trước khi xuất video.");
      return;
    }
    const enabledStomp = stompScenes.filter(sc => sc.enabled !== false);
    if (template === "stomp-typo" && stompScenes.length > 0 && enabledStomp.length === 0) {
      setError("Cần bật ít nhất 1 beat Stomp Typo trước khi xuất video.");
      return;
    }
    const enabledSwiss = swissScenes.filter(sc => sc.enabled !== false);
    if (template === "swiss-lab" && swissScenes.length > 0 && enabledSwiss.length === 0) {
      setError("Cần bật ít nhất 1 cảnh Swiss Motion Lab trước khi xuất video.");
      return;
    }
    const manualDuration = resolveTemplateDuration(template, requestedDuration);
    const manualCap = templateCapability(template);
    const manualSfxSource = manualCap.audioModeToggle ? sfxSource : undefined;
    const manualEnt = checkExportEntitlement(studioUser?.planId, {
      template,
      resolution,
      count: 1,
      voice: manualCap.audioModeToggle && kineticAudioMode === "music-sfx" ? undefined : voice,
      sfxSource: manualSfxSource,
      isAdmin: account?.role === "admin",
    });
    if (!manualEnt.allowed) {
      setUpgradeGate({ requiredPlan: manualEnt.requiredPlan, violations: manualEnt.violations });
      return;
    }
    const manualCost = estimateP1VideoTokens({ template, duration: manualDuration, resolution });
    const manualTplLabel = TEMPLATE_CATALOG.find(item => item.id === template)?.name ?? template;
    clearError();
    if (!chargeTokens(manualCost, `Tạo video thủ công · ${manualTplLabel} (${manualDuration}s · ${resolution})`)) return;
    const renderEpoch = viewEpochRef.current;
    const renderSignal = beginAbortableRun();
    setBusy(true); setStage("production");
    try {
      const assetPaths = Object.fromEntries(assets.filter(asset => text(asset.asset_id) && text(asset.path)).map(asset => [text(asset.asset_id), text(asset.path)]));
      const effectiveRatio = template === "modular-saas" && !modularAllowPortrait ? "16:9" : ratio;
      const modularPayload = template === "modular-saas"
        ? (parsedKineticScript.value
          ? parsedKineticScript.value
          : (enabledModular.length
            ? { scenes: enabledModular.map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })) }
            : undefined))
        : undefined;
      const kineticPayload = template === "kinetic-promo"
        ? (parsedKineticScript.value
          ? parsedKineticScript.value
          : (enabledKinetic.length
            ? { scenes: enabledKinetic.map(({ id, type, narration, min_duration_s, pad_after_s, data }) => ({ id, type, narration, min_duration_s, pad_after_s, data })) }
            : undefined))
        : undefined;
      const stompPayload = template === "stomp-typo"
        ? (parsedKineticScript.value
          ? parsedKineticScript.value
          : (enabledStomp.length
            ? {
              scenes: enabledStomp.map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })),
              ...(stompVariation ? { variation: stompVariation } : {}),
            }
            : undefined))
        : undefined;
      const swissPayload = template === "swiss-lab"
        ? (parsedKineticScript.value
          ? parsedKineticScript.value
          : (enabledSwiss.length
            ? { scenes: enabledSwiss.map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })) }
            : undefined))
        : undefined;
      const created = await post<Json>(`products/${session.productId}/videos`, {
        pkb_version: session.pkbVersion,
        script_revision: session.scriptRevision,
        idempotency_key: idempotency("video"),
        render_profile: template,
        n8n_execution_id: "local-direct-runner",
        options: {
          template,
          language: effectiveScriptLanguage,
          transition: cap.usesTransition ? transition : "none",
          caption_style: cap.usesCaptionStyle ? captionStyle : "clean-minimal",
          aspect_ratio: effectiveRatio,
          resolution,
          tts_voice: cap.usesTtsVoice && (!cap.audioModeToggle || kineticAudioMode === "voiceover") && voice && voice !== "auto" ? voice : undefined,
          sfx_preset: sfxPreset || (template === "modular-saas" ? "ui-minimal" : (template === "kinetic-promo" || template === "stomp-typo" || template === "swiss-lab") ? "dramatic" : "subtle"),
          bgm_preset: bgmPreset || "none",
          use_elevenlabs_audio: (template === "modular-saas" || template === "stomp-typo" || template === "swiss-lab" || template === "kinetic-promo") ? sfxSource === "elevenlabs-fresh" : undefined,
          sfx_source: (template === "modular-saas" || template === "stomp-typo" || template === "swiss-lab" || template === "kinetic-promo") ? sfxSource : undefined,
          template_effects: true,
          include_product_demo: currentIncludeProductDemo,
          bg_color: cap.usesGenericColors ? bgColor : undefined,
          accent_color: cap.usesGenericColors ? accentColor : undefined,
          card_color: cap.usesGenericColors ? cardColor : undefined,
          product_name: name || undefined,
          website_url: url || undefined,
          asset_paths: assetPaths,
          kinetic_script: kineticPayload,
          modular_script: modularPayload,
          stomp_script: stompPayload,
          swiss_script: swissPayload,
          music_mv_script: template === "music-mv" && musicMvScript ? musicMvScript : undefined,
          explainer_script: template === "explainer-host" && explainerHostScript ? explainerHostScript : undefined,
          brand_ribbon_script: template === "brand-ribbon" && brandRibbonScript ? brandRibbonScript : undefined,
          light_grunge_script: template === "light-grunge" && lightGrungeScript ? lightGrungeScript : undefined,
          ...(template === "light-grunge" ? {
            audio_mode: kineticAudioMode,
            format_length: lightGrungeLength,
            language: resolveEffectiveScriptLanguage(lightGrungeLanguage, uiLanguage),
            palette_preset: lightGrungePalette,
            brand_accent: lightGrungeBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "brand-ribbon" ? {
            audio_mode: kineticAudioMode,
            format_length: brandRibbonLength,
            language: resolveEffectiveScriptLanguage(brandRibbonLanguage, uiLanguage),
            palette_preset: brandRibbonPalette,
            brand_accent: brandRibbonBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "explainer-host" ? {
            audio_mode: kineticAudioMode,
            format_length: explainerHostLength,
            language: resolveEffectiveScriptLanguage(explainerHostLanguage, uiLanguage),
            host_gender: explainerHostGender,
            brand_accent: explainerHostBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "music-mv" ? {
            music_source: musicMvSource,
            music_genre: musicMvGenre,
            custom_music_prompt: musicMvCustomPrompt.trim() || undefined,
            format_length: musicMvLength,
            language: musicMvLanguage,
            custom_audio_path: musicMvAudioPath || undefined,
            prefer_uploaded_lyrics_from_audio: musicMvPreferAudioLyrics,
            use_elevenlabs_audio: musicMvSource === "elevenlabs",
            brand_accent: musicMvBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "swiss-lab" ? {
            audio_mode: kineticAudioMode,
            palette_preset: swissPalette,
            tempo: swissTempo,
            format_length: swissLength,
            language: swissLanguage,
            vocal_tag: swissVocalTag,
            media_asset_ids: swissMediaIds.length ? swissMediaIds : undefined,
            brand_accent: swissBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "stomp-typo" ? {
            audio_mode: kineticAudioMode,
            palette_preset: stompPalette,
            tempo: stompTempo,
            format_length: stompLength,
            language: stompLanguage,
            vocal_tag: stompVocalTag,
            media_asset_ids: stompMediaIds.length ? stompMediaIds : undefined,
            brand_accent: stompBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "kinetic-promo" ? {
            theme_preset: kineticTheme,
            audio_mode: kineticAudioMode,
            media_asset_ids: kineticMediaIds.length ? kineticMediaIds : undefined,
            brand_accent: kineticBrandColor || detectedColors[0] || undefined,
          } : {}),
          ...(template === "modular-composer" ? {
            audio_mode: kineticAudioMode,
            format_length: modularLength,
            brand_accent: detectedColors[0] || undefined,
          } : {}),
          ...(template === "modular-saas" ? {
            audio_mode: kineticAudioMode,
            palette_preset: modularPalette,
            grid_texture: modularTexture,
            intro_style: modularIntro,
            outro_style: modularOutro,
            tempo: modularTempo,
            format_length: modularLength,
            media_asset_ids: modularMediaIds.length ? modularMediaIds : undefined,
            brand_accent: modularBrandColor || detectedColors[0] || undefined,
          } : {}),
          scene_order: cap.usesSceneEditor ? sceneDrafts.map(scene => scene.id) : undefined,
          scene_overrides: cap.usesSceneEditor ? Object.fromEntries(sceneDrafts.map(scene => [scene.id, {
            headline: scene.headline,
            badge: scene.badge,
            highlights: scene.highlights,
            subtitle: scene.subtitle,
            asset_id: scene.assetId,
            motion: scene.motion,
            layout: scene.layout && scene.layout !== "auto" ? scene.layout : undefined,
            stat_value: scene.statValue || undefined,
          }])) : undefined,
        },
      });
      const videoJobId = text(created.job_id);
      if (viewEpochRef.current !== renderEpoch) return;
      activeJobIdRef.current = videoJobId;
      save({ videoJobId }, renderEpoch);
      setStatus("Đã xếp hàng dựng. Runner dùng TTS + FFmpeg, tối đa 2 luồng CPU mỗi cảnh…");
      const job = await waitForJob(videoJobId, value => {
        if (viewEpochRef.current !== renderEpoch) return;
        setVideoJob(value);
        setStatus(value.status === "running" ? "Đang tạo giọng, dựng từng cảnh và chạy ffprobe QA…" : "Đang chờ runner local nhận tác vụ video…");
      }, renderSignal);
      if (viewEpochRef.current !== renderEpoch) return;
      activeJobIdRef.current = "";
      setVideoJob(job); setStage("done"); setStatus("Video đã dựng xong và đã chạy QA.");
    } catch (cause) {
      if (viewEpochRef.current !== renderEpoch || cause instanceof RunCancelledError) return;
      setError(message(cause));
    }
    finally {
      if (viewEpochRef.current === renderEpoch) {
        activeJobIdRef.current = "";
        setBusy(false);
      }
    }
  }

  function openSavedProject(target: Session) {
    viewEpochRef.current += 1;
    // Tách polling của dự án cũ (KHÔNG hủy job đang dựng ở backend) để dự án mới không bị dính trạng thái đang tạo video
    activeRunAbortRef.current?.abort();
    activeRunAbortRef.current = null;
    activeJobIdRef.current = "";
    localStorage.removeItem(P1_PENDING_OPEN_KEY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    sessionRef.current = target;
    designSuggestedForRef.current = "";
    setAutoRunning(false);
    setAutoPromptStep("none");
    setPendingAutoConfig(null);
    setAutoBatchTotal(1);
    setAutoBatchCurrent(1);
    setBusy(false);
    setError("");
    setStatus("");
    setAutoSubmittedUrl(target.url ?? "");
    setAutoCompletedVideos([]);
    setSession(target);
    window.dispatchEvent(new Event(P1_TITLE_EVENT));
    setUrl(target.url ?? ""); setOwnerContext(target.ownerContext ?? ""); setPreferences(target.preferences ?? "");
    setAudience(target.audience ?? ""); setVideoGoal(target.videoGoal ?? "brand");
    setManualLogin(target.manualLogin ?? false);
    setDiscoveryMode(target.discoveryMode ?? (target.manualLogin ? "authenticated" : "public"));
    setFeedback(target.revisionFeedback ?? ""); setDesignPalettes([]); setDesignSummary(""); setDetectedColors([]); setPreviewSceneIndex(0);
    setCrawlJob(null); setPkb(null); setScript(null); setVideoJob(null);
    resetChromeSessionState();
    void resume(target);
  }

  async function returnToScript() {
    if (!session.productId || !session.scriptRevision) return;
    const durationFailed = error.includes("TTS dài") || text(videoJob?.error).includes("TTS dài");
    save({ videoJobId: undefined, scriptApproved: false });
    setVideoJob(null);
    await loadScript(session.productId, session.scriptRevision);
    if (durationFailed) {
      setFeedback(P1_DURATION_REVISION_FEEDBACK);
      save({ videoJobId: undefined, scriptApproved: false, revisionFeedback: P1_DURATION_REVISION_FEEDBACK });
      setStatus("Đã điền sẵn yêu cầu rút kịch bản theo thời lượng TTS. Hãy bấm “Tạo revision mới”.");
    } else {
      setStatus("Bản đã duyệt được giữ nguyên. Hãy nhập phản hồi để AI tạo revision mới.");
    }
    setError("");
  }

  function retryProduction() {
    save({ videoJobId: undefined });
    setVideoJob(null); setStage("production");
    setStatus("Có thể đổi template, tỷ lệ hoặc độ phân giải rồi tạo một video job mới.");
  }

  async function deleteVideoJob(jobId?: string) {
    if (deletingVideoJobId) return;
    if (!jobId) {
      clearError();
      setVideoJob(null);
      setConfirmDeleteJobId(null);
      return;
    }
    setDeletingVideoJobId(jobId);
    setConfirmDeleteJobId(null);
    clearError();
    try {
      await api<void>(`jobs/${jobId}`, { method: "DELETE" });
      const remaining = autoCompletedVideos.filter(item => item.jobId !== jobId);
      setAutoCompletedVideos(remaining);
      if (session.videoJobId === jobId) {
        const nextJobId = remaining[remaining.length - 1]?.jobId;
        save({ videoJobId: nextJobId });
        setVideoJob(null);
        if (stage === "done" && !nextJobId) {
          setStage("production");
        }
      }
      setStatus(t("Đã xóa video.", "Video deleted."));
    } catch (cause) {
      setError(message(cause));
    } finally {
      setDeletingVideoJobId(null);
    }
  }

  function fillDurationFeedback() {
    setFeedback(P1_DURATION_REVISION_FEEDBACK);
    save({ revisionFeedback: P1_DURATION_REVISION_FEEDBACK });
  }

  function updateScene(id: string, patch: Partial<SceneDraft>) {
    setSceneDrafts(current => current.map(scene => scene.id === id ? { ...scene, ...patch } : scene));
  }

  function applyColors(nextBg: string, nextAccent: string, nextCard: string, nextTemplate: string = template) {
    setBgColor(nextBg);
    setAccentColor(nextAccent);
    setCardColor(nextCard);
    const next: VideoPreferences = {
      template: nextTemplate,
      ratio,
      resolution,
      transition,
      captionStyle,
      voice,
      sfxPreset,
      bgmPreset,
      bgColor: nextBg,
      accentColor: nextAccent,
      cardColor: nextCard,
    };
    localStorage.setItem(VIDEO_PREFS_KEY, JSON.stringify(next));
  }

  function changeTemplate(value: string) {
    const isPro = value === "offset-shadow" || value === "offset-shadow-lite" || value === "social-media" || value === "review-pro" || value === "kinetic-promo" || value === "modular-saas" || value === "stomp-typo" || value === "swiss-lab" || value === "short-countdown" || PRESET_LIBRARY_TEMPLATES.has(value) || value.startsWith("reels-");
    const defaults = TEMPLATE_DEFAULT_COLORS[value] ?? TEMPLATE_DEFAULT_COLORS["offset-shadow"];
    const fxDefaults = TEMPLATE_DEFAULT_EFFECTS[value] ?? TEMPLATE_DEFAULT_EFFECTS["offset-shadow"];
    const useTemplateDefaults = value === "social-media" || value === "offset-shadow-lite" || value === "review-pro" || value === "kinetic-promo" || value === "modular-saas" || value === "stomp-typo" || value === "swiss-lab" || PRESET_LIBRARY_TEMPLATES.has(value);
    const nextBg = useTemplateDefaults ? defaults.bg : (designPalettes.length ? bgColor : defaults.bg);
    const nextAccent = useTemplateDefaults ? defaults.accent : (designPalettes.length ? accentColor : defaults.accent);
    const nextCard = (value === "offset-shadow" || value === "social-media" || value === "offset-shadow-lite" || value === "kinetic-promo" || value === "modular-saas" || value === "stomp-typo" || value === "swiss-lab") ? "#FFFFFF" : (useTemplateDefaults ? defaults.card : (designPalettes.length ? cardColor : defaults.card));
    const nextSfx = fxDefaults.sfxPreset ?? sfxPreset;
    const cap = templateCapability(value);
    const nextRatio = cap.lockedRatio ?? cap.defaultRatio ?? (isPro ? "9:16" : ratio);
    const next: VideoPreferences = {
      template: value,
      ratio: nextRatio,
      resolution: isPro ? "1080p" : resolution,
      transition: fxDefaults.transition,
      captionStyle: fxDefaults.captionStyle,
      voice,
      sfxPreset: nextSfx,
      bgmPreset: fxDefaults.bgmPreset,
      bgColor: nextBg,
      accentColor: nextAccent,
      cardColor: nextCard,
    };
    setTemplate(next.template); setRatio(next.ratio); setResolution(next.resolution);
    setTransition(next.transition); setCaptionStyle(fxDefaults.captionStyle); setSfxPreset(nextSfx); setBgmPreset(fxDefaults.bgmPreset);
    setBgColor(nextBg); setAccentColor(nextAccent); setCardColor(nextCard);
    localStorage.setItem(VIDEO_PREFS_KEY, JSON.stringify(next));
  }

  function changeVideoPreference(patch: Partial<VideoPreferences>) {
    const next: VideoPreferences = { template, ratio, resolution, transition, captionStyle, voice, sfxPreset, bgmPreset, bgColor, accentColor, cardColor, ...patch };
    setTemplate(next.template); setRatio(next.ratio); setResolution(next.resolution); setTransition(next.transition);
    if (next.captionStyle) setCaptionStyle(next.captionStyle);
    if (next.voice) setVoice(next.voice);
    if (next.sfxPreset) setSfxPreset(next.sfxPreset);
    if (next.bgmPreset) setBgmPreset(next.bgmPreset);
    if (next.bgColor) setBgColor(next.bgColor);
    if (next.accentColor) setAccentColor(next.accentColor);
    if (next.cardColor) setCardColor(next.cardColor);
    localStorage.setItem(VIDEO_PREFS_KEY, JSON.stringify(next));
  }

  function moveScene(index: number, direction: -1 | 1) {
    setSceneDrafts(current => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  const selectedTemplateMeta = videoTemplates.find(item => item.id === template);
  const selectedTemplateName = selectedTemplateMeta
    ? t(selectedTemplateMeta.vi, selectedTemplateMeta.en)
    : (TEMPLATE_CATALOG.find(item => item.id === template)?.name ?? template);
  const selectedVoiceObj = videoVoices.find(item => item.id === voice);
  const selectedVoiceName = selectedVoiceObj ? t(selectedVoiceObj.vi, selectedVoiceObj.en) : t("Tự động", "Auto");
  const phaseMeta = AUTO_PHASE_META[autoPhase];
  const [minPct, maxPct] = phaseMeta.range;
  const autoProgressPct = autoPhase === "done"
    ? 100
    : Math.min(maxPct, Math.round(minPct + (maxPct - minPct) * (1 - Math.exp(-autoElapsedSec / 26))));
  const useAutoChatWorkspace =
    autoRunning ||
    autoPromptStep !== "none" ||
    (workflowMode === "automation" && stage !== "intake");
  const displayAutoUrl = autoSubmittedUrl || session.url || url;
  const autoLiveCaption = uiLanguage === "vi"
    ? ((status ? status.replace(/^Automation:\s*/i, "") : "") || phaseMeta.captionVi)
    : t(phaseMeta.captionVi, phaseMeta.captionEn);
  const validAutoUrl = (() => {
    try {
      normalizeSource(url);
      return true;
    } catch {
      return false;
    }
  })();

  const enteredAutoCount = Number(autoVideoCountInput ?? autoVideoCount);
  const validAutoCount = Number.isSafeInteger(enteredAutoCount) && enteredAutoCount >= 1 && enteredAutoCount <= MAX_AUTO_VIDEO_COUNT;
  const effectiveAutoCount = validAutoCount ? enteredAutoCount : autoVideoCount;

  function submitAutoChat(event: FormEvent) {
    event.preventDefault();
    if (autoRunning || busy) return;
    if (!validAutoCount) {
      setError(`Số lượng video xuất ra phải từ 1 đến ${MAX_AUTO_VIDEO_COUNT}.`);
      return;
    }
    let normalized: string;
    try {
      normalized = normalizeSource(url);
    } catch {
      setError("Nhập đường dẫn website hợp lệ (http:// hoặc https://) để tự động tạo video.");
      return;
    }
    const cap = templateCapability(template);
    const autoSfxSource = cap.audioModeToggle ? sfxSource : undefined;
    const autoEnt = checkExportEntitlement(studioUser?.planId, {
      template,
      resolution,
      count: effectiveAutoCount,
      voice: cap.audioModeToggle && kineticAudioMode === "music-sfx" ? undefined : voice,
      sfxSource: autoSfxSource,
      isAdmin: account?.role === "admin",
    });
    if (!autoEnt.allowed) {
      setUpgradeGate({ requiredPlan: autoEnt.requiredPlan, violations: autoEnt.violations });
      return;
    }
    const nextConfig: PendingAutoConfig = {
      targetUrl: normalized,
      targetTemplate: template,
      targetRatio: cap.lockedRatio ?? ratio,
      targetResolution: resolution,
      targetDuration: resolveTemplateDuration(template, requestedDuration),
      targetCount: effectiveAutoCount,
      targetVoice: voice,
      targetAudioMode: cap.audioModeToggle ? kineticAudioMode : undefined,
      targetSfxSource: cap.audioModeToggle ? sfxSource : undefined,
      targetScriptLanguage: effectiveScriptLanguage,
      targetGoal: videoGoal,
      targetAudience: audience,
      targetOwnerContext: ownerContext,
    };
    if (normalized !== (session.url || "").trim() || !session.pkbVersion) {
      clearError();
      setAutoSubmittedUrl(normalized);
      setPendingAutoConfig(nextConfig);
      setAutoPromptStep("ask_login");
      setStage("crawl");
      return;
    }
    void runAutomationPipeline(nextConfig);
  }

  function openManualStudio() {
    setAutoPromptStep("none");
    setWorkflowMode("manual");
    if (!session.productId) {
      setStage("intake");
    } else if (stage === "done" && session.scriptRevision) {
      retryProduction();
    }
  }

  if (useAutoChatWorkspace) {
    const autoCap = templateCapability(template);
    const effectiveAutoUiRatio = autoCap.lockedRatio ?? ratio;
    const effectiveAutoDuration = resolveTemplateDuration(template, requestedDuration);
    const autoTokenCost = estimateP1VideoTokens({
      template,
      duration: effectiveAutoDuration,
      resolution,
      count: effectiveAutoCount,
    });
    const insufficientAutoTokens = Boolean(studioUser && autoTokenCost > studioUser.tokens);
    const accountPaused = Boolean(studioUser && !studioUser.active);
    const hasActiveBackendJob =
      crawlJob?.status === "queued" || crawlJob?.status === "running" ||
      videoJob?.status === "queued" || videoJob?.status === "running";
    const showCompletedVideo = !autoRunning && stage === "done" && Boolean(videoJob) && Boolean(qa.passed) && Boolean(session.videoJobId);
    const showAutoError = !autoRunning && !resumingProject && !session.loginRequired && (Boolean(error) || (stage === "done" && Boolean(videoJob) && !qa.passed));
    const showGeneratingFrame = autoRunning || hasActiveBackendJob;
    const showAutoPaused = autoPromptStep === "none" && !session.loginRequired && !resumingProject && !showGeneratingFrame && !showCompletedVideo && !showAutoError && autoCompletedVideos.length === 0;
    const isActiveTileVertical = effectiveAutoUiRatio === "9:16";
    const activePendingConfig: PendingAutoConfig = {
      targetUrl: (() => {
        try {
          return normalizeSource(url);
        } catch {
          return pendingAutoConfig?.targetUrl || url.trim();
        }
      })(),
      targetTemplate: template,
      targetRatio: effectiveAutoUiRatio,
      targetResolution: resolution,
      targetDuration: effectiveAutoDuration,
      targetCount: effectiveAutoCount,
      targetVoice: voice,
      targetAudioMode: autoCap.audioModeToggle ? kineticAudioMode : pendingAutoConfig?.targetAudioMode,
      targetSfxSource: autoCap.audioModeToggle
        ? sfxSource
        : pendingAutoConfig?.targetSfxSource,
      targetScriptLanguage: effectiveScriptLanguage,
      targetIncludeProductDemo: pendingAutoConfig?.targetIncludeProductDemo,
      targetGoal: pendingAutoConfig?.targetGoal ?? videoGoal,
      targetAudience: pendingAutoConfig?.targetAudience ?? audience,
      targetOwnerContext: ownerContext.trim() || pendingAutoConfig?.targetOwnerContext || "",
    };

    const galleryVideos = (() => {
      const items = [...autoCompletedVideos];
      if (showCompletedVideo && session.videoJobId && !items.some(item => item.jobId === session.videoJobId)) {
        items.push({
          jobId: session.videoJobId,
          templateName: selectedTemplateName,
          ratio: text(manifest.aspect_ratio, text(manifest.ratio, effectiveAutoUiRatio)),
          resolution: text(manifest.resolution, resolution),
          duration: String(manifest.duration_s ?? requestedDuration),
        });
      }
      return items;
    })();

    const allVertical =
      galleryVideos.every(item => item.ratio === "9:16") &&
      (!showGeneratingFrame || isActiveTileVertical) &&
      (galleryVideos.length > 0 || isActiveTileVertical);

    function handleAutoTemplateChange(nextTpl: string) {
      setTemplate(nextTpl);
      const nextCap = templateCapability(nextTpl);
      const nextRatio = nextCap.lockedRatio ?? nextCap.defaultRatio;
      if (nextRatio) setRatio(nextRatio);
      setRequestedDuration(nextCap.defaultDuration);
      const nextLen = resolveTemplateFormatLength(nextTpl, nextCap.defaultDuration);
      if (nextTpl === "kinetic-promo" && (nextLen === "fast" || nextLen === "standard" || nextLen === "full")) setKineticLength(nextLen);
      if (nextTpl === "modular-saas" && (nextLen === "short" || nextLen === "standard" || nextLen === "full")) setModularLength(nextLen);
      if (nextTpl === "stomp-typo" && (nextLen === "teaser" || nextLen === "ads" || nextLen === "showcase")) setStompLength(nextLen);
      if (nextTpl === "swiss-lab" && (nextLen === "fast" || nextLen === "standard" || nextLen === "full")) setSwissLength(nextLen);
    }

    function handleAutoDurationChange(nextSeconds: number) {
      setRequestedDuration(nextSeconds);
      const nextLen = resolveTemplateFormatLength(template, nextSeconds);
      if (template === "kinetic-promo" && (nextLen === "fast" || nextLen === "standard" || nextLen === "full")) setKineticLength(nextLen);
      if (template === "modular-saas" && (nextLen === "short" || nextLen === "standard" || nextLen === "full")) setModularLength(nextLen);
      if (template === "stomp-typo" && (nextLen === "teaser" || nextLen === "ads" || nextLen === "showcase")) setStompLength(nextLen);
      if (template === "swiss-lab" && (nextLen === "fast" || nextLen === "standard" || nextLen === "full")) setSwissLength(nextLen);
    }

    return <div className="chat-workspace local-p1-auto-workspace" ref={autoScrollRef}>
      <div className="chat-conversation" aria-label={t("Không gian tạo video tự động", "Automatic video workspace")}>
        <div className="conversation-content local-p1-auto-canvas">
          {displayAutoUrl && (
            <div className="local-p1-auto-prompt-row">
              <div className="user-message local-p1-auto-user-bubble">
                <a href={displayAutoUrl} target="_blank" rel="noreferrer">{displayAutoUrl}</a>
                {ownerContext.trim() && <p>{ownerContext.trim()}</p>}
                <div className="local-p1-meta-chips local-p1-auto-chips">
                  <span>{selectedTemplateName}</span>
                  <span>{effectiveAutoUiRatio}</span>
                  <span>~{effectiveAutoDuration}s</span>
                  {autoBatchTotal > 1 && <span>{autoBatchTotal} {t("video", "video")}</span>}
                  <span>{getUiLanguageLabel(effectiveScriptLanguage)}</span>
                  {!autoCap.usesTtsVoice && autoCap.audioBadge && <span>{template === "music-mv" ? t("Nhạc AI / Upload", "AI / Upload Music") : t("Chỉ nhạc + SFX", "Music + SFX only")}</span>}
                  {autoCap.audioModeToggle && <span>{kineticAudioMode === "voiceover" ? t("Giọng đọc + Nhạc", "Voiceover + Music") : t("Nhạc + SFX", "Music + SFX")}</span>}
                </div>
              </div>
            </div>
          )}

          {autoPromptStep === "ask_login" && !autoRunning && (
            <div className="local-p1-auto-chat-thread" aria-live="polite">
              <div className="local-p1-auto-chat-msg">
                <p>{t("Website này có cần đăng nhập không?", "Does this website require login?")}</p>
                <div className="local-p1-auto-quick-replies">
                  <button
                    type="button"
                    className="local-p1-auto-reply-pill"
                    disabled={busy || !activePendingConfig.targetUrl}
                    onClick={() => {
                      setAutoPromptStep("none");
                      setDiscoveryMode("public");
                      setManualLogin(false);
                      void runAutomationPipeline(activePendingConfig);
                    }}
                  >
                    {t("Không cần đăng nhập", "No login needed")}
                  </button>
                  <button
                    type="button"
                    className="local-p1-auto-reply-pill"
                    disabled={busy || !activePendingConfig.targetUrl}
                    onClick={() => {
                      setAutoPromptStep("none");
                      void startAuthenticatedAutomation(
                        activePendingConfig.targetUrl,
                        activePendingConfig.targetOwnerContext ?? "",
                      );
                    }}
                  >
                    {t("Cần đăng nhập", "Login required")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {autoPromptStep === "none" && Boolean(session.loginRequired) && !autoRunning && (
            <div className="local-p1-auto-chat-thread" aria-live="polite">
              <div className="local-p1-auto-chat-msg is-past">
                <p>{t("Website này có cần đăng nhập không?", "Does this website require login?")}</p>
              </div>
              <div className="local-p1-auto-prompt-row">
                <span className="user-message local-p1-auto-chat-user-chip">
                  {t("Cần đăng nhập", "Login required")}
                </span>
              </div>
              <div className="local-p1-auto-chat-msg">
                <p>
                  {aiTourRunning
                    ? t("Đang tự động quay giao diện & thu thập dữ liệu trên Chrome…", "Automatically recording UI & collecting data in Chrome…")
                    : busy && !browserOpen
                      ? t("Đang mở Chrome thật để bạn đăng nhập…", "Opening real Chrome for you to sign in…")
                      : browserOpen
                        ? t(
                            "Chrome đã mở. Hãy đăng nhập và vào đúng trang sản phẩm, rồi bấm nút bên dưới để hệ thống tự thao tác quay giao diện và dựng video.",
                            "Chrome is open. Sign in and open the product page, then click below so the system can explore, record, and auto-create your video.",
                          )
                        : t(
                            "Bấm mở Chrome để đăng nhập vào website, sau đó bấm tiếp tục chạy tự động.",
                            "Open Chrome to sign in to the website, then continue automatic video creation.",
                          )}
                </p>
                {error && (
                  <p className="local-p1-auto-chat-error" role="alert">{error}</p>
                )}
                <div className="local-p1-auto-quick-replies">
                  <button
                    type="button"
                    className="local-p1-auto-reply-pill is-primary"
                    disabled={busy || aiTourRunning || !browserOpen}
                    onClick={() => void finishLogin()}
                  >
                    {(busy || aiTourRunning) && <span className="local-p1-spinner" aria-hidden="true" />}
                    {t("Đã đăng nhập, chạy tự động", "Signed in, run automatically")}
                  </button>
                  <button
                    type="button"
                    className="local-p1-auto-reply-pill"
                    disabled={busy || aiTourRunning}
                    onClick={() => void openLogin()}
                  >
                    {browserOpen ? t("Mở lại Chrome", "Reopen Chrome") : t("Mở Chrome thật", "Open real Chrome")}
                  </button>
                  <button
                    type="button"
                    className="local-p1-auto-reply-back"
                    disabled={busy || aiTourRunning}
                    onClick={() => {
                      resetChromeSessionState();
                      save({ loginRequired: false, autoContinueAfterLogin: false });
                      clearError();
                      setAutoPromptStep("ask_login");
                    }}
                  >
                    <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{t("Chọn lại", "Choose again")}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <section className="local-p1-auto-stage-wrap" aria-label={t("Danh sách video tự động", "Generated video list")}>
            <div className={`local-p1-auto-tile-grid ${allVertical ? "is-vertical-grid" : "is-landscape-grid"}`}>
              {galleryVideos.map(item => {
                const vertical = item.ratio === "9:16";
                return (
                  <article className="local-p1-auto-tile" key={item.jobId}>
                    <div className={`local-p1-auto-frame ${vertical ? "is-vertical" : "is-landscape"}`}>
                      <video
                        className="local-p1-auto-video"
                        controls
                        playsInline
                        preload="metadata"
                        src={p1MediaUrl(`/api/p1/jobs/${item.jobId}/video`, accessToken)}
                      />
                    </div>
                    <div className="local-p1-auto-tile-meta">
                      <span className="local-p1-auto-tile-caption">{item.templateName} · {item.ratio} · {item.duration}s</span>
                      <div className="local-p1-auto-tile-links">
                        <a href={p1MediaUrl(`/api/p1/jobs/${item.jobId}/video`, accessToken)} download={`reviewlab-p1-${item.jobId}.mp4`} title={t("Tải video MP4", "Download MP4 video")}>
                          <Download size={12} aria-hidden="true" />
                          {t("Tải", "Download")}
                        </a>
                        <button type="button" onClick={openManualStudio} title={t("Mở chế độ thủ công", "Manual studio")}>
                          <SlidersHorizontal size={12} aria-hidden="true" />
                          {t("Chỉnh", "Edit")}
                        </button>
                        <button
                          type="button"
                          className={`local-p1-delete-link ${confirmDeleteJobId === item.jobId ? "is-confirm" : ""}`}
                          disabled={deletingVideoJobId === item.jobId}
                          onClick={() => {
                            if (confirmDeleteJobId === item.jobId) {
                              void deleteVideoJob(item.jobId);
                            } else {
                              setConfirmDeleteJobId(item.jobId);
                            }
                          }}
                          onBlur={() => {
                            if (confirmDeleteJobId === item.jobId) setConfirmDeleteJobId(null);
                          }}
                          title={t("Xóa video này", "Delete this video")}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                          {deletingVideoJobId === item.jobId
                            ? t("Đang xóa…", "Deleting…")
                            : confirmDeleteJobId === item.jobId
                              ? t("Xác nhận?", "Confirm?")
                              : t("Xóa", "Delete")}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

              {showGeneratingFrame && (
                <article className="local-p1-auto-tile" aria-live="polite">
                  <div className={`local-p1-auto-frame ${isActiveTileVertical ? "is-vertical" : "is-landscape"} is-generating`}>
                    <Wave3DCanvas paused={autoMotionPaused} theme={theme} className="local-p1-auto-wave" />

                    <button
                      type="button"
                      className="local-p1-auto-motion-btn"
                      onClick={() => setAutoMotionPaused(prev => !prev)}
                      aria-label={autoMotionPaused ? t("Phát hiệu ứng lưới sóng", "Resume wave animation") : t("Tạm dừng hiệu ứng lưới sóng", "Pause wave animation")}
                      title={autoMotionPaused ? t("Phát hiệu ứng lưới sóng", "Resume wave animation") : t("Tạm dừng hiệu ứng lưới sóng", "Pause wave animation")}
                    >
                      {autoMotionPaused ? <Play size={11} aria-hidden="true" /> : <Pause size={11} aria-hidden="true" />}
                    </button>

                    <div className="local-p1-auto-minimal-foot" role="status">
                      <span className="local-p1-auto-minimal-label">
                        {autoBatchTotal > 1 ? `${t("Đang tạo…", "Creating…")} ${autoBatchCurrent}/${autoBatchTotal}` : t("Đang tạo…", "Creating…")}
                      </span>
                      <span className="local-p1-auto-minimal-pct">{autoProgressPct}%</span>
                    </div>

                    <progress
                      className="local-p1-auto-progress"
                      value={autoProgressPct}
                      max={100}
                      aria-label={t("Tiến độ tạo video", "Video generation progress")}
                    />
                  </div>
                  <div className="local-p1-auto-tile-meta">
                    <span className="local-p1-auto-tile-caption" title={autoLiveCaption}>{autoLiveCaption}</span>
                    <div className="local-p1-auto-tile-right">
                      <span className="local-p1-auto-tile-time">{formatClock(autoElapsedSec)}</span>
                      <button
                        type="button"
                        className="local-p1-stop-btn"
                        onClick={() => void stopActiveRun()}
                        disabled={stoppingRun}
                        title={t("Dừng", "Stop")}
                      >
                        <Square size={10} fill="currentColor" aria-hidden="true" />
                        <span>{stoppingRun ? t("Đang dừng…", "Stopping…") : t("Dừng", "Stop")}</span>
                      </button>
                    </div>
                  </div>
                </article>
              )}

              {showAutoPaused && (
                <article className="local-p1-auto-tile">
                  <div className={`local-p1-auto-frame ${isActiveTileVertical ? "is-vertical" : "is-landscape"}`}>
                    <Wave3DCanvas paused theme={theme} className="local-p1-auto-wave is-dim" />
                    <div className="local-p1-auto-state-overlay" role="status" aria-live="polite">
                      <p>{session.pkbVersion ? t("Đã có dữ liệu sản phẩm. Tiếp tục dựng video ngay?", "Product data is ready. Continue rendering video now?") : t("Phiên đã tạm dừng.", "Session paused.")}</p>
                      <div className="local-p1-auto-frame-actions">
                        <button
                          type="button"
                          className="primary-button local-p1-auto-mini-btn"
                          disabled={busy || !validAutoUrl || !validAutoCount}
                          onClick={() => void runAutomationPipeline({
                            targetUrl: normalizeSource(url),
                            targetTemplate: template,
                            targetRatio: effectiveAutoUiRatio,
                            targetResolution: resolution,
                            targetDuration: requestedDuration,
                            targetCount: effectiveAutoCount,
                            targetVoice: voice,
                            targetScriptLanguage: effectiveScriptLanguage,
                            targetGoal: videoGoal,
                            targetAudience: audience,
                            targetOwnerContext: ownerContext,
                          })}
                        >
                          {t("Tiếp tục", "Continue")}
                        </button>
                        <button type="button" className="secondary-button local-p1-auto-mini-btn" onClick={openManualStudio} disabled={busy}>
                          {t("Thủ công", "Manual")}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {showAutoError && (
                <article className="local-p1-auto-tile">
                  <div className={`local-p1-auto-frame ${isActiveTileVertical ? "is-vertical" : "is-landscape"}`}>
                    <div className="local-p1-auto-state-overlay is-error" role="alert">
                      <strong>{t("Chưa thể tạo video", "Could not create video")}</strong>
                      <p>{error || t("Video chưa đạt kiểm tra đầu ra.", "Video did not pass output QA.")}</p>
                      <div className="local-p1-auto-frame-actions">
                        <button
                          type="button"
                          className="primary-button local-p1-auto-mini-btn"
                          disabled={busy || !validAutoUrl || !validAutoCount}
                          onClick={() => void runAutomationPipeline({
                            targetUrl: normalizeSource(url),
                            targetTemplate: template,
                            targetRatio: effectiveAutoUiRatio,
                            targetResolution: resolution,
                            targetDuration: requestedDuration,
                            targetCount: effectiveAutoCount,
                            targetVoice: voice,
                            targetScriptLanguage: effectiveScriptLanguage,
                            targetGoal: videoGoal,
                            targetAudience: audience,
                            targetOwnerContext: ownerContext,
                          })}
                        >
                          {t("Thử lại", "Retry")}
                        </button>
                        <button type="button" className="secondary-button local-p1-auto-mini-btn" onClick={openManualStudio} disabled={busy}>
                          {t("Thủ công", "Manual")}
                        </button>
                        <button
                          type="button"
                          className="secondary-button local-p1-auto-mini-btn local-p1-danger-btn"
                          onClick={() => void deleteVideoJob(session.videoJobId)}
                          disabled={busy || Boolean(deletingVideoJobId)}
                          title={t("Xóa video bị lỗi", "Delete failed video")}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                          {deletingVideoJobId ? t("Đang xóa…", "Deleting…") : t("Xóa video lỗi", "Delete")}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}
            </div>
          </section>
        </div>
      </div>

      <div className="chat-dock">
        <TemplatePickerTray
          open={templatePickerOpen}
          value={template}
          options={TEMPLATE_CATALOG.map(item => {
            const meta = videoTemplates.find(v => v.id === item.id);
            return {
              id: item.id,
              name: meta ? t(meta.vi, meta.en) : item.name,
            };
          })}
          onSelect={nextId => handleAutoTemplateChange(nextId)}
          onClose={() => setTemplatePickerOpen(false)}
        />
        <form onSubmit={submitAutoChat} className="chat-composer local-p1-quick-intake" aria-label={t("Tạo video tự động", "Create video")}>
          <fieldset disabled={autoRunning || busy}>
            <div className="composer-top-strip">
              <label className="composer-strip-control">
                <span>{t("Khung hình", "Frame")}</span>
                <select
                  aria-label={t("Tỷ lệ khung hình", "Aspect ratio")}
                  value={effectiveAutoUiRatio}
                  disabled={Boolean(autoCap.lockedRatio)}
                  onChange={event => setRatio(event.target.value)}
                >
                  {p1AspectRatios.map(item => (
                    <option key={item} value={item}>
                      {autoCap.lockedRatio === item ? `${item} (${t("cố định", "fixed")})` : item}
                    </option>
                  ))}
                </select>
              </label>

              {!autoCap.usesTtsVoice ? (
                <span className="composer-strip-control composer-voice-control" title={autoCap.audioBadge}>
                  <AudioLines size={13} aria-hidden="true" />
                  <span>{t("Nhạc AI / Upload", "AI / Upload Music")}</span>
                </span>
              ) : (
                <AudioConfigPopover
                  voice={voice}
                  onVoiceChange={nextVoice => setVoice(nextVoice)}
                  supportsMusicSfxToggle={Boolean(autoCap.audioModeToggle)}
                  audioMode={kineticAudioMode}
                  onAudioModeChange={setKineticAudioMode}
                  sfxSource={sfxSource}
                  onSfxSourceChange={setSfxSource}
                  t={t}
                />
              )}

              <label className="composer-strip-control">
                <span>{t("Ngôn ngữ", "Language")}</span>
                <select
                  aria-label={t("Ngôn ngữ kịch bản", "Script language")}
                  value={effectiveScriptLanguage}
                  onChange={event => {
                    const nextLang = normalizeUiLanguage(event.target.value);
                    setScriptLanguageChoice(nextLang);
                    setSwissLanguage(nextLang);
                    setStompLanguage(nextLang);
                    setBrandRibbonLanguage(nextLang);
                    setLightGrungeLanguage(nextLang);
                    setExplainerHostLanguage(nextLang);
                    setMusicMvLanguage(nextLang);
                  }}
                >
                  {scriptLanguageOptions.map(opt => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <span className="composer-strip-cost local-p1-auto-dock-state" aria-live="polite" title={`${number(autoTokenCost)} token`}>
                {number(autoTokenCost)} <span>token</span>
              </span>
            </div>

            <div className="composer-dock-card">
            <div className="composer-input-surface">
              <div className="chat-input-area">
                <div className="composer-url-row">
                  <label className="sr-only" htmlFor="auto-source-url">{t("Link sản phẩm", "Paste a product link · required")}</label>
                  <input
                    id="auto-source-url"
                    type="text"
                    inputMode="url"
                    value={url}
                    onChange={event => setUrl(event.target.value)}
                    placeholder={t("Dán link sản phẩm để AI tự động tạo video…", "Paste a product link for AI auto video…")}
                    required
                  />
                </div>
                <label className="sr-only" htmlFor="auto-note">{t("Ghi chú thêm cho AI", "Optional note for AI: highlights, style, audience…")}</label>
                <input
                  id="auto-note"
                  type="text"
                  className="local-p1-auto-note-input"
                  value={ownerContext}
                  maxLength={500}
                  onChange={event => setOwnerContext(event.target.value)}
                  placeholder={t("Ghi chú thêm cho AI (tùy chọn): điểm nhấn, phong cách, khán giả…", "Optional note for AI: highlights, style, audience…")}
                />
              </div>

              <div className="compact-composer-actions">
                <div className="attachment-action">
                  <button type="button" className="composer-custom-button" onClick={openManualStudio} disabled={autoRunning}>
                    {t("Chỉnh thủ công", "Manual studio")} ↗
                  </button>
                </div>
                <div className="compact-build-controls">
                  <span className="composer-auto-badge">{t("Automation", "Automation")}</span>
                  <button
                    type="submit"
                    className="compact-send-button"
                    aria-label={autoRunning ? t("Đang tạo…", "Creating…") : effectiveAutoCount > 1 ? `Tự động tạo ${effectiveAutoCount} video (${autoTokenCost.toLocaleString("vi-VN")} token)` : `Tự động tạo video (${autoTokenCost.toLocaleString("vi-VN")} token)`}
                    title={effectiveAutoCount > 1 ? `Tự động tạo ${effectiveAutoCount} video · ${autoTokenCost.toLocaleString("vi-VN")} token` : `Tự động tạo video · ${autoTokenCost.toLocaleString("vi-VN")} token`}
                    disabled={autoRunning || busy || !validAutoUrl || !validAutoCount || insufficientAutoTokens || accountPaused}
                  >
                    {autoRunning ? <span className="local-p1-spinner" aria-hidden="true" /> : <Zap size={13} fill="currentColor" aria-hidden="true" />}
                    <span>{autoRunning ? (autoBatchTotal > 1 ? `${t("Đang tạo…", "Creating…")} ${autoBatchCurrent}/${autoBatchTotal}` : t("Đang tạo…", "Creating…")) : t("Tự động", "Auto run")}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="composer-bottom-strip">
              <label className="composer-strip-control composer-count-control" title={`Số lượng biến thể video tạo lần lượt (1–${MAX_AUTO_VIDEO_COUNT})`}>
                <span>{t("Số lượng", "Count")}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_AUTO_VIDEO_COUNT}
                  step={1}
                  required
                  aria-label={t("Số lượng", "Count")}
                  value={autoVideoCountInput ?? autoVideoCount}
                  onFocus={() => setAutoVideoCountInput(String(autoVideoCount))}
                  onBlur={() => setAutoVideoCountInput(null)}
                  onChange={event => {
                    const raw = event.target.value;
                    setAutoVideoCountInput(raw);
                    const parsed = Number(raw);
                    if (Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= MAX_AUTO_VIDEO_COUNT) {
                      setAutoVideoCount(parsed);
                    }
                  }}
                />
                <span>{t("video", "video")}</span>
              </label>
              <label className="composer-strip-control">
                <span>{t("Template", "Template")}</span>
                <TemplatePickerTrigger
                  templateName={selectedTemplateName}
                  open={templatePickerOpen}
                  ariaLabel={t("Template", "Template")}
                  onClick={() => setTemplatePickerOpen(prev => !prev)}
                />
              </label>
              <label className="composer-strip-control">
                <span>{t("Thời gian", "Duration")}</span>
                <select aria-label={t("Thời gian", "Duration")} value={effectiveAutoDuration} onChange={event => handleAutoDurationChange(Number(event.target.value))}>
                  {autoCap.durationOptions.map(opt => (
                    <option key={opt.seconds} value={opt.seconds}>{t(opt.labelVi, opt.labelEn)}</option>
                  ))}
                </select>
              </label>
              <label className="composer-strip-control">
                <span>{t("Chất lượng", "Quality")}</span>
                <select aria-label={t("Chất lượng", "Quality")} value={resolution} onChange={event => setResolution(event.target.value)}>
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                </select>
              </label>
            </div>
            </div>
          </fieldset>
        </form>
        {!validAutoCount && (
          <p role="alert" className="studio-error">
            {t(`Số lượng video xuất ra phải từ 1 đến ${MAX_AUTO_VIDEO_COUNT}.`, `Video count must be between 1 and ${MAX_AUTO_VIDEO_COUNT}.`)}
          </p>
        )}
        {insufficientAutoTokens && studioUser && (
          <p role="alert" className="studio-error">
            {t(`Không đủ token (cần ${number(autoTokenCost)} token, hiện còn ${number(studioUser.tokens)} token).`, `Insufficient tokens (need ${number(autoTokenCost)}, have ${number(studioUser.tokens)}).`)}
          </p>
        )}
        {accountPaused && (
          <p role="alert" className="studio-error">
            {t("Tài khoản đang tạm dừng, không thể tạo video.", "Account is paused and cannot create videos.")}
          </p>
        )}
      </div>
    </div>;
  }

  return <div className="local-p1">
    {session.productId && stage !== "intake" && (
      <div className="local-p1-topbar">
        <button
          type="button"
          className="secondary-button local-p1-icon-btn local-p1-reload-btn"
          onClick={() => void resume()}
          disabled={busy}
          title={`${t("Tải lại trạng thái", "Reload status")} (${session.productId.slice(0, 8)})`}
        >
          <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
          {t("Tải lại trạng thái", "Reload status")}
        </button>
      </div>
    )}

    <nav className="local-p1-stepper-nav" aria-label={t("Tiến trình tạo video", "Video creation steps")}>
      <ol className="local-p1-steps">
        {stages.map(([key, labelVi, labelEn], index) => {
          const isDone = index < stageIndex;
          const isActive = index === stageIndex;
          return <li key={key} className={isDone ? "done" : isActive ? "active" : ""} aria-current={isActive ? "step" : undefined}>
            <span aria-hidden="true">{isDone ? <Check size={12} strokeWidth={2.7} /> : index + 1}</span>
            <small>{t(labelVi, labelEn)}</small>
          </li>;
        })}
      </ol>
    </nav>

    {status && <p className="local-p1-status" role="status" aria-live="polite">{busy && <span className="local-p1-spinner" aria-hidden="true" />} {status}</p>}
    {error && <div className="local-p1-error" role="alert">
      <strong>{t("Chưa thể tiếp tục", "Cannot continue")}</strong><p>{error}</p>
      <div className="local-p1-error-actions">
        {workflowMode === "automation" && url.trim() && stage !== "done" && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => void runAutomationPipeline({
              targetUrl: url,
              targetTemplate: template,
              targetRatio: ratio,
              targetResolution: resolution,
              targetDuration: requestedDuration,
              targetCount: effectiveAutoCount,
              targetVoice: voice,
              targetScriptLanguage: effectiveScriptLanguage,
              targetGoal: videoGoal,
              targetAudience: audience,
              targetOwnerContext: ownerContext,
            })}
            disabled={busy}
          >
            {t("Thử chạy Automation lại", "Retry Automation")}
          </button>
        )}
        {stage === "production" && session.videoJobId && error.includes("icon Lucide") && <button type="button" className="secondary-button" onClick={retryProduction} disabled={busy}>{t("Thử dựng lại video", "Retry video render")}</button>}
        {stage === "production" && session.scriptRevision && <button type="button" className="secondary-button" onClick={() => void returnToScript()} disabled={busy}>{t("Quay lại sửa kịch bản", "Back to edit script")}</button>}
      </div>
    </div>}

    {stage === "intake" && <section className="local-p1-card local-p1-intake-card">
      <div className="local-p1-card-title">
        <span aria-hidden="true">1</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Cấu hình thu thập sản phẩm", "Product discovery setup")}</h2>
          <p>{t("Xác nhận quyền truy cập và định hướng nội dung để AI tạo kịch bản chính xác nhất.", "Confirm website access and content direction so AI writes an accurate script.")}</p>
        </div>
      </div>
      <form className="local-p1-form" onSubmit={start}>
        {entryUrl ? (
          <div className="local-p1-url-banner">
            <span className="local-p1-url-icon" aria-hidden="true"><Globe size={15} strokeWidth={2} /></span>
            <strong className="local-p1-url-value">{url}</strong>
            <div className="local-p1-meta-chips">
              <span>{selectedTemplateName}</span>
              <span>{templateCapability(template).lockedRatio ?? ratio}</span>
              <span>~{requestedDuration}s</span>
              <span>{getUiLanguageLabel(effectiveScriptLanguage)}</span>
              <span>
                {!templateCapability(template).usesTtsVoice
                  ? (template === "music-mv" ? t("Nhạc AI / Upload", "AI / Upload Music") : t("Chỉ nhạc + SFX", "Music + SFX only"))
                  : templateCapability(template).audioModeToggle && kineticAudioMode === "music-sfx"
                    ? t("Nhạc + SFX", "Music + SFX")
                    : selectedVoiceName}
              </span>
            </div>
          </div>
        ) : (
          <label className="local-p1-field">
            <span>{t("Link website sản phẩm", "Product website link")} <b aria-hidden="true">*</b></span>
            <input
              type="url"
              name="website_url"
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              value={url}
              onChange={event => setUrl(event.target.value)}
              placeholder="https://your-product.com"
            />
          </label>
        )}

        <fieldset className="local-p1-discovery-modes">
          <legend>{t("Quyền truy cập website", "Website access")}</legend>
          <button type="button" className={discoveryMode === "public" ? "active" : ""} aria-pressed={discoveryMode === "public"} onClick={() => { setDiscoveryMode("public"); setManualLogin(false); }}>
            <span className="local-p1-mode-ico" aria-hidden="true"><Globe size={15} strokeWidth={2} /></span>
            <div className="local-p1-mode-copy">
              <strong>{t("Website công khai", "Public website")}</strong>
              <span>{t("Tự động đọc nội dung và chụp màn hình các trang công khai.", "Automatically read content and capture screenshots of public pages.")}</span>
            </div>
            <i className="local-p1-radio-dot" aria-hidden="true" />
          </button>
          <button type="button" className={discoveryMode === "authenticated" ? "active" : ""} aria-pressed={discoveryMode === "authenticated"} onClick={() => { setDiscoveryMode("authenticated"); setManualLogin(true); }}>
            <span className="local-p1-mode-ico" aria-hidden="true"><Lock size={15} strokeWidth={2} /></span>
            <div className="local-p1-mode-copy">
              <strong>{t("Cần đăng nhập", "Login required")}</strong>
              <span>{t("Mở trình duyệt để bạn tự đăng nhập/OTP trước khi thu thập.", "Open a browser so you can sign in / enter OTP before collecting.")}</span>
            </div>
            <i className="local-p1-radio-dot" aria-hidden="true" />
          </button>
        </fieldset>

        <fieldset className="local-p1-discovery-modes">
          <legend>{t("Chế độ cào dữ liệu đầu vào (Research 2 lần)", "Input crawling mode (2-pass Research)")}</legend>
          <button type="button" className={enableResearch ? "active" : ""} aria-pressed={enableResearch} onClick={() => setEnableResearch(true)}>
            <span className="local-p1-mode-ico" aria-hidden="true"><Layers size={15} strokeWidth={2} /></span>
            <div className="local-p1-mode-copy">
              <strong>{t("Cào 2 lần: Máy + AI Research (Khuyên dùng)", "2-pass crawl: Direct + AI Research (Recommended)")}</strong>
              <span>{t("Lần 1 cào trực tiếp từ máy (ưu tiên giữ nguyên) + Lần 2 Research web & trang phụ bổ sung phần thiếu.", "Pass 1 crawls directly on-device (preserved first) + Pass 2 web & subpage research fills missing facts.")}</span>
            </div>
            <i className="local-p1-radio-dot" aria-hidden="true" />
          </button>
          <button type="button" className={!enableResearch ? "active" : ""} aria-pressed={!enableResearch} onClick={() => setEnableResearch(false)}>
            <span className="local-p1-mode-ico" aria-hidden="true"><Globe size={15} strokeWidth={2} /></span>
            <div className="local-p1-mode-copy">
              <strong>{t("Cào 1 lần (Chỉ trực tiếp từ máy)", "1-pass crawl (Direct only)")}</strong>
              <span>{t("Chỉ lấy dữ liệu Crawl4AI trực tiếp trên website, không chạy lượt Research bổ sung.", "Only crawl directly on the website without running the extra AI Research pass.")}</span>
            </div>
            <i className="local-p1-radio-dot" aria-hidden="true" />
          </button>
        </fieldset>

        {enableResearch && (
          <div className="local-p1-research-intake">
            <div className="local-p1-grid">
              <label className="local-p1-field">
                <span>{t("Trọng tâm Research thêm", "Additional research focus")} <small>({t("tùy chọn", "Optional")})</small></span>
                <input
                  name="research_focus"
                  maxLength={1000}
                  value={researchFocus}
                  onChange={event => setResearchFocus(event.target.value)}
                  placeholder={t("VD: so sánh gói giá, điểm mạnh nổi bật, hạn chế, đối tượng dùng…", "e.g. compare pricing plans, key strengths, limitations, target users…")}
                />
              </label>
              <label className="local-p1-field">
                <span>{t("Link tham khảo bổ sung", "Additional reference links")} <small>({t("tùy chọn", "Optional")})</small></span>
                <textarea
                  name="research_urls"
                  rows={2}
                  value={researchUrlsText}
                  onChange={event => setResearchUrlsText(event.target.value)}
                  placeholder={"https://docs.example.com/pricing\nhttps://www.producthunt.com/posts/..."}
                />
              </label>
            </div>
            <p className="local-p1-research-rule">
              <Check size={13} strokeWidth={2.4} aria-hidden="true" />
              <span>{t("Quy tắc hợp nhất: dữ liệu cào trực tiếp từ máy (Lần 1) luôn được ưu tiên tuyệt đối; Research (Lần 2) chỉ bổ sung thông tin còn thiếu và không bao giờ ghi đè giá/mô tả trực tiếp.", "Merge rule: direct on-device crawl data (Pass 1) always takes priority; Research (Pass 2) only fills missing info and never overwrites direct pricing or descriptions.")}</span>
            </p>
          </div>
        )}

        <div className="local-p1-grid">
          <label className="local-p1-field">
            <span>{t("Mục tiêu video", "Video goal")}</span>
            <select name="video_goal" value={videoGoal} onChange={event => setVideoGoal(event.target.value)}>
              <option value="brand">{t("Nhận diện thương hiệu", "Brand awareness")}</option>
              <option value="sales">{t("Thúc đẩy mua hàng", "Drive sales")}</option>
              <option value="traffic">{t("Đưa người xem về website", "Drive website traffic")}</option>
              <option value="education">{t("Giải thích sản phẩm", "Product explainer")}</option>
              <option value="follow">{t("Tăng theo dõi", "Grow followers")}</option>
            </select>
          </label>
          <label className="local-p1-field">
            <span>{t("Khán giả hướng tới", "Target audience")} <small>({t("tùy chọn", "Optional")})</small></span>
            <input name="audience" value={audience} maxLength={500} onChange={event => setAudience(event.target.value)} placeholder={t("VD: chủ shop online, sinh viên, nhân viên văn phòng…", "e.g. online store owners, students, office workers…")} />
          </label>
        </div>

        <label className="local-p1-field">
          <span>{t("Ghi chú thêm cho AI", "Additional notes for AI")} <small>({t("tùy chọn", "Optional")})</small></span>
          <textarea name="owner_context" rows={2} maxLength={4000} value={ownerContext} onChange={event => setOwnerContext(event.target.value)} placeholder={t("Tính năng muốn nhấn mạnh, điểm khác biệt hoặc giọng điệu mong muốn…", "Key features to highlight, differentiators, or preferred tone…")} />
        </label>

        {discoveryMode === "authenticated" && (
          <p className="local-p1-hint-box">{t("Mật khẩu và OTP được bạn tự nhập trực tiếp trên website thật, không lưu trong Reviewlab.", "Passwords and OTPs are entered directly on the real website and never stored in Reviewlab.")}</p>
        )}

        <div className="local-p1-footer-bar">
          <details className="local-p1-disclosure local-p1-disclosure-inline">
            <summary>{t("Chi tiết an toàn & cấu hình mặc định", "Safety details & default configuration")}</summary>
            <p><strong>{selectedTemplateName}</strong> · {ratio} · ~{requestedDuration}s · {getUiLanguageLabel(effectiveScriptLanguage)} · {selectedVoiceName}</p>
          </details>
          <button type="submit" className="primary-button local-p1-cta-btn" enterKeyHint="next" disabled={busy}>
            {workflowMode === "automation" && discoveryMode === "public" ? (
              <>
                <Zap size={14} strokeWidth={2.2} aria-hidden="true" />
                {t("Chạy tự động ra video", "Run automatic video generation")}
              </>
            ) : (
              <>
                {t("Bắt đầu phân tích", "Start analysis")}
                <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>
    </section>}

    {!autoRunning && stage === "crawl" && session.loginRequired && <section className="local-p1-card">
      <div className="local-p1-card-title">
        <span aria-hidden="true">2</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Mở Chrome thật & Quay thao tác (Thủ công + AI)", "Open real Chrome & Record walkthrough (Manual + AI)")}</h2>
          <p>{t("Mở Google Chrome thật với hồ sơ lưu đăng nhập (không bị chặn bởi Chromium tự động), kết hợp bạn tự bấm và AI tự khám phá để xuất ra một video thô.", "Open real Google Chrome with a saved login profile, combining manual actions and AI exploration into a raw walkthrough video.")}</p>
        </div>
      </div>
      <div className="local-p1-url-banner">
        <span className="local-p1-url-tag">{t("Trang mục tiêu", "Target page")}</span>
        <strong className="local-p1-url-value">{browserUrl || session.loginUrl}</strong>
      </div>

      <div className="local-p1-chrome-panel">
        <div className="local-p1-chrome-head">
          <div className="local-p1-chrome-badges">
            <span className={`local-p1-chrome-dot ${browserOpen ? "open" : ""}`}>
              {browserOpen ? t("Chrome đang mở", "Chrome open") : t("Chưa mở Chrome", "Chrome closed")}
            </span>
            {isRecording && (
              <span className="local-p1-chrome-dot recording">
                {t("Đang ghi", "Recording")} · {recordingSeconds.toFixed(0)}s
              </span>
            )}
            {browserMode && (
              <span>
                {browserMode === "chrome_profile"
                  ? "Chrome Profile"
                  : browserMode === "cdp_external"
                    ? "Chrome (CDP)"
                    : "Fallback Browser"}
              </span>
            )}
            <span>{t("Ảnh mốc:", "Snapshots:")} <strong>{capturedScreenshots}</strong></span>
            <span>{t("Bước AI:", "AI steps:")} <strong>{aiStepsCompleted}</strong></span>
          </div>
          <button type="button" className="secondary-button local-p1-btn-inline" onClick={openLogin} disabled={busy}>
            <Globe size={14} strokeWidth={2} />
            {browserOpen ? t("Mở lại Chrome thật", "Reopen real Chrome") : t("1. Mở Chrome thật", "1. Open real Chrome")}
          </button>
        </div>

        <div className="local-p1-chrome-options">
          <label className="local-p1-chrome-check">
            <input
              type="checkbox"
              checked={useChromeProfile}
              onChange={e => setUseChromeProfile(e.target.checked)}
              disabled={busy}
            />
            <span>{t("Dùng hồ sơ Chrome lưu đăng nhập (Google đăng nhập 1 lần dùng lại)", "Use saved Chrome login profile (sign in to Google once and reuse)")}</span>
          </label>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setShowAdvancedChrome(v => !v)}
          >
            {showAdvancedChrome ? t("Ẩn CDP nâng cao", "Hide advanced CDP") : t("Gắn Chrome qua CDP URL", "Attach Chrome via CDP URL")}
          </button>
        </div>

        {showAdvancedChrome && (
          <label className="local-p1-field">
            <span>CDP URL <small>({t("tùy chọn", "Optional")})</small></span>
            <input
              type="url"
              value={customCdpUrl}
              onChange={e => setCustomCdpUrl(e.target.value)}
              placeholder="http://127.0.0.1:9222"
              disabled={busy}
            />
          </label>
        )}

        <div className="local-p1-chrome-controls">
          <div className="local-p1-chrome-btn-row">
            {!isRecording ? (
              <button
                type="button"
                className="primary-button local-p1-btn-inline"
                onClick={startRecording}
                disabled={busy || !browserOpen}
              >
                <Play size={14} strokeWidth={2.2} />
                {t("2. Bắt đầu ghi thao tác", "2. Start recording")}
              </button>
            ) : (
              <button
                type="button"
                className="local-p1-btn-danger local-p1-btn-inline"
                onClick={stopRecording}
                disabled={busy || aiTourRunning}
              >
                <Square size={13} strokeWidth={2.2} />
                {t("Dừng & xuất video thô", "Stop & export raw video")} ({recordingSeconds.toFixed(0)}s)
              </button>
            )}

            <button
              type="button"
              className="secondary-button local-p1-btn-inline"
              onClick={runAiTour}
              disabled={busy || !browserOpen || aiTourRunning}
            >
              {aiTourRunning ? <i className="local-p1-spinner" aria-hidden="true" /> : <Sparkles size={14} strokeWidth={2} />}
              {aiTourRunning ? t("AI đang thao tác…", "AI is exploring…") : t("AI tự thao tác khám phá", "AI auto-explore")}
            </button>

            <button
              type="button"
              className="secondary-button local-p1-btn-inline"
              onClick={captureSnapshot}
              disabled={busy || !browserOpen}
            >
              <Camera size={14} strokeWidth={2} />
              {t("Chụp mốc hiện tại", "Capture snapshot")}
            </button>
          </div>

          <div className="local-p1-grid">
            <label className="local-p1-field">
              <span>{t("Bộ mẫu thao tác AI", "AI tour playbook")}</span>
              <select
                value={aiTourPlaybook}
                onChange={e => setAiTourPlaybook(e.target.value as TourPlaybookId)}
                disabled={busy}
              >
                {AI_TOUR_PLAYBOOK_OPTIONS.map(option => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="local-p1-field">
              <span>{t("Trọng tâm AI Tour / Nhãn mốc ảnh", "AI tour focus / snapshot label")} <small>({t("tùy chọn", "Optional")})</small></span>
              <input
                type="text"
                value={aiTourFocus}
                onChange={e => setAiTourFocus(e.target.value)}
                placeholder="Model, Chat, Gallery…"
                disabled={busy}
              />
            </label>
          </div>

          <label className="local-p1-chrome-check">
            <input
              type="checkbox"
              checked={aiTourAutoStop}
              onChange={e => setAiTourAutoStop(e.target.checked)}
              disabled={busy}
            />
            <span>{t("Tự dừng & xuất video ngay khi AI quay xong (~15–20s; bỏ chọn để tự thao tác nối tiếp)", "Auto-stop & export video when AI finishes")}</span>
          </label>

          <label className="local-p1-chrome-check">
            <input
              type="checkbox"
              checked={aiTourSliceClips}
              onChange={e => setAiTourSliceClips(e.target.checked)}
              disabled={busy}
            />
            <span>{t("Tự cắt 5–6 phân cảnh (xuất cả clip .mp4 và ảnh .png theo từng vùng)", "Auto-slice 5–6 scenes (.mp4 clips & .png stills)")}</span>
          </label>

          <label className="local-p1-chrome-check">
            <input
              type="checkbox"
              checked={aiTourSmartZoom}
              onChange={e => setAiTourSmartZoom(e.target.checked)}
              disabled={busy || !aiTourSliceClips}
            />
            <span>{t("Smart-Zoom-Smart vùng nhỏ (zoom cận nút/menu/chat → nhả toàn cảnh xem kết quả; giữ nguyên toàn cảnh cho overview/scroll)", "Smart-Zoom-Smart small UI regions")}</span>
          </label>

          <label className="local-p1-field" style={{ maxWidth: 340 }}>
            <span>{t("Tốc độ clip tách", "Sliced clip speed")}</span>
            <select
              value={aiTourPlaybackSpeed}
              onChange={e => setAiTourPlaybackSpeed(Number(e.target.value) || 1.0)}
              disabled={busy || !aiTourSliceClips}
            >
              {AI_TOUR_SPEED_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label className="local-p1-chrome-check">
            <input
              type="checkbox"
              checked={privacyBlur}
              onChange={e => setPrivacyBlur(e.target.checked)}
              disabled={busy}
            />
            <span>{t("Tự làm mờ avatar, email, mật khẩu và API key (giữ rõ khung Prompt & chức năng)", "Auto-blur avatars, emails, passwords & API keys")}</span>
          </label>
        </div>

        {hasRawRecording && session.productId && (
          <div className="local-p1-raw-preview">
            <div className="local-p1-raw-preview-head">
              <strong className="local-p1-btn-inline">
                <Video size={15} strokeWidth={2} />
                {t("Video thô thao tác", "Raw walkthrough video")} {rawRecordingDuration > 0 ? `(${rawRecordingDuration.toFixed(1)}s)` : ""}
              </strong>
              <a
                className="secondary-button local-p1-btn-inline"
                href={p1MediaUrl(`/api/p1/products/${session.productId}/login/recording?v=${rawRecordingVersion}`, accessToken)}
                download={`raw-walkthrough-${session.productId}.mp4`}
              >
                <Download size={14} strokeWidth={2} />
                {t("Tải video thô (.mp4)", "Download raw video (.mp4)")}
              </a>
            </div>
            <video
              key={rawRecordingVersion}
              controls
              playsInline
              preload="metadata"
              src={p1MediaUrl(`/api/p1/products/${session.productId}/login/recording?v=${rawRecordingVersion}`, accessToken)}
            />
            {sceneClips.length > 0 && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                <small style={{ fontWeight: 600 }}>
                  {sceneClips.length} clips ({sceneClips.filter(c => c.zoom_mode === "smart_zoom").length} zoom · {sceneClips.filter(c => c.zoom_mode !== "smart_zoom").length} wide):
                </small>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {sceneClips.map(clip => (
                    <a
                      key={clip.id}
                      href={clip.video_filename ? p1MediaUrl(`/api/p1/products/${session.productId}/login/clips/${encodeURIComponent(clip.video_filename)}?v=${rawRecordingVersion}`, accessToken) : "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="secondary-button local-p1-btn-inline"
                      style={{ fontSize: 12, padding: "4px 8px" }}
                      title={`${clip.scene_role} · ${clip.zone} · ${clip.zoom_mode}`}
                    >
                      <span>{clip.label}</span>
                      <span>· {clip.duration_s.toFixed(1)}s</span>
                      {clip.playback_speed && clip.playback_speed > 1.01 ? <span>· {clip.playback_speed}x</span> : null}
                      <span>· {clip.zoom_mode === "smart_zoom" ? "zoom" : "wide"}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="local-p1-actions">
        {session.autoContinueAfterLogin && (
          <button
            type="button"
            className="secondary-button"
            disabled={busy || aiTourRunning || isRecording}
            onClick={() => {
              resetChromeSessionState();
              save({ loginRequired: false, autoContinueAfterLogin: false });
              setAutoPromptStep("ask_login");
            }}
          >
            <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
            {t("Chọn lại chế độ", "Change mode")}
          </button>
        )}
        <button type="button" className="primary-button" onClick={finishLogin} disabled={busy}>
          {session.autoContinueAfterLogin
            ? t("Hoàn tất & tiếp tục tự động tạo video →", "Finish & continue auto video →")
            : t("Hoàn tất & đưa vào cào dữ liệu →", "Finish & start crawling →")}
        </button>
      </div>
    </section>}

    {!autoRunning && stage === "crawl" && !session.loginRequired && <section className="local-p1-card local-p1-wait">
      <div className="local-p1-card-title">
        <span aria-hidden="true">2</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Đang thu thập thông tin sản phẩm…", "Collecting product information…")}</h2>
          <p>{t("Hệ thống đang đọc nội dung website, trích xuất điểm nổi bật và chụp ảnh giao diện thực tế.", "Reading website content, extracting key highlights, and capturing real UI visuals.")}</p>
        </div>
      </div>
      <div className="local-p1-pipeline">
        {enableResearch ? (
          <>
            <span>{t("1. Cào trực tiếp (Ưu tiên)", "1. Direct crawl (Priority)")}</span><i>→</i><span>{t("2. AI Research bổ sung", "2. AI Research supplement")}</span><i>→</i><span>{t("Gộp PKB hoàn chỉnh", "Merge complete PKB")}</span><i>→</i><span>{t("Chụp ảnh & clip", "Capture images & clips")}</span><i>→</i><span>{t("Sẵn sàng duyệt", "Ready for review")}</span>
          </>
        ) : (
          <>
            <span>{t("Đọc website", "Read website")}</span><i>→</i><span>{t("Tóm tắt tính năng", "Summarize features")}</span><i>→</i><span>{t("Chụp ảnh & clip", "Capture images & clips")}</span><i>→</i><span>{t("Sẵn sàng duyệt", "Ready for review")}</span>
          </>
        )}
      </div>
      <div className="local-p1-actions">
        <button
          type="button"
          className="local-p1-stop-btn"
          onClick={() => void stopActiveRun()}
          disabled={stoppingRun}
        >
          <Square size={10} fill="currentColor" aria-hidden="true" />
          <span>{stoppingRun ? t("Đang dừng…", "Stopping…") : t("Dừng thu thập", "Stop collecting")}</span>
        </button>
      </div>
    </section>}

    {!autoRunning && stage === "pkb" && pkb && <section className="local-p1-card">
      <div className="local-p1-card-title">
        <span aria-hidden="true">3</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Kiểm tra thông tin sản phẩm", "Review product information")}</h2>
          <p>{t("Kiểm tra nhanh tên, mô tả và hình ảnh trước khi AI viết kịch bản", "Quickly check the product name, description, and visuals before AI writes the script.")} (v{session.pkbVersion})</p>
        </div>
      </div>

      <div className="local-p1-grid">
        <label className="local-p1-field">
          <span>{t("Tên sản phẩm", "Product name")}</span>
          <input value={name} onChange={event => setName(event.target.value)} />
        </label>
        <label className="local-p1-field wide">
          <span>{descriptionSuggested ? t("Mô tả gợi ý bởi AI (bạn có thể chỉnh lại)", "AI-suggested description (editable)") : t("Mô tả sản phẩm", "Product description")}</span>
          <textarea rows={3} value={description} onChange={event => { setDescription(event.target.value); setDescriptionSuggested(true); }} />
          {descriptionSuggested && <small className="local-p1-field-note">{t("Gợi ý tổng hợp từ nội dung website — hãy sửa nhanh nếu muốn sát ý hơn.", "Synthesized from website content — edit if you want it sharper.")}</small>}
        </label>
      </div>

      <div className="local-p1-research-panel">
        <div className="local-p1-research-head">
          <div>
            <strong><Search size={14} strokeWidth={2.2} aria-hidden="true" /> {t("Nghiên cứu 2 lần (Ưu tiên dữ liệu cào trực tiếp từ máy)", "2-pass Research (Direct crawl prioritized)")}</strong>
            <p>{t("Dữ liệu cào trực tiếp từ website luôn được giữ làm gốc; Research Lần 2 chỉ lấp đầy phần thiếu (tính năng, bảng giá phụ, USP, use case, khán giả).", "Direct website data is always preserved as the baseline; Pass 2 Research only fills gaps (features, extra plans, USP, use cases, audiences).")}</p>
          </div>
          <div className="local-p1-research-badges">
            <span className="local-p1-origin-badge direct">{t("Trực tiếp từ máy", "Direct on-device")}: {directSourceCount}</span>
            <span className="local-p1-origin-badge research">{t("AI Research", "AI Research")}: {researchSourceCount}</span>
          </div>
        </div>
        {researchReport && Number(researchReport.total_added_items || 0) > 0 && (
          <p className="local-p1-research-summary">
            +{Number(researchReport.total_added_items)} {t("Research bổ sung", "Research supplement")}
          </p>
        )}
        <div className="local-p1-grid">
          <label className="local-p1-field">
            <span>{t("Trọng tâm Research bổ sung", "Additional research focus")} <small>({t("tùy chọn", "Optional")})</small></span>
            <input
              value={researchFocus}
              maxLength={1000}
              onChange={event => setResearchFocus(event.target.value)}
              placeholder={t("VD: so sánh gói giá, điểm mạnh nổi bật, hạn chế, đối tượng dùng…", "e.g. compare pricing plans, key strengths, limitations, target users…")}
            />
          </label>
          <label className="local-p1-field">
            <span>{t("Thêm URL nguồn Research", "Add research source URLs")} <small>({t("tùy chọn", "Optional")})</small></span>
            <input
              value={researchUrlsText}
              onChange={event => setResearchUrlsText(event.target.value)}
              placeholder="https://docs.example.com/features, https://..."
            />
          </label>
        </div>
        <div className="local-p1-research-actions">
          <button type="button" className="secondary-button" onClick={runPkbResearch} disabled={busy || researchLoading}>
            <Search size={14} strokeWidth={2.1} aria-hidden="true" />
            {researchLoading ? t("Đang chạy Research lần 2…", "Running Pass 2 Research…") : researchSourceCount > 0 ? t("Chạy Research bổ sung thêm", "Run extra Research") : t("Chạy Research lần 2 (bổ sung & giữ dữ liệu máy)", "Run Pass 2 Research (fill gaps & keep direct data)")}
          </button>
        </div>
      </div>

      <h3 className="local-p1-section-title">{t("Tính năng nổi bật", "Key features")} ({features.length})</h3>
      <div className="local-p1-facts">
        {features.length ? features.map((feature, index) => {
          const fromResearch = isResearchOrigin(feature);
          return (
            <article key={text(feature.id, String(index))}>
              <div className="local-p1-fact-head">
                <strong>{text(feature.name, "Feature")}</strong>
                <span className={`local-p1-origin-pill ${fromResearch ? "research" : "direct"}`}>
                  {fromResearch ? t("Research bổ sung", "Research supplement") : t("Trực tiếp từ máy", "Direct on-device")}
                </span>
              </div>
              <p>{text(feature.description, "—")}</p>
              {text(feature.evidence) && <small>“{text(feature.evidence)}”</small>}
            </article>
          );
        }) : <p className="local-p1-muted">{t("Chưa trích xuất được danh sách tính năng riêng — AI sẽ bám theo mô tả ở trên.", "No feature list extracted yet — AI will follow the description above.")}</p>}
      </div>

      {!!pricingPlans.length && <>
        <h3 className="local-p1-section-title">{t("Bảng giá & gói dịch vụ", "Pricing & plans")} ({pricingPlans.length})</h3>
        <div className="local-p1-facts">
          {pricingPlans.map((plan, index) => {
            const fromResearch = isResearchOrigin(plan);
            return (
              <article key={`${text(plan.name, "plan")}-${index}`}>
                <div className="local-p1-fact-head">
                  <strong>{text(plan.name, "Plan")} — {text(plan.price_text, "—")}</strong>
                  <span className={`local-p1-origin-pill ${fromResearch ? "research" : "direct"}`}>
                    {fromResearch ? t("Research bổ sung", "Research supplement") : t("Trực tiếp từ máy", "Direct on-device")}
                  </span>
                </div>
                {text(plan.evidence) && <small>“{text(plan.evidence)}”</small>}
              </article>
            );
          })}
        </div>
      </>}

      {(useCases.length > 0 || usps.length > 0 || audiencesList.length > 0) && <>
        <h3 className="local-p1-section-title">{t("Use cases, USP & Khán giả", "Use cases, USP & Audiences")} ({useCases.length + usps.length + audiencesList.length})</h3>
        <div className="local-p1-facts">
          {useCases.map((item, index) => {
            const fromResearch = isResearchOrigin(item);
            return (
              <article key={`uc-${index}`}>
                <div className="local-p1-fact-head">
                  <strong>Use case: {text(item.title)}</strong>
                  <span className={`local-p1-origin-pill ${fromResearch ? "research" : "direct"}`}>
                    {fromResearch ? t("Research bổ sung", "Research supplement") : t("Trực tiếp từ máy", "Direct on-device")}
                  </span>
                </div>
                {text(item.evidence) && <small>“{text(item.evidence)}”</small>}
              </article>
            );
          })}
          {usps.map((item, index) => {
            const fromResearch = isResearchOrigin(item);
            return (
              <article key={`usp-${index}`}>
                <div className="local-p1-fact-head">
                  <strong>USP: {text(item.text)}</strong>
                  <span className={`local-p1-origin-pill ${fromResearch ? "research" : "direct"}`}>
                    {fromResearch ? t("Research bổ sung", "Research supplement") : t("Trực tiếp từ máy", "Direct on-device")}
                  </span>
                </div>
                {text(item.evidence) && <small>“{text(item.evidence)}”</small>}
              </article>
            );
          })}
          {audiencesList.map((item, index) => {
            const fromResearch = isResearchOrigin(item);
            return (
              <article key={`aud-${index}`}>
                <div className="local-p1-fact-head">
                  <strong>{t("Khán giả hướng tới", "Target audience")}: {text(item.segment)}</strong>
                  <span className={`local-p1-origin-pill ${fromResearch ? "research" : "direct"}`}>
                    {fromResearch ? t("Research bổ sung", "Research supplement") : t("Trực tiếp từ máy", "Direct on-device")}
                  </span>
                </div>
                {text(item.jtbd) && <p>{text(item.jtbd)}</p>}
                {text(item.evidence) && <small>“{text(item.evidence)}”</small>}
              </article>
            );
          })}
        </div>
      </>}

      {!!assets.length && session.crawlJobId && <>
        <h3 className="local-p1-section-title">{t("Ảnh & clip thu được", "Captured images & clips")} ({assets.length})</h3>
        <div className="local-p1-media-review">
          {assets.map((asset, index) => (
            <figure key={text(asset.asset_id, String(index))}>
              {isVideoAsset(asset) ? <video controls muted playsInline preload="metadata" src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${index}`, accessToken)} /> : <Image unoptimized width={1280} height={720} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${index}`, accessToken)} alt={`${t("Ảnh giao diện", "UI screenshot")} ${index + 1}`} />}
              <figcaption>{text(asset.label) || (isVideoAsset(asset) ? t("Clip thao tác", "Screen clip") : t("Ảnh giao diện", "UI screenshot"))} · {text(asset.asset_id)}</figcaption>
            </figure>
          ))}
        </div>
      </>}

      <details className="local-p1-disclosure">
        <summary>{t("Xem các trang đã đọc & ghi chú an toàn", "View read pages & safety notes")} ({sources.length})</summary>
        <div className="local-p1-discovery-map">
          {sources.length ? sources.map((source, index) => {
            const isRes = text(source.page_type).startsWith("research");
            return (
              <article key={text(source.id, String(index))}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{text(source.page_type, "Page").replaceAll("_", " ")}</strong>
                  <a href={text(source.url)} target="_blank" rel="noreferrer">{text(source.url)}</a>
                </div>
                <i className={isRes ? "local-p1-src-research" : "local-p1-src-direct"}>
                  {isRes ? t("Research bổ sung", "Research supplement") : t("Trực tiếp từ máy", "Direct on-device")}
                </i>
              </article>
            );
          }) : <p>—</p>}
        </div>
      </details>

      <div className="local-p1-actions">
        <button type="button" className="primary-button" onClick={approvePkb} disabled={busy || !name.trim() || !description.trim()}>{t("Xác nhận & viết kịch bản →", "Confirm & write script →")}</button>
      </div>
    </section>}

    {!autoRunning && stage === "script" && script && <section className="local-p1-card">
      <div className="local-p1-card-title">
        <span aria-hidden="true">4</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Duyệt kịch bản video", "Review video script")}</h2>
          <p>{t("Đọc nhanh nội dung từng cảnh. Bạn có thể yêu cầu AI sửa hoặc duyệt ngay.", "Review each scene quickly. You can ask AI to revise or approve immediately.")} (#{session.scriptRevision} · ~{scriptNarrationWords})</p>
        </div>
      </div>

      <div className="local-p1-concept">
        <span>{t("Ý TƯỞNG CHÍNH", "MAIN CONCEPT")}</span>
        <h3>{text(record(scriptContent.concept).title, t("Chưa đặt tiêu đề", "Untitled"))}</h3>
        <p>{text(record(scriptContent.concept).angle)}</p>
        {text(record(scriptContent.hook).text) && <blockquote>“{text(record(scriptContent.hook).text)}”</blockquote>}
      </div>

      <div className="local-p1-scenes">
        {scenes.map((scene, index) => (
          <article key={text(scene.scene_id, String(index))}>
            <div className="local-p1-scene-head">
              <b>{t("Cảnh", "Scene")} {index + 1}</b>
              <span className="local-p1-role-chip">{defaultBadgeForRole(text(scene.role), effectiveScriptLanguage)}</span>
            </div>
            <p>{list(scene.narration_segments).map(segment => text(segment.text)).join(" ")}</p>
            <div className="local-p1-scene-foot">
              <small>{t("Hình ảnh", "Visual")}: {(() => { const aid = text(record(scene.visual_plan).asset_id); if (!aid) return t("Thẻ chữ / CTA", "Text card / CTA"); const matched = assets.find(a => text(a.asset_id) === aid); const lbl = matched ? text(matched.label) : ""; return lbl ? `${lbl} (${aid})` : aid; })()}</small>
              {!!list(scene.claims).length && (
                <details>
                  <summary>{list(scene.claims).length} {t("thông tin dẫn nguồn", "cited facts")}</summary>
                  {list(scene.claims).map((claim, claimIndex) => (
                    <div key={claimIndex} className="local-p1-claim-item">
                      <span>{text(claim.text)}</span>
                      {list(claim.fact_refs).map((ref, refIndex) => <code key={refIndex}>{text(ref.field_path)} · {text(ref.source_id, "owner")}</code>)}
                    </div>
                  ))}
                </details>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="local-p1-revise-box">
        <label className="local-p1-field">
          <span>{t("Muốn AI viết lại?", "Want AI to rewrite?")} <small>({t("tùy chọn", "Optional")})</small></span>
          <textarea rows={2} maxLength={1500} value={feedback} onChange={event => { setFeedback(event.target.value); save({ revisionFeedback: event.target.value || undefined }); }} placeholder={t("VD: Mở đầu cuốn hút hơn, rút gọn còn 35 giây, giọng gần gũi hơn…", "e.g. Stronger hook, shorten to 35s, friendlier tone…")} />
        </label>
        <div className="local-p1-revise-actions">
          <button type="button" className="text-button" onClick={fillDurationFeedback} disabled={busy}>{t("+ Rút gọn dưới 60 giây", "+ Shorten under 60s")}</button>
          <button type="button" className="secondary-button" onClick={reviseScript} disabled={busy || !feedback.trim()}>{t("Viết lại bản mới", "Rewrite new revision")}</button>
        </div>
      </div>

      <div className="local-p1-actions">
        <button type="button" className="primary-button" onClick={approveScript} disabled={busy}>{t("Duyệt kịch bản & chọn giao diện →", "Approve script & choose style →")}</button>
      </div>
    </section>}

    {!autoRunning && stage === "production" && !session.videoJobId && <section className="local-p1-card local-p1-studio-card">
      <div className="local-p1-card-title">
        <span aria-hidden="true">5</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Chọn giao diện & dựng video", "Choose style & render video")}</h2>
          <p>{t("Chọn mẫu video, chỉnh bảng màu rồi xem trước trực tiếp ở khung bên phải trước khi xuất MP4.", "Pick a template, tune colors, and preview live on the right before exporting MP4.")}</p>
        </div>
      </div>

      <div className="local-p1-studio-split">
        <div className="local-p1-studio-controls">
          <div className="local-p1-control-block">
            <h3 className="local-p1-section-title">{t("1. Mẫu giao diện", "1. Video template")}</h3>
            {(() => {
              const currentTpl = TEMPLATE_CATALOG.find(item => item.id === template) ?? TEMPLATE_CATALOG[0];
              const localizedTpl = videoTemplates.find(item => item.id === currentTpl.id);
              const tplName = localizedTpl ? t(localizedTpl.vi, localizedTpl.en) : currentTpl.name;
              const tplDesc = localizedTpl ? t(localizedTpl.descriptionVi, localizedTpl.descriptionEn) : currentTpl.use;
              return (
                <>
                  <TemplateSummaryCard
                    templateId={currentTpl.id}
                    templateName={tplName}
                    description={tplDesc}
                    open={templatePickerOpen}
                    onOpenPicker={() => setTemplatePickerOpen(prev => !prev)}
                  />
                  <TemplatePickerTray
                    open={templatePickerOpen}
                    value={template}
                    variant="inline"
                    options={TEMPLATE_CATALOG.map(item => {
                      const meta = videoTemplates.find(v => v.id === item.id);
                      return {
                        id: item.id,
                        name: meta ? t(meta.vi, meta.en) : item.name,
                      };
                    })}
                    onSelect={nextId => changeTemplate(nextId)}
                    onClose={() => setTemplatePickerOpen(false)}
                  />
                </>
              );
            })()}
          </div>

          <div className="local-p1-control-block">
            {(() => {
              const videoAssets = assets.filter(a => isVideoAsset(a));
              const slicedVideoAssets = videoAssets.filter(
                a => Boolean(a.is_sliced_clip) || text(a.asset_id).includes(":clip-"),
              );
              const clipCount = slicedVideoAssets.length || videoAssets.length;
              return (
                <>
                  <div className="local-p1-palette-head">
                    <div>
                      <h3 className="local-p1-section-title">{t("Chế độ nội dung video", "Video content mode")}</h3>
                      <p className="local-p1-help">
                        {currentIncludeProductDemo
                          ? clipCount > 0
                            ? t(
                                `Đang chọn Có thao tác sản phẩm · sẽ ghép các clip thao tác đã cắt ở Bước 2 (${clipCount} clip) vào các khung phù hợp của mẫu.`,
                                `Product demo mode active · will composite sliced demo clips from Step 2 (${clipCount} clips) into template frames.`,
                              )
                            : t(
                                "Đang chọn Có thao tác sản phẩm · chưa có clip quay ở Bước 2 nên tạm giữ ảnh chụp sản phẩm.",
                                "Product demo mode active · no recorded clips in Step 2 yet, falling back to product screenshots.",
                              )
                          : t(
                              "Đang chọn Thuần quảng cáo · giữ nguyên giao diện & nhịp quảng cáo gốc của mẫu, không ghép video thao tác.",
                              "Pure ad mode active · keeps the original promotional template layout without demo video clips.",
                            )}
                      </p>
                    </div>
                  </div>
                  <div className="local-p1-ms-lock-row" style={{ marginTop: 6, gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={currentIncludeProductDemo ? "primary-button local-p1-btn-inline" : "secondary-button local-p1-btn-inline"}
                      onClick={() => setTemplateIncludeProductDemo(template, true)}
                    >
                      {currentIncludeProductDemo ? "✓ " : ""}
                      {t("Có thao tác sản phẩm", "With product demo")}
                      {clipCount > 0 ? ` (${clipCount} clip)` : ""}
                    </button>
                    <button
                      type="button"
                      className={!currentIncludeProductDemo ? "primary-button local-p1-btn-inline" : "secondary-button local-p1-btn-inline"}
                      onClick={() => setTemplateIncludeProductDemo(template, false)}
                    >
                      {!currentIncludeProductDemo ? "✓ " : ""}
                      {t("Thuần quảng cáo", "Pure ad")}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>

          {templateCapability(template).usesGenericColors && (
          <div className="local-p1-control-block">
            <div className="local-p1-palette-head">
              <div>
                <h3 className="local-p1-section-title">{t("2. Bảng màu & tiêu đề", "2. Color palette & headlines")}</h3>
                <p className="local-p1-help">
                  {designLoading
                    ? t("Đang gợi ý…", "Suggesting…")
                    : (designSummary || t("Chọn mẫu video, chỉnh bảng màu rồi xem trước trực tiếp ở khung bên phải trước khi xuất MP4.", "Pick a template, tune colors, and preview live on the right before exporting MP4."))}
                </p>
              </div>
              <button type="button" className="secondary-button local-p1-icon-btn" disabled={busy || designLoading} onClick={() => void runDesignSuggest(session.productId, session.scriptRevision, session.crawlJobId, template)}>
                <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                {designLoading ? t("Đang gợi ý…", "Suggesting…") : t("AI gợi ý màu & tiêu đề", "AI suggest colors & headlines")}
              </button>
            </div>
            {!!detectedColors.length && (
              <div className="local-p1-detected-colors">
                <span>{t("Màu từ website:", "Colors from website:")}</span>
                {detectedColors.map(hex => <button key={hex} type="button" title={hex} onClick={() => applyColors(bgColor, hex, cardColor)}><i style={{ background: hex }} /><code>{hex}</code></button>)}
              </div>
            )}
            {!!designPalettes.length && (
              <div className="local-p1-palettes">
                {designPalettes.map(item => {
                  const active = bgColor.toUpperCase() === item.bg_color.toUpperCase() && accentColor.toUpperCase() === item.accent_color.toUpperCase();
                  return <button key={item.id} type="button" className={active ? "active" : ""} onClick={() => applyColors(item.bg_color, item.accent_color, item.card_color)}>
                    <span className="local-p1-swatches"><i style={{ background: item.bg_color }} /><i style={{ background: item.accent_color }} /><i style={{ background: item.card_color }} /></span>
                    <strong>{item.name}</strong>
                    <small>{item.reason}</small>
                  </button>;
                })}
              </div>
            )}
            <div className="local-p1-color-pickers">
              <label><span>{t("Màu nền", "Background")}</span><div><input type="color" value={bgColor} onChange={event => applyColors(event.target.value.toUpperCase(), accentColor, cardColor)} /><code>{bgColor}</code></div></label>
              <label><span>{t("Màu nhấn", "Accent")}</span><div><input type="color" value={accentColor} onChange={event => applyColors(bgColor, event.target.value.toUpperCase(), cardColor)} /><code>{accentColor}</code></div></label>
              <label><span>{t("Màu thẻ", "Card")}</span><div><input type="color" value={cardColor} onChange={event => applyColors(bgColor, accentColor, event.target.value.toUpperCase())} /><code>{cardColor}</code></div></label>
            </div>
          </div>
          )}

          {template === "modular-saas" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Kịch bản AI riêng cho Modular SaaS</h3>
                    <p className="local-p1-help">
                      Không dùng kịch bản giọng đọc chung ở Bước 4. AI viết mới bộ cảnh ngắn gọn theo nhịp nhạc từ dữ liệu PKB đã cào.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || modularLoading}
                    onClick={() => void generateModularAiScript({ nextVariation: modularScenes.length > 0 })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {modularLoading
                      ? "AI đang sáng tạo…"
                      : modularScenes.length > 0
                        ? `Đổi phiên bản khác (#${modularSeed + 1})`
                        : "AI tạo kịch bản mới"}
                  </button>
                </div>

                <div className="local-p1-ms-banner">
                  <strong>Chế độ chuyên biệt:</strong> Đã tự ẩn <em>Bảng màu 3 ô chung</em>, <em>Giọng đọc TTS</em>, <em>Phụ đề</em> và <em>Chuyển cảnh</em> (không áp dụng cho Modular SaaS).
                </div>

                <div>
                  <span className="local-p1-help">Góc kể chuyện</span>
                  <div className="local-p1-ms-pills">
                    {MODULAR_STORY_ANGLES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${modularAngle === item.id ? "active" : ""}`}
                        disabled={modularLoading}
                        onClick={() => void generateModularAiScript({ angle: item.id, length: modularLength, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="local-p1-help">Độ dài & số cảnh</span>
                  <div className="local-p1-ms-pills cols-3">
                    {MODULAR_FORMAT_LENGTHS.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${modularLength === item.id ? "active" : ""}`}
                        disabled={modularLoading}
                        onClick={() => void generateModularAiScript({ angle: modularAngle, length: item.id, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                {modularSummary && (
                  <p className="local-p1-ms-summary">
                    <strong>Phiên bản #{modularSeed} ({modularSource === "ai" ? "AI sinh từ PKB" : "PKB"}):</strong> {modularSummary}
                  </p>
                )}

                {!!modularScenes.length && (
                  <div className="local-p1-ms-scene-list">
                    {modularScenes.map((sc, idx) => {
                      const sum = readModularSceneSummary(sc);
                      const enabled = sc.enabled !== false;
                      return (
                        <div
                          key={sc.id}
                          className={`local-p1-ms-scene-row ${modularPreviewIdx === idx ? "active" : ""} ${enabled ? "" : "disabled"}`}
                          onClick={() => setModularPreviewIdx(idx)}
                        >
                          <div className="local-p1-ms-scene-head">
                            <label onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={e => setModularScenes(prev => prev.map((it, i) => i === idx ? { ...it, enabled: e.target.checked } : it))}
                              />
                              <span>Cảnh {idx + 1} · {MODULAR_SCENE_LABELS[sc.type] ?? sc.type}</span>
                            </label>
                            <small>{(sc.duration_s * (120 / modularTempo)).toFixed(1)}s</small>
                          </div>
                          <div className="local-p1-ms-scene-inputs">
                            <input
                              value={sum.primary}
                              aria-label={`Nội dung chính cảnh ${idx + 1}`}
                              onChange={e => setModularScenes(prev => prev.map((it, i) => i === idx ? updateModularScenePrimaryText(it, e.target.value) : it))}
                            />
                            {sc.type !== "hero_modal" && sc.type !== "bauhaus_trio" && (
                              <input
                                value={sum.secondary}
                                aria-label={`Nội dung phụ cảnh ${idx + 1}`}
                                onChange={e => setModularScenes(prev => prev.map((it, i) => i === idx ? updateModularSceneSecondaryText(it, e.target.value) : it))}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">3. Biến thể hình ảnh & phong cách Bauhaus</h3>
                <div>
                  <span className="local-p1-help">Bộ màu Bauhaus (đồng bộ độ tương phản)</span>
                  <div className="local-p1-ms-palettes">
                    {MODULAR_PALETTE_PRESETS.map(pal => (
                      <button
                        key={pal.id}
                        type="button"
                        className={`local-p1-ms-pal-card ${modularPalette === pal.id ? "active" : ""}`}
                        onClick={() => setModularPalette(pal.id)}
                      >
                        <span className="local-p1-ms-swatches">
                          {pal.swatches.map((hex, i) => (
                            <i
                              key={i}
                              style={{ background: (pal.id === "brand-adaptive" && i === 0 && modularBrandColor) ? modularBrandColor : hex }}
                            />
                          ))}
                        </span>
                        <strong>{pal.name}</strong>
                        <small>{pal.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="local-p1-config">
                  <label>Chất liệu nền
                    <select value={modularTexture} onChange={e => setModularTexture(e.target.value as ModularGridTexture)}>
                      {MODULAR_TEXTURES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                    </select>
                  </label>
                  <label>Kiểu mở đầu
                    <select value={modularIntro} onChange={e => setModularIntro(e.target.value as ModularIntroStyle)}>
                      {MODULAR_INTRO_STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </label>
                  <label className="wide">Kiểu kết video
                    <select value={modularOutro} onChange={e => setModularOutro(e.target.value as ModularOutroStyle)}>
                      {MODULAR_OUTRO_STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </label>
                </div>

                {!!assets.filter(a => !isVideoAsset(a)).length && session.crawlJobId && (
                  <div>
                    <span className="local-p1-help">
                      Ảnh chụp web gài vào cảnh (chọn tối đa 3 ảnh: Bento · Hero Modal · AI Tree · đã chọn {modularMediaIds.length}/3)
                    </span>
                    <div className="local-p1-ms-media-grid">
                      {assets.map((asset, aIdx) => {
                        if (isVideoAsset(asset)) return null;
                        const aid = text(asset.asset_id);
                        const selPos = modularMediaIds.indexOf(aid);
                        return (
                          <button
                            key={aid}
                            type="button"
                            className={`local-p1-ms-media-item ${selPos >= 0 ? "active" : ""}`}
                            title={text(asset.label, aid)}
                            onClick={() => toggleModularMedia(aid)}
                          >
                            <Image unoptimized width={240} height={150} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${aIdx}`, accessToken)} alt={text(asset.label, aid)} />
                            {selPos >= 0 && <b>#{selPos + 1}</b>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">4. Nhịp độ, âm thanh & xuất bản</h3>
                <div className="local-p1-ms-lock-row">
                  <span><strong>Khung hình:</strong> {modularAllowPortrait ? ratio : "Khóa 16:9 (chuẩn SaaS Launch)"}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={modularAllowPortrait}
                      onChange={e => {
                        setModularAllowPortrait(e.target.checked);
                        if (!e.target.checked) changeVideoPreference({ ratio: "16:9" });
                      }}
                    />
                    Cho phép đổi tỷ lệ 9:16
                  </label>
                </div>
                <div className="local-p1-config">
                  {modularAllowPortrait && (
                    <label>{t("Tỷ lệ", "Ratio")}<select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}><option>16:9</option><option>9:16</option></select></label>
                  )}
                  <label>{t("Độ phân giải", "Resolution")}<select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}><option>1080p</option><option>720p</option></select></label>
                  <label>Nhịp độ (BPM)
                    <select value={String(modularTempo)} onChange={e => setModularTempo(Number(e.target.value) as ModularTempo)}>
                      {MODULAR_TEMPOS.map(tp => <option key={tp.id} value={tp.id}>{tp.label}</option>)}
                    </select>
                  </label>
                  <label>
                    {t("Giọng đọc", "Voice")}
                    <select
                      value={kineticAudioMode === "voiceover" ? voice : "none"}
                      onChange={event => {
                        const val = event.target.value;
                        if (val === "none") {
                          setKineticAudioMode("music-sfx");
                        } else {
                          setKineticAudioMode("voiceover");
                          changeVideoPreference({ voice: val });
                        }
                      }}
                    >
                      {videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                      <option value="none">{t("Không dùng giọng đọc (Chỉ nhạc + SFX)", "No voiceover (Music + SFX only)")}</option>
                    </select>
                  </label>
                  <label>
                    {t("Nguồn nhạc + SFX", "Music + SFX source")}
                    <select value={sfxSource} onChange={event => setSfxSource(event.target.value as SfxSourceMode)}>
                      <option value="elevenlabs-fresh">{t("Nhạc + SFX · ElevenLabs", "Music + SFX · ElevenLabs")}</option>
                      <option value="default">{t("Nhạc + SFX · Mặc định", "Music + SFX · Default")}</option>
                    </select>
                  </label>
                  <label>{t("Âm thanh SFX", "SFX audio")}<select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>{sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  <label className="wide">{t("Nhạc nền (BGM)", "Background music (BGM)")}<select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>{bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                </div>

                <details className="local-p1-disclosure">
                  <summary>{t("Nâng cao: ghi đè bằng JSON tùy chỉnh (tùy chọn)", "Advanced: override with custom JSON (optional)")}</summary>
                  <div className="local-p1-kinetic-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setKineticScriptJson(
                        modularScenes.length
                          ? JSON.stringify({ scenes: modularScenes.filter(s => s.enabled !== false).map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })) }, null, 2)
                          : buildSampleModularScriptJson(name, url),
                      )}
                    >
                      {t("Xuất JSON hiện tại ra ô sửa", "Export current JSON to editor")}
                    </button>
                    {kineticScriptJson.trim() && (
                      <button type="button" className="text-button" onClick={() => setKineticScriptJson("")}>{t("Xóa JSON ghi đè", "Clear JSON override")}</button>
                    )}
                  </div>
                  <textarea
                    className="local-p1-kinetic-editor"
                    rows={6}
                    spellCheck={false}
                    value={kineticScriptJson}
                    onChange={event => setKineticScriptJson(event.target.value)}
                    placeholder="Để trống để dùng trực tiếp kịch bản AI & form ở mục 2..."
                  />
                  {kineticScriptJson.trim() && (
                    <p className={`local-p1-kinetic-status ${parsedKineticScript.ok ? "ok" : "err"}`}>
                      {parsedKineticScript.ok ? `✓ JSON hợp lệ · ${parsedKineticScript.count} cảnh (ưu tiên ghi đè)` : `✕ ${parsedKineticScript.error}`}
                    </p>
                  )}
                </details>
              </div>
            </>
          ) : template === "kinetic-promo" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Kịch bản từ ngắn AI — Kinetic Promo</h3>
                    <p className="local-p1-help">
                      Nhấn mạnh <strong>1–3 từ ngắn cực đắt mỗi beat</strong>, luân phiên Đỏ Mesh ↔ Flash Trắng như bản gốc (không nhồi câu dài từ kịch bản chung).
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || kineticLoading}
                    onClick={() => void generateKineticAiScript({ nextVariation: kineticScenes.length > 0 })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {kineticLoading
                      ? "AI đang chắt từ…"
                      : kineticScenes.length > 0
                        ? `Đổi phiên bản khác (#${kineticSeed + 1})`
                        : "AI tạo kịch bản từ ngắn"}
                  </button>
                </div>

                <div>
                  <span className="local-p1-help">Góc đánh từ khóa</span>
                  <div className="local-p1-ms-pills">
                    {KINETIC_STORY_ANGLES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${kineticAngle === item.id ? "active" : ""}`}
                        disabled={kineticLoading}
                        onClick={() => void generateKineticAiScript({ angle: item.id, length: kineticLength, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="local-p1-help">Độ dài & số beat</span>
                  <div className="local-p1-ms-pills cols-3">
                    {KINETIC_FORMAT_LENGTHS.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${kineticLength === item.id ? "active" : ""}`}
                        disabled={kineticLoading}
                        onClick={() => void generateKineticAiScript({ angle: kineticAngle, length: item.id, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                {kineticSummary && (
                  <p className="local-p1-ms-summary">
                    <strong>Phiên bản #{kineticSeed} ({kineticSource === "ai" ? "AI sinh từ PKB" : "PKB"}):</strong> {kineticSummary}
                  </p>
                )}

                {!!kineticScenes.length && (
                  <div className="local-p1-ms-scene-list">
                    {kineticScenes.map((sc, idx) => {
                      const sum = readKineticBeatSummary(sc);
                      const enabled = sc.enabled !== false;
                      const isWhite = KINETIC_WHITE_BEAT_TYPES.has(sc.type);
                      return (
                        <div
                          key={sc.id}
                          className={`local-p1-ms-scene-row ${kineticPreviewIdx === idx ? "active" : ""} ${enabled ? "" : "disabled"}`}
                          onClick={() => setKineticPreviewIdx(idx)}
                        >
                          <div className="local-p1-ms-scene-head">
                            <label onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={e => setKineticScenes(prev => prev.map((it, i) => i === idx ? { ...it, enabled: e.target.checked } : it))}
                              />
                              <span>Beat {idx + 1} · {KINETIC_SCENE_LABELS[sc.type] ?? sc.type}</span>
                            </label>
                            <small>{isWhite ? "TRẮNG FLASH" : "MESH TỐI"} · {sc.min_duration_s.toFixed(1)}s</small>
                          </div>
                          {sc.type !== "portfolio_flash" && sc.type !== "wave_metrics" && (
                            <div className="local-p1-ms-scene-inputs">
                              <input
                                value={sum.primary}
                                aria-label={`Từ khóa beat ${idx + 1}`}
                                onChange={e => setKineticScenes(prev => prev.map((it, i) => i === idx ? updateKineticBeatPrimary(it, e.target.value) : it))}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">3. Bộ màu Mesh Glow & Ảnh Demo</h3>
                <div className="local-p1-ms-palettes">
                  {KINETIC_THEME_PRESETS.map(th => (
                    <button
                      key={th.id}
                      type="button"
                      className={`local-p1-ms-pal-card ${kineticTheme === th.id ? "active" : ""}`}
                      onClick={() => setKineticTheme(th.id)}
                    >
                      <span className="local-p1-ms-swatches">
                        {th.swatches.map((hex, i) => (
                          <i key={i} style={{ background: (th.id === "brand-glow" && i === 1 && kineticBrandColor) ? kineticBrandColor : hex }} />
                        ))}
                      </span>
                      <strong>{th.name}</strong>
                      <small>{th.desc}</small>
                    </button>
                  ))}
                </div>

                {!!assets.filter(a => !isVideoAsset(a)).length && session.crawlJobId && (
                  <div>
                    <span className="local-p1-help">
                      Ảnh chụp web cho beat Portfolio Flash (chọn tối đa 3 ảnh · đã chọn {kineticMediaIds.length}/3)
                    </span>
                    <div className="local-p1-ms-media-grid">
                      {assets.map((asset, aIdx) => {
                        if (isVideoAsset(asset)) return null;
                        const aid = text(asset.asset_id);
                        const selPos = kineticMediaIds.indexOf(aid);
                        return (
                          <button
                            key={aid}
                            type="button"
                            className={`local-p1-ms-media-item ${selPos >= 0 ? "active" : ""}`}
                            title={text(asset.label, aid)}
                            onClick={() => toggleKineticMedia(aid)}
                          >
                            <Image unoptimized width={240} height={150} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${aIdx}`, accessToken)} alt={text(asset.label, aid)} />
                            {selPos >= 0 && <b>#{selPos + 1}</b>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">4. Âm thanh & Định dạng xuất</h3>
                <div className="local-p1-ms-pills">
                  <button
                    type="button"
                    className={`local-p1-ms-pill ${kineticAudioMode === "music-sfx" ? "active" : ""}`}
                    onClick={() => setKineticAudioMode("music-sfx")}
                  >
                    <strong>Thuần nhạc + SFX (Chuẩn gốc)</strong>
                    <small>Chớp nhanh 1.5–3.5s/beat, không bị lời đọc kéo chậm</small>
                  </button>
                  <button
                    type="button"
                    className={`local-p1-ms-pill ${kineticAudioMode === "voiceover" ? "active" : ""}`}
                    onClick={() => setKineticAudioMode("voiceover")}
                  >
                    <strong>Giọng đọc TTS ngắn + Nhạc</strong>
                    <small>Đọc câu siêu ngắn khớp đúng từ khóa từng beat</small>
                  </button>
                </div>
                <div className="local-p1-config">
                  <label>{t("Tỷ lệ", "Ratio")}<select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}><option>9:16</option><option>16:9</option></select></label>
                  <label>{t("Độ phân giải", "Resolution")}<select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}><option>1080p</option><option>720p</option></select></label>
                  {kineticAudioMode === "voiceover" && (
                    <label>{t("Giọng đọc", "Voice")}<select value={voice} onChange={event => changeVideoPreference({ voice: event.target.value })}>{videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  )}
                  <label>{t("Âm thanh SFX", "SFX audio")}<select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>{sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  {kineticAudioMode === "music-sfx" && (
                    <label>{t("Nguồn SFX", "SFX source")}
                      <select value={sfxSource} onChange={event => setSfxSource(event.target.value as SfxSourceMode)}>
                        <option value="elevenlabs-fresh">{t("Tạo mới (ElevenLabs)", "Create fresh (ElevenLabs)")}</option>
                        <option value="default">{t("Âm thanh mặc định", "Default audio")}</option>
                      </select>
                    </label>
                  )}
                  <label className="wide">{t("Nhạc nền (BGM)", "Background music (BGM)")}<select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>{bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                </div>

                <details className="local-p1-disclosure">
                  <summary>{t("Nâng cao: ghi đè bằng JSON tùy chỉnh (tùy chọn)", "Advanced: override with custom JSON (optional)")}</summary>
                  <div className="local-p1-kinetic-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setKineticScriptJson(
                        kineticScenes.length
                          ? JSON.stringify({ scenes: kineticScenes.filter(s => s.enabled !== false).map(({ id, type, narration, min_duration_s, data }) => ({ id, type, narration, min_duration_s, data })) }, null, 2)
                          : buildSampleKineticScriptJson(name, url),
                      )}
                    >
                      {t("Xuất JSON hiện tại ra ô sửa", "Export current JSON to editor")}
                    </button>
                    {kineticScriptJson.trim() && (
                      <button type="button" className="text-button" onClick={() => setKineticScriptJson("")}>{t("Xóa JSON ghi đè", "Clear JSON override")}</button>
                    )}
                  </div>
                  <textarea
                    className="local-p1-kinetic-editor"
                    rows={6}
                    spellCheck={false}
                    value={kineticScriptJson}
                    onChange={event => setKineticScriptJson(event.target.value)}
                    placeholder="Để trống để dùng trực tiếp kịch bản từ ngắn ở mục 2..."
                  />
                  {kineticScriptJson.trim() && (
                    <p className={`local-p1-kinetic-status ${parsedKineticScript.ok ? "ok" : "err"}`}>
                      {parsedKineticScript.ok ? `✓ JSON hợp lệ · ${parsedKineticScript.count} beat (ưu tiên ghi đè)` : `✕ ${parsedKineticScript.error}`}
                    </p>
                  )}
                </details>
              </div>
            </>
          ) : template === "stomp-typo" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Kịch bản Stomp Typo AI</h3>
                    <p className="local-p1-help">
                      Thuần chữ ngắn IN HOA giật mạnh theo nhịp trống dậm — <strong>quét màn 3 màu phẳng</strong>, thanh chéo <code>/</code> đổi từ nghiêng, 6 hàng viền rỗng bật đặc và <strong>âm thanh SFX + Music từ ElevenLabs</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || stompLoading}
                    onClick={() => void generateStompAiScript({ nextVariation: stompScenes.length > 0 })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {stompLoading
                      ? "AI đang dậm nhịp…"
                      : stompScenes.length > 0
                        ? `Đổi phiên bản khác (#${stompSeed + 1})`
                        : "AI tạo kịch bản Stomp"}
                  </button>
                </div>

                <div>
                  <span className="local-p1-help">Ngôn ngữ kịch bản Stomp</span>
                  <div className="local-p1-ms-pills">
                    {STOMP_LANGUAGES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${stompLanguage === item.id ? "active" : ""}`}
                        disabled={stompLoading}
                        onClick={() => void generateStompAiScript({ angle: stompAngle, length: stompLength, language: item.id, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="local-p1-help">Góc đánh nhịp</span>
                  <div className="local-p1-ms-pills">
                    {STOMP_STORY_ANGLES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${stompAngle === item.id ? "active" : ""}`}
                        disabled={stompLoading}
                        onClick={() => void generateStompAiScript({ angle: item.id, length: stompLength, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="local-p1-help">Độ dài & số beat</span>
                  <div className="local-p1-ms-pills cols-3">
                    {STOMP_FORMAT_LENGTHS.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${stompLength === item.id ? "active" : ""}`}
                        disabled={stompLoading}
                        onClick={() => void generateStompAiScript({ angle: stompAngle, length: item.id, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                {stompSummary && (
                  <p className="local-p1-ms-summary">
                    <strong>
                      Phiên bản #{stompSeed}
                      {stompVariation ? ` · ${stompVariation.archetype_label || stompVariation.archetype} (${STOMP_VISUAL_STYLE_LABELS[stompVariation.visual_style] ?? stompVariation.visual_style})` : ""}
                      {" "}({stompSource === "ai" ? "AI sinh từ PKB" : "PKB"}):
                    </strong>{" "}
                    {stompSummary}
                    {stompVariation?.avoided_history_count ? ` · Đã né ${stompVariation.avoided_history_count} biến thể trước` : ""}
                  </p>
                )}

                {!!stompScenes.length && (
                  <div className="local-p1-ms-scene-list">
                    {stompScenes.map((sc, idx) => {
                      const sum = readStompBeatSummary(sc);
                      const enabled = sc.enabled !== false;
                      const slot = String(sc.data?.color_slot ?? (sc.type === "black_flash_lockup" ? "black" : "light")).toUpperCase();
                      const scaledDur = (sc.duration_s * (128 / stompTempo)).toFixed(1);
                      return (
                        <div
                          key={sc.id}
                          className={`local-p1-ms-scene-row ${stompPreviewIdx === idx ? "active" : ""} ${enabled ? "" : "disabled"}`}
                          onClick={() => setStompPreviewIdx(idx)}
                        >
                          <div className="local-p1-ms-scene-head">
                            <label onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={e => setStompScenes(prev => prev.map((it, i) => i === idx ? { ...it, enabled: e.target.checked } : it))}
                              />
                              <span>Beat {idx + 1} · {STOMP_SCENE_LABELS[sc.type] ?? sc.type}</span>
                            </label>
                            <small>{slot} · {scaledDur}s</small>
                          </div>
                          <div className="local-p1-ms-scene-inputs">
                            <input
                              value={sum.primary}
                              aria-label={`Từ khóa beat ${idx + 1}`}
                              placeholder={sc.type === "slash_swap" ? "TỪ TRƯỚC / TỪ SAU" : "TỪ KHÓA IN HOA"}
                              onChange={e => setStompScenes(prev => prev.map((it, i) => i === idx ? updateStompBeatPrimary(it, e.target.value) : it))}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">3. Bộ màu 3-Block Phẳng</h3>
                <div className="local-p1-ms-palettes">
                  {STOMP_PALETTE_PRESETS.map(pal => (
                    <button
                      key={pal.id}
                      type="button"
                      className={`local-p1-ms-pal-card ${stompPalette === pal.id ? "active" : ""}`}
                      onClick={() => setStompPalette(pal.id)}
                    >
                      <span className="local-p1-ms-swatches">
                        {pal.swatches.map((hex, i) => (
                          <i key={i} style={{ background: (pal.id === "brand-stomp" && i === 1 && stompBrandColor) ? stompBrandColor : hex }} />
                        ))}
                      </span>
                      <strong>{pal.name}</strong>
                      <small>{pal.desc}</small>
                    </button>
                  ))}
                </div>

                {!!assets.filter(a => !isVideoAsset(a)).length && session.crawlJobId && (
                  <div>
                    <span className="local-p1-help">
                      Ảnh sản phẩm cho beat Media Stomp (chọn tối đa 3 ảnh · đã chọn {stompMediaIds.length}/3)
                    </span>
                    <div className="local-p1-ms-media-grid">
                      {assets.map((asset, aIdx) => {
                        if (isVideoAsset(asset)) return null;
                        const aid = text(asset.asset_id);
                        const selPos = stompMediaIds.indexOf(aid);
                        return (
                          <button
                            key={aid}
                            type="button"
                            className={`local-p1-ms-media-item ${selPos >= 0 ? "active" : ""}`}
                            title={text(asset.label, aid)}
                            onClick={() => toggleStompMedia(aid)}
                          >
                            <Image unoptimized width={240} height={150} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${aIdx}`, accessToken)} alt={text(asset.label, aid)} />
                            {selPos >= 0 && <b>#{selPos + 1}</b>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">4. Nhịp BPM, Âm thanh ElevenLabs & Xuất bản</h3>
                <p className="local-p1-ms-banner">
                  <strong>ElevenLabs Beat Sequencer (6 lớp âm thanh chuẩn Stomp):</strong> Khóa nhịp từng nốt 16th-note đúng <strong>{stompTempo} BPM</strong> từ bộ one-shot ElevenLabs — <em>Whoosh · Bass Hit · Percussion Hit · Digital Click/Tick · Impact · Reverb Tail</em> (kèm vocal drop thương hiệu).
                </p>
                {kineticAudioMode === "music-sfx" && (
                  <div className="local-p1-ms-lock-row">
                    <span><strong>Giọng đọc tên thương hiệu kiểu AudioJungle:</strong> {stompVocalTag ? `Bật (“${name || "Brand"}”)` : "Tắt"}</span>
                    <label>
                      <input
                        type="checkbox"
                        checked={stompVocalTag}
                        onChange={e => setStompVocalTag(e.target.checked)}
                      />
                      Bật vocal drop ElevenLabs
                    </label>
                  </div>
                )}
                <div className="local-p1-config">
                  <label>{t("Tỷ lệ", "Ratio")}<select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}><option>16:9</option><option>9:16</option></select></label>
                  <label>{t("Độ phân giải", "Resolution")}<select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}><option>1080p</option><option>720p</option></select></label>
                  <label>Nhịp độ (BPM)
                    <select value={String(stompTempo)} onChange={e => setStompTempo(Number(e.target.value) as StompTempo)}>
                      {STOMP_TEMPOS.map(tp => <option key={tp.id} value={tp.id}>{tp.label}</option>)}
                    </select>
                  </label>
                  <label>
                    {t("Giọng đọc", "Voice")}
                    <select
                      value={kineticAudioMode === "voiceover" ? voice : "none"}
                      onChange={event => {
                        const val = event.target.value;
                        if (val === "none") {
                          setKineticAudioMode("music-sfx");
                        } else {
                          setKineticAudioMode("voiceover");
                          changeVideoPreference({ voice: val });
                        }
                      }}
                    >
                      {videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                      <option value="none">{t("Không dùng giọng đọc (Chỉ nhạc + SFX)", "No voiceover (Music + SFX only)")}</option>
                    </select>
                  </label>
                  <label>
                    {t("Nguồn nhạc + SFX", "Music + SFX source")}
                    <select value={sfxSource} onChange={event => setSfxSource(event.target.value as SfxSourceMode)}>
                      <option value="elevenlabs-fresh">{t("Nhạc + SFX · ElevenLabs", "Music + SFX · ElevenLabs")}</option>
                      <option value="default">{t("Nhạc + SFX · Mặc định", "Music + SFX · Default")}</option>
                    </select>
                  </label>
                  <label>{t("Âm thanh SFX", "SFX audio")}<select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>{sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  <label className="wide">{t("Nhạc nền (BGM)", "Background music (BGM)")}<select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>{bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                </div>

                <details className="local-p1-disclosure">
                  <summary>{t("Nâng cao: ghi đè bằng JSON tùy chỉnh (tùy chọn)", "Advanced: override with custom JSON (optional)")}</summary>
                  <div className="local-p1-kinetic-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setKineticScriptJson(
                        stompScenes.length
                          ? JSON.stringify({ scenes: stompScenes.filter(s => s.enabled !== false).map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })) }, null, 2)
                          : JSON.stringify({ scenes: [{ id: "st01", type: "curtain_word", duration_s: 1.0, data: { word: (name || "STOMP").toUpperCase(), color_slot: "light" } }] }, null, 2),
                      )}
                    >
                      {t("Xuất JSON hiện tại ra ô sửa", "Export current JSON to editor")}
                    </button>
                    {kineticScriptJson.trim() && (
                      <button type="button" className="text-button" onClick={() => setKineticScriptJson("")}>{t("Xóa JSON ghi đè", "Clear JSON override")}</button>
                    )}
                  </div>
                  <textarea
                    className="local-p1-kinetic-editor"
                    rows={6}
                    spellCheck={false}
                    value={kineticScriptJson}
                    onChange={event => setKineticScriptJson(event.target.value)}
                    placeholder="Để trống để dùng trực tiếp kịch bản Stomp Typo ở mục 2..."
                  />
                  {kineticScriptJson.trim() && (
                    <p className={`local-p1-kinetic-status ${parsedKineticScript.ok ? "ok" : "err"}`}>
                      {parsedKineticScript.ok ? `✓ JSON hợp lệ · ${parsedKineticScript.count} beat (ưu tiên ghi đè)` : `✕ ${parsedKineticScript.error}`}
                    </p>
                  )}
                </details>
              </div>
            </>
          ) : template === "swiss-lab" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Kịch bản Swiss Motion Lab AI</h3>
                    <p className="local-p1-help">
                      Showreel kỹ thuật chuẩn Thụy Sĩ (<strong>9:16 · 120 BPM · 9 cảnh</strong>): Khung ngắm timecode, 4 động từ, quả cầu hạt 3D, <strong>băng chuyền thẻ 3D ảnh web</strong>, Bento KPI & giọt lỏng Gooey.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || swissLoading}
                    onClick={() => void generateSwissAiScript({ nextVariation: swissScenes.length > 0 })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {swissLoading
                      ? "AI đang dàn Showreel…"
                      : swissScenes.length > 0
                        ? `Đổi phiên bản khác (#${swissSeed + 1})`
                        : "AI tạo kịch bản Swiss Lab"}
                  </button>
                </div>

                <div>
                  <span className="local-p1-help">Ngôn ngữ kịch bản</span>
                  <div className="local-p1-ms-pills">
                    {SWISS_LANGUAGES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${swissLanguage === item.id ? "active" : ""}`}
                        disabled={swissLoading}
                        onClick={() => void generateSwissAiScript({ angle: swissAngle, length: swissLength, language: item.id, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="local-p1-help">Góc trình diễn Showreel</span>
                  <div className="local-p1-ms-pills">
                    {SWISS_STORY_ANGLES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${swissAngle === item.id ? "active" : ""}`}
                        disabled={swissLoading}
                        onClick={() => void generateSwissAiScript({ angle: item.id, length: swissLength, language: swissLanguage, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="local-p1-help">Độ dài & cấu trúc cảnh</span>
                  <div className="local-p1-ms-pills cols-3">
                    {SWISS_FORMAT_LENGTHS.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`local-p1-ms-pill ${swissLength === item.id ? "active" : ""}`}
                        disabled={swissLoading}
                        onClick={() => void generateSwissAiScript({ angle: swissAngle, length: item.id, language: swissLanguage, nextVariation: false })}
                      >
                        <strong>{item.label}</strong>
                        <small>{item.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                {swissSummary && (
                  <p className="local-p1-ms-summary">
                    <strong>Phiên bản #{swissSeed} ({swissSource === "ai" ? "AI sinh từ PKB" : "PKB"}):</strong> {swissSummary}
                  </p>
                )}

                {!!swissScenes.length && (
                  <div className="local-p1-ms-scene-list">
                    {swissScenes.map((sc, idx) => {
                      const sum = readSwissSceneSummary(sc);
                      const enabled = sc.enabled !== false;
                      const surface = String(sc.data?.surface ?? "dark").toUpperCase();
                      const scaledDur = (sc.duration_s * (120 / swissTempo)).toFixed(1);
                      return (
                        <div
                          key={sc.id}
                          className={`local-p1-ms-scene-row ${swissPreviewIdx === idx ? "active" : ""} ${enabled ? "" : "disabled"}`}
                          onClick={() => setSwissPreviewIdx(idx)}
                        >
                          <div className="local-p1-ms-scene-head">
                            <label onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={e => setSwissScenes(prev => prev.map((it, i) => i === idx ? { ...it, enabled: e.target.checked } : it))}
                              />
                              <span>{SWISS_SCENE_LABELS[sc.type] ?? sc.type}</span>
                            </label>
                            <small>{surface} · {scaledDur}s</small>
                          </div>
                          <div className="local-p1-ms-scene-inputs">
                            <input
                              value={sum.primary}
                              aria-label={`Nội dung cảnh ${idx + 1}`}
                              onChange={e => setSwissScenes(prev => prev.map((it, i) => i === idx ? updateSwissScenePrimary(it, e.target.value) : it))}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">3. Bảng màu Swiss Editorial & Ảnh cho Thẻ 3D</h3>
                <div className="local-p1-ms-palettes">
                  {SWISS_PALETTE_PRESETS.map(pal => (
                    <button
                      key={pal.id}
                      type="button"
                      className={`local-p1-ms-pal-card ${swissPalette === pal.id ? "active" : ""}`}
                      onClick={() => setSwissPalette(pal.id)}
                    >
                      <span className="local-p1-ms-swatches">
                        {pal.swatches.map((hex, i) => (
                          <i key={i} style={{ background: (pal.id === "brand-lab" && i === 1 && swissBrandColor) ? swissBrandColor : hex }} />
                        ))}
                      </span>
                      <strong>{pal.name}</strong>
                      <small>{pal.desc}</small>
                    </button>
                  ))}
                </div>

                {!!assets.filter(a => !isVideoAsset(a)).length && session.crawlJobId && (
                  <div>
                    <span className="local-p1-help">
                      Ảnh chụp web gắn lên băng chuyền thẻ 3D (chọn tối đa 4 ảnh · đã chọn {swissMediaIds.length}/4)
                    </span>
                    <div className="local-p1-ms-media-grid">
                      {assets.map((asset, aIdx) => {
                        if (isVideoAsset(asset)) return null;
                        const aid = text(asset.asset_id);
                        const selPos = swissMediaIds.indexOf(aid);
                        return (
                          <button
                            key={aid}
                            type="button"
                            className={`local-p1-ms-media-item ${selPos >= 0 ? "active" : ""}`}
                            title={text(asset.label, aid)}
                            onClick={() => toggleSwissMedia(aid)}
                          >
                            <Image unoptimized width={240} height={150} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${aIdx}`, accessToken)} alt={text(asset.label, aid)} />
                            {selPos >= 0 && <b>#{selPos + 1}</b>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="local-p1-control-block local-p1-kinetic-box">
                <h3 className="local-p1-section-title">4. Nhịp 120 BPM, Âm thanh ElevenLabs Tech-Beat & Xuất bản</h3>
                <p className="local-p1-ms-banner">
                  <strong>ElevenLabs Tech-Beat Sequencer:</strong> Khóa nhịp Glitch-House <strong>{swissTempo} BPM</strong> từ bộ one-shot điện tử ElevenLabs — <em>Tech Kick · Tech Clap · Glitch Blip · Digital Tick · Whoosh · Synth Chord Outro</em>.
                </p>
                {kineticAudioMode === "music-sfx" && (
                  <div className="local-p1-ms-lock-row">
                    <span><strong>Giọng đọc tên thương hiệu cuối video:</strong> {swissVocalTag ? `Bật (“${name || "Brand"}”)` : "Tắt (Thuần điện tử chuẩn gốc)"}</span>
                    <label>
                      <input
                        type="checkbox"
                        checked={swissVocalTag}
                        onChange={e => setSwissVocalTag(e.target.checked)}
                      />
                      Bật vocal drop Outro
                    </label>
                  </div>
                )}
                <div className="local-p1-config">
                  <label>{t("Tỷ lệ", "Ratio")}<select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}><option>9:16</option><option>16:9</option></select></label>
                  <label>{t("Độ phân giải", "Resolution")}<select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}><option>1080p</option><option>720p</option></select></label>
                  <label>Nhịp độ (BPM)
                    <select value={String(swissTempo)} onChange={e => setSwissTempo(Number(e.target.value) as SwissTempo)}>
                      {SWISS_TEMPOS.map(tp => <option key={tp.id} value={tp.id}>{tp.label}</option>)}
                    </select>
                  </label>
                  <label>
                    {t("Giọng đọc", "Voice")}
                    <select
                      value={kineticAudioMode === "voiceover" ? voice : "none"}
                      onChange={event => {
                        const val = event.target.value;
                        if (val === "none") {
                          setKineticAudioMode("music-sfx");
                        } else {
                          setKineticAudioMode("voiceover");
                          changeVideoPreference({ voice: val });
                        }
                      }}
                    >
                      {videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                      <option value="none">{t("Không dùng giọng đọc (Chỉ nhạc + SFX)", "No voiceover (Music + SFX only)")}</option>
                    </select>
                  </label>
                  <label>
                    {t("Nguồn nhạc + SFX", "Music + SFX source")}
                    <select value={sfxSource} onChange={event => setSfxSource(event.target.value as SfxSourceMode)}>
                      <option value="elevenlabs-fresh">{t("Nhạc + SFX · ElevenLabs", "Music + SFX · ElevenLabs")}</option>
                      <option value="default">{t("Nhạc + SFX · Mặc định", "Music + SFX · Default")}</option>
                    </select>
                  </label>
                  <label>{t("Âm thanh SFX", "SFX audio")}<select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>{sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  <label className="wide">{t("Nhạc nền (BGM)", "Background music (BGM)")}<select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>{bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                </div>

                <details className="local-p1-disclosure">
                  <summary>{t("Nâng cao: ghi đè bằng JSON tùy chỉnh (tùy chọn)", "Advanced: override with custom JSON (optional)")}</summary>
                  <div className="local-p1-kinetic-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setKineticScriptJson(
                        swissScenes.length
                          ? JSON.stringify({ scenes: swissScenes.filter(s => s.enabled !== false).map(({ id, type, duration_s, data }) => ({ id, type, duration_s, data })) }, null, 2)
                          : JSON.stringify({ scenes: [{ id: "sw00", type: "init_radar", duration_s: 1.5, data: { surface: "dark", command: `LOADING ${(name || "BRAND").toUpperCase()}` } }] }, null, 2),
                      )}
                    >
                      {t("Xuất JSON hiện tại ra ô sửa", "Export current JSON to editor")}
                    </button>
                    {kineticScriptJson.trim() && (
                      <button type="button" className="text-button" onClick={() => setKineticScriptJson("")}>{t("Xóa JSON ghi đè", "Clear JSON override")}</button>
                    )}
                  </div>
                  <textarea
                    className="local-p1-kinetic-editor"
                    rows={6}
                    spellCheck={false}
                    value={kineticScriptJson}
                    onChange={event => setKineticScriptJson(event.target.value)}
                    placeholder="Để trống để dùng trực tiếp kịch bản Swiss Motion Lab ở mục 2..."
                  />
                  {kineticScriptJson.trim() && (
                    <p className={`local-p1-kinetic-status ${parsedKineticScript.ok ? "ok" : "err"}`}>
                      {parsedKineticScript.ok ? `✓ JSON hợp lệ · ${parsedKineticScript.count} cảnh (ưu tiên ghi đè)` : `✕ ${parsedKineticScript.error}`}
                    </p>
                  )}
                </details>
              </div>
            </>
          ) : template === "brand-ribbon" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Brand Ribbon Anthem (Ruy-băng đa sắc · 16:9 &amp; 9:16)</h3>
                    <p className="local-p1-help">
                      Phim thương hiệu nhịp nhanh với <strong>dải ruy-băng đa sắc uốn cong</strong>, con trỏ Figma kéo bo góc &amp; đa giác (<em>Phức tạp → Đơn giản</em>), thẻ UI trên nền tối, Pill Portal Zoom và <strong>1 giọng đọc TTS liền mạch</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || brandRibbonLoading}
                    onClick={() => void generateBrandRibbonAiScript({ nextVariation: Boolean(brandRibbonScript) })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {brandRibbonLoading
                      ? "Đang biên đạo kịch bản…"
                      : brandRibbonScript
                        ? `Đổi kịch bản & màu (#${brandRibbonSeed + 1})`
                        : "AI viết kịch bản Anthem"}
                  </button>
                </div>

                <div className="local-p1-config">
                  <label className="wide">
                    Bảng phối màu ruy-băng
                    <select value={brandRibbonPalette} onChange={event => setBrandRibbonPalette(event.target.value)}>
                      {BRAND_RIBBON_PALETTE_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Thời lượng &amp; nhịp cảnh
                    <select
                      value={brandRibbonLength}
                      onChange={event => {
                        const v = event.target.value;
                        setBrandRibbonLength(v === "short" || v === "full" ? v : "standard");
                      }}
                    >
                      {BRAND_RIBBON_LEN_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Ngôn ngữ kịch bản", "Script language")}
                    <select
                      value={resolveEffectiveScriptLanguage(brandRibbonLanguage, uiLanguage)}
                      onChange={event => {
                        const nextLang = normalizeUiLanguage(event.target.value);
                        setBrandRibbonLanguage(nextLang);
                        setScriptLanguageChoice(nextLang);
                      }}
                    >
                      {scriptLanguageOptions.map(opt => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Tỷ lệ khung hình", "Aspect ratio")}
                    <select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}>
                      <option>16:9</option>
                      <option>9:16</option>
                    </select>
                  </label>
                  <label>
                    {t("Độ phân giải", "Resolution")}
                    <select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}>
                      <option>720p</option>
                      <option>1080p</option>
                    </select>
                  </label>
                  <label>
                    {t("Chế độ âm thanh", "Audio mode")}
                    <select
                      value={kineticAudioMode}
                      onChange={event => setKineticAudioMode(event.target.value === "music-sfx" ? "music-sfx" : "voiceover")}
                    >
                      <option value="voiceover">{t("1 Giọng đọc TTS + Nhạc nền tự giảm âm", "Single TTS voiceover + auto-ducking BGM")}</option>
                      <option value="music-sfx">{t("Chỉ nhạc nền + SFX", "Music + SFX only (no voiceover)")}</option>
                    </select>
                  </label>
                  {kineticAudioMode === "voiceover" && (
                    <label>
                      {t("Giọng đọc", "Voice")}
                      <select value={voice} onChange={event => changeVideoPreference({ voice: event.target.value })}>
                        {videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                      </select>
                    </label>
                  )}
                  <label>
                    {t("Âm thanh SFX", "SFX audio")}
                    <select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>
                      {sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                    </select>
                  </label>
                  <label className="wide">
                    {t("Nhạc nền (BGM)", "Background music (BGM)")}
                    <select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>
                      {bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                    </select>
                  </label>
                </div>

                {brandRibbonScript && brandRibbonScript.scenes.length > 0 && (
                  <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                    <span className="local-p1-help">
                      <strong>Kịch bản {brandRibbonScript.scenes.length} phân cảnh</strong> — chỉnh trực tiếp lời đọc từng cảnh:
                    </span>
                    {brandRibbonScript.scenes.map((sc, idx) => (
                      <label key={sc.scene_id} style={{ display: "grid", gap: 4 }}>
                        <span className="local-p1-help">
                          <strong>#{idx + 1} · {sc.scene_type}</strong> (~{sc.duration_s}s)
                        </span>
                        <textarea
                          rows={2}
                          value={sc.narration}
                          onChange={event => {
                            const val = event.target.value;
                            setBrandRibbonScript(prev => {
                              if (!prev) return prev;
                              return {
                                ...prev,
                                scenes: prev.scenes.map((item, i) => i === idx ? { ...item, narration: val } : item),
                              };
                            });
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : template === "light-grunge" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Light Grunge Editorial (Giấy Grunge &amp; Cọ Mực · 9:16 &amp; 16:9)</h3>
                    <p className="local-p1-help">
                      Phong cách tạp chí nghệ thuật với <strong>giấy grunge stop-motion</strong>, chữ Serif đậm nét, vệt cọ sơn thương hiệu, khung <code>[ ]</code> quét cọ &amp; lưới ảnh cắt mảnh. Hỗ trợ <strong>1 giọng đọc TTS liền mạch</strong> hoặc <strong>nhạc nhịp nhanh không lời đọc</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || lightGrungeLoading}
                    onClick={() => void generateLightGrungeAiScript({ nextVariation: Boolean(lightGrungeScript) })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {lightGrungeLoading
                      ? "Đang biên đạo kịch bản…"
                      : lightGrungeScript
                        ? `Đổi kịch bản & biến thể (#${lightGrungeSeed + 1})`
                        : "AI viết kịch bản Light Grunge"}
                  </button>
                </div>

                <div className="local-p1-config">
                  <label className="wide">
                    Bảng phối màu &amp; giấy grunge
                    <select value={lightGrungePalette} onChange={event => setLightGrungePalette(event.target.value)}>
                      {LIGHT_GRUNGE_PALETTE_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Thời lượng &amp; nhịp cảnh
                    <select
                      value={lightGrungeLength}
                      onChange={event => {
                        const v = event.target.value;
                        setLightGrungeLength(v === "short" || v === "full" ? v : "standard");
                      }}
                    >
                      {LIGHT_GRUNGE_LEN_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Ngôn ngữ kịch bản", "Script language")}
                    <select
                      value={resolveEffectiveScriptLanguage(lightGrungeLanguage, uiLanguage)}
                      onChange={event => {
                        const nextLang = normalizeUiLanguage(event.target.value);
                        setLightGrungeLanguage(nextLang);
                        setScriptLanguageChoice(nextLang);
                      }}
                    >
                      {scriptLanguageOptions.map(opt => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Tỷ lệ khung hình", "Aspect ratio")}
                    <select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}>
                      <option>9:16</option>
                      <option>16:9</option>
                    </select>
                  </label>
                  <label>
                    {t("Độ phân giải", "Resolution")}
                    <select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}>
                      <option>720p</option>
                      <option>1080p</option>
                    </select>
                  </label>
                  <label>
                    Chế độ âm thanh
                    <select
                      value={kineticAudioMode}
                      onChange={event => setKineticAudioMode(event.target.value === "music-sfx" ? "music-sfx" : "voiceover")}
                    >
                      <option value="voiceover">1 Giọng đọc TTS + Nhạc nền tự giảm âm</option>
                      <option value="music-sfx">Nhạc nhịp nhanh + SFX (không lời đọc)</option>
                    </select>
                  </label>
                  {kineticAudioMode === "voiceover" && (
                    <label>
                      {t("Giọng đọc", "Voice")}
                      <select value={voice} onChange={event => changeVideoPreference({ voice: event.target.value })}>
                        {videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                      </select>
                    </label>
                  )}
                  <label>
                    {t("Âm thanh SFX", "SFX audio")}
                    <select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>
                      {sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                    </select>
                  </label>
                  <label className="wide">
                    {t("Nhạc nền (BGM)", "Background music (BGM)")}
                    <select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>
                      {bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                    </select>
                  </label>
                </div>

                {lightGrungeScript && lightGrungeScript.scenes.length > 0 && (
                  <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                    <span className="local-p1-help">
                      <strong>Kịch bản {lightGrungeScript.scenes.length} phân cảnh</strong>{" "}
                      {kineticAudioMode === "voiceover"
                        ? "— chỉnh trực tiếp lời đọc từng cảnh:"
                        : "— tóm tắt chữ hiển thị & nhịp chuyển cảnh (không lời đọc):"}
                    </span>
                    {lightGrungeScript.scenes.map((sc, idx) => {
                      const visualSummary = summarizeGrungeSceneVisual(sc.data);
                      return (
                        <div key={sc.scene_id} style={{ display: "grid", gap: 4 }}>
                          <span className="local-p1-help">
                            <strong>#{idx + 1} · {sc.scene_type}</strong> (~{sc.duration_s}s)
                            {visualSummary ? ` · Chữ trên khung hình: "${visualSummary}"` : ""}
                          </span>
                          {kineticAudioMode === "voiceover" && (
                            <textarea
                              rows={2}
                              value={sc.narration}
                              onChange={event => {
                                const val = event.target.value;
                                setLightGrungeScript(prev => {
                                  if (!prev) return prev;
                                  return {
                                    ...prev,
                                    scenes: prev.scenes.map((item, i) => i === idx ? { ...item, narration: val } : item),
                                  };
                                });
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : template === "explainer-host" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Explainer Host 2D (Paper Presenter · 9:16 &amp; 16:9)</h3>
                    <p className="local-p1-help">
                      Nhân vật Host 2D tự động biến hóa <strong>khác biệt mỗi lần tạo video</strong> (giới tính nam/nữ/trung tính, 10 kiểu tóc, kính, tai nghe/mũ, trang phục &amp; phụ kiện), nhép miệng chuẩn 30fps theo giọng đọc TTS và trình diễn 9 dạng thẻ UI tương tác kèm ảnh sản phẩm thật.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || explainerHostLoading}
                    onClick={() => void generateExplainerHostAiScript({ nextVariation: Boolean(explainerHostScript) })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {explainerHostLoading
                      ? "Đang tạo Host & kịch bản…"
                      : explainerHostScript
                        ? `Đổi nhân vật & kịch bản (#${explainerHostSeed + 1})`
                        : "AI viết kịch bản & chọn Host"}
                  </button>
                </div>

                {explainerHostScript?.character_label && (
                  <p className="local-p1-help" style={{ marginTop: 4 }}>
                    <strong>Nhân vật hiện tại:</strong> {explainerHostScript.character_label}
                  </p>
                )}

                <div className="local-p1-config">
                  <label className="wide">
                    Kiểu nhân vật Host 2D
                    <select
                      value={explainerHostGender}
                      onChange={event => {
                        const v = event.target.value;
                        setExplainerHostGender(
                          v === "female" || v === "male" || v === "neutral" ? v : "auto"
                        );
                      }}
                    >
                      {EXPLAINER_HOST_GENDER_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Thời lượng &amp; số cảnh
                    <select
                      value={explainerHostLength}
                      onChange={event => {
                        const v = event.target.value;
                        setExplainerHostLength(v === "short" || v === "full" ? v : "standard");
                      }}
                    >
                      {EXPLAINER_HOST_LEN_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Ngôn ngữ kịch bản", "Script language")}
                    <select
                      value={resolveEffectiveScriptLanguage(explainerHostLanguage, uiLanguage)}
                      onChange={event => {
                        const nextLang = normalizeUiLanguage(event.target.value);
                        setExplainerHostLanguage(nextLang);
                        setScriptLanguageChoice(nextLang);
                      }}
                    >
                      {scriptLanguageOptions.map(opt => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Tỷ lệ khung hình", "Aspect ratio")}
                    <select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}>
                      <option>9:16</option>
                      <option>16:9</option>
                    </select>
                  </label>
                  <label>
                    {t("Độ phân giải", "Resolution")}
                    <select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}>
                      <option>720p</option>
                      <option>1080p</option>
                    </select>
                  </label>
                  <label>
                    {t("Chế độ âm thanh", "Audio mode")}
                    <select
                      value={kineticAudioMode}
                      onChange={event => setKineticAudioMode(event.target.value === "music-sfx" ? "music-sfx" : "voiceover")}
                    >
                      <option value="voiceover">{t("Giọng đọc TTS + Nhạc nền tự giảm âm", "Single TTS voiceover + auto-ducking BGM")}</option>
                      <option value="music-sfx">{t("Chỉ nhạc nền + SFX", "Music + SFX only (no voiceover)")}</option>
                    </select>
                  </label>
                  {kineticAudioMode === "voiceover" && (
                    <label>
                      {t("Giọng đọc", "Voice")}
                      <select value={voice} onChange={event => changeVideoPreference({ voice: event.target.value })}>
                        {videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                      </select>
                    </label>
                  )}
                  <label>
                    {t("Âm thanh SFX", "SFX audio")}
                    <select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>
                      {sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                    </select>
                  </label>
                  <label className="wide">
                    {t("Nhạc nền (BGM)", "Background music (BGM)")}
                    <select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>
                      {bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}
                    </select>
                  </label>
                </div>

                {explainerHostScript && explainerHostScript.scenes.length > 0 && (
                  <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                    <span className="local-p1-help">
                      <strong>Kịch bản {explainerHostScript.scenes.length} phân cảnh</strong> — chỉnh trực tiếp tiêu đề &amp; lời đọc:
                    </span>
                    {explainerHostScript.scenes.map((sc, idx) => (
                      <div key={sc.scene_id} style={{ display: "grid", gap: 6, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)" }}>
                        <span className="local-p1-help">
                          <strong>#{idx + 1} · {sc.scene_type}</strong> (tư thế <code>{sc.pose}</code>)
                        </span>
                        <input
                          type="text"
                          value={sc.headline}
                          onChange={event => {
                            const val = event.target.value;
                            setExplainerHostScript(prev => {
                              if (!prev) return prev;
                              return {
                                ...prev,
                                scenes: prev.scenes.map((item, i) => i === idx ? { ...item, headline: val } : item),
                              };
                            });
                          }}
                          placeholder="Tiêu đề hiển thị"
                        />
                        <textarea
                          rows={2}
                          value={sc.narration}
                          onChange={event => {
                            const val = event.target.value;
                            setExplainerHostScript(prev => {
                              if (!prev) return prev;
                              return {
                                ...prev,
                                scenes: prev.scenes.map((item, i) => i === idx ? { ...item, narration: val } : item),
                              };
                            });
                          }}
                          placeholder="Lời đọc TTS"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : template === "music-mv" ? (
            <>
              <div className="local-p1-control-block local-p1-kinetic-box">
                <div className="local-p1-palette-head">
                  <div>
                    <h3 className="local-p1-section-title">2. Music MV · Rap Review (ElevenLabs Music / Nhạc upload)</h3>
                    <p className="local-p1-help">
                      Biến dữ liệu sản phẩm thành <strong>bài hát rap/pop có vocal</strong> (hoặc đồng bộ file nhạc của bạn), tự tách timestamp Karaoke từng từ bằng <strong>ElevenLabs Scribe</strong>, hoạt hình nhân vật 2D nhép nhịp &amp; chèn ảnh UI sản phẩm vào flashcard.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button local-p1-icon-btn"
                    disabled={busy || musicMvLoading}
                    onClick={() => void generateMusicMvAiScript({ nextVariation: Boolean(musicMvScript) })}
                  >
                    <Sparkles size={13.5} strokeWidth={2} aria-hidden="true" />
                    {musicMvLoading
                      ? "AI đang sáng tác…"
                      : musicMvScript
                        ? `Đổi lời khác (#${musicMvSeed + 1})`
                        : "AI viết lời bài hát"}
                  </button>
                </div>

                <div>
                  <span className="local-p1-help">Nguồn âm nhạc</span>
                  <div className="local-p1-ms-pills">
                    <button
                      type="button"
                      className={`local-p1-ms-pill ${musicMvSource === "elevenlabs" ? "active" : ""}`}
                      onClick={() => setMusicMvSource("elevenlabs")}
                    >
                      ElevenLabs Music AI (tự hát có lời)
                    </button>
                    <button
                      type="button"
                      className={`local-p1-ms-pill ${musicMvSource === "upload" ? "active" : ""}`}
                      onClick={() => setMusicMvSource("upload")}
                    >
                      Upload file nhạc của tôi (.mp3/.wav)
                    </button>
                  </div>
                </div>

                {musicMvSource === "upload" ? (
                  <div className="local-p1-config">
                    <label className="wide">
                      Chọn file nhạc (.mp3, .wav, .m4a, .ogg · tối đa 25MB)
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.m4a,.ogg"
                        disabled={musicMvAudioUploading}
                        onChange={event => void uploadMusicMvAudioFile(event.target.files?.[0] ?? null)}
                      />
                    </label>
                    {musicMvAudioName && (
                      <p className="local-p1-help wide">
                        ✓ Đã chọn: <strong>{musicMvAudioName}</strong>{musicMvAudioDur ? ` (${musicMvAudioDur}s)` : ""}
                      </p>
                    )}
                    <label className="wide" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <input
                        type="checkbox"
                        checked={musicMvPreferAudioLyrics}
                        onChange={event => setMusicMvPreferAudioLyrics(event.target.checked)}
                      />
                      <span>Tự lấy lời Karaoke trực tiếp từ bài hát upload (bằng Scribe STT) thay vì dùng lời viết bên dưới</span>
                    </label>
                  </div>
                ) : (
                  <div className="local-p1-config">
                    <label>
                      {t("Thể loại nhạc", "Music genre")}
                      <select value={musicMvGenre} onChange={event => setMusicMvGenre(event.target.value)}>
                        {MUSIC_MV_GENRE_OPTIONS.map(item => (
                          <option key={item.id} value={item.id}>{item.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t("Thời lượng bài hát", "Song length")}
                      <select
                        value={musicMvLength}
                        onChange={event => setMusicMvLength(event.target.value === "full" ? "full" : "short")}
                      >
                        {MUSIC_MV_LEN_OPTIONS.map(item => (
                          <option key={item.id} value={item.id}>{item.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="wide">
                      {t("Gợi ý phong cách nhạc riêng (tùy chọn)", "Custom music style prompt (optional)")}
                      <input
                        type="text"
                        value={musicMvCustomPrompt}
                        onChange={event => setMusicMvCustomPrompt(event.target.value)}
                        placeholder="VD: upbeat Vietnamese pop rap, bright plucked string hook, energetic female vocals"
                      />
                    </label>
                  </div>
                )}

                <div className="local-p1-config">
                  <label>
                    {t("Ngôn ngữ lời bài hát", "Song language")}
                    <select
                      value={musicMvLanguage}
                      onChange={event => {
                        const v = event.target.value;
                        setMusicMvLanguage(v === "bilingual" ? "bilingual" : normalizeUiLanguage(v));
                      }}
                    >
                      {MUSIC_MV_LANG_OPTIONS.map(item => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Tỷ lệ khung hình", "Aspect ratio")}
                    <select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}>
                      <option>9:16</option>
                      <option>16:9</option>
                    </select>
                  </label>
                  <label>
                    {t("Độ phân giải", "Resolution")}
                    <select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}>
                      <option>720p</option>
                      <option>1080p</option>
                    </select>
                  </label>
                </div>

                {musicMvScript && musicMvScript.sections.length > 0 && (
                  <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
                    <span className="local-p1-help">
                      <strong>Lời bài hát ({musicMvScript.song_title})</strong> — sửa trực tiếp từng dòng (1 dòng/câu):
                    </span>
                    {musicMvScript.sections.map((sec, sIdx) => (
                      <label key={sec.id} style={{ display: "grid", gap: 4 }}>
                        <span className="local-p1-help">
                          <strong>{sec.section_name}</strong> ({Math.round(sec.duration_ms / 1000)}s · cảnh <code>{sec.bg_scene}</code>)
                        </span>
                        <textarea
                          rows={Math.max(2, Math.min(4, sec.lines.length))}
                          value={sec.lines.join("\n")}
                          onChange={event => {
                            const nextLines = event.target.value.split("\n");
                            setMusicMvScript(prev => {
                              if (!prev) return prev;
                              const nextSecs = prev.sections.map((item, idx) =>
                                idx === sIdx ? { ...item, lines: nextLines } : item
                              );
                              return { ...prev, sections: nextSecs };
                            });
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="local-p1-control-block">
                <h3 className="local-p1-section-title">{t("3. Định dạng xuất & hiệu ứng", "3. Export format & effects")}</h3>
                <div className="local-p1-config">
                  {templateCapability(template).usesRatioPicker && (
                    <label>{t("Tỷ lệ", "Ratio")}<select value={ratio} onChange={event => changeVideoPreference({ ratio: event.target.value })}><option>9:16</option><option>16:9</option></select></label>
                  )}
                  <label>{t("Độ phân giải", "Resolution")}<select value={resolution} onChange={event => changeVideoPreference({ resolution: event.target.value })}><option>720p</option><option>1080p</option></select></label>
                  {templateCapability(template).usesTransition && (
                    <label>{t("Chuyển cảnh", "Transition")}<select value={transition} onChange={event => changeVideoPreference({ transition: event.target.value })}>{transitionPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  )}
                  {templateCapability(template).usesCaptionStyle && (
                    <label>{t("Kiểu phụ đề", "Caption style")}<select value={captionStyle} onChange={event => changeVideoPreference({ captionStyle: event.target.value })}>{captionStylePresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  )}
                  {templateCapability(template).usesTtsVoice && (
                    <label>{t("Giọng đọc", "Voice")}<select value={voice} onChange={event => changeVideoPreference({ voice: event.target.value })}>{videoVoices.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  )}
                  <label>{t("Âm thanh SFX", "SFX audio")}<select value={sfxPreset} onChange={event => changeVideoPreference({ sfxPreset: event.target.value })}>{sfxPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                  <label className="wide">{t("Nhạc nền (BGM)", "Background music (BGM)")}<select value={bgmPreset} onChange={event => changeVideoPreference({ bgmPreset: event.target.value })}>{bgmPresets.map(item => <option key={item.id} value={item.id}>{t(item.vi, item.en)}</option>)}</select></label>
                </div>
              </div>
            </>
          )}
        </div>

        <aside className="local-p1-studio-preview" aria-label="Xem trước khung hình">
          {(() => {
            const pvPlans = resolvePreviewScenePlans(sceneDrafts);
            const activePlan = pvPlans[previewSceneIndex] ?? pvPlans[0] ?? { layout: "hero-hook", surface: "base" as const, statValue: null };
            const pvLayout = activePlan.layout;
            const pvSurface = activePlan.surface;
            const pvStat = activePlan.statValue;
            const surf = resolvePreviewSurface(bgColor, accentColor, cardColor, pvSurface);
            const pvBg = surf.bg;
            const pvAccent = surf.accent;
            const pvCard = surf.card;
            const activeScene = sceneDrafts[previewSceneIndex] ?? sceneDrafts[0];
            const selectedAssetIndex = activeScene?.assetId ? assets.findIndex(asset => text(asset.asset_id) === activeScene.assetId) : -1;
            const previewAsset = selectedAssetIndex >= 0 ? assets[selectedAssetIndex] : undefined;
            const isLightBg = hexLuminance(pvBg) > 0.42;
            const isOffset = template === "offset-shadow";
            const isOffsetLite = template === "offset-shadow-lite";
            const isSocial = template === "social-media";
            const isReviewPro = template === "review-pro";
            const isKinetic = template === "kinetic-promo";
            const isModular = template === "modular-saas";
            const isStomp = template === "stomp-typo";
            const isSwiss = template === "swiss-lab";
            const textColor = contrastOn(pvBg);
            const cardText = contrastOn(pvCard);
            const cardMatchesAccent = contrastRatioHex(pvCard, pvAccent) < 2.2;
            const pvCardAccent = cardMatchesAccent ? cardText : pvAccent;
            const rawBadgeBg = hexLuminance(pvAccent) < 0.65 ? pvAccent : (isSocial ? "#5B5CE6" : "#111827");
            const badgeBg = cardMatchesAccent ? cardText : rawBadgeBg;
            const badgeFg = cardMatchesAccent ? pvCard : contrastOn(rawBadgeBg);
            const borderColor = (isOffset || isOffsetLite) ? (isLightBg ? "#111827" : "#0B0E11") : pvAccent;
            const shadowColor = isLightBg ? "#111827" : "#05070D";
            const sampleCaption = (activeScene?.subtitle || description || "Lời giới thiệu sản phẩm.").split(/\s+/).slice(0, 6).join(" ");
            const captionWords = sampleCaption.split(/\s+/).filter(Boolean);
            const activeWordIndex = Math.max(0, Math.min(captionWords.length - 1, Math.floor(captionWords.length / 2)));
            const hlBoxColor = isOffsetLite ? "#FACC15" : pvAccent;
            const hlBoxFg = contrastOn(hlBoxColor);
            let host = name || "reviewlab";
            try { if (url) host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
            const stepCount = Math.max(1, sceneDrafts.length);
            const stepNum = Math.min(stepCount, previewSceneIndex + 1);
            const pvUi = PREVIEW_UI_LABELS[effectiveScriptLanguage] ?? PREVIEW_UI_LABELS.vi;
            const ctaBtnLabel = effectiveScriptLanguage === "hi"
              ? `${name || host} ${pvUi.explore} >`
              : `${pvUi.explore} ${name || host} →`;
            const badgeTilt = stepNum % 2 === 1 ? "-3deg" : "3deg";
            const pvHighlights = activeScene?.highlights?.length ? activeScene.highlights.slice(0, 2) : [activeScene?.headline || description || "Tính năng nổi bật của sản phẩm"];
            const mediaEl = previewAsset && session.crawlJobId ? (
              isVideoAsset(previewAsset)
                ? <video muted autoPlay loop playsInline preload="metadata" src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${selectedAssetIndex}`, accessToken)} />
                : <Image unoptimized width={1280} height={720} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${selectedAssetIndex}`, accessToken)} alt="Tư liệu sản phẩm trong template" />
            ) : null;
            const pvCardStyle = isOffset || isOffsetLite
              ? { background: pvCard, color: cardText, border: `2.5px solid ${borderColor}`, boxShadow: `5px 5px 0 ${shadowColor}`, borderRadius: isOffsetLite ? "10px" : "6px" }
              : isSocial
                ? { background: pvCard, color: cardText, border: "1px solid rgba(15,23,42,0.12)", boxShadow: "0 12px 26px rgba(15,18,28,0.16)", borderRadius: "13px" }
                : { background: pvCard, color: cardText, border: `1px solid ${isLightBg ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.16)"}`, boxShadow: "0 12px 26px rgb(0 0 0 / .32)", borderRadius: "9px" };
            const activeModPal = MODULAR_PALETTE_PRESETS.find(p => p.id === modularPalette) ?? MODULAR_PALETTE_PRESETS[0];
            const activeModScene = modularScenes[modularPreviewIdx] ?? modularScenes[0];
            const activeModSum = activeModScene ? readModularSceneSummary(activeModScene) : null;
            const activeKinTheme = KINETIC_THEME_PRESETS.find(t => t.id === kineticTheme) ?? KINETIC_THEME_PRESETS[0];
            const kinPrimary = (kineticTheme === "brand-glow" && kineticBrandColor) ? kineticBrandColor : activeKinTheme.primary;
            const activeKinBeat = kineticScenes[kineticPreviewIdx] ?? kineticScenes[0];
            const activeKinSum = activeKinBeat ? readKineticBeatSummary(activeKinBeat) : null;
            const isKinWhiteBeat = activeKinBeat ? KINETIC_WHITE_BEAT_TYPES.has(activeKinBeat.type) : false;
            const activeStompPal = STOMP_PALETTE_PRESETS.find(p => p.id === stompPalette) ?? STOMP_PALETTE_PRESETS[0];
            const stompAccentHex = (stompPalette === "brand-stomp" && stompBrandColor) ? stompBrandColor : activeStompPal.accent;
            const activeStompBeat = stompScenes[stompPreviewIdx] ?? stompScenes[0];
            const activeStompSum = activeStompBeat ? readStompBeatSummary(activeStompBeat) : null;
            const stompSlot = String(activeStompBeat?.data?.color_slot ?? (activeStompBeat?.type === "black_flash_lockup" ? "black" : "light"));
            const stompBgHex = activeStompBeat?.type === "black_flash_lockup"
              ? "#000000"
              : stompSlot === "dark"
                ? activeStompPal.dark
                : stompSlot === "accent"
                  ? stompAccentHex
                  : activeStompPal.light;
            const stompInkHex = activeStompBeat?.type === "black_flash_lockup"
              ? "#FFFFFF"
              : stompSlot === "dark"
                ? (stompPalette === "brand-stomp" ? "#FFFFFF" : activeStompPal.inkDark)
                : stompSlot === "accent"
                  ? (stompPalette === "brand-stomp" ? contrastOn(stompAccentHex) : activeStompPal.inkAccent)
                  : (stompPalette === "brand-stomp" ? stompAccentHex : activeStompPal.inkLight);
            const stompSlashWords = (activeStompBeat?.type === "slash_swap" || activeStompBeat?.type === "split_clap")
              ? {
                before: String(activeStompBeat.data?.word_before ?? activeStompBeat.data?.word ?? "CŨ"),
                after: String(activeStompBeat.data?.word_after ?? activeStompBeat.data?.sub ?? "MỚI"),
              }
              : null;
            const activeSwissPal = SWISS_PALETTE_PRESETS.find(p => p.id === swissPalette) ?? SWISS_PALETTE_PRESETS[0];
            const swissAccentHex = (swissPalette === "brand-lab" && swissBrandColor) ? swissBrandColor : activeSwissPal.accent;
            const activeSwissScene = swissScenes[swissPreviewIdx] ?? swissScenes[0];
            const activeSwissSum = activeSwissScene ? readSwissSceneSummary(activeSwissScene) : null;
            const swissSurface = String(activeSwissScene?.data?.surface ?? "dark");
            const swissBgHex = swissSurface === "accent"
              ? swissAccentHex
              : swissSurface === "paper"
                ? activeSwissPal.paper
                : activeSwissPal.dark;
            const swissInkHex = swissSurface === "accent"
              ? (swissPalette === "brand-lab" ? contrastOn(swissAccentHex) : activeSwissPal.inkAccent)
              : swissSurface === "paper"
                ? activeSwissPal.inkPaper
                : activeSwissPal.inkDark;
            const effectivePreviewRatio = isModular && !modularAllowPortrait ? "16:9" : ratio;
            const modBgImage = modularTexture === "clean"
              ? "none"
              : modularTexture === "dots"
                ? `radial-gradient(${activeModPal.dark ? "rgba(248,250,252,0.22)" : "rgba(17,19,21,0.18)"} 1.5px, transparent 1.5px)`
                : `linear-gradient(to right, ${activeModPal.dark ? "rgba(248,250,252,0.08)" : "rgba(17,19,21,0.06)"} 1px, transparent 1px), linear-gradient(to bottom, ${activeModPal.dark ? "rgba(248,250,252,0.08)" : "rgba(17,19,21,0.06)"} 1px, transparent 1px)`;
            return <>
          <div className="local-p1-preview-bar">
            <strong>{t("Xem trước", "Preview")}</strong>
            <span>
              {TEMPLATE_CATALOG.find(item => item.id === template)?.name ?? template} · {effectivePreviewRatio} ·{" "}
              <b className="local-p1-pv-layout-chip">
                {isModular
                  ? (activeModScene ? (MODULAR_SCENE_LABELS[activeModScene.type] ?? activeModScene.type) : activeModPal.name)
                  : isKinetic
                    ? (activeKinBeat ? (KINETIC_SCENE_LABELS[activeKinBeat.type] ?? activeKinBeat.type) : activeKinTheme.name)
                    : isStomp
                      ? (activeStompBeat ? (STOMP_SCENE_LABELS[activeStompBeat.type] ?? activeStompBeat.type) : activeStompPal.name)
                      : isSwiss
                        ? (activeSwissScene ? (SWISS_SCENE_LABELS[activeSwissScene.type] ?? activeSwissScene.type) : activeSwissPal.name)
                        : (LAYOUT_SHORT_LABELS[pvLayout] ?? pvLayout)}
              </b>
            </span>
          </div>
          {isModular ? (
            !!modularScenes.length && (
              <div className="local-p1-preview-tabs">
                {modularScenes.map((sc, idx) => (
                  <button key={sc.id} type="button" className={modularPreviewIdx === idx ? "active" : ""} onClick={() => setModularPreviewIdx(idx)}>
                    {t("Cảnh", "Scene")} {idx + 1}
                  </button>
                ))}
              </div>
            )
          ) : isKinetic ? (
            !!kineticScenes.length && (
              <div className="local-p1-preview-tabs">
                {kineticScenes.map((sc, idx) => (
                  <button key={sc.id} type="button" className={kineticPreviewIdx === idx ? "active" : ""} onClick={() => setKineticPreviewIdx(idx)}>
                    Beat {idx + 1}
                  </button>
                ))}
              </div>
            )
          ) : isStomp ? (
            !!stompScenes.length && (
              <div className="local-p1-preview-tabs">
                {stompScenes.map((sc, idx) => (
                  <button key={sc.id} type="button" className={stompPreviewIdx === idx ? "active" : ""} onClick={() => setStompPreviewIdx(idx)}>
                    Beat {idx + 1}
                  </button>
                ))}
              </div>
            )
          ) : isSwiss ? (
            !!swissScenes.length && (
              <div className="local-p1-preview-tabs">
                {swissScenes.map((sc, idx) => (
                  <button key={sc.id} type="button" className={swissPreviewIdx === idx ? "active" : ""} onClick={() => setSwissPreviewIdx(idx)}>
                    {String(idx).padStart(2, "0")}
                  </button>
                ))}
              </div>
            )
          ) : (
            !!sceneDrafts.length && (
              <div className="local-p1-preview-tabs">
                {sceneDrafts.map((scene, idx) => <button key={scene.id} type="button" className={previewSceneIndex === idx ? "active" : ""} onClick={() => setPreviewSceneIndex(idx)}>{t("Cảnh", "Scene")} {idx + 1}</button>)}
              </div>
            )
          )}

          <div
            key={`${template}-${isModular ? `${modularPreviewIdx}-${modularPalette}-${modularTexture}` : isKinetic ? `${kineticPreviewIdx}-${kineticTheme}` : isStomp ? `${stompPreviewIdx}-${stompPalette}` : isSwiss ? `${swissPreviewIdx}-${swissPalette}` : `${previewSceneIndex}-${pvLayout}-${captionStyle}`}`}
            className={`local-p1-template-preview ${template} layout-${pvLayout} ${effectivePreviewRatio === "9:16" ? "portrait" : "landscape"}`}
            style={{
              backgroundColor: isSwiss ? swissBgHex : isStomp ? stompBgHex : isKinetic ? (isKinWhiteBeat ? "#FFFFFF" : activeKinTheme.swatches[0]) : isModular ? activeModPal.paper : pvBg,
              backgroundImage: (isStomp || isSwiss)
                ? "none"
                : isKinetic
                  ? (isKinWhiteBeat
                    ? "none"
                    : `radial-gradient(circle at 30% 25%, ${kinPrimary}E8 0%, transparent 56%), radial-gradient(circle at 75% 74%, ${activeKinTheme.dark}EE 0%, transparent 58%), radial-gradient(circle at 20% 82%, ${kinPrimary}99 0%, transparent 48%)`)
                  : isModular
                    ? modBgImage
                    : isOffsetLite
                      ? `linear-gradient(to bottom, transparent 62%, rgba(7,12,14,0.82) 100%), radial-gradient(${isLightBg ? "rgba(17,24,39,0.12)" : "rgba(255,255,255,0.12)"} 1px, transparent 1px)`
                      : isOffset
                        ? `radial-gradient(${isLightBg ? "rgba(17,24,39,0.13)" : "rgba(255,255,255,0.14)"} 1px, transparent 1px)`
                        : isSocial
                          ? `linear-gradient(to right, ${isLightBg ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.08)"} 1px, transparent 1px), linear-gradient(to bottom, ${isLightBg ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.08)"} 1px, transparent 1px)`
                          : `radial-gradient(circle at ${pvSurface === "inverted" ? "24% 22%" : "78% 18%"}, ${pvAccent}26, transparent 52%), radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)`,
              backgroundSize: (isStomp || isSwiss) ? "auto" : isKinetic ? "140% 140%" : isModular ? (modularTexture === "dots" ? "14px 14px" : "16px 16px") : isOffsetLite ? "100% 100%, 14px 14px" : isOffset ? "12px 12px" : isSocial ? "22px 22px" : "100% 100%, 16px 16px",
              color: isSwiss ? swissInkHex : isStomp ? stompInkHex : isKinetic ? (isKinWhiteBeat ? "#111315" : "#FFFFFF") : isModular ? activeModPal.ink : textColor,
            }}
          >
            {isModular ? (
              <div className={`local-p1-ms-stage ${activeModPal.dark ? "is-dark" : ""}`}>
                <i className="local-p1-ms-shape s1" style={{ background: activeModPal.swatches[2] }} aria-hidden="true" />
                <i className="local-p1-ms-shape s2" style={{ background: (modularPalette === "brand-adaptive" && modularBrandColor) ? modularBrandColor : activeModPal.swatches[1] }} aria-hidden="true" />
                <i className="local-p1-ms-shape s3" style={{ background: activeModPal.swatches[3] }} aria-hidden="true" />
                <i className="local-p1-ms-shape s4" style={{ background: activeModPal.swatches[0] }} aria-hidden="true" />
                <span className="local-p1-ms-tag" style={{ background: activeModPal.swatches[0] }}>
                  {activeModPal.name.toUpperCase()} · {modularTempo} BPM · NO TTS
                </span>
                <div className="local-p1-ms-modal">
                  <small>{activeModSum?.secondary || `Introducing ${name || host}`}</small>
                  <strong>{activeModSum?.primary || name || "Đang chờ AI tạo kịch bản…"}</strong>
                </div>
                <div className="local-p1-ms-tree">
                  <b className="g" style={{ background: (modularPalette === "brand-adaptive" && modularBrandColor) ? modularBrandColor : activeModPal.swatches[1] }}>{modularIntro.toUpperCase()}</b>
                  <b className="b" style={{ background: activeModPal.swatches[3] }}>{modularOutro.toUpperCase()}</b>
                </div>
              </div>
            ) : isKinetic ? (
              <div className="local-p1-kp-stage">
                <span
                  className="local-p1-kp-tag"
                  style={isKinWhiteBeat ? { background: "rgba(17,19,21,0.08)", borderColor: "rgba(17,19,21,0.18)", color: kinPrimary } : undefined}
                >
                  {isKinWhiteBeat ? "WHITE FLASH BEAT" : `${activeKinTheme.name.toUpperCase()} · ${kineticAudioMode === "music-sfx" ? "MUSIC+SFX" : "TTS"}`}
                </span>
                <div className="local-p1-kp-headline" style={{ color: isKinWhiteBeat ? "#111315" : "#FFFFFF" }}>
                  {activeKinSum?.secondary && <span>{activeKinSum.secondary}</span>}
                  <em style={{ color: isKinWhiteBeat ? "#FFFFFF" : kinPrimary, background: isKinWhiteBeat ? kinPrimary : "#FFFFFF" }}>
                    {activeKinSum?.primary || name || "Bắt Đầu"}
                  </em>
                </div>
                {!isKinWhiteBeat && (
                  <div className="local-p1-kp-wave" aria-hidden="true">
                    <i style={{ color: kinPrimary }}>{activeKinBeat ? `${activeKinBeat.min_duration_s.toFixed(1)}s` : "2.2s"}</i>
                  </div>
                )}
              </div>
            ) : isStomp ? (
              <div className="local-p1-stomp-stage" style={{ color: stompInkHex }}>
                <span className="local-p1-stomp-meta" style={{ borderColor: `${stompInkHex}40`, color: stompInkHex }}>
                  {activeStompPal.name.toUpperCase()}
                  {stompVariation ? ` · ${(STOMP_VISUAL_STYLE_LABELS[stompVariation.visual_style] ?? stompVariation.visual_style).toUpperCase()}` : ""}
                  {" "}· {stompTempo} BPM
                </span>
                {activeStompBeat?.type === "micro_echo_word" && (
                  <>
                    <span className="local-p1-stomp-micro t">{activeStompSum?.primary || "STOMP"}</span>
                    <span className="local-p1-stomp-micro bl">{activeStompSum?.primary || "STOMP"}</span>
                    <span className="local-p1-stomp-micro br">{activeStompSum?.primary || "STOMP"}</span>
                  </>
                )}
                {activeStompBeat?.type === "echo_stack" ? (
                  <div className="local-p1-stomp-stack">
                    <span className="hollow" style={{ WebkitTextStrokeColor: stompInkHex }}>{activeStompSum?.primary || "STOMP"}</span>
                    <span className="solid">{activeStompSum?.primary || "STOMP"}</span>
                    <span className="hollow" style={{ WebkitTextStrokeColor: stompInkHex }}>{activeStompSum?.primary || "STOMP"}</span>
                  </div>
                ) : (activeStompBeat?.type === "slash_swap" || activeStompBeat?.type === "split_clap") && stompSlashWords ? (
                  <div className="local-p1-stomp-slash">
                    <small>{stompSlashWords.before}</small>
                    <i style={{ background: stompInkHex }} aria-hidden="true" />
                    <em>{stompSlashWords.after}</em>
                  </div>
                ) : activeStompBeat?.type === "black_flash_lockup" ? (
                  <div className="local-p1-stomp-lockup">
                    <strong>{activeStompSum?.primary || (name || "BRAND").toUpperCase()}</strong>
                    <span>{activeStompSum?.secondary || host.toUpperCase()}</span>
                  </div>
                ) : (
                  <strong className="local-p1-stomp-word">
                    {activeStompSum?.primary || (name || "STOMP").toUpperCase()}
                  </strong>
                )}
              </div>
            ) : isSwiss ? (
              <div className="local-p1-swiss-stage" style={{ color: swissInkHex }}>
                <div className="local-p1-swiss-hud-top">
                  <span>{(name || "SHOWREEL").toUpperCase().slice(0, 10)} &apos;26</span>
                  <span>00:00:{String(Math.min(14, swissPreviewIdx * 2)).padStart(2, "0")}:12</span>
                </div>
                <div className="local-p1-swiss-body">
                  <em className="local-p1-swiss-kicker" style={{ color: swissSurface === "accent" ? swissInkHex : swissAccentHex }}>
                    {SWISS_SCENE_LABELS[activeSwissScene?.type ?? "init_radar"] ?? "SWISS LAB"}
                  </em>
                  <strong className="local-p1-swiss-main">
                    {activeSwissSum?.primary || (name || "SWISS LAB").toUpperCase()}
                  </strong>
                  {activeSwissSum?.secondary && (
                    <small className="local-p1-swiss-sub">{activeSwissSum.secondary}</small>
                  )}
                </div>
                <div className="local-p1-swiss-hud-bot">
                  <span>{String(swissPreviewIdx).padStart(2, "0")}/{String(Math.max(1, swissScenes.length - 1)).padStart(2, "0")}</span>
                  <span>● {swissTempo} BPM</span>
                </div>
                <div className="local-p1-swiss-rail" aria-hidden="true">
                  <i style={{ width: `${Math.round(((swissPreviewIdx + 1) / Math.max(1, swissScenes.length)) * 100)}%`, background: swissSurface === "accent" ? "#111111" : swissAccentHex }} />
                </div>
              </div>
            ) : <>
            <div className={`local-p1-pv-segments ${isSocial ? "is-story" : ""}`}>
              {Array.from({ length: stepCount }, (_, i) => {
                const isCompleted = i < stepNum - 1;
                const isCurrent = i === stepNum - 1;
                const trackBg = isLightBg ? "rgba(17,24,39,0.14)" : "rgba(255,255,255,0.20)";
                const doneBg = isSocial ? textColor : pvAccent;
                return (
                  <i key={i} style={{ background: isCompleted ? doneBg : trackBg }}>
                    {isCurrent && <b className="local-p1-pv-seg-fill" style={{ background: pvAccent }} />}
                  </i>
                );
              })}
            </div>
            {isOffset && <div className="local-p1-pv-meta">
              <span className="local-p1-pv-brand" style={{ background: pvCard, color: cardText, border: `2px solid ${borderColor}`, boxShadow: `3px 3px 0 ${shadowColor}` }}>
                <i style={{ background: pvCardAccent }} />{host}
              </span>
              <span className="local-p1-pv-step" style={{ background: badgeBg, color: badgeFg, border: `2px solid ${borderColor}`, boxShadow: `3px 3px 0 ${shadowColor}` }}>
                {String(stepNum).padStart(2, "0")} / {String(stepCount).padStart(2, "0")}
              </span>
            </div>}
            {isOffsetLite && (pvLayout === "hero-hook" || pvLayout === "cta-closer" || pvLayout === "split-checklist") && <div className="local-p1-ol-top">
              <div className="local-p1-ol-num-wrap">
                <span className="local-p1-ol-num" style={{ WebkitTextStrokeColor: isLightBg ? "#0b0e11" : "#f8fafc" }}>{String(stepNum).padStart(2, "0")}</span>
                <span className="local-p1-ol-dash"><i style={{ background: isLightBg ? "#0b0e11" : "#f8fafc" }} /><b style={{ background: isLightBg ? "#0b0e11" : "#f8fafc" }} /></span>
              </div>
              <div className="local-p1-ol-badge" aria-hidden="true">
                <span>✦</span>
                <i style={{ background: pvAccent }}>★</i>
              </div>
            </div>}

            {pvLayout === "cta-closer" || (!previewAsset && pvLayout !== "stat-callout" && pvLayout !== "compare-pricing") ? (
              <div className={`local-p1-pv-center ${isOffset ? "is-stamp" : ""}`}>
                <div className="local-p1-pv-cta-card" style={pvCardStyle}>
                  {!isSocial && <span className="local-p1-pv-cta-ribbon" style={{ background: pvCardAccent }} />}
                  <span className={`local-p1-pv-badge ${isOffset ? "is-corner-pop" : ""}`} style={{ background: badgeBg, color: badgeFg, borderRadius: isSocial ? "999px" : "4px", border: isOffset ? `2px solid ${borderColor}` : "none", ...(isOffset ? { ["--badge-tilt" as string]: badgeTilt } : {}) }}>{isSocial ? `# ${activeScene?.badge || pvUi.try}` : (activeScene?.badge || pvUi.try)}</span>
                  <strong>{activeScene?.headline || name || pvUi.exploreNow}</strong>
                  <span className="local-p1-pv-cta-btn" style={{ background: badgeBg, color: badgeFg, borderRadius: isSocial ? "999px" : "6px", border: isOffset ? `2px solid ${borderColor}` : "none", boxShadow: isOffset ? `3px 3px 0 ${shadowColor}` : "0 6px 14px rgb(0 0 0 / .22)" }}>{ctaBtnLabel}</span>
                </div>
              </div>
            ) : pvLayout === "stat-callout" ? (
              <div className="local-p1-pv-stack">
                <div className={`local-p1-pv-stat-box ${isOffset ? "is-stamp" : ""}`} style={pvCardStyle}>
                  <span className="local-p1-pv-badge" style={{ background: badgeBg, color: badgeFg }}>{activeScene?.badge || pvUi.metric}</span>
                  <strong className="local-p1-pv-stat-val" style={{ color: pvCardAccent }}>{pvStat || `${String(stepNum).padStart(2, "0")}/${String(stepCount).padStart(2, "0")}`}</strong>
                  <span className="local-p1-pv-stat-lbl">{activeScene?.headline || name}</span>
                </div>
                {mediaEl && <div className="local-p1-pv-card" style={pvCardStyle}><div className="local-p1-pv-media local-p1-pv-media-compact">{mediaEl}</div></div>}
              </div>
            ) : pvLayout === "compare-pricing" ? (
              <div className="local-p1-pv-stack">
                <strong className="local-p1-pv-headline" style={{ color: textColor }}>{activeScene?.headline || name}</strong>
                <div className="local-p1-pv-compare-grid">
                  <div className="local-p1-pv-compare-col" style={pvCardStyle}>
                    <span className="local-p1-pv-badge" style={{ background: "#111827", color: "#FFFFFF" }}>{pvUi.starter}</span>
                    <p>{pvHighlights[0] || pvUi.starterDesc}</p>
                  </div>
                  <div className="local-p1-pv-compare-col" style={{ ...pvCardStyle, borderColor: pvAccent }}>
                    <span className="local-p1-pv-badge" style={{ background: pvAccent, color: contrastOn(pvAccent) }}>{pvUi.pro}</span>
                    <p>{pvHighlights[1] || activeScene?.headline || pvUi.proDesc}</p>
                  </div>
                </div>
                {mediaEl && <div className="local-p1-pv-card" style={pvCardStyle}><div className="local-p1-pv-media local-p1-pv-media-compact">{mediaEl}</div></div>}
              </div>
            ) : pvLayout === "split-checklist" ? (
              <div className="local-p1-pv-stack">
                <div className={`local-p1-pv-info-card local-p1-pv-checklist-top ${isOffset ? "is-stamp" : ""}`} style={pvCardStyle}>
                  <span className="local-p1-pv-kicker" style={{ color: pvAccent }}>◆ {(activeScene?.badge || pvUi.highlight).toUpperCase()}</span>
                  <strong className="local-p1-pv-headline" style={{ color: cardText }}>{activeScene?.headline || name}</strong>
                  {isOffsetLite && <span className="local-p1-ol-underline" style={{ background: pvAccent }} />}
                  <ul>{pvHighlights.map((pt, i) => <li key={i}><i style={{ background: badgeBg, color: badgeFg }}>✓</i><span>{pt}</span></li>)}</ul>
                </div>
                {mediaEl && <div className="local-p1-pv-card" style={pvCardStyle}><div className="local-p1-pv-media local-p1-pv-media-compact">{mediaEl}</div></div>}
              </div>
            ) : pvLayout === "browser-focus" && mediaEl ? (
              <div className="local-p1-pv-stack">
                <div className="local-p1-pv-focus-head">
                  <span className="local-p1-pv-badge" style={{ background: badgeBg, color: badgeFg }}>{activeScene?.badge || "DEMO"}</span>
                  <strong className="local-p1-pv-headline" style={{ color: textColor }}>{activeScene?.headline || name}</strong>
                </div>
                <div className={`local-p1-pv-card ${isReviewPro ? "is-review-pro" : ""}`} style={pvCardStyle}>
                  <div className={`local-p1-pv-chrome ${isReviewPro ? "has-sheen" : ""}`} style={{ background: pvCard, borderBottom: "1px solid rgba(15,23,42,0.10)" }}>
                    <div><i /><i /><i /></div>
                    <span style={{ color: cardText }}>{host}</span>
                    <b style={{ background: badgeBg, color: badgeFg }}>{previewAsset && isVideoAsset(previewAsset) ? "CLIP" : "DEMO"}</b>
                  </div>
                  <div className={`local-p1-pv-media local-p1-pv-focus-media ${isReviewPro ? "has-spotlight" : ""}`}>
                    {mediaEl}
                    {isReviewPro && <span className="local-p1-rp-ripple" style={{ color: pvAccent }} aria-hidden="true"><i /><b /></span>}
                  </div>
                </div>
              </div>
            ) : isOffsetLite ? (
              <div className="local-p1-pv-center">
                <div className="local-p1-ol-card" style={pvCardStyle}>
                  <span className="local-p1-ol-kicker">{(activeScene?.badge || pvUi.highlight).toUpperCase()}</span>
                  <strong className="local-p1-ol-headline" style={{ color: cardText }}>{activeScene?.headline || name || pvUi.productFallback}</strong>
                  <span className="local-p1-ol-underline" style={{ background: pvAccent }} />
                  {pvHighlights[0] && <p className="local-p1-ol-sub">{pvHighlights[0]}</p>}
                  {mediaEl && <div className="local-p1-pv-media local-p1-ol-media">{mediaEl}</div>}
                </div>
              </div>
            ) : isSocial && mediaEl ? <>
              <div className="local-p1-sm-micro">
                <span>Daily Product Story</span>
                <span>Review Poster</span>
              </div>
              <div className="local-p1-sm-hero">
                <strong className="local-p1-pv-headline" style={{ color: textColor }}>{activeScene?.headline || name || pvUi.productFallback}</strong>
                <div className="local-p1-sm-hero-right">
                  <span className="local-p1-sm-url-pill" style={{ background: textColor, color: pvBg }}>https://{host}</span>
                  <span className="local-p1-sm-count" style={{ color: textColor }}>{String(stepNum).padStart(2, "0")}/{String(stepCount).padStart(2, "0")} ↖</span>
                </div>
              </div>
              <div className="local-p1-pv-center">
                <div className="local-p1-pv-card local-p1-sm-post" style={pvCardStyle}>
                  <div className="local-p1-sm-post-head">
                    <div className="local-p1-sm-user">
                      <span className="local-p1-ig-ring"><i style={{ background: cardText, color: pvCard }}>{(name || host)[0]?.toUpperCase() || "R"}</i></span>
                      <strong style={{ color: cardText }}>{host} <b>✓</b></strong>
                    </div>
                    <span className="local-p1-sm-dots">⋮</span>
                  </div>
                  <div className="local-p1-pv-media local-p1-sm-media">{mediaEl}</div>
                  <div className="local-p1-sm-post-bar">
                    <span>
                      <span className="local-p1-sm-heart-wrap" aria-hidden="true">
                        <b className="local-p1-sm-heart-main">♥</b>
                        <i className="local-p1-sm-heart-float f1">♥</i>
                        <i className="local-p1-sm-heart-float f2">♥</i>
                        <i className="local-p1-sm-heart-float f3">♥</i>
                      </span>
                      💬 ✈
                    </span>
                    <em className="local-p1-sm-script">Tap here</em>
                    <span>🔖</span>
                  </div>
                </div>
              </div>
              <div className="local-p1-sm-editorial">
                <strong style={{ color: textColor }}>{activeScene?.badge || pvUi.highlight}</strong>
                <p style={{ color: textColor }}>{pvHighlights.join(". ")}</p>
              </div>
            </> : <>
              <div
                className={`local-p1-pv-title-card ${isOffset ? "is-stamp" : ""}`}
                style={isOffset ? { ...pvCardStyle, borderLeft: `6px solid ${pvAccent}` } : undefined}
              >
                <span
                  className={`local-p1-pv-badge ${isOffset ? "is-corner-pop" : ""}`}
                  style={{
                    background: badgeBg,
                    color: badgeFg,
                    borderRadius: "4px",
                    border: isOffset ? `2px solid ${borderColor}` : "none",
                    boxShadow: isOffset ? `3px 3px 0 ${shadowColor}` : "none",
                    ...(isOffset ? { ["--badge-tilt" as string]: badgeTilt } : {}),
                  }}
                >
                  {activeScene?.badge || (effectiveScriptLanguage === "vi" ? TEMPLATE_CATALOG.find(item => item.id === template)?.badge : undefined) || pvUi.highlight}
                </span>
                <strong className="local-p1-pv-headline" style={{ color: isOffset ? cardText : textColor }}>{activeScene?.headline || name || pvUi.productFallback}</strong>
              </div>
              {mediaEl && <div className={`local-p1-pv-center ${isOffset ? "is-stamp" : ""}`}>
                <div className={`local-p1-pv-card ${isOffset ? "is-stamp-card" : ""} ${isReviewPro ? "is-review-pro" : ""}`} style={pvCardStyle}>
                  <div className={`local-p1-pv-chrome ${isReviewPro ? "has-sheen" : ""}`} style={{ background: pvCard, borderBottom: isOffset ? `2px solid ${borderColor}` : "1px solid rgba(255,255,255,0.08)" }}>
                    <div><i /><i /><i /></div>
                    <span style={{ color: cardText }}>{host}</span>
                    <b style={{ background: badgeBg, color: badgeFg }}>{previewAsset && isVideoAsset(previewAsset) ? "CLIP" : "WEB"}</b>
                  </div>
                  <div className={`local-p1-pv-media ${isReviewPro ? "has-spotlight" : ""}`}>
                    {mediaEl}
                    {isReviewPro && <span className="local-p1-rp-ripple" style={{ color: pvAccent }} aria-hidden="true"><i /><b /></span>}
                  </div>
                </div>
              </div>}
            </>}

            <div className="local-p1-pv-bottom">
              {captionStyle === "highlight-box" ? (
                <span
                  className="local-p1-pv-caption is-highlight-box"
                  style={{
                    boxShadow: isOffset ? `3px 3px 0 ${isLightBg ? "#000000" : pvAccent}` : "none",
                  }}
                >
                  {captionWords.map((w, idx) => (
                    <span
                      key={`${w}-${idx}`}
                      className={idx === activeWordIndex ? "local-p1-cap-hl-word" : undefined}
                      style={idx === activeWordIndex ? { background: hlBoxColor, color: hlBoxFg } : undefined}
                    >
                      {w}{idx < captionWords.length - 1 ? " " : ""}
                    </span>
                  ))}
                </span>
              ) : captionStyle === "karaoke-pop" ? (
                <span className="local-p1-pv-caption is-karaoke-pop">
                  {captionWords.map((w, idx) => (
                    <span
                      key={`${w}-${idx}`}
                      className={idx === activeWordIndex ? "local-p1-cap-karaoke-word" : undefined}
                      style={idx === activeWordIndex ? { color: isOffsetLite ? "#FACC15" : pvAccent } : undefined}
                    >
                      {w}{idx < captionWords.length - 1 ? " " : ""}
                    </span>
                  ))}
                </span>
              ) : isOffsetLite ? (
                <span className="local-p1-ol-caption">
                  {captionWords.slice(0, -1).join(" ")}{captionWords.length > 1 ? " " : ""}
                  <em style={{ color: "#FACC15" }}>{captionWords.at(-1)}</em>
                </span>
              ) : (
                <span className="local-p1-pv-caption is-clean-minimal">
                  {captionWords.map((w, idx) => (
                    <span
                      key={`${w}-${idx}`}
                      style={idx === activeWordIndex ? { color: pvAccent } : undefined}
                    >
                      {w}{idx < captionWords.length - 1 ? " " : ""}
                    </span>
                  ))}
                </span>
              )}
            </div>
            </>}
          </div>
          </>;
          })()}
          {(() => {
            const manualCost = estimateP1VideoTokens({
              template,
              duration: resolveTemplateDuration(template, requestedDuration),
              resolution,
            });
            const insufficientManual = Boolean(studioUser && manualCost > studioUser.tokens);
            const manualPaused = Boolean(studioUser && !studioUser.active);
            return <>
              <button
                type="button"
                className="primary-button local-p1-render-cta"
                onClick={render}
                disabled={busy || designLoading || modularLoading || kineticLoading || stompLoading || swissLoading || insufficientManual || manualPaused}
              >
                {t("Tạo video MP4", "Render MP4 video")} ({number(manualCost)} token) →
              </button>
              {insufficientManual && studioUser && (
                <p role="alert" className="studio-error">
                  {t(`Không đủ token (cần ${number(manualCost)} token, hiện còn ${number(studioUser.tokens)} token).`, `Insufficient tokens (need ${number(manualCost)}, have ${number(studioUser.tokens)}).`)}
                </p>
              )}
            </>;
          })()}
        </aside>
      </div>

      {templateCapability(template).usesSceneEditor && (
      <details className="local-p1-disclosure local-p1-storyboard-wrap">
        <summary>{t("Chỉnh chi tiết từng cảnh", "Edit individual scenes")} ({sceneDrafts.length})</summary>
        <div className="local-p1-storyboard">
          {sceneDrafts.map((scene, index) => {
            const assetIndex = assets.findIndex(asset => text(asset.asset_id) === scene.assetId);
            const selectedAsset = assetIndex >= 0 ? assets[assetIndex] : undefined;
            const preview = assetIndex >= 0 && session.crawlJobId ? (isVideoAsset(selectedAsset) ? <video controls muted playsInline preload="metadata" src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${assetIndex}`, accessToken)} /> : <Image unoptimized width={1280} height={720} src={p1MediaUrl(`/api/p1/jobs/${session.crawlJobId}/assets/${assetIndex}`, accessToken)} alt={`${t("Xem trước", "Preview")} ${scene.id}`} />) : <span>{t("Thẻ CTA (không dùng ảnh)", "CTA card (no image)")}</span>;
            return <article key={scene.id}>
              <div className="local-p1-storyboard-preview">{preview}</div>
              <div className="local-p1-storyboard-fields">
                <div className="local-p1-sb-head">
                  <strong>{t("Cảnh", "Scene")} {index + 1}</strong>
                  <div>
                    <button type="button" className="text-button" onClick={() => setPreviewSceneIndex(index)}>{t("Xem trước", "Preview")}</button>
                    <button type="button" className="text-button" onClick={() => moveScene(index, -1)} disabled={index === 0}>↑</button>
                    <button type="button" className="text-button" onClick={() => moveScene(index, 1)} disabled={index === sceneDrafts.length - 1}>↓</button>
                  </div>
                </div>
                <div className="local-p1-grid">
                  <label className="local-p1-field"><span>{t("Nhãn (Badge)", "Badge")}</span><input value={scene.badge} maxLength={24} onChange={event => updateScene(scene.id, { badge: event.target.value })} /></label>
                  <label className="local-p1-field"><span>{t("Tiêu đề ngắn", "Short headline")}</span><input value={scene.headline} maxLength={72} onChange={event => updateScene(scene.id, { headline: event.target.value })} /></label>
                </div>
                <label className="local-p1-field"><span>{t("Điểm nổi bật (tối đa 2 dòng)", "Highlights (up to 2 lines)")}</span><textarea rows={2} value={scene.highlights.join("\n")} onChange={event => updateScene(scene.id, { highlights: event.target.value.split("\n").map(line => line.trim()).filter(Boolean).slice(0, 2) })} /></label>
                <div className="local-p1-grid">
                  <label className="local-p1-field"><span>{t("Hình / clip", "Image / clip")}</span><select value={scene.assetId} onChange={event => updateScene(scene.id, { assetId: event.target.value })}><option value="">{t("Thẻ CTA (không dùng ảnh)", "CTA card (no image)")}</option>{assets.map(asset => <option key={text(asset.asset_id)} value={text(asset.asset_id)}>{text(asset.kind) === "screen_recording" ? "▶ Clip · " : "IMG · "}{text(asset.label) ? `${text(asset.label)} (${text(asset.asset_id)})` : text(asset.asset_id)}</option>)}</select></label>
                  <label className="local-p1-field"><span>{t("Bố cục cảnh", "Scene layout")}</span><select value={scene.layout || "auto"} onChange={event => updateScene(scene.id, { layout: event.target.value })}>{sceneLayoutOptions.map(opt => <option key={opt.id} value={opt.id}>{t(opt.vi, opt.en)}</option>)}</select></label>
                </div>
                <div className="local-p1-grid">
                  <label className="local-p1-field"><span>{t("Chuyển động", "Motion")}</span><select value={scene.motion} disabled={isVideoAsset(selectedAsset) || !selectedAsset} onChange={event => updateScene(scene.id, { motion: event.target.value })}><option value="zoom_in">{t("Zoom vào nhẹ", "Zoom in")}</option><option value="zoom_out">{t("Zoom ra nhẹ", "Zoom out")}</option><option value="pan_left">{t("Trượt sang trái", "Pan left")}</option><option value="pan_right">{t("Trượt sang phải", "Pan right")}</option><option value="none">{t("Đứng yên", "Static")}</option></select></label>
                  <label className="local-p1-field"><span>{t("Chỉ số nổi bật", "Highlighted stat")} <small>({t("tùy chọn", "Optional")})</small></span><input value={scene.statValue ?? ""} maxLength={16} placeholder="50M+, $0, 99%…" onChange={event => updateScene(scene.id, { statValue: event.target.value })} /></label>
                </div>
                <label className="local-p1-field"><span>{t("Phụ đề", "Subtitle")}</span><textarea rows={2} value={scene.subtitle} onChange={event => updateScene(scene.id, { subtitle: event.target.value })} /></label>
              </div>
            </article>;
          })}
        </div>
      </details>
      )}
    </section>}

    {!autoRunning && stage === "production" && session.videoJobId && <section className="local-p1-card local-p1-wait">
      <div className="local-p1-card-title">
        <span aria-hidden="true">5</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{t("Đang dựng video MP4…", "Rendering MP4 video…")}</h2>
          <p>{t("Hệ thống đang đọc lời thoại, ghép từng cảnh theo mẫu đã chọn và kiểm tra chất lượng đầu ra.", "Generating voiceover, compositing scenes with your selected template, and running quality checks.")}</p>
        </div>
      </div>
      <div className="local-p1-pipeline"><span>{t("Giọng đọc", "Voiceover")}</span><i>→</i><span>{t("Dựng cảnh", "Composite scenes")}</span><i>→</i><span>{t("Xuất MP4", "Export MP4")}</span><i>→</i><span>{t("Kiểm tra", "Quality check")}</span></div>
    </section>}

    {!autoRunning && stage === "done" && videoJob && <section className="local-p1-card">
      <div className="local-p1-card-title">
        <span aria-hidden="true">6</span>
        <div>
          <h2 ref={stepHeadingRef} tabIndex={-1}>{qa.passed ? t("Video đã sẵn sàng!", "Video is ready!") : t("Video cần chỉnh lại trước khi tải", "Video needs adjustment before download")}</h2>
          <p>{qa.passed ? t("Bạn có thể xem thử ngay bên dưới, tải MP4 hoặc đổi sang mẫu giao diện khác.", "Preview below, download MP4, or switch to another template.") : t("Kiểm tra cảnh báo bên dưới rồi đổi cấu hình hoặc sửa kịch bản.", "Check the warnings below, then adjust settings or edit the script.")}</p>
        </div>
      </div>

      <div className={`local-p1-qa ${qa.passed ? "pass" : "fail"}`}>
        <strong>{qa.passed ? t("✓ Đạt chất lượng — sẵn sàng tải về", "✓ Quality check passed — ready to download") : t("Chưa đạt kiểm tra đầu ra", "Output quality check failed")}</strong>
        <span>{text(manifest.resolution)} · {text(manifest.ratio)} · {String(manifest.duration_s ?? "—")}s · H.264/AAC</span>
        {list(qa.warnings).map((warning, index) => <p key={index}>{String(warning)}</p>)}
      </div>

      {qa.passed ? (
        <div className="local-p1-video">
          <video controls playsInline preload="metadata" src={p1MediaUrl(`/api/p1/jobs/${session.videoJobId}/video`, accessToken)} />
          <div className="local-p1-actions">
            <a className="primary-button" href={p1MediaUrl(`/api/p1/jobs/${session.videoJobId}/video`, accessToken)} download={`reviewlab-p1-${session.videoJobId}.mp4`}>{t("Tải video MP4", "Download MP4 video")}</a>
            <button type="button" className="secondary-button" onClick={retryProduction}>{t("Đổi giao diện & dựng lại", "Change style & re-render")}</button>
            <button type="button" className="secondary-button" onClick={() => void returnToScript()}>{t("Sửa kịch bản", "Edit script")}</button>
            <button
              type="button"
              className="secondary-button local-p1-danger-btn"
              disabled={busy || deletingVideoJobId === session.videoJobId}
              onClick={() => {
                if (confirmDeleteJobId === session.videoJobId) {
                  void deleteVideoJob(session.videoJobId);
                } else {
                  setConfirmDeleteJobId(session.videoJobId ?? null);
                }
              }}
              onBlur={() => {
                if (confirmDeleteJobId === session.videoJobId) setConfirmDeleteJobId(null);
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              {deletingVideoJobId === session.videoJobId
                ? t("Đang xóa…", "Deleting…")
                : confirmDeleteJobId === session.videoJobId
                  ? t("Bấm lại để xóa", "Click again to delete")
                  : t("Xóa video", "Delete video")}
            </button>
          </div>
        </div>
      ) : (
        <div className="local-p1-actions">
          <button type="button" className="secondary-button" onClick={retryProduction}>{t("Đổi giao diện & dựng lại", "Change style & re-render")}</button>
          <button type="button" className="primary-button" onClick={() => void returnToScript()}>{t("Sửa kịch bản", "Edit script")}</button>
          <button
            type="button"
            className="secondary-button local-p1-danger-btn"
            disabled={busy || Boolean(deletingVideoJobId)}
            onClick={() => void deleteVideoJob(session.videoJobId)}
          >
            <Trash2 size={14} aria-hidden="true" />
            {deletingVideoJobId ? t("Đang xóa…", "Deleting…") : t("Xóa video lỗi", "Delete failed video")}
          </button>
        </div>
      )}

      <details className="local-p1-disclosure">
        <summary>{t("Thông tin kỹ thuật & tùy chọn khác", "Technical details & other options")}</summary>
        <div className="local-p1-tech-grid">
          <code>Product: {session.productId}</code>
          <code>PKB: v{session.pkbVersion}</code>
          <code>Script: #{session.scriptRevision}</code>
          <code>Job: {session.videoJobId}</code>
          <code>Render: {String(manifest.render_seconds ?? "—")}s</code>
        </div>
        <div className="local-p1-actions">
          <button type="button" className="secondary-button" onClick={restartDiscovery} disabled={busy}>{t("Quét lại dữ liệu website", "Re-scan website data")}</button>
        </div>
      </details>
    </section>}
    {upgradeGate && (
      <UpgradeGateModal
        requiredPlan={upgradeGate.requiredPlan}
        violations={upgradeGate.violations}
        templateName={selectedTemplateName}
        onSwitchToFreeTemplate={() => {
          changeTemplate(DEFAULT_FREE_TEMPLATE);
          setResolution("720p");
        }}
        onClose={() => setUpgradeGate(null)}
      />
    )}
  </div>;
}
