"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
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

const rs = (n: number) => "Rs " + Math.round(n).toLocaleString("en-US");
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
      setMsg("✅ نیٹ سے آج کا نرخ آ گیا: " + rs(r.s.silver_price) + " فی تولہ");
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
    setMsg(excess > 0 ? `✅ سال بند، نیا سال شروع۔ ${rs(excess)} زائد رقم اگلے سال میں شامل ہو گئی` : "✅ سال بند، نیا سال شروع");
    await load(false);
  };

  const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
  const inp = "w-full rounded-lg border border-slate-200 p-2 text-sm";

  return (
    <div dir="rtl" className="max-w-3xl mx-auto p-4 space-y-4 bg-slate-50 min-h-screen">
      <Link href="/" className="text-emerald-700 text-sm">← ڈیش بورڈ</Link>
      <h1 className="text-xl font-bold text-slate-800">🌙 زکوٰۃ</h1>
      {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm p-2">{msg}</div>}
      {sum?.error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm p-3">
          ٹیبل نہیں ملی۔ پہلے <b>zakat-setup.sql</b> اور پھر <b>zakat-setup2.sql</b> کو Supabase کے SQL Editor میں چلائیں۔ ({sum.error})
        </div>
      )}

      {busy || !sum ? (
        <p className="text-slate-500">حساب ہو رہا ہے...</p>
      ) : (
        <>
          {sum.nisab === 0 ? (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 p-4 text-sm">
              ⚠️ چاندی کا نرخ ابھی نہیں ملا۔ نیچے "🌐 نیٹ سے آج کا نرخ لیں" دبائیں یا ہاتھ سے لکھ کر محفوظ کریں۔
            </div>
          ) : sum.due ? (
            <div className="rounded-2xl bg-rose-600 text-white p-4">
              <div className="text-lg font-bold">🔔 سال مکمل ہو گیا</div>
              <div className="text-sm mt-1">واجب زکوٰۃ: {rs(sum.zakat)} · اب تک ادا: {rs(sum.paid)}</div>
              {sum.remaining > 0 ? (
                <div className="text-3xl font-extrabold mt-1">{rs(sum.remaining)} مزید ادا کرنی ہے</div>
              ) : (
                <div className="text-xl font-extrabold mt-1">✅ پوری ادا ہو چکی{sum.excess > 0 ? ` — ${rs(sum.excess)} زائد اگلے سال میں شامل ہوگی` : ""}</div>
              )}
              <button onClick={closeYear} className="mt-3 rounded-lg bg-white text-rose-700 font-bold px-4 py-2 text-sm">
                {sum.remaining > 0 ? "✅ بقایا ادا کر کے سال بند کریں" : "✅ سال بند کریں، نیا سال شروع"}
              </button>
            </div>
          ) : sum.hawlStart ? (
            <div className="rounded-2xl bg-emerald-600 text-white p-4">
              <div className="font-bold">✅ نصاب پورا ہے — زکوٰۃ کا سال جاری ہے</div>
              <div className="text-sm mt-1">شروع: {sum.hawlStart} · پورا ہوگا: {sum.dueDate}</div>
              <div className="text-2xl font-extrabold mt-1">{sum.daysLeft} دن باقی</div>
              <div className="text-xs opacity-90 mt-1">
                آج کے حساب سے زکوٰۃ {rs(sum.zakat)} · ادا شدہ {rs(sum.paid)} · {sum.remaining > 0 ? `باقی ${rs(sum.remaining)}` : sum.excess > 0 ? `زائد ${rs(sum.excess)}` : "پوری"}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4 text-sm text-slate-700">
              خالص مال نصاب ({rs(sum.nisab)}) سے کم ہے، اس لیے زکوٰۃ واجب نہیں۔ جیسے ہی نصاب پورا ہوگا، سال کی مدت خود شروع ہو جائے گی۔
            </div>
          )}

          <div className={card}>
            <h2 className="font-bold text-slate-800 mb-2">📊 حساب</h2>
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

          <div className={card}>
            <h2 className="font-bold text-slate-800 mb-1">🤲 صدقہ / پیشگی زکوٰۃ درج کریں</h2>
            <p className="text-[11px] text-slate-500 mb-2">جو رقم دے دی وہ یہاں لکھیں، سال کے اختتام پر خود منہا ہو کر باقی رقم بتائی جائے گی۔</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input className={inp} type="number" placeholder="رقم" value={pAmt} onChange={(e) => setPAmt(e.target.value)} />
              <input className={inp} placeholder="نوٹ (کس کو / کس مد میں)" value={pNote} onChange={(e) => setPNote(e.target.value)} />
              <button onClick={addPayment} className="rounded-lg bg-emerald-600 text-white font-semibold px-3 py-2">➕ درج کریں</button>
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={pCounts} onChange={(e) => setPCounts(e.target.checked)} />
              زکوٰۃ کی نیت سے دی (جو نیت کے بغیر عام صدقہ ہو اس کا نشان ہٹا دیں، وہ زکوٰۃ میں شمار نہیں ہوگی)
            </label>
            {pays.length > 0 && (
              <div className="mt-3 text-sm divide-y divide-slate-100">
                {pays.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-slate-600">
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

          <div className={card}>
            <h2 className="font-bold text-slate-800 mb-2">⚙️ ترتیبات</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
              <button onClick={saveSettings} className="rounded-lg bg-emerald-600 text-white text-sm font-semibold px-4 py-2">محفوظ کریں</button>
              <button onClick={fetchSilverNow} className="rounded-lg bg-sky-600 text-white text-sm font-semibold px-4 py-2">🌐 نیٹ سے آج کا نرخ لیں</button>
            </div>
            <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
              • نیٹ والا نرخ چاندی کا عالمی ریٹ ہے جسے ڈالر کے ریٹ سے روپے اور تولے میں بدلا جاتا ہے۔ پاکستانی صرافہ بازار کا ریٹ عموماً کچھ زیادہ ہوتا ہے، اس لیے ضرورت ہو تو اوپر "مقامی فرق %" لکھ دیں یا نرخ خود لکھ کر خودکار کا نشان ہٹا دیں۔<br />
              • سال {HAWL_DAYS} دن (قمری سال) کا لیا گیا ہے۔<br />
              • جو قرض وصول ہونے کی امید نہ ہو وہ "دیگر واجبات" میں لکھ کر منفی کر سکتے ہیں۔<br />
              • یہ حساب رہنمائی کے لیے ہے، اپنے مسلک کے مطابق کسی عالم سے تصدیق کر لیں۔
            </p>
          </div>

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
  );
}

function Row({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-2 ${bold ? "font-bold text-slate-900" : "text-slate-600"}`}>
      <span>{l}</span>
      <span className="shrink-0">{v}</span>
    </div>
  );
}