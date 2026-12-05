// lib/zakat.ts — زکوٰۃ کا حساب اور سال کی مدت
import { supabase } from "@/lib/supabaseClient";

export const NISAB_TOLA = 52.5; // چاندی کا نصاب: 52.5 تولہ (612.36 گرام)
export const ZAKAT_RATE = 0.025; // ڈھائی فیصد
export const HAWL_DAYS = 354; // قمری سال

export interface ZakatSettings {
  hawl_start: string | null;
  silver_price: number;
  cash: number;
  other_liab: number;
  stock_basis: "sale" | "cost";
  silver_auto: boolean;
  silver_updated: string | null;
  silver_adj: number;
  credit: number;
}

export interface ZakatSummary {
  settings: ZakatSettings;
  stockValue: number;
  receivable: number;
  payable: number;
  net: number;
  nisab: number;
  reached: boolean;
  hawlStart: string | null;
  dueDate: string | null;
  daysLeft: number | null;
  due: boolean;
  zakat: number;
  paidSum: number; // اس سال دی گئی (زکوٰۃ کی نیت والی) رقم
  paid: number; // paidSum + پچھلے سال کی زائد رقم
  remaining: number;
  excess: number;
  silverNote?: string;
  error?: string;
}

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
}

const DEFAULTS: ZakatSettings = { hawl_start: null, silver_price: 0, cash: 0, other_liab: 0, stock_basis: "cost", silver_auto: true, silver_updated: null, silver_adj: 0, credit: 0 };

export async function loadSettings(): Promise<{ s: ZakatSettings; error?: string }> {
  const { data, error } = await supabase.from("zakat_settings").select("*").eq("id", 1).maybeSingle();
  if (error) return { s: DEFAULTS, error: error.message };
  if (!data) {
    await supabase.from("zakat_settings").insert({ id: 1 });
    return { s: DEFAULTS };
  }
  return {
    s: {
      hawl_start: data.hawl_start || null,
      silver_price: Number(data.silver_price) || 0,
      cash: Number(data.cash) || 0,
      other_liab: Number(data.other_liab) || 0,
      stock_basis: data.stock_basis === "sale" ? "sale" : "cost",
      silver_auto: data.silver_auto !== false,
      silver_updated: data.silver_updated || null,
      silver_adj: Number(data.silver_adj) || 0,
      credit: Number(data.credit) || 0,
    },
  };
}

async function stockValue(basis: "sale" | "cost"): Promise<number> {
  let from = 0;
  let total = 0;
  for (;;) {
    const { data, error } = await supabase.from("books").select("stock, price, cost_price").range(from, from + 999);
    if (error || !data || data.length === 0) break;
    for (const b of data as { stock: number | null; price: number | null; cost_price: number | null }[]) {
      const st = Number(b.stock) || 0;
      if (st <= 0) continue;
      const p = basis === "cost" ? Number(b.cost_price) || Number(b.price) || 0 : Number(b.price) || 0;
      total += st * p;
    }
    if (data.length < 1000) break;
    from += 1000;
  }
  return total;
}

