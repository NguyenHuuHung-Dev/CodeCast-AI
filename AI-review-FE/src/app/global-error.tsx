"use client";

import { useSafeTranslate } from "@/features/studio/preferences";

export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t, language } = useSafeTranslate();
  function goHome() {
    // Root-layout failures require recreating the application rather than preserving its state.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }
  return (
    <html lang={language}><body style={{ fontFamily: "system-ui", margin: 0, padding: "64px 24px", color: "#242424" }}>
      <h1>{t("Không thể mở workspace", "Unable to open the workspace")}</h1>
      <p>{t("Hãy thử tải lại trang để tiếp tục.", "Try reloading the page to continue.")}</p>
      <button onClick={retry} style={{ padding: "12px 20px", cursor: "pointer" }}>{t("Thử lại", "Try again")}</button>
      <p><button onClick={goHome}>{t("Về tổng quan", "Back to overview")}</button></p>
    </body></html>
  );
}
