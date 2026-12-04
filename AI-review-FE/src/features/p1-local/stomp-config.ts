import { translateNow as tNow } from "@/features/studio/preferences";

export type StompStoryAngle = "launch-punch" | "pain-fix" | "feature-stomp" | "offer-proof";
export type StompFormatLength = "teaser" | "ads" | "showcase";
export type StompLanguage = "en" | "vi";
export type StompPalettePresetId =
  | "cyber-mint"
  | "crimson-pop"
  | "electric-lime"
  | "cobalt-orange"
  | "brand-stomp";
export type StompTempo = 116 | 128 | 138;

export const STOMP_LANGUAGES: ReadonlyArray<{ id: StompLanguage; label: string; labelEn?: string; desc: string; descEn?: string }> = [
  { id: "en", label: "English (Chuẩn gốc)", labelEn: "English (original standard)", desc: "Từ khóa tiếng Anh ngắn gọn sắc nét như video gốc", descEn: "Short, sharp English keywords like the original video" },
  { id: "vi", label: "Tiếng Việt", labelEn: "Vietnamese", desc: "Từ khóa ngắn tiếng Việt IN HOA từ dữ liệu PKB", descEn: "Short UPPERCASE Vietnamese keywords from the PKB data" },
];

export type StompSceneItem = {
  id: string;
  type: string;
  duration_s: number;
  data: Record<string, unknown>;
  enabled?: boolean;
};

export const STOMP_STORY_ANGLES: ReadonlyArray<{ id: StompStoryAngle; label: string; labelEn?: string; desc: string; descEn?: string }> = [
  { id: "launch-punch", label: "Launch Punch", desc: "3 từ đinh → Chém chéo → 6 hàng viền rỗng → Logo", descEn: "3 hammer words → Diagonal slash → 6 outline rows → Logo" },
  { id: "pain-fix", label: "Pain → Fix", desc: "Chém dứt điểm nỗi đau sang giải pháp tức thì", descEn: "Cut straight from the pain point to the solution" },
  { id: "feature-stomp", label: "Feature Stomp", desc: "Dập liên thanh các từ khóa tính năng nổi bật", descEn: "Rapid-fire stomp of the standout feature keywords" },
  { id: "offer-proof", label: "Offer & Proof", desc: "Nhấn mạnh gói miễn phí, giá thật & chuyển đổi", descEn: "Highlights the free plan, real pricing & conversion" },
];

export const STOMP_FORMAT_LENGTHS: ReadonlyArray<{ id: StompFormatLength; label: string; labelEn?: string; desc: string; descEn?: string }> = [
  { id: "teaser", label: "Teaser · 7 beat", desc: "~11 giây · thuần chữ siêu nhanh", descEn: "~11 seconds · ultra-fast text only" },
  { id: "ads", label: "Chuẩn Ads · 10 beat", labelEn: "Ads standard · 10 beats", desc: "~16 giây · kèm 1 ảnh demo", descEn: "~16 seconds · with 1 demo image" },
  { id: "showcase", label: "Đầy đủ · 13 beat", labelEn: "Full · 13 beats", desc: "~22 giây · kèm 2 ảnh demo", descEn: "~22 seconds · with 2 demo images" },
];

