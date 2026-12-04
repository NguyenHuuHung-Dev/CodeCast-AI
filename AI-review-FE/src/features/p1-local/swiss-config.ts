import { translateNow as tNow } from "@/features/studio/preferences";

export type SwissStoryAngle =
  | "product-showreel"
  | "tech-deepdive"
  | "problem-system"
  | "launch-metrics";
export type SwissFormatLength = "fast" | "standard" | "full";
export type SwissLanguage = "en" | "vi";
export type SwissPalettePresetId =
  | "vermilion-carbon"
  | "cobalt-paper"
  | "emerald-noir"
  | "amber-studio"
  | "magenta-slate"
  | "acid-graphite"
  | "brand-lab";
export type SwissTempo = 116 | 120 | 128;

export type SwissSceneItem = {
  id: string;
  type: string;
  duration_s: number;
  data: Record<string, unknown>;
  enabled?: boolean;
};

export const SWISS_LANGUAGES: ReadonlyArray<{ id: SwissLanguage; label: string; labelEn?: string; desc: string; descEn?: string }> = [
  { id: "en", label: "English (Chuẩn Showreel)", labelEn: "English (Showreel standard)", desc: "Tối giản sắc nét kiểu Swiss Editorial gốc", descEn: "Sharp minimalism in the original Swiss Editorial style" },
  { id: "vi", label: "Tiếng Việt", labelEn: "Vietnamese", desc: "Dịch nhãn ngắn gọn sang tiếng Việt từ PKB", descEn: "Short labels translated into Vietnamese from the PKB" },
];

export const SWISS_STORY_ANGLES: ReadonlyArray<{ id: SwissStoryAngle; label: string; labelEn?: string; desc: string; descEn?: string }> = [
  { id: "product-showreel", label: "Product Showreel", desc: "Đủ 9 cảnh chuẩn: Radar → 4 Verbs → 3D Cards → Bento → Outro", descEn: "All 9 standard scenes: Radar → 4 Verbs → 3D Cards → Bento → Outro" },
  { id: "tech-deepdive", label: "Tech Deep-Dive", desc: "Xoáy sâu kiến trúc, tính năng, tốc độ & đồng bộ hệ thống", descEn: "Dive into architecture, features, speed & system sync" },
  { id: "problem-system", label: "Problem → System", desc: "Cắt bỏ thao tác rối sang luồng vận hành mượt mà", descEn: "Cut tangled steps for a smooth workflow" },
  { id: "launch-metrics", label: "Launch & Metrics", desc: "Đẩy mạnh chỉ số, giá gói thật & điểm chuyển đổi", descEn: "Push metrics, real plan pricing & conversion points" },
];

export const SWISS_FORMAT_LENGTHS: ReadonlyArray<{ id: SwissFormatLength; label: string; labelEn?: string; desc: string; descEn?: string }> = [
  { id: "fast", label: "Nhanh · 6 cảnh", labelEn: "Fast · 6 scenes", desc: "~10.5 giây · cực gọn cho Reels", descEn: "~10.5 seconds · very compact for Reels" },
  { id: "standard", label: "Chuẩn · 9 cảnh", labelEn: "Standard · 9 scenes", desc: "15.0 giây · đúng nhịp 120 BPM gốc", descEn: "15.0 seconds · on the original 120 BPM beat" },
  { id: "full", label: "Đầy đủ · 10 cảnh", labelEn: "Full · 10 scenes", desc: "~19.0 giây · thêm nhịp trình diễn", descEn: "~19.0 seconds · extra showcase beat" },
];

