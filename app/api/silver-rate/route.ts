import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOLA_G = 11.6638; // 1 تولہ = 11.6638 گرام
const OZ_G = 31.1035; // 1 ٹرائے اونس = 31.1035 گرام

// انٹرنیٹ سے چاندی کا عالمی نرخ (ڈالر) + ڈالر کا روپیہ ریٹ → روپے فی تولہ
export async function GET() {
  try {
    const [m, fx] = await Promise.all([
      fetch("https://api.gold-api.com/price/XAG", { cache: "no-store" }),
      fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" }),
    ]);
    if (!m.ok || !fx.ok) return NextResponse.json({ ok: false, error: "fetch_failed" }, { status: 502 });
    const mj = await m.json();
    const fj = await fx.json();
    const usdOz = Number(mj?.price);
    const pkr = Number(fj?.rates?.PKR);
    if (!(usdOz > 0) || !(pkr > 0)) return NextResponse.json({ ok: false, error: "bad_data" }, { status: 502 });
    const perTola = (usdOz / OZ_G) * TOLA_G * pkr;
    return NextResponse.json({ ok: true, perTola: Math.round(perTola), usdOz, pkr });
  } catch {
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 500 });
  }
}