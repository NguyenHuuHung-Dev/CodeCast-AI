import { Suspense } from "react";
import { BillingCheckoutPage } from "@/features/billing/checkout-page";

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>…</div>}>
      <BillingCheckoutPage />
    </Suspense>
  );
}