export const STOMP_PALETTE_PRESETS: ReadonlyArray<{
  id: StompPalettePresetId;
  name: string;
  desc: string;
  descEn?: string;
  light: string;
  dark: string;
  accent: string;
  inkLight: string;
  inkDark: string;
  inkAccent: string;
  swatches: [string, string, string];
}> = [
  {
    id: "cyber-mint",
    name: "Cyber Mint",
    desc: "Tím than · Xanh neon · Trắng (Bản 1 video gốc)", descEn: "Navy purple · Neon blue · White (original video, version 1)",
    light: "#FFFFFF",
    dark: "#1D0E4B",
    accent: "#3AE873",
    inkLight: "#0B0B0F",
    inkDark: "#3AE873",
    inkAccent: "#1D0E4B",
    swatches: ["#1D0E4B", "#3AE873", "#FFFFFF"],
  },
  {
    id: "crimson-pop",
    name: "Crimson Pop",
    desc: "Đỏ hồng · Đen · Trắng (Bản 2 video gốc)", descEn: "Pinkish red · Black · White (original video, version 2)",
    light: "#FFFFFF",
    dark: "#09090B",
    accent: "#E6004C",
    inkLight: "#E6004C",
    inkDark: "#FFFFFF",
    inkAccent: "#FFFFFF",
    swatches: ["#E6004C", "#09090B", "#FFFFFF"],
  },
  {
    id: "electric-lime",
    name: "Electric Lime",
    desc: "Đen tuyền · Vàng chanh · Trắng (chất Street)", descEn: "Jet black · Lemon yellow · White (street style)",
    light: "#FFFFFF",
    dark: "#0A0A0A",
    accent: "#D9FF00",
    inkLight: "#0A0A0A",
    inkDark: "#D9FF00",
    inkAccent: "#0A0A0A",
    swatches: ["#0A0A0A", "#D9FF00", "#FFFFFF"],
  },
  {
    id: "cobalt-orange",
    name: "Cobalt Orange",
    desc: "Xanh dương đậm · Cam sáng · Trắng", descEn: "Deep blue · Bright orange · White",
    light: "#FFFFFF",
    dark: "#102A72",
    accent: "#FF5500",
    inkLight: "#102A72",
    inkDark: "#FFFFFF",
    inkAccent: "#FFFFFF",
    swatches: ["#102A72", "#FF5500", "#FFFFFF"],
  },
  {
    id: "brand-stomp",
    name: "Brand Stomp",
    desc: "Tự lấy màu thương hiệu web + Đen + Trắng", descEn: "Auto-picks the website brand colour + Black + White",
    light: "#FFFFFF",
    dark: "#0B0B0F",
    accent: "#E6004C",
    inkLight: "#E6004C",
    inkDark: "#FFFFFF",
    inkAccent: "#FFFFFF",
    swatches: ["#0B0B0F", "#E6004C", "#FFFFFF"],
  },
];

export const STOMP_TEMPOS: ReadonlyArray<{ id: StompTempo; label: string; labelEn?: string }> = [
  { id: 116, label: "116 BPM · Vừa nhịp", labelEn: "116 BPM · Moderate" },
  { id: 128, label: "128 BPM · Chuẩn Stomp gốc", labelEn: "128 BPM · Original Stomp standard" },
  { id: 138, label: "138 BPM · Siêu tốc", labelEn: "138 BPM · Ultra-fast" },
];

export type StompVariationMeta = {
  fingerprint: string;
  archetype: string;
  archetype_label?: string;
  visual_style: string;
  groove_pattern: string;
  lockup_variant: string;
  color_polarity: string;
  slot_sequence?: string[];
  palette_preset?: string;
  avoided_history_count?: number;
};

export const STOMP_VISUAL_STYLE_LABELS: Record<string, string> = {
  "clean-flat": "Clean Flat",
  "editorial-grid": "Editorial Grid",
  "street-halftone": "Street Halftone",
  "kinetic-stripe": "Kinetic Stripe",
};

export const STOMP_SCENE_LABELS: Record<string, string> = {
  curtain_word: "Quét màn · Từ đơn IN HOA",
  slash_swap: "Chém chéo / · Đổi sang chữ nghiêng",
  micro_echo_word: "Chữ tâm + 3 góc siêu nhỏ",
  echo_stack: "6 hàng viền rỗng → Bật đặc",
  media_stomp: "Nhá nhanh ảnh sản phẩm",
  split_clap: "Đập tách đôi · 2 khối màu",
  ticker_slam: "Dải chữ chạy + Đập khối tâm",
  grid_flash: "Lưới ô màu chớp nhịp",
  zoom_punch: "Phóng đập chữ · Bóng cứng",
  frame_split_media: "Chia đôi ảnh demo + Chữ",
  black_flash_lockup: "Chớp kết → Logo + Domain",
};

