"use client";

import { useRef, useState } from "react";
import { X, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { searchFilter } from "@/lib/search";

interface BookLite {
  id: number;
  title: string;
  author?: string;
  price?: number;
  stock?: number;
  cost_price?: number | null;
}
interface LinkLite {
  supplier_id: number | string;
  book_id: number;
}
interface Row {
  title: string;
  author: string;
  qty: string;
  list: string; // بل پر چھپی اصل قیمت (ڈسکاؤنٹ سے پہلے)
  disc: string; // ڈسکاؤنٹ فیصد
  cost: string; // اصل خرید قیمت (ڈسکاؤنٹ کے بعد)
  sale: string;
  bookId: number | null;
  matchTitle: string;
}

// نام ملانے کے لیے صفائی: اعراب، فاصلے، علامات ہٹائیں اور ملتے جلتے حروف یکساں کریں
function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟۖ-ۭ]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ۃة]/g, "ہ")
    .replace(/ۂ/g, "ہ")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[\s\u200c\u200d.,،؛؟!"'()\[\]\-_/\\:;]/g, "");
}

// ڈسکاؤنٹ کے بعد خرید قیمت
function netCost(list: string, disc: string) {
  const l = parseFloat(list) || 0;
  const d = Math.min(100, Math.max(0, parseFloat(disc) || 0));
  if (!l) return "";
  return String(Math.round(l * (1 - d / 100) * 100) / 100);
}

function bigrams(s: string) {
  const out = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a);
  const B = bigrams(b);
  let inter = 0;
  A.forEach((v, k) => {
    inter += Math.min(v, B.get(k) || 0);
  });
  return (2 * inter) / (a.length - 1 + (b.length - 1));
}

// نام میں سے فالتو الفاظ: جلدیں، القاب، "مکمل/سیٹ" وغیرہ
const NOISE = new Set(
  [
    "جلد", "جلدیں", "جلدوں", "جلدی", "حصہ", "حصے", "حصوں", "بھاگ", "والیوم", "ج", "مع", "کامل", "مکمل", "سیٹ", "مجلد", "غیرمجلد", "نیا", "جدید", "ایڈیشن", "نمبر", "عدد", "کتاب",
    "مفتی", "مولانا", "مولوی", "حضرت", "علامہ", "شیخ", "الشیخ", "ڈاکٹر", "پروفیسر", "قاری", "حافظ", "سید", "سیّد", "امام", "الامام", "صاحب", "مدظلہ", "دامت", "برکاتہم", "رحمہ", "اللہ", "رحمۃ", "علیہ", "رحمتہ", "حفظہ", "مدظلہم", "العالی", "رحمہاللہ",
  ].map((w) => normalize(w))
);

// جلدوں/القاب/ہندسے ہٹا کر کتاب کی اصل پہچان
function coreName(s: string) {
  const spaced = (s || "")
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\(\)\[\]\-_/\\:;.,،؛؟!"'‘’“”]/g, " ");
  const words = spaced.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    const n = normalize(w);
    if (!n) continue;
    if (/[0-9]/.test(n)) continue; // 6 جلدیں، 2 جلد
    if (NOISE.has(n)) continue;
    out.push(n);
  }
  return out.join("");
}

function scorePair(a: BookLite | { title: string; author?: string }, title: string, author: string) {
  const ca = coreName(title);
  const cb = coreName(a.title);
  if (!ca || !cb) return 0;
  if (ca === cb) return 1;
  let sc = similarity(ca, cb);
  const short = ca.length < cb.length ? ca : cb;
  const long = ca.length < cb.length ? cb : ca;
  if (short.length >= 6 && long.includes(short)) sc = Math.max(sc, 0.93); // ایک نام دوسرے کا حصہ
  const au = coreName(author);
  const bu = coreName(a.author || "");
  if (au && bu && similarity(au, bu) >= 0.7) sc += 0.08; // مصنف بھی ملتا ہو
  return Math.min(1, sc);
}

