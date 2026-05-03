/**
 * Seed Nexus/Dataclaw subscription plans into Stripe.
 *
 * Creates 3 products (PRO, ELITE, ENTERPRISE) — FREE tier is not paid.
 * Each product gets 6 prices: USD/EUR/TRY × monthly/yearly.
 *
 * Idempotent: skips products/prices that already exist (matches by metadata.tier).
 *
 * Run: pnpm --filter @workspace/scripts exec tsx src/seed-stripe-products.ts
 */
import { getUncachableStripeClient } from "./stripeClient";

interface PlanDef {
  tier: "PRO" | "ELITE" | "ENTERPRISE";
  name: string;
  description: string;
  prices: {
    USD: { monthly: number; yearly: number };
    EUR: { monthly: number; yearly: number };
    TRY: { monthly: number; yearly: number };
  };
}

const PLANS: PlanDef[] = [
  {
    tier: "PRO",
    name: "Nexus Pro",
    description:
      "Profesyonel trader paketi — 5 borsa anahtarı, gelişmiş AI agent erişimi, sınırsız sinyal.",
    prices: {
      USD: { monthly: 4900, yearly: 49000 },
      EUR: { monthly: 4500, yearly: 45000 },
      TRY: { monthly: 169900, yearly: 1699000 },
    },
  },
  {
    tier: "ELITE",
    name: "Nexus Elite",
    description:
      "Kurumsal trader paketi — sınırsız borsa, council voting, OCO + reconciliation, öncelikli destek.",
    prices: {
      USD: { monthly: 14900, yearly: 149000 },
      EUR: { monthly: 13900, yearly: 139000 },
      TRY: { monthly: 519900, yearly: 5199000 },
    },
  },
  {
    tier: "ENTERPRISE",
    name: "Nexus Enterprise",
    description:
      "Beyaz etiket / kurumsal lisans — özel SLA, dedicated support, custom integrations, self-host opsiyonu.",
    prices: {
      USD: { monthly: 99900, yearly: 999000 },
      EUR: { monthly: 92900, yearly: 929000 },
      TRY: { monthly: 3499900, yearly: 34999000 },
    },
  },
];

async function main() {
  const stripe = await getUncachableStripeClient();
  console.log("→ Stripe client connected");

  for (const plan of PLANS) {
    // Find or create product (match by metadata.tier)
    const search = await stripe.products.search({
      query: `metadata['tier']:'${plan.tier}'`,
    });
    let product = search.data[0];
    if (!product) {
      product = await stripe.products.create({
        name: plan.name,
        description: plan.description,
        metadata: { tier: plan.tier, app: "nexus" },
      });
      console.log(`  ✅ Created product ${plan.name} (${product.id})`);
    } else {
      console.log(`  ↻ Product exists ${plan.name} (${product.id})`);
    }

    // Find existing prices for this product
    const existingPrices = await stripe.prices.list({
      product: product.id,
      active: true,
      limit: 100,
    });
    const haveSet = new Set(
      existingPrices.data.map(
        (p) =>
          `${p.currency.toLowerCase()}_${p.recurring?.interval ?? "once"}`,
      ),
    );

    for (const currency of ["USD", "EUR", "TRY"] as const) {
      for (const interval of ["monthly", "yearly"] as const) {
        const stripeInterval = interval === "monthly" ? "month" : "year";
        const key = `${currency.toLowerCase()}_${stripeInterval}`;
        if (haveSet.has(key)) {
          console.log(`     · ${key} exists, skip`);
          continue;
        }
        const amount = plan.prices[currency][interval];
        const created = await stripe.prices.create({
          product: product.id,
          unit_amount: amount,
          currency: currency.toLowerCase(),
          recurring: { interval: stripeInterval },
          metadata: {
            tier: plan.tier,
            interval,
            currency,
          },
        });
        console.log(
          `     ✅ Price ${currency} ${interval} = ${(amount / 100).toFixed(2)} ${currency} (${created.id})`,
        );
      }
    }
  }

  console.log("\n🎉 Done. Webhooks will sync these to your DB.");
}

main().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
