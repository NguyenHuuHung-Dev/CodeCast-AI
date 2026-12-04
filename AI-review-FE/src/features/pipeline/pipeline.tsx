"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/provider";
import { translateNow, usePreferences } from "@/features/studio/preferences";
import { worker } from "@/lib/api/worker-client";
import { WorkerApiError, type Job, type ReviewDecision } from "@/lib/api/worker";
import { ensureMerchant, listJobs, listPkbVersions, listProducts, listScripts, type PkbRow, type ProductRow, type ReviewStatus, type ScriptRow } from "@/lib/api/pipeline-data";
import { isActiveJob, jobLabels, jobLabelsEn, newKey, parseAssets, renderProfile, reviewLabels, reviewLabelsEn, summarizePkb, summarizeScript, videoOptions } from "./model";
import "./pipeline.css";

const TECH_KEY = "reviewlab.pipeline.tech.v1";
const RATIOS = ["16:9", "9:16"];

function messageOf(error: unknown, t: (vi: string, en: string) => string) {
  if (error instanceof WorkerApiError) return error.detail;
  return error instanceof Error ? error.message : t("Có lỗi xảy ra.", "Something went wrong.");
}

export function Pipeline() {
  const { account } = useAuth();
  const { t } = usePreferences();
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try { const rows = await listProducts(); setProducts(rows); setSelected(current => current ?? rows[0]?.id ?? null); setError(""); }
    catch (cause) { setError(messageOf(cause, translateNow)); setProducts(current => current ?? []); }
  }, []);
  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await ensureMerchant(account?.name ?? "Merchant");
      const product = await worker.createProduct({ website_url: url.trim() });
      await worker.createCrawlJob(product.id, newKey("crawl"));
      setUrl(""); setSelected(product.id);
      await refresh();
    } catch (cause) { setError(messageOf(cause, translateNow)); }
    finally { setBusy(false); }
  }

  const product = products?.find(item => item.id === selected) ?? null;
  return <div className="pl">
    <h1>{t("Pipeline video (dữ liệu thật)", "Video pipeline (live data)")}</h1>
    <section className="pl-card" aria-label={t("Tạo sản phẩm", "Create product")}>
      <h2>{t("Thêm sản phẩm", "Add product")}</h2>
      <form className="pl-row" onSubmit={create}>
        <input type="url" required placeholder="https://trang-san-pham.com" aria-label={t("URL sản phẩm", "Product URL")} value={url} onChange={event => setUrl(event.target.value)} disabled={busy} />
        <button className="primary-button" type="submit" disabled={busy}>{busy ? t("Đang tạo…", "Creating…") : t("Tạo và crawl", "Create and crawl")}</button>
      </form>
      {error && <p role="alert" className="studio-error">{error}</p>}
    </section>
    <section className="pl-card" aria-label={t("Sản phẩm", "Products")}>
      <h2>{t("Sản phẩm của bạn", "Your products")}</h2>
      {products === null && <p className="pl-muted">{t("Đang tải…", "Loading…")}</p>}
      {products?.length === 0 && <p className="pl-muted">{t("Chưa có sản phẩm nào.", "No products yet.")}</p>}
      <div className="pl-list">{products?.map(item => <button key={item.id} type="button" className={item.id === selected ? "active" : ""} onClick={() => setSelected(item.id)}><strong>{item.name || item.website_url}</strong><small>{item.website_url}</small></button>)}</div>
    </section>
    {product && <ProductPanel key={product.id} product={product} onChanged={refresh} />}
  </div>;
}

type Where = "top" | "crawl" | "pkb" | "script" | "video";
type Data = { pkbs: PkbRow[]; scripts: ScriptRow[]; jobs: Job[] };

