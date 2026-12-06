import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

import { BILLING_PLANS, CREDIT_PACKS, calculateCustomTokenPricing, totalPackCredits, formatUsdFromCents } from "../src/features/billing/catalog.ts";
import { FREE_EXPORT_TEMPLATES, checkExportEntitlement } from "../src/features/billing/entitlements.ts";
import { translateUi } from "../src/features/studio/i18n.ts";
import { consumeFromBuckets, generatePayosOrderCode } from "../src/features/billing/model.ts";
import {
  computePayosHmac,
  createPayosCheckout,
  signPayosCreateRequest,
  verifyPayosWebhookSignature,
} from "../src/features/billing/providers/payos.ts";
import {
  computePolarWebhookSignature,
  createPolarCheckout,
  verifyPolarWebhookSignature,
} from "../src/features/billing/providers/polar.ts";
import {
  fulfillOrderIdempotent,
  getUserBillingSnapshot,
  saveNewOrder,
} from "../src/features/billing/store.ts";

test("billing catalog defines valid VND and USD prices for plans and credit packs", () => {
  assert.equal(BILLING_PLANS.length, 3);
  assert.equal(CREDIT_PACKS.length, 3);
  for (const pack of CREDIT_PACKS) {
    assert.ok(pack.priceVnd > 0);
    assert.ok(pack.priceUsdCents > 0);
    assert.ok(totalPackCredits(pack) >= pack.credits);
  }
  assert.equal(formatUsdFromCents(1200), "$12");
  assert.equal(formatUsdFromCents(1250), "$12.50");
  assert.deepEqual(calculateCustomTokenPricing(3000), { tokens: 3000, priceVnd: 150000, priceUsdCents: 600 });
  assert.deepEqual(calculateCustomTokenPricing(1250), { tokens: 1250, priceVnd: 62500, priceUsdCents: 250 });
  assert.equal(calculateCustomTokenPricing(50), null);
  assert.equal(calculateCustomTokenPricing(200000), null);

  for (const lang of ["zh", "hi", "es"]) {
    assert.notEqual(translateUi(lang, "Trải nghiệm Pro", "Try Pro"), "Try Pro");
    assert.notEqual(translateUi(lang, "Mua thêm Token", "Buy Tokens"), "Buy Tokens");
    assert.notEqual(translateUi(lang, "Thanh toán", "Checkout"), "Checkout");
    assert.notEqual(translateUi(lang, "Giả lập thanh toán thành công", "Simulate Paid"), "Simulate Paid");
  }
});

test("consumeFromBuckets spends monthly plan credits first and preserves top-up credits", () => {
  const res1 = consumeFromBuckets(1000, 2000, 600);
  assert.deepEqual(res1, { planCredits: 400, topupCredits: 2000, bucket: "plan" });

  const res2 = consumeFromBuckets(400, 2000, 1000);
  assert.deepEqual(res2, { planCredits: 0, topupCredits: 1400, bucket: "mixed" });

  const res3 = consumeFromBuckets(0, 1400, 400);
  assert.deepEqual(res3, { planCredits: 0, topupCredits: 1000, bucket: "topup" });

  assert.equal(consumeFromBuckets(100, 100, 250), null);
});

test("PayOS HMAC-SHA256 signing and webhook verification accept valid payloads and reject tampering", () => {
  const checksumKey = "test_payos_checksum_secret_key_123456";
  const reqSig = signPayosCreateRequest(
    {
      orderCode: 123456789,
      amount: 249000,
      description: "CC 123456 pack-growth",
      returnUrl: "http://localhost:3000/creator/billing?result=success",
      cancelUrl: "http://localhost:3000/creator/billing?result=cancel",
    },
    checksumKey,
  );
  assert.match(reqSig, /^[0-9a-f]{64}$/);

  const data = {
    orderCode: 123456789,
    amount: 249000,
    description: "CC 123456 pack-growth",
    code: "00",
    paymentLinkId: "pl_abc123",
  };
  const signature = computePayosHmac(data, checksumKey);
  const ok = verifyPayosWebhookSignature({ data, signature }, checksumKey);
  assert.equal(ok.valid, true);
  assert.equal(ok.data?.orderCode, 123456789);

  // Tampered amount must fail verification
  const tampered = verifyPayosWebhookSignature({ data: { ...data, amount: 999999 }, signature }, checksumKey);
  assert.equal(tampered.valid, false);
});