export const SWISS_PALETTE_PRESETS: ReadonlyArray<{
  id: SwissPalettePresetId;
  name: string;
  desc: string;
  descEn?: string;
  dark: string;
  accent: string;
  paper: string;
  inkDark: string;
  inkAccent: string;
  inkPaper: string;
  swatches: [string, string, string];
}> = [
  {
    id: "vermilion-carbon",
    name: "Vermilion Carbon",
    desc: "Đen carbon · Đỏ cam · Giấy kem (Chuẩn video gốc)", descEn: "Carbon black · Red-orange · Cream paper (original video standard)",
    dark: "#111111",
    accent: "#E53E22",
    paper: "#EAE8E1",
    inkDark: "#F3F1EC",
    inkAccent: "#111111",
    inkPaper: "#111111",
    swatches: ["#111111", "#E53E22", "#EAE8E1"],
  },
  {
    id: "cobalt-paper",
    name: "Cobalt Paper",
    desc: "Xanh đêm · Xanh Cobalt · Giấy sáng (Tech SaaS)", descEn: "Night blue · Cobalt blue · Light paper (Tech SaaS)",
    dark: "#0E1320",
    accent: "#2563EB",
    paper: "#EFEFE9",
    inkDark: "#F4F6FB",
    inkAccent: "#FFFFFF",
    inkPaper: "#0E1320",
    swatches: ["#0E1320", "#2563EB", "#EFEFE9"],
  },
  {
    id: "emerald-noir",
    name: "Emerald Noir",
    desc: "Đen lục · Ngọc bích · Giấy xám (AI / Devtool)", descEn: "Green black · Jade · Grey paper (AI / Devtool)",
    dark: "#0C110E",
    accent: "#10B981",
    paper: "#EAECE7",
    inkDark: "#F2F7F4",
    inkAccent: "#0C110E",
    inkPaper: "#0C110E",
    swatches: ["#0C110E", "#10B981", "#EAECE7"],
  },
  {
    id: "amber-studio",
    name: "Amber Studio",
    desc: "Đen ấm · Hổ phách · Giấy kem (Design Studio)", descEn: "Warm black · Amber · Cream paper (Design Studio)",
    dark: "#12100E",
    accent: "#F59E0B",
    paper: "#F0ECE3",
    inkDark: "#FAF6EE",
    inkAccent: "#12100E",
    inkPaper: "#12100E",
    swatches: ["#12100E", "#F59E0B", "#F0ECE3"],
  },
  {
    id: "magenta-slate",
    name: "Magenta Slate",
    desc: "Đen mận · Hồng đỏ · Giấy sáng (Creative Agency)", descEn: "Plum black · Rose red · Light paper (Creative Agency)",
    dark: "#120C14",
    accent: "#E11D84",
    paper: "#F3EDF1",
    inkDark: "#FAF2F7",
    inkAccent: "#FFFFFF",
    inkPaper: "#120C14",
    swatches: ["#120C14", "#E11D84", "#F3EDF1"],
  },
  {
    id: "acid-graphite",
    name: "Acid Graphite",
    desc: "Than chì · Xanh chanh · Giấy xám (Tech Launch)", descEn: "Graphite · Lime green · Grey paper (Tech Launch)",
    dark: "#0E110C",
    accent: "#84CC16",
    paper: "#EEF1E8",
    inkDark: "#F4F7EE",
    inkAccent: "#0E110C",
    inkPaper: "#0E110C",
    swatches: ["#0E110C", "#84CC16", "#EEF1E8"],
  },
  {
    id: "brand-lab",
    name: "Brand Lab",
    desc: "Tự lấy màu thương hiệu web + Đen + Giấy kem", descEn: "Auto-picks the website brand colour + Black + Cream paper",
    dark: "#111111",
    accent: "#E53E22",
    paper: "#EAE8E1",
    inkDark: "#F3F1EC",
    inkAccent: "#111111",
    inkPaper: "#111111",
    swatches: ["#111111", "#E53E22", "#EAE8E1"],
  },
];

export const SWISS_TEMPOS: ReadonlyArray<{ id: SwissTempo; label: string; labelEn?: string }> = [
  { id: 116, label: "116 BPM · Đĩnh đạc", labelEn: "116 BPM · Steady" },
  { id: 120, label: "120 BPM · Chuẩn Showreel gốc", labelEn: "120 BPM · Original Showreel standard" },
  { id: 128, label: "128 BPM · Tăng tốc", labelEn: "128 BPM · Speeding up" },
];