export const STOMP_SCENE_LABELS_EN: Record<string, string> = {
  curtain_word: "Curtain wipe · Single UPPERCASE word",
  slash_swap: "Diagonal slash / · Swap to italic text",
  micro_echo_word: "Centre word + 3 tiny corners",
  echo_stack: "6 outline rows → Fill solid",
  media_stomp: "Quick flashes of product images",
  split_clap: "Split clap · 2 colour blocks",
  ticker_slam: "Running text band + Centre block slam",
  grid_flash: "Colour grid flashing on the beat",
  zoom_punch: "Zoom-punch text · Hard shadow",
  frame_split_media: "Demo image split in two + Text",
  black_flash_lockup: "Closing flash → Logo + Domain",
};

export function readStompBeatSummary(scene: StompSceneItem): { primary: string; secondary: string } {
  const d = scene.data ?? {};
  switch (scene.type) {
    case "curtain_word":
      return { primary: String(d.word ?? ""), secondary: tNow(`Màn ${String(d.color_slot ?? "light")} · quét ${String(d.wipe_dir ?? "down")}`, `Screen ${String(d.color_slot ?? "light")} · wipe ${String(d.wipe_dir ?? "down")}`) };
    case "slash_swap":
      return {
        primary: `${String(d.word_before ?? "")} / ${String(d.word_after ?? "")}`,
        secondary: d.mirror ? tNow("Thanh chéo / (đảo chiều)", "Diagonal bar / (reversed)") : tNow("Thanh chéo / chém đổi từ", "Diagonal bar / slash word swap"),
      };
    case "split_clap":
      return {
        primary: `${String(d.word_before ?? d.word ?? "")} / ${String(d.word_after ?? d.sub ?? "")}`,
        secondary: d.split_axis === "vertical" ? tNow("Tách đôi trái-phải đập nhịp", "Left-right split slamming on the beat") : tNow("Tách đôi trên-dưới đập nhịp", "Top-bottom split slamming on the beat"),
      };
    case "ticker_slam":
      return {
        primary: String(d.word ?? ""),
        secondary: `Marquee ${String(d.marquee_word ?? d.word ?? "")}`,
      };
    case "grid_flash":
      return {
        primary: String(d.word ?? ""),
        secondary: tNow(`Lưới ${Number(d.grid_cols) === 3 ? "3×2" : "2×2"} chớp nhịp`, `Grid ${Number(d.grid_cols) === 3 ? "3×2" : "2×2"} flashing on the beat`),
      };
    case "zoom_punch":
      return {
        primary: String(d.word ?? ""),
        secondary: tNow("Zoom đập bóng cứng + vòng sóng", "Zoom punch with hard shadow + ripple ring"),
      };
    case "micro_echo_word":
      return { primary: String(d.word ?? ""), secondary: tNow("Tâm + 3 cạnh micro-text", "Centre + 3 edges of micro-text") };
    case "echo_stack":
      return { primary: String(d.word ?? ""), secondary: tNow("6 hàng viền rỗng bật đặc giữa", "6 outline rows, centre one fills solid") };
    case "media_stomp":
    case "frame_split_media":
      return { primary: String(d.label ?? ""), secondary: String(d.tag ?? "#DEMO") };
    case "black_flash_lockup":
      return { primary: String(d.brand ?? ""), secondary: String(d.domain ?? "") };
    default:
      return { primary: scene.id, secondary: scene.type };
  }
}

export function updateStompBeatPrimary(scene: StompSceneItem, value: string): StompSceneItem {
  const d = { ...(scene.data ?? {}) };
  const up = value.toUpperCase();
  switch (scene.type) {
    case "curtain_word":
    case "micro_echo_word":
    case "echo_stack":
    case "ticker_slam":
    case "grid_flash":
    case "zoom_punch":
      d.word = up;
      break;
    case "slash_swap":
    case "split_clap": {
      const parts = up.split("/").map(s => s.trim());
      if (parts.length >= 2) {
        d.word_before = parts[0];
        d.word_after = parts[1];
      } else {
        d.word_after = up;
      }
      break;
    }
    case "media_stomp":
    case "frame_split_media":
      d.label = up;
      break;
    case "black_flash_lockup":
      d.brand = up;
      break;
    default:
      break;
  }
  return { ...scene, data: d };
}
