"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { computeZakat, todayStr, HAWL_DAYS } from "@/lib/zakat";

interface Info {
  due: boolean;
  remaining: number;
  excess: number;
  daysLeft: number | null;
  zakat: number;
  net: number;
  nisab: number;
  hawlStart: string | null;
  paid: number;
  error: boolean;
}

const fmt = (n: number) => "Rs " + Math.round(n).toLocaleString("en-US");

// ڈیش بورڈ پر زکوٰۃ کا کارڈ (دن میں ایک بار حساب، باقی وقت محفوظ نتیجہ)
export default function ZakatCard() {
  const [info, setInfo] = useState<Info | null>(null);
  const [hide, setHide] = useState(false);

  useEffect(() => {
    try {
      setHide(localStorage.getItem("maktaba-hide-zakat") === "1");
    } catch {}
    let cancelled = false;
    const run = async () => {
      const today = todayStr();
      try {
        const raw = localStorage.getItem("maktaba-zakat-card");
        if (raw) {
          const c = JSON.parse(raw) as { d: string; i: Info };
          if (c.d === today) {
            if (!cancelled) setInfo(c.i);
            return;
          }
        }
      } catch {}
      const r = await computeZakat();
      const i: Info = {
        due: r.due,
        remaining: r.remaining,
        excess: r.excess,
        daysLeft: r.daysLeft,
        zakat: r.zakat,
        net: r.net,
        nisab: r.nisab,
        hawlStart: r.hawlStart,
        paid: r.paid,
        error: !!r.error,
      };
      try {
        localStorage.setItem("maktaba-zakat-card", JSON.stringify({ d: today, i }));
      } catch {}
      if (!cancelled) setInfo(i);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = () => {
    const v = !hide;
    setHide(v);
    try {
      localStorage.setItem("maktaba-hide-zakat", v ? "1" : "0");
    } catch {}
  };

  if (!info) return null;
  const m = (n: number) => (hide ? "Rs ••••" : fmt(n));

  if (info.error || info.nisab === 0) {
    return (
      <Link href="/zakat" className="block rounded-3xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
        🌙 زکوٰۃ: {info.error ? "پہلے سیٹ اپ مکمل کریں (SQL چلائیں)" : "چاندی کا نرخ درج کریں تاکہ نصاب کا حساب شروع ہو"} ←
      </Link>
    );
  }

  const soon = info.daysLeft !== null && info.daysLeft > 0 && info.daysLeft <= 30;
  const tone = info.due
    ? "from-rose-600 to-red-500"
    : soon
    ? "from-amber-500 to-orange-500"
    : info.hawlStart
    ? "from-emerald-700 via-emerald-600 to-teal-500"
    : "from-slate-600 to-slate-500";
  const progress = info.hawlStart && info.daysLeft !== null ? Math.min(100, Math.max(0, Math.round(((HAWL_DAYS - info.daysLeft) / HAWL_DAYS) * 100))) : 0;

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${tone} text-white p-4 md:p-5 shadow-md`}>
      <div className="absolute -top-12 -left-8 w-40 h-40 rounded-full bg-white/10 blur-2xl" />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold">
              🌙 زکوٰۃ —{" "}
              {info.due
                ? "سال مکمل ہو گیا"
                : info.hawlStart
                ? `سال جاری (${info.daysLeft} دن باقی)`
                : "نصاب پورا نہیں"}
            </p>
            {info.due ? (
              <p className="mt-1 text-2xl md:text-3xl font-extrabold" dir="ltr">
                {info.remaining > 0 ? `${m(info.remaining)} باقی` : "✅ پوری ادا"}
              </p>
            ) : (
              <p className="mt-1 text-xs opacity-90">
                آج کے حساب سے زکوٰۃ {m(info.zakat)} · ادا شدہ {m(info.paid)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={toggle} className="rounded-xl bg-white/20 hover:bg-white/30 px-2.5 py-1.5 text-[11px] font-semibold" aria-label="رقم چھپائیں">
              {hide ? "👁" : "🙈"}
            </button>
            <Link href="/zakat" className="rounded-xl bg-white text-emerald-800 px-3 py-1.5 text-[11px] font-bold">
              تفصیل ←
            </Link>
          </div>
        </div>
        {info.hawlStart && !info.due && (
          <div className="mt-3 h-2 rounded-full bg-white/25 overflow-hidden">
            <div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}