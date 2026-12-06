import { Suspense } from "react";
import { BillingWorkspace } from "@/features/billing/billing-page";

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>…</div>}>
      <BillingWorkspace />
    </Suspense>
  );
}