function ProductPanel({ product, onChanged }: { product: ProductRow; onChanged: () => void }) {
  const { t } = usePreferences();
  const [data, setData] = useState<Data>({ pkbs: [], scripts: [], jobs: [] });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ where: Where; message: string } | null>(null);
  const [techOpen, setTechOpen] = useState(false);
  const [tech, setTech] = useState({ assetsPath: "", assets: "" });
  const [mode, setMode] = useState<"preview" | "final">("preview");
  const [ratios, setRatios] = useState<string[]>(RATIOS);

  const load = useCallback(async () => {
    try {
      const [pkbs, scripts, jobs] = await Promise.all([listPkbVersions(product.id), listScripts(product.id), listJobs(product.id)]);
      setData({ pkbs, scripts, jobs });
    } catch (cause) { setNotice({ where: "top", message: messageOf(cause, translateNow) }); }
  }, [product.id]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useEffect(() => {
    try { const raw = localStorage.getItem(TECH_KEY); if (raw) Promise.resolve().then(() => setTech(JSON.parse(raw))); } catch {}
  }, []);
  function saveTech(next: typeof tech) { setTech(next); try { localStorage.setItem(TECH_KEY, JSON.stringify(next)); } catch {} }

  // Job đang chạy: poll tới khi xong rồi nạp lại dữ liệu (PKB mới sau crawl, MP4 sau video).
  const activeJob = data.jobs.find(isActiveJob)?.id;
  useEffect(() => {
    if (!activeJob) return;
    const controller = new AbortController();
    worker.waitForJob(activeJob, { signal: controller.signal, onUpdate: job => setData(current => ({ ...current, jobs: current.jobs.map(item => item.id === job.id ? job : item) })) })
      .then(() => { void load(); onChanged(); })
      .catch(cause => { if (!controller.signal.aborted) setNotice({ where: "top", message: messageOf(cause, translateNow) }); });
    return () => controller.abort();
  }, [activeJob, load, onChanged]);

  // Lỗi của một thao tác hiện ngay tại mục đó và không bị xoá khi nạp lại dữ liệu.
  async function run(where: Where, label: string, action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(label); setNotice(null);
    try { await action(); await load(); onChanged(); }
    catch (cause) {
      const conflict = where === "video" && cause instanceof WorkerApiError && cause.status === 409;
      const message = conflict ? t("Kịch bản này đã có video với cấu hình (chế độ + tỉ lệ) này. Đổi chế độ hoặc tỉ lệ, hoặc sinh bản kịch bản mới.", "This script already has a video with this configuration (mode + ratio). Change the mode or ratio, or generate a new script version.") : messageOf(cause, t);
      if (where === "video" && /assets_path|permitted_assets/.test(message)) setTechOpen(true);
      setNotice({ where, message });
      await load();
    }
    finally { setBusy(null); }
  }


  const pkb = data.pkbs[0];
  const approvedPkb = data.pkbs.find(item => item.status === "approved");
  const script = data.scripts[0];
  const approvedScript = data.scripts.find(item => item.status === "approved");
  const crawl = data.jobs.find(job => job.job_type === "crawl");
  const videos = data.jobs.filter(job => job.job_type === "video");

  return <>
    <NoticeAt notice={notice} where="top" />
    <section className="pl-card" aria-label="Crawl">
      <h2>1. Crawl</h2>
      {crawl ? <p><JobBadge job={crawl} /> {crawl.error && <span className="studio-error">{crawl.error}</span>}</p> : <p className="pl-muted">{t("Chưa có job crawl.", "No crawl job yet.")}</p>}
      <div className="pl-row"><button className="secondary-button" type="button" disabled={!!busy || (!!crawl && isActiveJob(crawl))} onClick={() => run("crawl", "crawl", () => worker.createCrawlJob(product.id, newKey("crawl")))}>{t("Crawl lại", "Re-crawl")}</button></div>
      <NoticeAt notice={notice} where="crawl" />
    </section>

    <section className="pl-card" aria-label="PKB">
      <h2>{t("2. Tri thức sản phẩm (PKB)", "2. Product knowledge (PKB)")} {pkb && <Status value={pkb.status} />}</h2>
      {!pkb && <p className="pl-muted">{t("Chưa có PKB. Chờ crawl và extract xong.", "No PKB yet. Wait for the crawl and extraction to finish.")}</p>}
      {pkb && <>
        <PkbSummary row={pkb} />
        {pkb.review_note && <p className="pl-muted">{t("Ghi chú:", "Note:")} {pkb.review_note}</p>}
        <ReviewBar status={pkb.status} busy={!!busy} onReview={(decision, note) => run("pkb", "pkb", () => worker.reviewPkb(product.id, pkb.version, { decision, note }))} />
      </>}
      <NoticeAt notice={notice} where="pkb" />
    </section>

    <section className="pl-card" aria-label="Script">
      <h2>{t("3. Kịch bản", "3. Script")} {script && <Status value={script.status} />}</h2>
      {!approvedPkb && <p className="pl-muted">{t("Cần duyệt PKB trước.", "Approve the PKB first.")}</p>}
      <div className="pl-row">
        <button className="primary-button" type="button" disabled={!approvedPkb || !!busy} onClick={() => run("script", "script", async () => {
          if (!approvedPkb) return;
          await worker.generateScript(product.id, { knowledge_version: approvedPkb.version, idempotency_key: newKey("script"), parent_revision: script?.revision, permitted_assets: parseAssets(tech.assets).map(asset => ({ ...asset, product_id: product.id })) });
        })}>{busy === "script" ? t("Đang sinh (có thể vài phút)…", "Generating (may take a few minutes)…") : script ? t("Sinh bản mới", "Generate new version") : t("Sinh kịch bản", "Generate script")}</button>
      </div>
      {script && <>
        <ScriptSummary row={script} />
        {script.review_note && <p className="pl-muted">{t("Ghi chú:", "Note:")} {script.review_note}</p>}
        <ReviewBar status={script.status} busy={!!busy} onReview={(decision, note) => run("script", "script-review", () => worker.reviewScript(product.id, script.revision, { decision, note }))} />
      </>}
      <NoticeAt notice={notice} where="script" />
    </section>

    <section className="pl-card" aria-label="Video">
      <h2>4. Video</h2>
      {!approvedScript && <p className="pl-muted">{t("Cần duyệt kịch bản trước.", "Approve the script first.")}</p>}
      <details open={techOpen} onToggle={event => setTechOpen(event.currentTarget.open)}>
        <summary>{t("Tùy chọn kỹ thuật (tạm, đến khi BE có mặc định)", "Technical options (temporary, until the backend has defaults)")}</summary>
        <div className="pl-card">
          <label className="pl-field">{t("assets_path (đường dẫn assets.json trên máy render)", "assets_path (path to assets.json on the render machine)")}<input type="text" value={tech.assetsPath} onChange={event => saveTech({ ...tech, assetsPath: event.target.value })} placeholder="D:/Code/.../assets.pdfcraft.json" /></label>
          <label className="pl-field">{t("permitted_assets (JSON, dùng khi sinh kịch bản; product_id tự điền)", "permitted_assets (JSON, used when generating the script; product_id is filled in automatically)")}<textarea value={tech.assets} onChange={event => saveTech({ ...tech, assets: event.target.value })} placeholder='[{"asset_id":"pdfcraft-merge","kind":"screen_recording","source_id":null,"allowed_use":["internal_demo"],"rights_basis":"..."}]' /></label>
        </div>
      </details>
      <div className="pl-row">
        <label className="pl-field">{t("Chế độ", "Mode")}<select value={mode} onChange={event => setMode(event.target.value as "preview" | "final")}><option value="preview">preview</option><option value="final">final</option></select></label>
        {RATIOS.map(ratio => <label key={ratio} className="pl-row"><input type="checkbox" checked={ratios.includes(ratio)} onChange={event => setRatios(event.target.checked ? [...ratios, ratio] : ratios.filter(item => item !== ratio))} />{ratio}</label>)}
        <button className="primary-button" type="button" disabled={!approvedScript || !approvedPkb || !!busy || videos.some(isActiveJob)} onClick={() => run("video", "video", async () => {
          if (!approvedScript || !approvedPkb) return;
          await worker.createVideoJob(product.id, { pkb_version: approvedScript.knowledge_version, script_revision: approvedScript.revision, idempotency_key: newKey("video"), render_profile: renderProfile(mode, ratios), options: videoOptions({ assetsPath: tech.assetsPath, mode, ratios }) });
        })}>{t("Dựng video", "Render video")}</button>
      </div>
      <NoticeAt notice={notice} where="video" />
      {videos.map(job => <VideoJob key={job.id} job={job} />)}
    </section>
  </>;
}