export const SWISS_SCENE_LABELS: Record<string, string> = {
  init_radar: "00 · Radar Khởi Động",
  type_verbs: "01 · 4 Động Từ (Cap/Baseline)",
  form_geometry: "02 · Hình Học Bauhaus",
  particle_system: "03 · Quả Cầu Hạt 3D",
  depth_carousel: "04 · Băng Chuyền Thẻ 3D (Ảnh Web)",
  bento_interface: "05 · Bento KPI Dashboard",
  fluid_metaball: "06 · Giọt Lỏng Gooey",
  rhythm_marquee: "07 · 7 Dải Chữ Ngược Chiều",
  editorial_outro: "Outro · Thương Hiệu & CTA",
};

export const SWISS_SCENE_LABELS_EN: Record<string, string> = {
  init_radar: "00 · Startup Radar",
  type_verbs: "01 · 4 Verbs (Cap/Baseline)",
  form_geometry: "02 · Bauhaus Geometry",
  particle_system: "03 · 3D Particle Sphere",
  depth_carousel: "04 · 3D Card Carousel (Web Images)",
  bento_interface: "05 · Bento KPI Dashboard",
  fluid_metaball: "06 · Gooey Liquid Drops",
  rhythm_marquee: "07 · 7 Counter-Direction Text Bands",
  editorial_outro: "Outro · Brand & CTA",
};

export function readSwissSceneSummary(scene: SwissSceneItem): { primary: string; secondary: string } {
  const d = scene.data ?? {};
  switch (scene.type) {
    case "init_radar":
      return { primary: String(d.command ?? ""), secondary: String(d.spec_line ?? "") };
    case "type_verbs":
      return {
        primary: Array.isArray(d.verbs) ? d.verbs.map(String).join(" · ") : "PLAN · BUILD · SHIP",
        secondary: String(d.caption ?? ""),
      };
    case "form_geometry":
      return { primary: String(d.word ?? ""), secondary: String(d.caption ?? "") };
    case "particle_system":
      return { primary: String(d.word ?? ""), secondary: "3D Fibonacci Particle Sphere" };
    case "depth_carousel":
      return { primary: String(d.marquee ?? ""), secondary: tNow("Băng chuyền 8 thẻ xoay 3D", "8-card 3D rotating carousel") };
    case "bento_interface":
      return { primary: `${String(d.big_value ?? "")} · ${String(d.big_label ?? "")}`, secondary: String(d.status_pill ?? "") };
    case "fluid_metaball":
      return { primary: String(d.word ?? ""), secondary: "Gooey Metaball SVG Filter" };
    case "rhythm_marquee":
      return { primary: `${String(d.word ?? "")} / ${String(d.word_alt ?? "")}`, secondary: tNow("7 dải chữ chạy ngược chiều", "7 text bands running in opposite directions") };
    case "editorial_outro":
      return { primary: String(d.brand ?? ""), secondary: String(d.subtitle ?? "") };
    default:
      return { primary: scene.id, secondary: scene.type };
  }
}

export function updateSwissScenePrimary(scene: SwissSceneItem, value: string): SwissSceneItem {
  const d = { ...(scene.data ?? {}) };
  switch (scene.type) {
    case "init_radar":
      d.command = value.toUpperCase();
      break;
    case "type_verbs": {
      const parts = value.split(/[·,/|]+/).map(s => s.trim()).filter(Boolean).slice(0, 4);
      if (parts.length) d.verbs = parts;
      break;
    }
    case "form_geometry":
    case "particle_system":
    case "fluid_metaball":
      d.word = value.toLowerCase();
      break;
    case "depth_carousel":
      d.marquee = value.toUpperCase();
      break;
    case "bento_interface": {
      const parts = value.split("·").map(s => s.trim());
      if (parts.length >= 2) {
        d.big_value = parts[0].toUpperCase();
        d.big_label = parts[1].toUpperCase();
      } else {
        d.big_value = value.toUpperCase();
      }
      break;
    }
    case "rhythm_marquee": {
      const parts = value.split("/").map(s => s.trim());
      if (parts.length >= 2) {
        d.word = parts[0].toUpperCase();
        d.word_alt = parts[1].toLowerCase();
      } else {
        d.word = value.toUpperCase();
      }
      break;
    }
    case "editorial_outro":
      d.brand = value.toUpperCase();
      break;
    default:
      break;
  }
  return { ...scene, data: d };
}
