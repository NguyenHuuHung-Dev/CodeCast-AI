"use client";

import Link from "next/link";
import { useSafeTranslate } from "@/features/studio/preferences";

export default function NotFound() {
  const { t } = useSafeTranslate();
  return <section className="empty-list"><h1>{t("Không tìm thấy trang", "Page not found")}</h1><p>{t("Kiểm tra đường dẫn hoặc quay lại workspace.", "Check the address or go back to the workspace.")}</p><Link href="/">{t("Về tổng quan", "Back to overview")}</Link></section>;
}