async function debtTotals(): Promise<{ receivable: number; payable: number }> {
  let receivable = 0;
  let payable = 0;

  const { data: inv } = await supabase
    .from("invoices")
    .select("total_amount, amount_paid, payment_status")
    .or("payment_status.is.null,payment_status.neq.paid");
  for (const i of (inv || []) as { total_amount: number | null; amount_paid: number | null }[]) {
    const bal = (Number(i.total_amount) || 0) - (Number(i.amount_paid) || 0);
    if (bal > 0) receivable += bal;
  }

  const { data: debts } = await supabase.from("debts").select("direction, amount, debt_payments(amount)");
  for (const d of (debts || []) as { direction: string; amount: number; debt_payments: { amount: number }[] | null }[]) {
    const paid = (d.debt_payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const bal = (Number(d.amount) || 0) - paid;
    if (bal <= 0) continue;
    if (d.direction === "receivable") receivable += bal;
    else payable += bal;
  }
  return { receivable, payable };
}

/** انٹرنیٹ سے چاندی کا نرخ لے کر محفوظ کریں (ناکام ہو تو پرانا نرخ رہے گا) */
export async function refreshSilver(s: ZakatSettings): Promise<{ s: ZakatSettings; note?: string }> {
  try {
    const res = await fetch("/api/silver-rate", { cache: "no-store" });
    const j = (await res.json()) as { ok?: boolean; perTola?: number };
    if (!res.ok || !j.ok || !j.perTola) return { s, note: "نیٹ سے نرخ نہیں مل سکا، پرانا نرخ استعمال ہو رہا ہے" };
    const price = Math.round(j.perTola * (1 + s.silver_adj / 100));
    const today = todayStr();
    await supabase.from("zakat_settings").update({ silver_price: price, silver_updated: today, updated_at: new Date().toISOString() }).eq("id", 1);
    return { s: { ...s, silver_price: price, silver_updated: today } };
  } catch {
    return { s, note: "نیٹ سے نرخ نہیں مل سکا، پرانا نرخ استعمال ہو رہا ہے" };
  }
}

/** حساب لگائیں۔ نصاب پورا ہوتے ہی سال کی مدت خود شروع ہو جاتی ہے۔ */
export async function computeZakat(): Promise<ZakatSummary> {
  const loaded = await loadSettings();
  const error = loaded.error;
  let s = loaded.s;
  let silverNote: string | undefined;
  if (!error && s.silver_auto && s.silver_updated !== todayStr() && typeof window !== "undefined") {
    const r = await refreshSilver(s);
    s = r.s;
    silverNote = r.note;
  }
  const { data: pays } = await supabase.from("zakat_payments").select("amount").eq("settled", false).eq("counts", true);
  const paidSum = ((pays || []) as { amount: number }[]).reduce((t, p) => t + (Number(p.amount) || 0), 0);
  const [stock, dt] = await Promise.all([stockValue(s.stock_basis), debtTotals()]);

  const net = stock + s.cash + dt.receivable - dt.payable - s.other_liab;
  const nisab = s.silver_price > 0 ? s.silver_price * NISAB_TOLA : 0;
  const reached = nisab > 0 && net >= nisab;
  const today = todayStr();
  let hawlStart = s.hawl_start;

  // نصاب پورا ہوا اور مدت شروع نہیں ہوئی → آج سے شروع
  if (!hawlStart && reached) {
    hawlStart = today;
    await supabase.from("zakat_settings").update({ hawl_start: today, updated_at: new Date().toISOString() }).eq("id", 1);
  }

  let dueDate: string | null = null;
  let daysLeft: number | null = null;
  let due = false;
  if (hawlStart) {
    dueDate = addDays(hawlStart, HAWL_DAYS);
    daysLeft = daysBetween(today, dueDate);
    due = daysLeft <= 0;
    // سال پورا ہوا مگر اب نصاب سے کم ہے → زکوٰۃ نہیں، مدت دوبارہ نصاب پورا ہونے پر شروع ہوگی
    if (due && nisab > 0 && !reached) {
      await supabase.from("zakat_settings").update({ hawl_start: null, updated_at: new Date().toISOString() }).eq("id", 1);
      hawlStart = null;
      dueDate = null;
      daysLeft = null;
      due = false;
    }
  }

  const zakat = net > 0 ? Math.round(net * ZAKAT_RATE) : 0;

  return {
    settings: { ...s, hawl_start: hawlStart },
    stockValue: stock,
    receivable: dt.receivable,
    payable: dt.payable,
    net,
    nisab,
    reached,
    hawlStart,
    dueDate,
    daysLeft,
    due,
    zakat,
    paidSum,
    paid: paidSum + s.credit,
    remaining: Math.max(0, zakat - (paidSum + s.credit)),
    excess: Math.max(0, paidSum + s.credit - zakat),
    silverNote,
    error,
  };
}