function findMatch(title: string, books: BookLite[], author = "") {
  let best: BookLite | null = null;
  let score = 0;
  for (const b of books) {
    const s = scorePair(b, title, author);
    if (s > score) {
      score = s;
      best = b;
    }
  }
  return best && score >= 0.84 ? best : null;
}

// ملتی جلتی ممکنہ کتابیں (تجویز کے لیے)
function findSuggestions(title: string, books: BookLite[], author = "") {
  return books
    .map((b) => ({ b, s: scorePair(b, title, author) }))
    .filter((x) => x.s >= 0.55)
    .sort((x, y) => y.s - x.s)
    .slice(0, 3)
    .map((x) => x.b);
}

// ایک ہی کتاب کی جلدیں بل میں الگ الگ لکھی ہوں تو ایک کتاب بنائیں (قیمتیں جمع)
function mergeVolumes(rows: Row[]): Row[] {
  const groups = new Map<string, number[]>();
  rows.forEach((r, i) => {
    const k = coreName(r.title);
    if (!k) return;
    groups.set(k, [...(groups.get(k) || []), i]);
  });
  const drop = new Set<number>();
  const out = rows.slice();
  groups.forEach((idx) => {
    if (idx.length < 2) return;
    const qtys = idx.map((i) => parseInt(rows[i].qty) || 0);
    if (!qtys.every((q) => q === qtys[0])) return; // تعداد الگ ہو تو خود نہ ملائیں
    const first = rows[idx[0]];
    const sum = (f: "list" | "cost") => String(Math.round(idx.reduce((t, i) => t + (parseFloat(rows[i][f]) || 0), 0) * 100) / 100);
    const listSum = sum("list");
    const costSum = sum("cost");
    out[idx[0]] = {
      ...first,
      title: coreName(first.title) === normalize(first.title) ? first.title : first.title.replace(/\s*[0-9۰-۹٠-٩]+\s*(جلد|جلدیں|جلدوں)\s*/g, " ").replace(/\s*(جلد|حصہ)\s*(نمبر)?\s*[0-9۰-۹٠-٩]+\s*/g, " ").trim() || first.title,
      list: listSum === "0" ? "" : listSum,
      cost: costSum === "0" ? first.cost : costSum,
      disc: idx.every((i) => rows[i].disc === first.disc) ? first.disc : "",
    };
    idx.slice(1).forEach((i) => drop.add(i));
  });
  return out.filter((_, i) => !drop.has(i));
}

// تصویر چھوٹی کریں تاکہ اپلوڈ تیز ہو (موبائل کی بڑی تصویریں بھی چلتی ہیں)
async function loadBitmap(file: File): Promise<{ src: CanvasImageSource; w: number; h: number }> {
  try {
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
      return { src: bmp, w: bmp.width, h: bmp.height };
    }
  } catch {
    // پرانا طریقہ آزمائیں
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new window.Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("img"));
      im.src = url;
    });
    return { src: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

async function compressImage(file: File): Promise<string> {
  const { src, w, h } = await loadBitmap(file);
  if (!w || !h) throw new Error("img");
  // بھیجنے کا حجم 2.5MB سے کم رکھیں (Vercel کی حد 4.5MB ہے)
  const steps: [number, number][] = [
    [1800, 0.85],
    [1500, 0.8],
    [1200, 0.75],
    [1000, 0.7],
  ];
  let last = "";
  for (const [maxSide, quality] of steps) {
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("ctx");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    last = canvas.toDataURL("image/jpeg", quality).split(",")[1] || "";
    canvas.width = 0;
    canvas.height = 0;
    if (last && last.length < 2.5 * 1024 * 1024) return last;
  }
  if (!last) throw new Error("img");
  return last;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.readAsDataURL(file);
  });
}

