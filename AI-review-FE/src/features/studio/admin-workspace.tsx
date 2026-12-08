"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AdminManagement, AdminPkb, AdminPkbDetail } from "./admin";
import { AdminOrdersView } from "@/features/billing/admin-orders";
import { AdminFeedbackView } from "@/features/feedback/admin-feedback";

export function navigateAdminInstant(href: string, currentPathname: string): void {
  if (typeof window === "undefined") return;
  if (currentPathname !== href) {
    window.history.pushState(null, "", href);
  }
}

export function AdminWorkspace({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin/users") return <AdminManagement view="users" />;
  if (pathname === "/admin/tokens") return <AdminManagement view="tokens" />;
  if (pathname === "/admin/plans") return <AdminManagement view="plans" />;
  if (pathname === "/admin/orders") return <AdminOrdersView />;
  if (pathname === "/admin/pkb") return <AdminPkb />;
  if (pathname === "/admin/feedback") return <AdminFeedbackView />;
  if (pathname.startsWith("/admin/pkb/")) {
    const rawId = pathname.slice("/admin/pkb/".length).split("/")[0] ?? "";
    if (rawId) {
      let decoded = rawId;
      try {
        decoded = decodeURIComponent(rawId);
      } catch {
        // Keep raw segment if malformed percent-encoding
      }
      return <AdminPkbDetail id={decoded} />;
    }
  }
  return <>{children}</>;
}
