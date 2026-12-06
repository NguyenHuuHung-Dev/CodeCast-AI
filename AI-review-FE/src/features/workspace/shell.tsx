"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquarePlus } from "lucide-react";
import { Header } from "./header";
import { StorageNotice } from "@/features/studio/common";
import { usePreferences } from "@/features/studio/preferences";
import { StudioProvider, useStudio } from "@/features/studio/provider";
import { initialStudio } from "@/features/studio/model";
import { WorkspaceProvider } from "@/features/content-factory/workspace-provider";
import { useAuth } from "@/features/auth/provider";
import { FeedbackModal } from "@/features/feedback/feedback-modal";

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, ready } = useAuth();
  const { t } = usePreferences();
  const authPage = pathname === "/login" || pathname === "/signup";
  const publicPage = ["/", "/credits", "/price", "/about"].includes(pathname);
  const billingPage = pathname.startsWith("/billing");
  useEffect(() => {
    if (ready && !account && !authPage && !publicPage) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [account, ready, authPage, publicPage, pathname, router]);
  if (publicPage) return <div className="studio-app public-app">{children}</div>;
  if (authPage) return <div className="studio-app auth-route">{children}</div>;
  if (!ready || !account) return <div className="studio-app auth-app"><p role="status" className="auth-loading">{t("Đang mở không gian làm việc…", "Opening your workspace…")}</p></div>;
  if (pathname.startsWith("/admin") && account.role !== "admin") return <div className="studio-app auth-app"><main className="auth-card"><h1>{t("Dành cho Admin", "Admin workspace")}</h1><p>{t("Tài khoản mẫu này là Creator.", "This demo account is a Creator.")}</p><Link className="secondary-button" href="/creator/create">{t("Về dự án", "Back to workspace")}</Link></main></div>;
  if (billingPage) {
    return (
      <StudioProvider key={account.id}>
        <div className="studio-app billing-standalone">{children}</div>
      </StudioProvider>
    );
  }
  return <StudioProvider key={account.id}><WorkspaceProvider storageScope={account.id}><WorkspaceContent>{children}</WorkspaceContent></WorkspaceProvider></StudioProvider>;
}

function MainContentFeedback() {
  const pathname = usePathname();
  const { account } = useAuth();
  const { users, plans, ready } = useStudio();
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);

  const user = users.find(item => item.id === "demo") ?? users[0] ?? initialStudio.users[0];
  const plan = plans.find(item => item.id === user.planId);
  const displayName = account?.role === "creator" && ready ? user.name : account?.name ?? user.name;
  const displayEmail = account?.role === "creator" ? user.email : (account?.email ?? "");

  return (
    <>
      <button
        type="button"
        className="main-feedback-fab"
        aria-label={t("Gửi phản hồi cho hệ thống", "Send feedback")}
        onClick={() => setOpen(true)}
      >
        <MessageSquarePlus size={15} aria-hidden="true" />
        <span>{t("Phản hồi", "Feedback")}</span>
      </button>
      {open && (
        <FeedbackModal
          userName={displayName}
          userEmail={displayEmail}
          planName={plan?.name ?? "Free"}
          pagePath={pathname}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function WorkspaceContent({ children }: { children: ReactNode }) {
  const creator = usePathname().startsWith("/creator");
  const { sidebarCollapsed } = usePreferences();
  return (
    <div className={`studio-app ${creator ? "creator-app" : "admin-app"} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <Header />
      <main id="main-content" className="studio-main" tabIndex={-1}>
        <StorageNotice />
        {children}
        {creator && <MainContentFeedback />}
      </main>
    </div>
  );
}