test("Polar Standard Webhooks verification handles whsec_ secrets and rejects replay or tampering", () => {
  const rawSecret = crypto.randomBytes(24).toString("base64");
  const whsec = `whsec_${rawSecret}`;
  const webhookId = "msg_polar_001";
  const nowSec = 1765000000;
  const rawBody = JSON.stringify({ type: "order.paid", data: { id: "chk_123", metadata: { order_id: "ord_1" } } });
  const sig = computePolarWebhookSignature(webhookId, String(nowSec), rawBody, whsec);

  const ok = verifyPolarWebhookSignature(
    rawBody,
    { webhookId, webhookTimestamp: String(nowSec), webhookSignature: `v1,otherbad ${sig}` },
    whsec,
    { nowSeconds: nowSec + 10 },
  );
  assert.equal(ok.valid, true);

  // Tampered body must fail
  const badBody = verifyPolarWebhookSignature(
    rawBody.replace("ord_1", "ord_2"),
    { webhookId, webhookTimestamp: String(nowSec), webhookSignature: sig },
    whsec,
    { nowSeconds: nowSec + 10 },
  );
  assert.equal(badBody.valid, false);

  // Stale timestamp (> 5 min) must fail replay guard
  const stale = verifyPolarWebhookSignature(
    rawBody,
    { webhookId, webhookTimestamp: String(nowSec - 600), webhookSignature: sig },
    whsec,
    { nowSeconds: nowSec },
  );
  assert.equal(stale.valid, false);
});

test("PayOS and Polar adapters fall back cleanly to Sandbox Simulator mode when keys are unset", async () => {
  const payosRes = await createPayosCheckout(
    {
      orderCode: generatePayosOrderCode(),
      amount: 99000,
      description: "Test gói Starter",
      returnUrl: "http://localhost:3000/creator/billing",
      cancelUrl: "http://localhost:3000/creator/billing",
      itemName: "Starter Pack",
    },
    { clientId: "", apiKey: "", checksumKey: "", baseUrl: "https://api-merchant.payos.vn", configured: false },
  );
  assert.equal(payosRes.mode, "sandbox_sim");
  assert.ok(payosRes.qrCode.length > 20);
  assert.ok(payosRes.bankInfo.accountNumber.length > 0);

  const polarRes = await createPolarCheckout(
    {
      orderId: "ord-test-1",
      orderCode: generatePayosOrderCode(),
      userId: "user-1",
      kind: "credit_pack",
      itemId: "pack-growth",
      itemName: "Growth Pack",
      amountUsdCents: 1000,
      successUrl: "http://localhost:3000/creator/billing",
    },
    {
      accessToken: "",
      webhookSecret: "",
      env: "sandbox",
      baseUrl: "https://sandbox-api.polar.sh/v1",
      productMap: {},
      configured: false,
    },
  );
  assert.equal(polarRes.mode, "sandbox_sim");
  assert.ok(polarRes.providerRef.startsWith("polar_sbx_"));
});

