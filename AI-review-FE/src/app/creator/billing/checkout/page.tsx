import { redirect } from "next/navigation";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(sp)) {
    if (typeof val === "string") qs.set(key, val);
    else if (Array.isArray(val) && val[0]) qs.set(key, val[0]);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/billing/checkout${suffix}`);
}
