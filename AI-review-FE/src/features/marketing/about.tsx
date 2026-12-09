"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/provider";
import { FeedbackModal } from "@/features/feedback/feedback-modal";
import { ArrowUpRight, FileCheck2, Film, Lightbulb, MessageSquarePlus, X } from "lucide-react";
import { LandingLanguageProvider, useLandingPreferences as usePreferences } from "./landing-language";
import { PublicLayout } from "./public-layout";

export function AboutPage() {
  return <LandingLanguageProvider><AboutPageContent /></LandingLanguageProvider>;
}

function AboutPageContent() {
  const { t } = usePreferences();
  const { account, ready } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [redirectPending, setRedirectPending] = useState(false);
  useEffect(() => {
    if (!redirectPending) return;
    const timer = window.setTimeout(() => router.push(`/login?next=${encodeURIComponent("/about#feedback")}`), 3000);
    return () => window.clearTimeout(timer);
  }, [redirectPending, router]);
  const values = [
    { icon: FileCheck2, title: t("Hiểu đúng sản phẩm", "Know your product"), text: t("Tập hợp và kiểm tra thông tin từ nguồn trước khi phát triển nội dung.", "Gather and review source information before developing your story.") },
    { icon: Lightbulb, title: t("Giữ góc nhìn riêng", "Keep your perspective"), text: t("Bạn chọn điều cần kể. AI hỗ trợ khám phá ý tưởng và cách thể hiện.", "You choose what to say. AI helps you explore ideas and ways to express them.") },
    { icon: Film, title: t("Tập trung sáng tạo", "Make room to create"), text: t("Thông tin, ý tưởng và video cùng nằm trong một không gian dự án.", "Keep product details, ideas and videos together in one project workspace.") },
  ];
  return <PublicLayout><main id="main-content" className="public-info-main public-container" tabIndex={-1}>
    <section id="about" className="public-about-intro" aria-labelledby="about-title">
      <div className="public-page-heading">
        <p className="public-page-label">{t("Về Reviewlab", "About Reviewlab")}</p>
        <h1 id="about-title">{t("Ý tưởng của bạn.", "Your imagination.")}<br /><span>{t("AI giúp thể hiện.", "A new way to create.")}</span></h1>
        <p>{t("Reviewlab là không gian sáng tạo video giới thiệu sản phẩm cùng AI. Từ một đường link, tìm hiểu sản phẩm và phát triển câu chuyện theo cách của bạn.", "Reviewlab is a space to create product videos with AI. Start with a link, get to know your product and develop a story in your own way.")}</p>
        <Link className="feature-link" href="/signup">{t("Bắt đầu câu chuyện của bạn", "Start your own story")}<ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      <div className="public-about-art" aria-hidden="true">
        <span className="public-about-orbit" />
        <Image src="/images/auth-ai-video.png" alt="" fill sizes="(max-width: 760px) 90vw, 450px" className="public-about-image" />
      </div>
    </section>
    <section id="feedback" className="about-feedback" aria-labelledby="about-feedback-title">
      <p className="about-feedback-kicker">{t("CHÚNG MÌNH LUÔN LẮNG NGHE", "WE ARE LISTENING")}</p>
      <h2 id="about-feedback-title">{t("Góp ý cho Reviewlab", "Share feedback with Reviewlab")}</h2>
      <p>{t("Chia sẻ trải nghiệm để chúng mình cải thiện sản phẩm.", "Share your experience and help us improve.")}</p>
      <button type="button" className="about-feedback-button" disabled={!ready || redirectPending} onClick={() => account ? setOpen(true) : setRedirectPending(true)}><MessageSquarePlus size={20} aria-hidden="true" />{t("Gửi phản hồi", "Send feedback")}<ArrowUpRight size={17} aria-hidden="true" /></button>
    </section>
    {redirectPending && <div className="about-feedback-toast" role="status" aria-live="polite"><button type="button" className="about-feedback-toast-close" aria-label={t("Đóng thông báo và hủy chuyển trang", "Close notification and cancel redirect")} onClick={() => setRedirectPending(false)}><X size={18} aria-hidden="true" /></button><strong>{t("Vui lòng đăng nhập để gửi phản hồi.", "Please sign in to send feedback.")}</strong><span>{t("Đang chuyển đến trang đăng nhập…", "Taking you to sign in…")}</span><div className="about-feedback-progress" aria-hidden="true"><span /></div></div>}
    {open && account && <FeedbackModal userName={account.name} userEmail={account.email} planName="" pagePath="/about" onClose={() => setOpen(false)} />}
    <section className="public-about-values" aria-labelledby="about-values-title">
      <h2 id="about-values-title">{t("Đơn giản để bắt đầu. Tự do để sáng tạo.", "Simple to start. Free to explore.")}</h2>
      <div>{values.map(({ icon: Icon, title, text }) => <article key={title}><span className="public-value-icon"><Icon size={21} strokeWidth={1.5} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
    <section className="public-about-note" aria-label={t("Khám phá Reviewlab", "Explore Reviewlab")}><p>{t("Bắt đầu nhỏ, với một sản phẩm và một ý tưởng.", "Start small, with one product and one idea.")}</p><Link href="/price">{t("Khám phá các gói", "Explore the plans")}<ArrowUpRight size={15} aria-hidden="true" /></Link></section>
  </main></PublicLayout>;
}
