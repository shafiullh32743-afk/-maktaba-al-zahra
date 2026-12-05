"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { computeZakat, todayStr } from "@/lib/zakat";

interface Info {
  due: boolean;
  remaining: number;
  excess: number;
  daysLeft: number | null;
}

// ڈیش بورڈ پر زکوٰۃ کی یاد دہانی (دن میں ایک بار حساب، باقی وقت محفوظ نتیجہ)
export default function ZakatBanner() {
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const today = todayStr();
      try {
        const raw = localStorage.getItem("maktaba-zakat-check2");
        if (raw) {
          const c = JSON.parse(raw) as { d: string; i: Info };
          if (c.d === today) {
            if (!cancelled) setInfo(c.i);
            return;
          }
        }
      } catch {}
      const r = await computeZakat();
      const i: Info = { due: r.due, remaining: r.remaining, excess: r.excess, daysLeft: r.daysLeft };
      try {
        localStorage.setItem("maktaba-zakat-check2", JSON.stringify({ d: today, i }));
      } catch {}
      if (!cancelled) setInfo(i);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!info) return null;
  const soon = info.daysLeft !== null && info.daysLeft > 0 && info.daysLeft <= 30;
  if (!info.due && !soon) return null;

  return (
    <Link
      href="/zakat"
      className={`block rounded-2xl px-4 py-3 mb-4 text-sm font-semibold ${info.due ? "bg-rose-600 text-white" : "bg-amber-100 text-amber-900 border border-amber-300"}`}
    >
      {info.due
        ? info.remaining > 0
          ? `🔔 زکوٰۃ کا سال مکمل ہو گیا — Rs ${info.remaining.toLocaleString("en-US")} مزید ادا کرنی ہے (تفصیل دیکھیں)`
          : "🔔 زکوٰۃ کا سال مکمل ہو گیا — پوری زکوٰۃ ادا ہو چکی، سال بند کریں"
        : `🌙 زکوٰۃ کا سال پورا ہونے میں ${info.daysLeft} دن باقی ہیں`}
    </Link>
  );
}