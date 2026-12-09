import test from "node:test";
import assert from "node:assert/strict";
import {
  mergeFeedbackLists,
  normalizeCategory,
  normalizeRating,
  normalizeStatus,
  validateFeedbackMessage,
} from "../src/features/feedback/model.ts";
import {
  UI_LANGUAGES,
  getScriptLanguageOptions,
  getUiLocale,
  normalizeUiLanguage,
  resolveEffectiveScriptLanguage,
  scriptLanguagePromptDirective,
  translateUi,
} from "../src/features/studio/i18n.ts";

test("feedback validation and normalization enforce bounds and safe defaults", () => {
  assert.equal(normalizeCategory("bug"), "bug");
  assert.equal(normalizeCategory("unknown"), "other");
  assert.equal(normalizeStatus("resolved"), "resolved");
  assert.equal(normalizeStatus("invalid"), "new");
  assert.equal(normalizeRating(5), 5);
  assert.equal(normalizeRating(0), null);
  assert.equal(normalizeRating(6), null);
  assert.equal(normalizeRating(null), null);
  assert.equal(validateFeedbackMessage("  ok "), null);
  assert.equal(validateFeedbackMessage("  Giao diện đẹp lắm!  "), "Giao diện đẹp lắm!");
  assert.equal(validateFeedbackMessage("a".repeat(2001)), null);
});

test("mergeFeedbackLists deduplicates by id (preferring server/primary) and sorts newest first", () => {
  const older = {
    id: "fb-1",
    userId: "u1",
    userName: "An",
    userEmail: "an@example.com",
    planName: "Pro",
    category: "bug",
    rating: 4,
    message: "Bản cũ",
    pagePath: "/creator/create",
    status: "new",
    adminNote: "",
    createdAt: "2026-12-06T10:00:00.000Z",
    updatedAt: "2026-12-06T10:00:00.000Z",
  };
  const serverUpdated = { ...older, status: "resolved", adminNote: "Đã sửa" };
  const newer = {
    ...older,
    id: "fb-2",
    message: "Phản hồi mới hơn",
    createdAt: "2026-12-06T11:30:00.000Z",
    updatedAt: "2026-12-06T11:30:00.000Z",
  };
  const merged = mergeFeedbackLists([serverUpdated], [older, newer]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, "fb-2");
  assert.equal(merged[1].id, "fb-1");
  assert.equal(merged[1].status, "resolved");
  assert.equal(merged[1].adminNote, "Đã sửa");
});

test("UI i18n supports 5 languages (vi, en, zh, hi, es) with proper locales and translations", () => {
  assert.deepEqual(
    UI_LANGUAGES.map(l => l.id),
    ["vi", "en", "zh", "hi", "es"],
  );
  assert.equal(normalizeUiLanguage("zh"), "zh");
  assert.equal(normalizeUiLanguage("hi"), "hi");
  assert.equal(normalizeUiLanguage("es"), "es");
  assert.equal(normalizeUiLanguage("fr"), "vi");
  assert.equal(getUiLocale("zh"), "zh-CN");
  assert.equal(getUiLocale("hi"), "hi-IN");
  assert.equal(getUiLocale("es"), "es-ES");
  assert.equal(translateUi("vi", "Ngôn ngữ", "Language"), "Ngôn ngữ");
  assert.equal(translateUi("en", "Ngôn ngữ", "Language"), "Language");
  assert.equal(translateUi("zh", "Ngôn ngữ", "Language"), "语言");
  assert.equal(translateUi("hi", "Ngôn ngữ", "Language"), "भाषा");
  assert.equal(translateUi("es", "Ngôn ngữ", "Language"), "Idioma");
  assert.equal(translateUi("zh", "~36s · 8 cảnh", "~36s · 8 scenes"), "~36s · 8 场景");
  assert.equal(translateUi("hi", "~35s · Gọn", "~35s · Concise"), "~35s · संक्षिप्त");
  assert.equal(translateUi("es", "~16s · 10 beat", "~16s · 10 beats"), "~16s · 10 tiempos");
});

test("script language options always include English plus the active Settings UI language", () => {
  assert.deepEqual(getScriptLanguageOptions("vi").map(o => o.id), ["vi", "en"]);
  assert.deepEqual(getScriptLanguageOptions("zh").map(o => o.id), ["zh", "en"]);
  assert.deepEqual(getScriptLanguageOptions("hi").map(o => o.id), ["hi", "en"]);
  assert.deepEqual(getScriptLanguageOptions("es").map(o => o.id), ["es", "en"]);
  assert.deepEqual(getScriptLanguageOptions("en").map(o => o.id), ["en"]);

  // Auto-tracks Settings UI language unless explicitly set to "en"
  assert.equal(resolveEffectiveScriptLanguage(null, "zh"), "zh");
  assert.equal(resolveEffectiveScriptLanguage("vi", "zh"), "zh");
  assert.equal(resolveEffectiveScriptLanguage("en", "zh"), "en");
  assert.equal(resolveEffectiveScriptLanguage("es", "es"), "es");

  // Prompt directive matches the chosen output language
  assert.match(scriptLanguagePromptDirective("vi"), /tiếng Việt/i);
  assert.match(scriptLanguagePromptDirective("zh"), /Simplified Chinese/);
  assert.match(scriptLanguagePromptDirective("hi"), /Hindi/);
  assert.match(scriptLanguagePromptDirective("es"), /Spanish/);
  assert.match(scriptLanguagePromptDirective("en"), /English/);
});

test("Automation and Manual 6-step main-content UI labels translate across all 5 languages", () => {
  const keys = [
    ["Sản phẩm", "Product"],
    ["Thu thập", "Collect"],
    ["Kịch bản", "Script"],
    ["Giao diện", "Style"],
    ["Tải video", "Export"],
    ["Cấu hình thu thập sản phẩm", "Product discovery setup"],
    ["Duyệt kịch bản video", "Review video script"],
    ["Chọn giao diện & dựng video", "Choose style & render video"],
    ["Video đã sẵn sàng!", "Video is ready!"],
    ["Tải video MP4", "Download MP4 video"],
    ["Chưa thể tạo video", "Could not create video"],
    ["Website này có cần đăng nhập không?", "Does this website require login?"],
    ["Không cần đăng nhập", "No login needed"],
    ["Đã đăng nhập, chạy tự động", "Signed in, run automatically"],
    ["Mở lại Chrome", "Reopen Chrome"],
    ["Chọn lại", "Choose again"],
  ];

  for (const [vi, en] of keys) {
    assert.equal(translateUi("vi", vi, en), vi);
    assert.equal(translateUi("en", vi, en), en);
    assert.notEqual(translateUi("zh", vi, en), en, `Missing zh translation for: ${en}`);
    assert.notEqual(translateUi("hi", vi, en), en, `Missing hi translation for: ${en}`);
    assert.notEqual(translateUi("es", vi, en), en, `Missing es translation for: ${en}`);
  }
});