function NoticeAt({ notice, where }: { notice: { where: Where; message: string } | null; where: Where }) {
  return notice?.where === where ? <p role="alert" className="studio-error">{notice.message}</p> : null;
}

function JobBadge({ job }: { job: Job }) {
  const { language } = usePreferences();
  const labels = language === "vi" ? jobLabels : jobLabelsEn;
  return <span className={`pl-badge ${job.status === "completed" ? "ok" : job.status === "failed" ? "bad" : ""}`}>{labels[job.status] ?? job.status}</span>;
}
function Status({ value }: { value: ReviewStatus }) {
  const { language } = usePreferences();
  return <span className={`pl-badge ${value === "approved" ? "ok" : value === "rejected" ? "bad" : ""}`}>{(language === "vi" ? reviewLabels : reviewLabelsEn)[value]}</span>;
}

function PkbSummary({ row }: { row: PkbRow }) {
  const { t } = usePreferences();
  const s = summarizePkb(row.data);
  return <div>
    <p><strong>v{row.version}</strong> · {s.name || t("(chưa có tên)", "(no name)")} {s.tagline && <span className="pl-muted">— {s.tagline}</span>}</p>
    {s.description && <p>{s.description}</p>}
    {s.usp.length > 0 && <p className="pl-muted">USP: {s.usp.join(" · ")}</p>}
    {s.features.length > 0 && <p className="pl-muted">{t("Tính năng:", "Features:")} {s.features.join(", ")}</p>}
    <details><summary>{t("Xem dữ liệu đầy đủ", "View full data")}</summary><pre>{JSON.stringify(row.data, null, 2)}</pre></details>
  </div>;
}

