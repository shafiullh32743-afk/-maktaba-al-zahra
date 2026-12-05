"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import AdminShell from "../AdminShell";
import { computeZakat, refreshSilver, todayStr, HAWL_DAYS, NISAB_TOLA, ZakatSummary } from "@/lib/zakat";

interface Hist {
  id: number;
  paid_date: string;
  wealth: number;
  amount: number;
  paid: number;
  excess: number;
}
interface Pay {
  id: number;
  paid_date: string;
  amount: number;
  note: string | null;
  counts: boolean;
}

const fmt = (n: number) => "Rs " + Math.round(n).toLocaleString("en-US");
const clearBannerCache = () => {
  try {
    localStorage.removeItem("maktaba-zakat-check2");
  } catch {}
};

export default function ZakatPage() {
  const [sum, setSum] = useState<ZakatSummary | null>(null);
  const [hist, setHist] = useState<Hist[]>([]);
  const [pays, setPays] = useState<Pay[]>([]);
  const [busy, setBusy] = useState(true);
  const [msg, setMsg] = useState("");
  const [silver, setSilver] = useState("");
  const [auto, setAuto] = useState(true);
  const [adj, setAdj] = useState("");
  const [cash, setCash] = useState("");
  const [other, setOther] = useState("");
  const [basis, setBasis] = useState<"sale" | "cost">("cost");
  const [pAmt, setPAmt] = useState("");
  const [pNote, setPNote] = useState("");
  const [pCounts, setPCounts] = useState(true);
  const [hide, setHide] = useState(false);
  const rs = (n: number) => (hide ? "Rs ••••" : fmt(n));

  useEffect(() => {
    try {
      setHide(localStorage.getItem("maktaba-hide-zakat") === "1");
    } catch {}
  }, []);
  const toggleHide = () => {
    const v = !hide;
    setHide(v);
    try {
      localStorage.setItem("maktaba-hide-zakat", v ? "1" : "0");
    } catch {}
  };

  const load = async (fillForm: boolean) => {
    setBusy(true);
    const r = await computeZakat();
    setSum(r);
    if (r.silverNote) setMsg(r.silverNote);
    if (fillForm) {
      setSilver(r.settings.silver_price ? String(r.settings.silver_price) : "");
      setAuto(r.settings.silver_auto);
      setAdj(r.settings.silver_adj ? String(r.settings.silver_adj) : "");
      setCash(r.settings.cash ? String(r.settings.cash) : "");
      setOther(r.settings.other_liab ? String(r.settings.other_liab) : "");
      setBasis(r.settings.stock_basis);
    }
    const { data } = await supabase.from("zakat_history").select("*").order("paid_date", { ascending: false });
    setHist((data as Hist[]) || []);
    const { data: p } = await supabase.from("zakat_payments").select("*").eq("settled", false).order("paid_date", { ascending: false });
    setPays((p as Pay[]) || []);
    clearBannerCache();
    setBusy(false);
  };

  useEffect(() => {
    load(true);
  }, []);

  const saveSettings = async () => {
    const { error } = await supabase
      .from("zakat_settings")
      .update({
        silver_price: parseFloat(silver) || 0,
        silver_auto: auto,
        silver_adj: parseFloat(adj) || 0,
        // خودکار ہو تو اگلی بار نیٹ سے نیا نرخ لیا جائے
        silver_updated: auto ? null : sum?.settings.silver_updated || null,
        cash: parseFloat(cash) || 0,
        other_liab: parseFloat(other) || 0,
        stock_basis: basis,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    setMsg(error ? "محفوظ نہیں ہوا: " + error.message : "✅ محفوظ ہو گیا");
    await load(false);
  };

  const fetchSilverNow = async () => {
    if (!sum) return;
    setBusy(true);
    const r = await refreshSilver({ ...sum.settings, silver_adj: parseFloat(adj) || 0 });
    if (r.note) setMsg(r.note);
    else {
      setSilver(String(r.s.silver_price));
      setMsg("✅ نیٹ سے آج کا نرخ آ گیا: " + fmt(r.s.silver_price) + " فی تولہ");
    }
    await load(false);
  };

  const addPayment = async () => {
    const amount = parseFloat(pAmt);
    if (!amount || amount <= 0) {
      setMsg("رقم لکھیں");
      return;
    }
    const { error } = await supabase
      .from("zakat_payments")
      .insert({ paid_date: todayStr(), amount, note: pNote.trim() || null, counts: pCounts });
    if (error) {
      setMsg("درج نہیں ہوا: " + error.message);
      return;
    }
    setPAmt("");
    setPNote("");
    setMsg("✅ درج ہو گیا");
    await load(false);
  };

  const delPayment = async (id: number) => {
    if (!confirm("یہ اندراج حذف کریں؟")) return;
    await supabase.from("zakat_payments").delete().eq("id", id);
    await load(false);
  };

  // سال مکمل: بقایا ادا کر کے سال بند کریں، زائد رقم اگلے سال میں جائے گی
  const closeYear = async () => {
    if (!sum) return;
    let paid = sum.paid;
    if (sum.remaining > 0) {
      const v = prompt(`ابھی مزید کتنی ادا کی؟ (بقایا ${Math.round(sum.remaining)})`, String(Math.round(sum.remaining)));
      if (v === null) return;
      const amt = parseFloat(v);
      if (amt && amt > 0) {
        const { error } = await supabase.from("zakat_payments").insert({ paid_date: todayStr(), amount: amt, note: "سال کے اختتام پر ادائیگی", counts: true });
        if (error) {
          setMsg("درج نہیں ہوا: " + error.message);
          return;
        }
        paid += amt;
      }
    }
    const excess = Math.max(0, paid - sum.zakat);
    const { error: hErr } = await supabase
      .from("zakat_history")
      .insert({ paid_date: todayStr(), wealth: Math.round(sum.net), amount: sum.zakat, paid: Math.round(paid), excess: Math.round(excess) });
    if (hErr) {
      setMsg("درج نہیں ہوا: " + hErr.message);
      return;
    }
    await supabase.from("zakat_payments").update({ settled: true }).eq("settled", false);
    const stillOk = sum.reached;
    await supabase
      .from("zakat_settings")
      .update({ hawl_start: stillOk ? todayStr() : null, credit: Math.round(excess), updated_at: new Date().toISOString() })
      .eq("id", 1);
    setMsg(excess > 0 ? `✅ سال بند، نیا سال شروع۔ ${fmt(excess)} زائد رقم اگلے سال میں شامل ہو گئی` : "✅ سال بند، نیا سال شروع");
    await load(false);
  };

  const card = "rounded-3xl border border-slate-100 bg-white p-5 shadow-[0_2px_16px_rgba(15,23,42,0.05)]";
  const inp = "w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";
  const progress = sum && sum.hawlStart && sum.daysLeft !== null ? Math.min(100, Math.max(0, Math.round(((HAWL_DAYS - sum.daysLeft) / HAWL_DAYS) * 100))) : 0;

  const heroTone = !sum || sum.nisab === 0
    ? "from-amber-500 to-orange-500"
    : sum.due
    ? "from-rose-600 to-red-500"
    : sum.hawlStart
    ? "from-emerald-700 via-emerald-600 to-teal-500"
    : "from-slate-600 to-slate-500";

  return (
    <AdminShell active="/zakat">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">🌙 زکوٰۃ</h2>
            <p className="text-xs text-slate-500 mt-0.5">نصاب، سال کی مدت، ادائیگی اور یاد دہانی ایک جگہ</p>
          </div>
          <button
            onClick={toggleHide}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 shadow-xs"
          >
            {hide ? "👁 رقم دکھائیں" : "🙈 رقم چھپائیں"}
          </button>
        </div>

        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-3">{msg}</div>}
        {sum?.error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 leading-relaxed">
            ٹیبل نہیں ملی۔ پہلے <b>zakat-setup.sql</b> اور پھر <b>zakat-setup2.sql</b> کو Supabase کے SQL Editor میں چلائیں۔ ({sum.error})
          </div>
        )}

        {busy || !sum ? (
          <p className="text-slate-500 text-sm">حساب ہو رہا ہے...</p>
        ) : (
          <>
            {/* حالت کا بڑا کارڈ */}
            <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${heroTone} text-white p-5 md:p-6 shadow-lg`}>
              <div className="absolute -top-16 -left-10 w-52 h-52 rounded-full bg-white/10 blur-2xl" />
              <div className="relative">
                {sum.nisab === 0 ? (
                  <>
                    <p className="text-sm font-bold">⚠️ چاندی کا نرخ درکار ہے</p>
                    <p className="text-xs opacity-90 mt-1">نیچے ترتیبات میں "🌐 نیٹ سے آج کا نرخ لیں" دبائیں یا ہاتھ سے لکھ کر محفوظ کریں۔</p>
                  </>
                ) : sum.due ? (
                  <>
                    <p className="text-sm font-bold">🔔 سال مکمل ہو گیا</p>
                    <p className="mt-2 text-3xl md:text-4xl font-extrabold" dir="ltr">{sum.remaining > 0 ? rs(sum.remaining) : "✅ پوری ادا"}</p>
                    <p className="text-xs opacity-90 mt-1">
                      {sum.remaining > 0 ? "مزید ادا کرنی ہے" : sum.excess > 0 ? `${rs(sum.excess)} زائد اگلے سال میں شامل ہوگی` : "زکوٰۃ مکمل ادا ہو چکی"} · واجب {rs(sum.zakat)} · ادا شدہ {rs(sum.paid)}
                    </p>
                    <button onClick={closeYear} className="mt-4 rounded-xl bg-white text-rose-700 font-bold px-4 py-2 text-sm shadow">
                      {sum.remaining > 0 ? "✅ بقایا ادا کر کے سال بند کریں" : "✅ سال بند کریں، نیا سال شروع"}
                    </button>
                  </>
                ) : sum.hawlStart ? (
                  <>
                    <p className="text-sm font-bold">✅ نصاب پورا ہے — زکوٰۃ کا سال جاری ہے</p>
                    <p className="mt-2 text-4xl font-extrabold">{sum.daysLeft} <span className="text-base font-semibold opacity-90">دن باقی</span></p>
                    <div className="mt-3 h-2.5 rounded-full bg-white/25 overflow-hidden">
                      <div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] opacity-90">
                      <span>شروع {sum.hawlStart}</span>
                      <span>{progress}%</span>
                      <span>پورا {sum.dueDate}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold">خالص مال نصاب سے کم ہے</p>
                    <p className="text-xs opacity-90 mt-1">زکوٰۃ واجب نہیں۔ نصاب پورا ہوتے ہی سال کی مدت خود شروع ہو جائے گی۔</p>
                  </>
                )}
              </div>
            </div>

            {/* چار خانے */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ["💰", "خالص مال", rs(sum.net), "bg-emerald-50 text-emerald-700"],
                ["⚖️", "نصاب", sum.nisab ? rs(sum.nisab) : "—", "bg-amber-50 text-amber-700"],
                ["🕌", "واجب زکوٰۃ", rs(sum.zakat), "bg-sky-50 text-sky-700"],
                ["🤲", sum.excess > 0 ? "زائد ادا" : "ابھی باقی", rs(sum.excess > 0 ? sum.excess : sum.remaining), "bg-violet-50 text-violet-700"],
              ].map(([ic, l, v, tone]) => (
                <div key={l} className={`rounded-2xl p-3.5 ${tone}`}>
                  <p className="text-lg">{ic}</p>
                  <p className="text-[11px] opacity-70 mt-1">{l}</p>
                  <p className="text-sm font-extrabold truncate" dir="ltr" style={{ textAlign: "right" }}>{v}</p>
                </div>
              ))}
            </div>

            {/* حساب */}
            <div className={card}>
              <h2 className="font-bold text-slate-800 mb-2">📊 حساب کی تفصیل</h2>
              <div className="text-sm divide-y divide-slate-100">
                <Row l={`دکان کا مال (سٹاک، ${sum.settings.stock_basis === "cost" ? "خرید قیمت" : "فروخت قیمت"})`} v={rs(sum.stockValue)} />
                <Row l="نقد رقم / بینک" v={rs(sum.settings.cash)} />
                <Row l="جو مجھے لینا ہے (بل + قرض)" v={"+ " + rs(sum.receivable)} />
                <Row l="جو مجھے دینا ہے (قرض)" v={"− " + rs(sum.payable)} />
                <Row l="دیگر واجبات (سپلائر وغیرہ)" v={"− " + rs(sum.settings.other_liab)} />
                <Row l="خالص مال" v={rs(sum.net)} bold />
                <Row l={`نصاب (${NISAB_TOLA} تولہ چاندی × ${rs(sum.settings.silver_price)})`} v={sum.nisab ? rs(sum.nisab) : "—"} />
                <Row l="واجب زکوٰۃ (2.5%)" v={rs(sum.zakat)} bold />
                <Row l="اس سال اب تک ادا شدہ" v={"− " + rs(sum.paidSum)} />
                {sum.settings.credit > 0 && <Row l="پچھلے سال کی زائد رقم" v={"− " + rs(sum.settings.credit)} />}
                <Row l={sum.excess > 0 ? "زائد ادا (اگلے سال میں جائے گی)" : "ابھی باقی"} v={rs(sum.excess > 0 ? sum.excess : sum.remaining)} bold />
              </div>
            </div>

            {/* صدقہ / پیشگی زکوٰۃ */}
            <div className={card}>
              <h2 className="font-bold text-slate-800 mb-1">🤲 صدقہ / پیشگی زکوٰۃ درج کریں</h2>
              <p className="text-[11px] text-slate-500 mb-3">جو رقم دے دی وہ یہاں لکھیں، سال کے اختتام پر خود منہا ہو کر باقی رقم بتائی جائے گی۔</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input className={inp} type="number" placeholder="رقم" value={pAmt} onChange={(e) => setPAmt(e.target.value)} />
                <input className={inp} placeholder="نوٹ (کس کو / کس مد میں)" value={pNote} onChange={(e) => setPNote(e.target.value)} />
                <button onClick={addPayment} className="rounded-xl bg-emerald-600 text-white font-semibold px-3 py-2.5 hover:bg-emerald-700">➕ درج کریں</button>
              </div>
              <label className="mt-2.5 flex items-start gap-2 text-[11px] text-slate-600 leading-relaxed">
                <input type="checkbox" className="mt-0.5" checked={pCounts} onChange={(e) => setPCounts(e.target.checked)} />
                زکوٰۃ کی نیت سے دی (جو نیت کے بغیر عام صدقہ ہو اس کا نشان ہٹا دیں، وہ زکوٰۃ میں شمار نہیں ہوگی)
              </label>
              {pays.length > 0 && (
                <div className="mt-3 text-sm divide-y divide-slate-100">
                  {pays.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="text-slate-600 text-xs">
                        {p.paid_date} {p.note ? `· ${p.note}` : ""} {!p.counts && <span className="text-[10px] bg-slate-200 rounded px-1">عام صدقہ</span>}
                      </span>
                      <span className="flex items-center gap-3 shrink-0">
                        <b>{rs(p.amount)}</b>
                        <button onClick={() => delPayment(p.id)} className="text-rose-500 text-xs">حذف</button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ترتیبات */}
            <details className={card}>
              <summary className="font-bold text-slate-800 cursor-pointer">⚙️ ترتیبات (چاندی کا نرخ، نقد رقم، واجبات)</summary>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label>چاندی کا نرخ فی تولہ (Rs)
                  <input className={inp} type="number" value={silver} onChange={(e) => setSilver(e.target.value)} />
                </label>
                <label>مقامی مارکیٹ کا فرق % (نیٹ کے نرخ پر اضافہ، اختیاری)
                  <input className={inp} type="number" value={adj} onChange={(e) => setAdj(e.target.value)} placeholder="مثلاً 3" />
                </label>
                <label className="flex items-center gap-2 sm:col-span-2">
                  <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
                  روزانہ نیٹ سے چاندی کا نرخ خود لیں {sum.settings.silver_updated ? `(آخری بار: ${sum.settings.silver_updated})` : ""}
                </label>
                <label>نقد رقم + بینک (Rs)
                  <input className={inp} type="number" value={cash} onChange={(e) => setCash(e.target.value)} />
                </label>
                <label>دیگر واجبات: سپلائر کا بقایا وغیرہ (Rs)
                  <input className={inp} type="number" value={other} onChange={(e) => setOther(e.target.value)} />
                </label>
                <label>سٹاک کی قیمت
                  <select className={inp} value={basis} onChange={(e) => setBasis(e.target.value as "sale" | "cost")}>
                    <option value="cost">خرید قیمت</option>
                    <option value="sale">فروخت قیمت (آج کی مارکیٹ قیمت)</option>
                  </select>
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={saveSettings} className="rounded-xl bg-emerald-600 text-white text-sm font-semibold px-4 py-2">محفوظ کریں</button>
                <button onClick={fetchSilverNow} className="rounded-xl bg-sky-600 text-white text-sm font-semibold px-4 py-2">🌐 نیٹ سے آج کا نرخ لیں</button>
              </div>
              <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
                • نیٹ والا نرخ چاندی کا عالمی ریٹ ہے جسے ڈالر کے ریٹ سے روپے اور تولے میں بدلا جاتا ہے۔ پاکستانی صرافہ بازار کا ریٹ عموماً کچھ زیادہ ہوتا ہے، اس لیے ضرورت ہو تو "مقامی فرق %" لکھ دیں یا نرخ خود لکھ کر خودکار کا نشان ہٹا دیں۔<br />
                • سال {HAWL_DAYS} دن (قمری سال) کا لیا گیا ہے۔<br />
                • جو قرض وصول ہونے کی امید نہ ہو وہ "دیگر واجبات" میں لکھ کر منفی کر سکتے ہیں۔<br />
                • یہ حساب رہنمائی کے لیے ہے، اپنے مسلک کے مطابق کسی عالم سے تصدیق کر لیں۔
              </p>
            </details>

            {hist.length > 0 && (
              <div className={card}>
                <h2 className="font-bold text-slate-800 mb-2">🗂 گزرے سال</h2>
                <div className="text-sm divide-y divide-slate-100">
                  {hist.map((h) => (
                    <Row key={h.id} l={`${h.paid_date} · مال ${rs(h.wealth)} · واجب ${rs(h.amount)}${h.excess > 0 ? ` · زائد ${rs(h.excess)}` : ""}`} v={rs(h.paid)} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AdminShell>
  );
}

function Row({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-2 ${bold ? "font-bold text-slate-900" : "text-slate-600"}`}>
      <span>{l}</span>
      <span className="shrink-0" dir="ltr">{v}</span>
    </div>
  );
}