export default function BillUpload({
  supplier,
  allBooks,
  links,
  onClose,
  onDone,
}: {
  supplier: { id: number | string; name: string };
  allBooks: BookLite[];
  links: LinkLite[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "saving" | "done">("pick");
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [billNo, setBillNo] = useState("");
  const [billTotal, setBillTotal] = useState(0);
  const [allDisc, setAllDisc] = useState("");
  const [costOnly, setCostOnly] = useState(false); // پرانا بل: صرف خرید قیمت، سٹاک نہیں
  const [result, setResult] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError("");
    setStage("reading");
    try {
      const lname = (file.name || "").toLowerCase();
      let mediaType = file.type;
      if (!mediaType) {
        if (lname.endsWith(".pdf")) mediaType = "application/pdf";
        else if (/\.(jpe?g|png|webp|gif|heic|heif)$/.test(lname)) mediaType = "image/jpeg";
      }
      let data: string;
      if (mediaType === "application/pdf") {
        if (file.size > 3 * 1024 * 1024) throw new Error("PDF بڑی ہے (3MB سے کم ہو)۔ بل کی تصویر کھینچ کر اپلوڈ کریں۔");
        data = await fileToBase64(file);
      } else if (mediaType.startsWith("image/")) {
        data = await compressImage(file);
        mediaType = "image/jpeg";
      } else {
        throw new Error("صرف تصویر یا PDF اپلوڈ کریں");
      }

      let res: Response;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 70000);
        res = await fetch("/api/parse-bill", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mediaType, data }),
          signal: ctrl.signal,
        });
        clearTimeout(timer);
      } catch {
        throw new Error("انٹرنیٹ کمزور ہے یا جواب میں بہت دیر لگی۔ نیٹ چیک کر کے دوبارہ کوشش کریں");
      }
      if (res.status === 413) throw new Error("تصویر بہت بڑی ہے۔ دوبارہ، ذرا دور سے یا کم کوالٹی میں کھینچیں");
      let json: { ok?: boolean; error?: string; detail?: string; items?: { title: string; author: string; quantity: number; unit_price: number; discount_percent?: number }[]; invoice_no?: string; bill_total?: number; bill_discount_percent?: number } = {};
      try {
        json = await res.json();
      } catch {
        throw new Error("سرور سے جواب نہیں ملا۔ دوبارہ کوشش کریں");
      }
      if (!json.ok) {
        if (json.error === "key_missing") throw new Error("AI کی چابی (GEMINI_API_KEY) شامل نہیں ہوئی۔ ہدایات کے مطابق چابی Vercel اور .env.local میں ڈالیں۔");
        const d = (json as { detail?: string }).detail || "";
        if (/429|quota|RESOURCE_EXHAUSTED/i.test(d)) throw new Error("AI کی آج/اس منٹ کی حد پوری ہو گئی ہے۔ ایک منٹ بعد دوبارہ کوشش کریں");
        if (/503|overloaded|UNAVAILABLE/i.test(d)) throw new Error("AI سروس ابھی مصروف ہے۔ تھوڑی دیر بعد دوبارہ کوشش کریں");
        if (/API key|API_KEY|permission|403|401/i.test(d)) throw new Error("AI کی چابی کا مسئلہ ہے (چابی غلط یا بند)۔ Vercel میں GEMINI_API_KEY چیک کریں");
        throw new Error("بل پڑھا نہیں جا سکا۔ صاف تصویر کے ساتھ دوبارہ کوشش کریں" + (d ? ` (${d.slice(0, 90)})` : ""));
      }
      const items = json.items || [];
      if (items.length === 0) throw new Error("بل میں کوئی کتاب نہیں ملی");

      const parsed: Row[] =
        items.map((it) => {
          const m = findMatch(it.title, allBooks, it.author || "");
          const lineDisc = it.discount_percent || json.bill_discount_percent || 0;
          const listStr = it.unit_price ? String(it.unit_price) : "";
          return {
            title: it.title,
            author: it.author || m?.author || "",
            qty: String(it.quantity || 1),
            list: listStr,
            disc: lineDisc ? String(lineDisc) : "",
            cost: netCost(listStr, lineDisc ? String(lineDisc) : "") || listStr,
            sale: "",
            bookId: m ? m.id : null,
            matchTitle: m ? m.title : "",
          };
        });
      setRows(mergeVolumes(parsed));
      setBillNo(json.invoice_no || "");
      setBillTotal(Number(json.bill_total) || 0);
      setAllDisc(json.bill_discount_percent ? String(json.bill_discount_percent) : "");
      setStage("review");
    } catch (e) {
      const m = (e as Error).message;
      setError(
        ["img", "read", "ctx"].includes(m)
          ? "یہ تصویر کھل نہیں سکی (شاید HEIC فارمیٹ یا بہت بڑی)۔ کیمرے سے براہِ راست تصویر کھینچیں یا گیلری سے JPG چنیں"
          : m
      );
      setStage("pick");
    }
  };

  const [findRow, setFindRow] = useState<number | null>(null);
  const [findQ, setFindQ] = useState("");

  const upd = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // کسی خانے میں اصل قیمت یا ڈسکاؤنٹ بدلیں تو خرید قیمت خود بدل جائے
  const updPrice = (i: number, patch: Partial<Row>) =>
    setRows((prev) =>
      prev.map((r, j) => {
        if (j !== i) return r;
        const n = { ...r, ...patch };
        const c = netCost(n.list, n.disc);
        return c ? { ...n, cost: c } : n;
      })
    );

  const applyAllDisc = () =>
    setRows((prev) =>
      prev.map((r) => {
        const n = { ...r, disc: allDisc };
        const c = netCost(n.list || n.cost, n.disc);
        return c ? { ...n, list: n.list || n.cost, cost: c } : n;
      })
    );

  const total = rows.reduce((s, r) => s + (parseInt(r.qty) || 0) * (parseFloat(r.cost) || 0), 0);
  const validRows = rows.filter((r) => r.title.trim() && (costOnly ? (parseFloat(r.cost) || 0) > 0 : (parseInt(r.qty) || 0) > 0));

  const save = async () => {
    if (validRows.length === 0) {
      setError(costOnly ? "کم از کم ایک کتاب کی خرید قیمت لکھیں" : "کم از کم ایک کتاب کی تعداد لکھیں");
      return;
    }
    setStage("saving");
    setError("");
    let added = 0;
    let created = 0;
    const createdByCore = new Map<string, number>();
    try {
      const orderItems: { book_id: number; title: string; author: string | null; quantity: number; received_qty: number; unit_price: number | null }[] = [];

      for (const r of validRows) {
        const qty = parseInt(r.qty) || 0;
        const cost = parseFloat(r.cost) || 0;
        let bookId = r.bookId;

        if (bookId !== null) {
          const { data: row, error: rErr } = await supabase.from("books").select("stock").eq("id", bookId).single();
          if (rErr || !row) throw new Error(rErr?.message || "کتاب نہیں ملی: " + r.title);
          const patch: Record<string, number | string> = {};
          if (!costOnly) patch.stock = (Number(row.stock) || 0) + qty;
          if (cost > 0) patch.cost_price = cost;
          if (Object.keys(patch).length > 0) {
            const { error: uErr } = await supabase.from("books").update(patch).eq("id", bookId);
            if (uErr) throw new Error(uErr.message);
          }
          added++;
        } else if (createdByCore.has(coreName(r.title))) {
          // اسی بل میں اسی نام کی کتاب ابھی بنی ہے: نئی نہ بنائیں، اسی میں تعداد بڑھائیں
          bookId = createdByCore.get(coreName(r.title)) as number;
          if (!costOnly) {
            const { data: row2 } = await supabase.from("books").select("stock").eq("id", bookId).single();
            await supabase.from("books").update({ stock: (Number(row2?.stock) || 0) + qty }).eq("id", bookId);
          }
          added++;
        } else {
          const { data: createdBook, error: cErr } = await supabase
            .from("books")
            .insert({
              title: r.title.trim(),
              author: r.author.trim() || "مكتبہ الزھراء",
              category: "عمومی",
              language: "اردو",
              price: parseFloat(r.sale) || 0,
              weight: 1,
              stock: costOnly ? 0 : qty,
              cost_price: cost,
            })
            .select("id")
            .single();
          if (cErr || !createdBook) throw new Error(cErr?.message || "کتاب نہیں بن سکی: " + r.title);
          bookId = createdBook.id as number;
          if (coreName(r.title)) createdByCore.set(coreName(r.title), bookId);
          created++;
        }

        // اس سپلائر کی فہرست میں خرید قیمت کے ساتھ جوڑیں
        const hasLink = links.some((l) => String(l.supplier_id) === String(supplier.id) && l.book_id === bookId);
        if (hasLink) {
          if (cost > 0) {
            await supabase.from("supplier_books").update({ cost_price: cost }).eq("supplier_id", supplier.id).eq("book_id", bookId);
          }
        } else {
          await supabase.from("supplier_books").insert({ supplier_id: supplier.id, book_id: bookId, cost_price: cost > 0 ? cost : null });
        }

        orderItems.push({
          book_id: bookId as number,
          title: r.title.trim(),
          author: r.author.trim() || null,
          quantity: qty,
          received_qty: qty,
          unit_price: cost > 0 ? cost : null,
        });
      }

      // پرانا بل: صرف خرید قیمت درج ہوئی، نہ سٹاک بڑھا نہ سپلائر کا حساب
      if (costOnly) {
        setResult(`✅ ${added} کتابوں کی خرید قیمت درج ہو گئی${created > 0 ? `، ${created} نئی کتابیں (سٹاک 0 کے ساتھ) بن گئیں` : ""}۔ سٹاک اور سپلائر کا حساب نہیں بدلا۔`);
        setStage("done");
        onDone();
        return;
      }

      // سپلائر کے حساب کے لیے موصول شدہ بل کا ریکارڈ
      const d = new Date();
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
      const orderNo = billNo.trim() ? `BILL-${billNo.trim()}` : `BILL-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: order, error: oErr } = await supabase
        .from("supplier_orders")
        .insert({
          order_no: orderNo,
          supplier_id: supplier.id,
          status: "received",
          received_at: new Date().toISOString(),
          total_amount: total,
        })
        .select("id")
        .single();
      if (oErr || !order) throw new Error(oErr?.message || "بل کا ریکارڈ نہیں بن سکا");
      const { error: iErr } = await supabase.from("supplier_order_items").insert(orderItems.map((it) => ({ ...it, order_id: order.id })));
      if (iErr) throw new Error(iErr.message);

      setResult(`✅ ${added} موجود کتابوں کا سٹاک بڑھ گیا، ${created} نئی کتابیں بن گئیں۔ سپلائر کے حساب میں Rs ${Math.round(total).toLocaleString()} شامل ہوئے۔`);
      setStage("done");
      onDone();
    } catch (e) {
      setError("محفوظ کرتے ہوئے مسئلہ آیا: " + (e as Error).message + " — جو کتابیں پہلے محفوظ ہو چکیں ان کا سٹاک دوبارہ نہ بڑھائیں، بتا دیں۔");
      setStage("review");
    }
  };

  const inputCls = "w-full rounded-lg border border-slate-200 p-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3">
      <div dir="rtl" className="bg-white rounded-2xl border border-slate-200 p-5 w-full max-w-2xl shadow-xl relative max-h-[92vh] overflow-y-auto">
        <button onClick={onClose} className="absolute left-4 top-4 text-slate-400 hover:text-slate-600">
          <X size={18} />
        </button>
        <h3 className="text-base font-bold text-slate-800">📷 سپلائر کا بل اپلوڈ کریں</h3>
        <p className="text-xs text-slate-400 mt-0.5 mb-4">{supplier.name}</p>

        {error && <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-xs px-3 py-2">{error}</div>}

        {stage === "pick" && (
          <div>
            <p className="text-xs text-slate-500 leading-relaxed mb-3">
              بل کی صاف تصویر کھینچیں یا PDF چنیں۔ سسٹم خود کتابوں کے نام، مصنف، تعداد اور خرید قیمت پڑھے گا۔ آپ صرف جانچ کر محفوظ کریں گے۔
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = "";
              }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 py-10 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition"
            >
              📷 بل کی تصویر / PDF چنیں
            </button>
          </div>
        )}

        {stage === "reading" && (
          <div className="py-12 text-center">
            <p className="text-sm font-semibold text-slate-600 animate-pulse">بل پڑھا جا رہا ہے... (10–30 سیکنڈ)</p>
          </div>
        )}

        {(stage === "review" || stage === "saving") && (
          <div>
            <p className="text-xs text-slate-500 mb-2">
              {rows.length} کتابیں ملیں۔ غلطی ہو تو خانے میں ٹھیک کریں۔ <b className="text-emerald-700">✅ موجود</b> کتاب کا سٹاک بڑھے گا، <b className="text-sky-700">🆕 نئی</b> کتاب خود بنے گی۔
            </p>
            <label className="mb-3 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-900 leading-relaxed cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={costOnly} onChange={(e) => setCostOnly(e.target.checked)} />
              <span>
                🗂 <b>پرانا بل — صرف خرید قیمت درج کریں</b><br />
                نشان لگانے پر کتابوں کا سٹاک نہیں بڑھے گا اور سپلائر کے حساب میں بھی رقم نہیں جڑے گی؛ صرف ہر کتاب کی خرید قیمت محفوظ ہوگی۔
              </span>
            </label>
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs">
              <span className="font-semibold text-amber-800">🏷 پورے بل پر ڈسکاؤنٹ %</span>
              <input
                className="w-20 rounded-lg border border-amber-200 p-1.5 text-xs bg-white"
                type="number"
                min={0}
                max={100}
                value={allDisc}
                onChange={(e) => setAllDisc(e.target.value)}
                placeholder="مثلاً 30"
              />
              <button onClick={applyAllDisc} className="rounded-lg bg-amber-600 text-white px-3 py-1.5 font-semibold">
                سب پر لگائیں
              </button>
              <span className="text-[11px] text-amber-700 w-full">اصل قیمت اور فیصد درج ہو تو خرید قیمت خود حساب ہو جائے گی۔ ہر کتاب کا فیصد الگ بھی بدل سکتے ہیں۔</span>
            </div>
            <div className="space-y-2.5">
              {rows.map((r, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-2.5 bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <input className={inputCls} value={r.title} onChange={(e) => upd(i, { title: e.target.value })} placeholder="کتاب کا نام" />
                    <button onClick={() => { setFindRow(null); setRows((prev) => prev.filter((_, j) => j !== i)); }} className="text-rose-500 shrink-0">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                    {r.bookId !== null ? (
                      <span className="text-emerald-700 truncate">✅ موجود: {r.matchTitle}</span>
                    ) : (
                      <span className="text-sky-700">🆕 نئی کتاب بنے گی</span>
                    )}
                    {r.bookId !== null ? (
                      <button onClick={() => upd(i, { bookId: null })} className="shrink-0 text-slate-500 underline">
                        یہ نئی کتاب ہے
                      </button>
                    ) : (
                      (() => {
                        const m = findMatch(r.title, allBooks, r.author);
                        return m ? (
                          <button onClick={() => upd(i, { bookId: m.id, matchTitle: m.title })} className="shrink-0 text-slate-500 underline">
                            موجود کتاب سے ملائیں
                          </button>
                        ) : null;
                      })()
                    )}
                  </div>
                  {r.bookId === null && findSuggestions(r.title, allBooks, r.author).length > 0 && (
                    <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px]">
                      <p className="mb-1 font-semibold text-amber-800">⚠️ کیا یہ پہلے سے موجود ہے؟ اس پر دبائیں:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {findSuggestions(r.title, allBooks, r.author).map((b) => (
                          <button
                            key={b.id}
                            onClick={() => upd(i, { bookId: b.id, matchTitle: b.title })}
                            className="rounded-full border border-amber-300 bg-white px-2.5 py-1 text-amber-900 hover:bg-amber-100"
                          >
                            {b.title}
                            {b.author ? ` — ${b.author}` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="mt-1.5">
                    <button
                      onClick={() => {
                        setFindRow(findRow === i ? null : i);
                        setFindQ("");
                      }}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                    >
                      🔍 {r.bookId !== null ? "کوئی اور موجود کتاب چنیں" : "موجود کتاب خود تلاش کر کے چنیں"}
                    </button>
                    {findRow === i && (
                      <div className="mt-1.5 rounded-lg border border-sky-200 bg-white p-2">
                        <input
                          autoFocus
                          className={inputCls}
                          value={findQ}
                          onChange={(e) => setFindQ(e.target.value)}
                          placeholder="کتاب یا مصنف کا نام لکھیں (اردو یا رومن)"
                        />
                        <div className="mt-1.5 max-h-44 space-y-1 overflow-y-auto">
                          {findQ.trim() === "" ? (
                            <p className="p-1 text-[11px] text-slate-400">نام کا کچھ حصہ لکھیں، فہرست یہاں آ جائے گی</p>
                          ) : (
                            (() => {
                              const res = searchFilter(allBooks, findQ, (b) => [b.title, b.author || ""]).slice(0, 8);
                              return res.length === 0 ? (
                                <p className="p-1 text-[11px] text-slate-400">کوئی کتاب نہیں ملی</p>
                              ) : (
                                res.map((b) => (
                                  <button
                                    key={b.id}
                                    onClick={() => {
                                      upd(i, { bookId: b.id, matchTitle: b.title });
                                      setFindRow(null);
                                      setFindQ("");
                                    }}
                                    className="block w-full rounded-lg border border-slate-100 px-2.5 py-1.5 text-right text-[11px] hover:bg-emerald-50"
                                  >
                                    <span className="font-semibold text-slate-800">{b.title}</span>
                                    {b.author ? <span className="text-slate-400"> — {b.author}</span> : null}
                                    {typeof b.stock === "number" ? <span className="text-slate-400"> · سٹاک {b.stock}</span> : null}
                                  </button>
                                ))
                              );
                            })()
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <input className={inputCls} value={r.author} onChange={(e) => upd(i, { author: e.target.value })} placeholder="مصنف" />
                    <input className={inputCls} type="number" min={0} value={r.qty} onChange={(e) => upd(i, { qty: e.target.value })} placeholder="تعداد" />
                    <input className={inputCls} type="number" min={0} value={r.list} onChange={(e) => updPrice(i, { list: e.target.value })} placeholder="بل پر قیمت" />
                    <input className={inputCls} type="number" min={0} max={100} value={r.disc} onChange={(e) => updPrice(i, { disc: e.target.value })} placeholder="ڈسکاؤنٹ %" />
                    <input className={`${inputCls} font-bold text-emerald-700`} type="number" min={0} value={r.cost} onChange={(e) => upd(i, { cost: e.target.value })} placeholder="اصل خرید قیمت" />
                    {r.bookId === null ? (
                      <input className={inputCls} type="number" min={0} value={r.sale} onChange={(e) => upd(i, { sale: e.target.value })} placeholder="فروخت قیمت" />
                    ) : (
                      <div />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs flex justify-between">
              <span>کل خرید (آپ کی درج رقم)</span>
              <b>Rs {Math.round(total).toLocaleString()}</b>
            </div>
            {billTotal > 0 && Math.abs(billTotal - total) > 1 && (
              <p className="mt-1.5 text-[11px] text-amber-700">⚠️ بل پر کل رقم {Math.round(billTotal).toLocaleString()} لکھی ہے، جو اوپر کی رقم سے مختلف ہے۔ تعداد اور قیمتیں ایک بار جانچ لیں۔</p>
            )}

            <div className="mt-4 flex gap-2 justify-end">
              <button onClick={onClose} className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium">
                منسوخ
              </button>
              <button
                onClick={save}
                disabled={stage === "saving"}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
              >
                {stage === "saving" ? "محفوظ ہو رہا ہے..." : costOnly ? "✅ صرف خرید قیمت درج کریں" : "✅ محفوظ کریں اور سٹاک میں شامل کریں"}
              </button>
            </div>
          </div>
        )}

        {stage === "done" && (
          <div className="py-8 text-center">
            <p className="text-sm font-semibold text-emerald-700 leading-relaxed">{result}</p>
            <button onClick={onClose} className="mt-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold px-5 py-2">
              ٹھیک ہے
            </button>
          </div>
        )}
      </div>
    </div>
  );
}