function ScriptSummary({ row }: { row: ScriptRow }) {
  const s = summarizeScript(row.content);
  return <div>
    <p><strong>rev {row.revision}</strong> (PKB v{row.knowledge_version}){s.durationS !== null && <span className="pl-muted"> · ~{s.durationS}s</span>} · {s.title}</p>
    <p>Hook: {s.hook}</p>
    <ul className="pl-scenes">{s.scenes.map(scene => <li key={scene.id}><b>{scene.role}</b>{scene.narration}</li>)}</ul>
    <p>CTA: {s.cta}</p>
  </div>;
}

function ReviewBar({ status, busy, onReview }: { status: ReviewStatus; busy: boolean; onReview: (decision: ReviewDecision, note?: string) => void }) {
  const { t } = usePreferences();
  const [note, setNote] = useState("");
  if (status === "approved" || status === "rejected") return null;
  if (status === "draft") return <div className="pl-row"><button className="secondary-button" type="button" disabled={busy} onClick={() => onReview("submit")}>{t("Gửi duyệt", "Submit for review")}</button></div>;
  return <div className="pl-row">
    <button className="primary-button" type="button" disabled={busy} onClick={() => onReview("approve")}>{t("Duyệt", "Approve")}</button>
    <input type="text" aria-label={t("Lý do từ chối", "Rejection reason")} placeholder={t("Lý do (bắt buộc khi từ chối)", "Reason (required when rejecting)")} value={note} onChange={event => setNote(event.target.value)} />
    <button className="secondary-button" type="button" disabled={busy || !note.trim()} onClick={() => onReview("reject", note.trim())}>{t("Từ chối", "Reject")}</button>
  </div>;
}

function VideoJob({ job }: { job: Job }) {
  const { t, language } = usePreferences();
  const outputs = (job.result_manifest?.outputs ?? []).filter(output => output.ok);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const created = useRef<string[]>([]);
  useEffect(() => () => { created.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  async function play(ratio: string) {
    setError("");
    try { const url = await worker.videoBlobUrl(job.id, ratio); created.current.push(url); setUrls(current => ({ ...current, [ratio]: url })); }
    catch (cause) { setError(messageOf(cause, translateNow)); }
  }
  return <div className="pl-card">
    <p><JobBadge job={job} /> <span className="pl-muted">script rev {job.script_revision} · {new Date(job.created_at).toLocaleString(language === "vi" ? "vi-VN" : "en-US")}</span> {job.result_manifest?.status && <span className="pl-muted">· {String(job.result_manifest.status)}</span>}</p>
    {job.error && <p className="studio-error">{job.error}</p>}
    {error && <p role="alert" className="studio-error">{error}</p>}
    <div className="pl-row">{outputs.map(output => urls[output.ratio]
      ? <video key={output.ratio} src={urls[output.ratio]} controls aria-label={`Video ${output.ratio}`} />
      : <button key={output.ratio} className="secondary-button" type="button" onClick={() => play(output.ratio)}>{t("Xem", "View")} {output.ratio}{output.duration_s ? ` (${Math.round(output.duration_s)}s)` : ""}</button>)}</div>
  </div>;
}
