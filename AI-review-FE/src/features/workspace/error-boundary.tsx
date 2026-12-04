"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useSafeTranslate } from "@/features/studio/preferences";

export function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useSafeTranslate();
  function goHome() {
    // A full navigation recreates a failed provider/boundary; client routing would preserve it.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }
  return (
    <section className="error-fallback" role="alert">
      <h1>{t("Không thể hiển thị nội dung", "Unable to display this content")}</h1>
      <p>{t("Đã có lỗi xảy ra. Bạn có thể thử lại hoặc quay về tổng quan.", "Something went wrong. You can try again or go back to the overview.")}</p>
      <div><Button onClick={onRetry}>{t("Thử lại", "Try again")}</Button><Button variant="outline" onClick={goHome}>{t("Về tổng quan", "Back to overview")}</Button></div>
    </section>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Workspace rendering error", error, info.componentStack);
  }
  render() {
    if (this.state.failed) return <ErrorFallback onRetry={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
