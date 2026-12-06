"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Globe, Link2, Play } from "lucide-react";
import { useAuth } from "@/features/auth/provider";
import { useLandingPreferences as usePreferences } from "./landing-language";
import { PublicLayout } from "./public-layout";
import { LandingLanguageProvider } from "./landing-language";
import { PricingCards } from "./pricing";
import { TemplateGallery } from "./template-gallery";

type StudioMode = "automation" | "manual";

const SHOWCASE_VIDEO = "/video-template/reviewlab-showcase.mp4";
const SHOWCASE_POSTER = "/video-template/reviewlab-showcase.jpg";

function CreativeShowcase() {
  const { t } = usePreferences();
  const { account } = useAuth();
  const artworkRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playIntro, setPlayIntro] = useState(false);
  const [videoStarted, setVideoStarted] = useState(false);

  const startVideo = () => {
    setVideoStarted(true);
    void videoRef.current?.play().catch(() => { /* The video controls remain available. */ });
  };

  useEffect(() => {
    const artwork = artworkRef.current;
    if (!artwork || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setPlayIntro(true);
        observer.disconnect();
      }
    }, { threshold: 0.25 });
    observer.observe(artwork);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="editorial-hero rl-night" aria-labelledby="hero-title">
      <div className="editorial-hero-glow editorial-hero-glow-one" aria-hidden="true" />
      <div className="editorial-hero-glow editorial-hero-glow-two" aria-hidden="true" />
      <div className="editorial-hero-inner public-container">
        <div className="editorial-copy">
          <div className="editorial-kicker"><span className="editorial-kicker-dot" /> {t("TỪ ĐƯỜNG LINK ĐẾN VIDEO", "FROM LINK TO VIDEO")}</div>
          <h1 id="hero-title">{t("Một đường link.", "One link.")}<br /><em>{t("Một câu chuyện", "A story")}</em><br />{t("đáng xem.", "worth watching.")}</h1>
          <p className="editorial-description">{t("Biến mọi URL sản phẩm của bạn thành video giới thiệu sản phẩm. Thu thập thông tin, tạo kịch bản và chọn phong cách trong cùng một nơi.", "Turn your website into a product video. Gather information, create a script and choose your style in one place.")}</p>
          <div className="editorial-actions">
            <Link className="editorial-primary" href={account ? "/creator/create" : "/signup"}>
              <span>{account ? t("Mở Studio", "Open Studio") : t("Bắt đầu sáng tạo", "Start creating")}</span><ArrowUpRight size={18} aria-hidden="true" />
            </Link>
            <a className="editorial-secondary" href="#quy-trinh"><span className="editorial-play"><Play size={13} fill="currentColor" aria-hidden="true" /></span>{t("Khám phá cách hoạt động", "Discover how it works")}</a>
            <a className="editorial-gallery-link" href="#template-gallery-title">{t("Xem mẫu", "Preview template")} <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
          <div className="editorial-proof"><span><Check size={14} /> {t("Từ website của bạn", "From your website")}</span><span><Check size={14} /> {t("Giọng đọc AI", "AI voiceover")}</span><span><Check size={14} /> 9:16 & 16:9</span></div>
        </div>
        <div ref={artworkRef} data-intro={playIntro ? "playing" : undefined} className="editorial-art">
          <div className="editorial-orbit editorial-orbit-one" /><div className="editorial-orbit editorial-orbit-two" />
          <div className="editorial-link-card"><span className="editorial-link-icon"><Link2 size={16} /></span><div><small>{t("BẮT ĐẦU TỪ MỘT LINK", "IT STARTS WITH A LINK")}</small><strong>reviewAIlab.com</strong></div><span className="editorial-card-check"><Check size={14} /></span></div>
          <div className="editorial-phone" data-video-started={videoStarted}>
            <div className="editorial-phone-intro" aria-hidden="true"><Image src="/images/creative-ai-transparent.png" alt="" width={1625} height={968} sizes="(max-width: 900px) 200px, 225px" priority className="editorial-phone-intro-image" /><span>REVIEWLAB STUDIO</span></div>
            <video ref={videoRef} className="editorial-hero-video" controls playsInline preload="metadata" poster={SHOWCASE_POSTER} aria-label={t("Phát video mẫu Reviewlab", "Play Reviewlab sample video")}><source src={SHOWCASE_VIDEO} type="video/mp4" /></video>
            {!videoStarted && <button type="button" className="editorial-video-cover" onClick={startVideo} aria-label={t("Phát video mẫu Reviewlab", "Play Reviewlab sample video")}>
              <span className="editorial-cover-url" aria-hidden="true"><Globe size={18} /><span>reviewAIlab.com</span><ArrowRight size={19} /></span>
              <span className="editorial-cover-connector" aria-hidden="true"><span><Link2 size={18} /></span></span>
              <span className="editorial-cover-screen" aria-hidden="true"><span className="editorial-cover-screen-image" /><span className="editorial-cover-play"><Play size={23} fill="currentColor" /></span></span>
            </button>}
          </div>
          <Image src="/images/creative-ai-transparent.png" alt="" width={1625} height={968} sizes="(max-width: 680px) 70vw, (max-width: 1100px) 30vw, 320px" className="editorial-creative-mark" aria-hidden="true" />
        </div>
      </div>
      <div className="editorial-bottom public-container"><span>{t("Ý TƯỞNG CỦA BẠN, CHUYỂN ĐỘNG.", "YOUR IDEAS, IN MOTION.")}</span><span>{t("KHÁM PHÁ BÊN DƯỚI", "SCROLL TO DISCOVER")} <span aria-hidden="true">↓</span></span></div>
    </section>
  );
}

