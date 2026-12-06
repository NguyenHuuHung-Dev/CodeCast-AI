"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Play, X } from "lucide-react";
import { useAuth } from "@/features/auth/provider";
import { TEMPLATE_PREVIEW_CATALOG } from "@/features/studio/template-previews";
import { useLandingPreferences } from "./landing-language";

type TemplateCard = { id: string; name: string; description: string; suitable: string; demo?: string; poster?: string };

export function TemplateGallery() {
  const { t } = useLandingPreferences();
  const { account } = useAuth();
  const [selected, setSelected] = useState<TemplateCard | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const templates: TemplateCard[] = [
    { id:"swiss-lab", name:"Swiss Motion Lab", description:t("Showreel công nghệ với khung ngắm, chuyển động và chỉ số.","A technical showreel with viewfinders, motion and metrics."), suitable:t("Sản phẩm công nghệ, thương hiệu hiện đại.","Technology products and modern brands.") },
    { id:"kinetic-promo", name:"Kinetic Promo", description:t("Chữ chuyển động nổi bật trên nền màu năng động.","Expressive moving typography on energetic backgrounds."), suitable:t("Quảng bá, thông điệp ngắn và chiến dịch.","Promotions, short messages and campaigns.") },
    { id:"modular-saas", name:"Modular SaaS", description:t("Lưới hình học giới thiệu tính năng, kèm nhạc và hiệu ứng âm thanh.","A geometric feature showcase with music and sound effects."), suitable:t("Phần mềm, ứng dụng và sản phẩm SaaS.","Software, apps and SaaS products.") },
    { id:"stomp-typo", name:"Stomp Typo", description:t("Chữ lớn và các cảnh cắt nhanh theo nhịp.","Bold typography and fast cuts set to a beat."), suitable:t("Mở đầu ngắn, giới thiệu ý tưởng nổi bật.","Short intros and bold announcements.") },
    { id:"offset-shadow", name:"Offset Shadow", description:t("Thẻ viền rõ và bóng lệch, phối theo màu sản phẩm.","Bold bordered cards and offset shadows in product colors."), suitable:t("Giới thiệu sản phẩm, tính năng và thương hiệu.","Product, feature and brand introductions.") },
    { id:"review-pro", name:"Review Pro", description:t("Khung trình duyệt tập trung vào ảnh và thao tác sản phẩm.","A browser frame focused on product imagery and interactions."), suitable:t("Review website, ứng dụng và thao tác thực tế.","Website and app reviews and product walkthroughs.") },
  ].map(item => {
    const preview = TEMPLATE_PREVIEW_CATALOG.find(candidate => candidate.id === item.id);
    return { ...item, demo: preview?.videoUrl, poster: preview?.posterUrl };
  });
  useEffect(() => {
    const element = dialog.current;
    if (selected) element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, [selected]);
  const destination = selected ? `/creator/create?template=${encodeURIComponent(selected.id)}` : "/creator/create";
  const selectHref = account ? destination : `/login?next=${encodeURIComponent(destination)}`;
  return <section className="template-gallery rl-section public-container" aria-labelledby="template-gallery-title">
    <div className="template-gallery-heading"><div><span className="template-gallery-eyebrow">{t("THƯ VIỆN MẪU", "TEMPLATE LIBRARY")}</span><h2 id="template-gallery-title">{t("Chọn phong cách", "Choose the style")}<br /><span>{t("phù hợp với sản phẩm.", "that fits your product.")}</span></h2></div><p>{t("Xem phong cách, tìm mục đích phù hợp rồi chọn mẫu để bắt đầu.", "Explore each style and find the right fit before you begin.")}</p></div>
    <div className="template-gallery-grid">{templates.map(item => <article className="template-gallery-card" key={item.id}>
      <button type="button" className={`template-gallery-art template-art-${item.id}`} onClick={() => setSelected(item)} aria-label={`${t("Xem mẫu", "Preview template")}: ${item.name}`}>
        {item.poster ? <Image src={item.poster} alt="" fill sizes="(max-width: 680px) 90vw, (max-width: 1000px) 45vw, 360px" /> : <span className="template-art-illustration" aria-hidden="true"><span>{item.name}</span><i /><b>01 / 03</b></span>}
        <span className="template-art-badge">{item.demo ? t("VIDEO MẪU", "SAMPLE VIDEO") : t("MINH HỌA PHONG CÁCH", "STYLE ILLUSTRATION")}</span><span className="template-art-play">{item.demo ? <Play size={15} fill="currentColor" aria-hidden="true" /> : <ArrowUpRight size={17} aria-hidden="true" />}</span>
      </button>
      <div className="template-gallery-card-body"><h3>{item.name}</h3><p>{item.description}</p><div className="template-suitable"><strong>{t("Phù hợp với", "Best for")}</strong><span>{item.suitable}</span></div><button className="template-preview-link" type="button" onClick={() => setSelected(item)}>{t("Xem mẫu", "Preview template")} <ArrowUpRight size={14} aria-hidden="true" /></button></div>
    </article>)}</div>
    {selected && <dialog ref={dialog} className="template-dialog" aria-labelledby="template-dialog-title" onCancel={event => { event.preventDefault(); setSelected(null); }} onClick={event => { if (event.target === event.currentTarget) setSelected(null); }}>
      <div className="template-dialog-head"><div><span>{selected.demo ? t("VIDEO MẪU", "SAMPLE VIDEO") : t("MINH HỌA PHONG CÁCH", "STYLE ILLUSTRATION")}</span><h2 id="template-dialog-title">{selected.name}</h2></div><button type="button" onClick={() => setSelected(null)} aria-label={t("Đóng", "Close")}><X size={20} /></button></div>
      {selected.demo ? <video className="template-dialog-media" controls playsInline preload="metadata" poster={selected.poster}><source src={selected.demo} type="video/mp4" /></video> : <div className={`template-dialog-media template-art-${selected.id} template-art-static`}><span className="template-art-illustration"><span>{selected.name}</span><i /><b>01 / 03</b></span></div>}
      {!selected.demo && <p className="template-gallery-note">{t("Hình minh họa phong cách; video mẫu thực tế đang được chuẩn bị.","Style illustration; a real sample video is being prepared.")}</p>}
      <p className="template-dialog-desc">{selected.description}</p><p className="template-dialog-suitable"><strong>{t("Phù hợp với", "Best for")}:</strong> {selected.suitable}</p>
      <Link href={selectHref} className="primary-button template-select">{t("Chọn mẫu này", "Use this template")} <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </dialog>}
  </section>;
}