test("fulfillOrderIdempotent grants top-up credits and plan upgrades once even when called repeatedly", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "codecast-billing-test-"));
  const storePath = path.join(tmpDir, "billing.json");
  try {
    const now = new Date().toISOString();
    const packOrder = {
      id: "order-pack-1",
      orderCode: 900100001,
      userId: "user-sandbox-1",
      userName: "Tester",
      userEmail: "tester@example.com",
      provider: "payos",
      mode: "sandbox_sim",
      providerRef: "payos_sbx_1",
      kind: "credit_pack",
      itemId: "pack-growth",
      itemName: "Growth Pack",
      amount: 249000,
      currency: "VND",
      creditsToGrant: 6000,
      status: "pending",
      checkoutUrl: "",
      qrCode: "qr",
      createdAt: now,
      updatedAt: now,
      paidAt: null,
    };
    await saveNewOrder(packOrder, { storePath });

    // First fulfillment grants 6000 topup credits on top of default 2500 plan credits
    const first = await fulfillOrderIdempotent(packOrder.id, { storePath });
    assert.ok(first);
    assert.equal(first.alreadyPaid, false);
    assert.equal(first.order.status, "paid");
    assert.equal(first.account.planCredits, 2500);
    assert.equal(first.account.topupCredits, 6000);
    assert.equal(first.account.totalCredits, 8500);

    // Duplicate webhook call must be idempotent (no double-grant!)
    const second = await fulfillOrderIdempotent(packOrder.id, { storePath });
    assert.ok(second);
    assert.equal(second.alreadyPaid, true);
    assert.equal(second.account.topupCredits, 6000);
    assert.equal(second.account.totalCredits, 8500);

    // Plan upgrade via Polar keeps topupCredits intact and upgrades planId + planCredits
    const planOrder = {
      ...packOrder,
      id: "order-plan-1",
      orderCode: 900100002,
      provider: "polar",
      providerRef: "polar_sbx_2",
      kind: "plan_upgrade",
      itemId: "creator",
      itemName: "Gói Creator",
      amount: 1200,
      currency: "USD",
      creditsToGrant: 5000,
      status: "pending",
    };
    await saveNewOrder(planOrder, { storePath });
    const upgraded = await fulfillOrderIdempotent(planOrder.id, { storePath });
    assert.ok(upgraded);
    assert.equal(upgraded.alreadyPaid, false);
    assert.equal(upgraded.account.planId, "creator");
    assert.equal(upgraded.account.planCredits, 7500);
    assert.equal(upgraded.account.topupCredits, 6000);
    assert.equal(upgraded.account.totalCredits, 13500);
    assert.ok(upgraded.account.planExpiresAt);

    const snap = await getUserBillingSnapshot("user-sandbox-1", { storePath });
    assert.equal(snap.orders.length, 2);
    assert.equal(snap.ledger.length, 2);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("export entitlements enforce Free (6 templates, 720p, Edge TTS, 1/batch) and unlock Creator/Pro/Admin", () => {
  assert.equal(FREE_EXPORT_TEMPLATES.size, 6);

  // Free user with starter template, 720p, Edge voice, count=1 -> allowed
  const freeOk = checkExportEntitlement("free", {
    template: "dem-nguoc",
    resolution: "720p",
    count: 1,
    voice: "vi-VN-HoaiMyNeural",
    sfxSource: "default",
  });
  assert.equal(freeOk.allowed, true);

  // Free user trying paid template + 1080p + ElevenLabs voice -> blocked, requires creator
  const freeBlocked = checkExportEntitlement("free", {
    template: "brand-ribbon",
    resolution: "1080p",
    count: 1,
    voice: "el:TX3LPaxmHKxFdv7VOQHJ",
    sfxSource: "elevenlabs-fresh",
  });
  assert.equal(freeBlocked.allowed, false);
  assert.equal(freeBlocked.requiredPlan, "creator");
  assert.deepEqual(
    freeBlocked.violations.map(v => v.code),
    ["TEMPLATE_LOCKED", "RESOLUTION_LOCKED", "VOICE_LOCKED", "SFX_LOCKED"],
  );

  // Creator unlocks all 18 templates, 1080p, ElevenLabs, up to 3 videos/batch
  const creatorOk = checkExportEntitlement("creator", {
    template: "music-mv",
    resolution: "1080p",
    count: 3,
    voice: "el:TX3LPaxmHKxFdv7VOQHJ",
    sfxSource: "elevenlabs-fresh",
  });
  assert.equal(creatorOk.allowed, true);

  // Creator requesting 4 videos/batch requires Pro
  const creatorOverBatch = checkExportEntitlement("creator", {
    template: "music-mv",
    resolution: "1080p",
    count: 4,
  });
  assert.equal(creatorOverBatch.allowed, false);
  assert.equal(creatorOverBatch.requiredPlan, "pro");

  // Pro and Admin allow full 10-video batch
  assert.equal(
    checkExportEntitlement("pro", { template: "brand-ribbon", resolution: "1080p", count: 10 }).allowed,
    true,
  );
  assert.equal(
    checkExportEntitlement("free", { template: "brand-ribbon", resolution: "1080p", count: 10, isAdmin: true }).allowed,
    true,
  );
});