function MinimalVideoPreview() {
  return <div className="rl-minimal-video-frame is-landscape">
    <video controls playsInline preload="none" poster={SHOWCASE_POSTER} width={1920} height={1080}>
      <source src={SHOWCASE_VIDEO} type="video/mp4" />
    </video>
  </div>;
}

export function LandingPage() {
  return <LandingLanguageProvider><LandingPageContent /></LandingLanguageProvider>;
}

function LandingPageContent() {
  const { t } = usePreferences();
  const { account } = useAuth();
  const [mode, setMode] = useState<StudioMode>("automation");

  const steps = [
    {
      num: "01",
      title: t("Dán link sản phẩm", "Paste product link"),
      text: t("Thu thập thông tin sản phẩm và hình ảnh từ website.", "Gather product information and screenshots from its website."),
    },
    {
      num: "02",
      title: t("Kiểm tra thông tin sản phẩm", "Review product details"),
      text: t("Chuẩn hóa tính năng, bảng giá và nguồn trích dẫn trước khi viết kịch bản.", "Review extracted features, pricing, and citations before scripting."),
    },
    {
      num: "03",
      title: t("Chọn template", "Pick a template"),
      text: t("Tùy chọn Swiss Motion Lab, Kinetic Promo, Modular SaaS hoặc Stomp Typo.", "Choose Swiss Motion Lab, Kinetic Promo, Modular SaaS, or Stomp Typo."),
    },
    {
      num: "04",
      title: t("Xuất video 1080p", "Render 1080p video"),
      text: t("Render dọc 9:16 hoặc ngang 16:9, kèm giọng đọc hoặc Beat 120 BPM.", "Export crisp 9:16 or 16:9 MP4s with voiceover or 120 BPM beat."),
    },
  ];

  return (
    <PublicLayout>
      <main id="main-content" tabIndex={-1}>
        <CreativeShowcase />

        <section id="quy-trinh" className="rl-section public-container" aria-labelledby="process-title">
          <div className="rl-section-header">
            <h2 id="process-title">
              {t("Từ đường link", "From a link")}
              <br />
              <span>{t("đến video hoàn chỉnh.", "to a finished video.")}</span>
            </h2>
            <p className="rl-section-desc">
              {t(
                "Bốn bước gọn gàng trong một không gian duy nhất, đồng bộ lịch sử theo từng dự án.",
                "Four streamlined steps in one workspace, synced by project.",
              )}
            </p>
          </div>

          <ol className="rl-steps-minimal">
            {steps.map(step => (
              <li key={step.num} className="rl-step-minimal">
                <span className="rl-step-num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="about" className="rl-section rl-section-bordered public-container" aria-labelledby="workspace-title">
          <span id="tinh-nang" className="section-anchor" aria-hidden="true" />
          <div className="rl-studio-split">
            <div className="rl-studio-copy">
              <h2 id="workspace-title">
                {t("Tự động khi cần nhanh.", "Automated for speed.")}
                <br />
                <span>{t("Thủ công khi cần chỉnh sâu.", "Manual for full control.")}</span>
              </h2>

              <div className="rl-mode-tabs" role="tablist" aria-label={t("Chế độ làm việc", "Workspace modes")}>
                <button
                  type="button"
                  role="tab"
                  id="tab-automation"
                  aria-selected={mode === "automation"}
                  aria-controls="panel-mode"
                  className={mode === "automation" ? "is-active" : undefined}
                  onClick={() => setMode("automation")}
                >
                  Automation
                </button>
                <button
                  type="button"
                  role="tab"
                  id="tab-manual"
                  aria-selected={mode === "manual"}
                  aria-controls="panel-mode"
                  className={mode === "manual" ? "is-active" : undefined}
                  onClick={() => setMode("manual")}
                >
                  {t("Thủ công", "Manual")}
                </button>
              </div>

              <div
                id="panel-mode"
                role="tabpanel"
                aria-labelledby={mode === "automation" ? "tab-automation" : "tab-manual"}
                className="rl-mode-copy"
              >
                {mode === "automation" ? (
                  <p>
                    {t(
                      "Dán URL, chọn template và khung hình. Hệ thống tự động quét dữ liệu, viết kịch bản và xuất video 1080p trong một luồng duy nhất.",
                      "Paste a URL, choose a template and ratio. The studio crawls, scripts, and renders a 1080p video automatically.",
                    )}
                  </p>
                ) : (
                  <p>
                    {t(
                      "Kiểm duyệt dữ liệu PKB, chỉnh lời thoại từng cảnh, chọn bảng màu và cấu hình âm thanh trước khi bấm render.",
                      "Review PKB facts, edit each scene's narration, customize palettes, and fine-tune audio before rendering.",
                    )}
                  </p>
                )}
              </div>

              <Link className="rl-inline-cta" href="/creator/create">
                <span>{t("Mở không gian sáng tạo", "Open Creator Studio")}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <div className="rl-studio-preview">
              <div className="rl-preview-bar">
                <span className="rl-preview-label">{t("Video giới thiệu", "Showcase video")} · 1080p</span>
              </div>
              <MinimalVideoPreview />
            </div>
          </div>
        </section>

        <TemplateGallery />

        <section id="price" className="landing-pricing public-container" aria-labelledby="price-title">
          <div className="rl-section-header">
            <h2 id="price-title">
              {t("Một không gian.", "One creative space.")}
              <br />
              <span>{t("Cho từng nhịp sáng tạo.", "For every creative pace.")}</span>
            </h2>
            <p className="rl-section-desc">
              {t(
                "Các gói dưới đây là dữ liệu minh họa. Thanh toán chưa được kích hoạt.",
                "Sample plans for preview. Payments are not enabled yet.",
              )}
            </p>
          </div>
          <PricingCards />
        </section>

        <section className="rl-cta-section public-container" aria-labelledby="cta-title">
          <div className="rl-cta-box">
            <div className="rl-cta-copy">
              <p className="rl-cta-kicker">{t("TỪ ĐƯỜNG LINK ĐẾN VIDEO", "FROM LINK TO VIDEO")}</p>
              <h2 id="cta-title">
                {t("Đưa sản phẩm", "Bring your product")}
                <br />
                <span>{t("lên khung hình.", "into the frame.")}</span>
              </h2>
              <p className="rl-cta-description">{t("Bắt đầu nhỏ, với một sản phẩm và một ý tưởng.", "Start small, with one product and one idea.")}</p>
            </div>
            <div className="rl-cta-actions">
              <Link className="primary-button" href={account ? "/creator/create" : "/signup"}>
                <span>{account ? t("Mở Studio", "Open Studio") : t("Bắt đầu sáng tạo", "Start creating")}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              {!account && (
                <Link className="rl-cta-login" href="/login">
                  {t("Đã có tài khoản? Đăng nhập", "Already have an account? Sign in")}
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
