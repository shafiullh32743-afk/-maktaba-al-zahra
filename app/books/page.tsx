"use client";

import { useState, useEffect, ChangeEvent, Suspense } from "react";
import Link from "next/link";
import { searchFilter, normalizeUrdu } from "@/lib/search";
import { cacheGet, cacheSet, warmPages, fetchAllRows } from "@/lib/offline";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  PenLine,
  FolderTree,
  LogOut,
  Menu,
  X,
  ShoppingCart,
  Users,
  Receipt,
  Banknote,
  Truck,
  RotateCcw,
  RotateCw,
  Pencil,
  Upload,
  Camera,
  MessageCircle,
  Star,
  MessageSquarePlus,
  PackageCheck,
  PackageX,
  PackageMinus,
  FileSpreadsheet,
  Wallet,
  Trash2,
  Plus,
  Minus,
  FileDown,
  Download,
  Share2,
  Heart,
  CheckSquare,
  Square,
  Tags,
  Printer,
  Filter,
  MapPin,
  Phone,
  Globe,
  Sun,
  Moon,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { effectivePrice, isOnSale, salePercent } from "@/lib/sale";
import { SITE_URL, FACEBOOK_URL } from "@/lib/social";
import * as XLSX from "xlsx";
import { buildMenu } from "@/lib/adminMenu";

interface Book {
  id: number;
  title: string;
  author: string;
  category: string;
  price?: number;
  weight?: number;
  stock?: number;
  cost_price?: number;
  sale_price?: number | null;
  sale_ends_at?: string | null;
  slug?: string;
  image_url?: string;
  language?: string;
  barcode?: string | null;
}

// لیبل پر چھاپنے کے لیے Code128 بارکوڈ (کسی بیرونی پیکیج کے بغیر)
const CODE128_PATTERNS = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];

function code128Svg(text: string): string {
  const codes: number[] = [104];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i) - 32;
    if (c < 0 || c > 94) return "";
    codes.push(c);
  }
  let sum = codes[0];
  for (let i = 1; i < codes.length; i++) sum += i * codes[i];
  codes.push(sum % 103);
  codes.push(106);
  const widths = codes.map((c) => CODE128_PATTERNS[c]).join("");
  const quiet = 10;
  let x = quiet;
  let isBar = true;
  let rects = "";
  for (let i = 0; i < widths.length; i++) {
    const w = Number(widths[i]);
    if (isBar) rects += `<rect x="${x}" y="0" width="${w}" height="40" fill="#000"/>`;
    x += w;
    isBar = !isBar;
  }
  const total = x + quiet;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 40" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:100%;height:38px;display:block">${rects}</svg>`;
}

interface Review {
  id: number;
  book_title: string;
  customer_name: string;
  rating: number;
  comment: string;
  approved: boolean;
}

type CartItem = {
  id: number;
  title: string;
  price: number;
  weight: number;
  costPrice: number;
  stock: number;
  quantity: number;
};

type DragMode = "move" | "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r";

const CROP_HANDLES: { mode: DragMode; cls: string }[] = [
  { mode: "tl", cls: "-top-2.5 -left-2.5 cursor-nwse-resize" },
  { mode: "tr", cls: "-top-2.5 -right-2.5 cursor-nesw-resize" },
  { mode: "bl", cls: "-bottom-2.5 -left-2.5 cursor-nesw-resize" },
  { mode: "br", cls: "-bottom-2.5 -right-2.5 cursor-nwse-resize" },
  { mode: "t", cls: "-top-2.5 left-1/2 -translate-x-1/2 cursor-ns-resize" },
  { mode: "b", cls: "-bottom-2.5 left-1/2 -translate-x-1/2 cursor-ns-resize" },
  { mode: "l", cls: "top-1/2 -left-2.5 -translate-y-1/2 cursor-ew-resize" },
  { mode: "r", cls: "top-1/2 -right-2.5 -translate-y-1/2 cursor-ew-resize" },
];

const urduToRomanMap: Record<string, string> = {
  "ا": "a", "آ": "aa", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s",
  "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z",
  "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh", "ص": "s",
  "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
  "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "o",
  "ہ": "h", "ھ": "h", "ء": "", "ی": "i", "ے": "e", "؟": "", "۔": "",
};

const WISHLIST_KEY = "maktaba-wishlist";
const PDF_FILE_NAME = "Maktaba-Al-Zahra-Book-List.pdf";

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// اردو الف باء کے مطابق ترتیب (زمرہ پہلے، پھر کتاب کا نام)
const urduCollator = new Intl.Collator(["ur", "ar"], { numeric: true });

function sortBooksForList(list: Book[], groupByCategory: boolean): Book[] {
  return [...list].sort((a, b) => {
    if (groupByCategory) {
      const c = urduCollator.compare((a.category || "عمومی").trim(), (b.category || "عمومی").trim());
      if (c !== 0) return c;
    }
    return urduCollator.compare((a.title || "").trim(), (b.title || "").trim());
  });
}

// ---- PDF بنانے کا کوڈ (کسی اضافی لائبریری کے بغیر) ----

// JPEG تصاویر (ہر صفحہ ایک تصویر) سے اصل PDF فائل بناتا ہے
function buildPdfFromJpegs(pages: { data: Uint8Array; width: number; height: number }[]): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const push = (d: Uint8Array | string) => {
    const bytes = typeof d === "string" ? enc.encode(d) : d;
    chunks.push(bytes);
    length += bytes.length;
  };
  const startObj = (n: number) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
  };

  const PW = 595.28;
  const PH = 841.89;
  const n = pages.length;

  push("%PDF-1.4\n");
  startObj(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  startObj(2);
  push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>\nendobj\n`);

  pages.forEach((p, i) => {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imageObj = 5 + i * 3;

    startObj(pageObj);
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
    startObj(contentObj);
    push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);

    startObj(imageObj);
    push(
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.data.length} >>\nstream\n`
    );
    push(p.data);
    push("\nendstream\nendobj\n");
  });

  const xrefStart = length;
  const total = 3 + n * 3;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  return new Blob(chunks as unknown as BlobPart[], { type: "application/pdf" });
}

// متن کو دی گئی چوڑائی میں لائنوں میں توڑتا ہے
function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];

  const lines: string[] = [];
  let current = "";

  const pushLongWord = (word: string) => {
    let part = "";
    for (const ch of word) {
      if (ctx.measureText(part + ch).width > maxWidth && part) {
        lines.push(part);
        part = ch;
      } else {
        part += ch;
      }
    }
    current = part;
  };

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else if (current) {
      lines.push(current);
      current = "";
      if (ctx.measureText(word).width > maxWidth) pushLongWord(word);
      else current = word;
    } else {
      pushLongWord(word);
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

// فہرست کتب کی PDF فائل بناتا ہے۔ صفحہ براؤزر کے canvas پر بنتا ہے (اردو صحیح جڑ کر آتی ہے)
async function buildBooksPdf(list: Book[], groupByCategory: boolean): Promise<Blob> {
  const mainEl = document.querySelector("main");
  const family = getComputedStyle(mainEl || document.body).fontFamily || "Arial, sans-serif";
  try {
    await (document as any).fonts?.load(`26px ${family}`, "کتاب الزھراء");
    await (document as any).fonts?.ready;
  } catch {}

  const W = 1240;
  const H = 1754;
  const M = 60;
  const PAD = 12;
  const TABLE_W = W - M * 2;
  const LINE_H = 40;
  const ROW_PAD_Y = 10;
  const HEAD_H = 60;
  const HEADING_H = 58;
  const TITLE_BLOCK_H = 140;
  const FOOTER_H = 70;
  const FONT = `26px ${family}`;
  const FONT_BOLD = `bold 26px ${family}`;

  const COLS: { label: string; w: number; align: "center" | "right" }[] = [
    { label: "#", w: 70, align: "center" },
    { label: "کتاب کا نام", w: 370, align: "right" },
    { label: "مصنف", w: 240, align: "right" },
    { label: "زمرہ", w: 170, align: "right" },
    { label: "قیمت", w: 160, align: "center" },
    { label: "سٹاک", w: 100, align: "center" },
  ];

  type Row =
    | { kind: "book"; cells: string[][]; h: number; sale: boolean }
    | { kind: "heading"; text: string; h: number };

  // پہلا مرحلہ: ہر قطار کی اونچائی ناپنا اور صفحات میں بانٹنا
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) throw new Error("canvas unavailable");
  mctx.direction = "rtl";

  const sorted = sortBooksForList(list, groupByCategory);
  const categoryCounts = new Map<string, number>();
  sorted.forEach((b) => {
    const key = (b.category || "عمومی").trim();
    categoryCounts.set(key, (categoryCounts.get(key) || 0) + 1);
  });

  const items: Row[] = [];
  let lastCategory: string | null = null;
  let counter = 0;

  sorted.forEach((book) => {
    const cat = (book.category || "عمومی").trim();
    if (groupByCategory && cat !== lastCategory) {
      items.push({ kind: "heading", text: `${cat} — ${categoryCounts.get(cat)} کتابیں`, h: HEADING_H });
      lastCategory = cat;
      counter = 0;
    }
    counter++;

    const texts = [
      String(counter),
      book.title,
      book.author,
      book.category,
      book.price ? Number(book.price).toLocaleString("en-US") : "-",
      book.stock !== undefined && book.stock !== null ? String(book.stock) : "-",
    ];
    const onSale = isOnSale(book);
    const cells = texts.map((text, ci) => {
      mctx.font = ci === 1 ? FONT_BOLD : FONT;
      if (ci === 4 && onSale) return [Number(effectivePrice(book)).toLocaleString("en-US"), `${salePercent(book)}% رعایت`];
      return COLS[ci].align === "center" ? [text] : wrapCanvasText(mctx, text, COLS[ci].w - PAD * 2);
    });
    const maxLines = Math.max(...cells.map((c) => c.length));
    items.push({ kind: "book", cells, h: maxLines * LINE_H + ROW_PAD_Y * 2, sale: onSale });
  });

  const pages: Row[][] = [];
  let current: Row[] = [];
  let y = M + TITLE_BLOCK_H + HEAD_H;
  const limit = H - M - FOOTER_H;

  for (let i = 0; i < items.length; i++) {
    const row = items[i];
    const next = items[i + 1];
    // زمرے کا عنوان صفحے کے آخر میں اکیلا نہ رہ جائے
    const need = row.h + (row.kind === "heading" && next ? next.h : 0);
    if (y + need > limit && current.length > 0) {
      pages.push(current);
      current = [];
      y = M + HEAD_H;
    }
    current.push(row);
    y += row.h;
  }
  pages.push(current);

  // دوسرا مرحلہ: صفحات بنانا
  const dateStr = new Date().toLocaleDateString("en-GB");
  const jpegPages: { data: Uint8Array; width: number; height: number }[] = [];

  for (let p = 0; p < pages.length; p++) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.direction = "rtl";
    ctx.textBaseline = "middle";

    let cy = M;

    if (p === 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#047857";
      ctx.font = `bold 54px ${family}`;
      ctx.fillText("مكتبہ الزھراء", W / 2, cy + 40);
      ctx.fillStyle = "#475569";
      ctx.font = `28px ${family}`;
      ctx.fillText(
        `فہرست کتب — کل ${list.length} کتابیں — ${groupByCategory ? "زمرے اور الف باء کے مطابق" : "الف باء کے مطابق"} — ${dateStr}`,
        W / 2,
        cy + 100
      );
      if (list.some((b) => isOnSale(b))) {
        ctx.fillStyle = "#be123c";
        ctx.font = `bold 26px ${family}`;
        ctx.fillText("🔥 سرخ قیمت والی کتابوں پر رعایت جاری ہے (قیمت رعایت کے بعد کی ہے)", W / 2, cy + 132);
      }
      cy += TITLE_BLOCK_H;
    }

    // ٹیبل کی ہیڈنگ (دائیں سے بائیں)
    let x = W - M;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#cbd5e1";
    for (const col of COLS) {
      ctx.fillStyle = "#047857";
      ctx.fillRect(x - col.w, cy, col.w, HEAD_H);
      ctx.strokeRect(x - col.w, cy, col.w, HEAD_H);
      ctx.fillStyle = "#ffffff";
      ctx.font = FONT_BOLD;
      ctx.textAlign = "center";
      ctx.fillText(col.label, x - col.w / 2, cy + HEAD_H / 2);
      x -= col.w;
    }
    cy += HEAD_H;

    if (list.length === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = FONT;
      ctx.textAlign = "center";
      ctx.fillText("کوئی کتاب موجود نہیں", W / 2, cy + 60);
    }

    let bookIndexOnPage = 0;
    pages[p].forEach((row) => {
      if (row.kind === "heading") {
        ctx.fillStyle = "#d1fae5";
        ctx.fillRect(M, cy, TABLE_W, row.h);
        ctx.strokeStyle = "#6ee7b7";
        ctx.strokeRect(M, cy, TABLE_W, row.h);
        ctx.fillStyle = "#065f46";
        ctx.font = `bold 30px ${family}`;
        ctx.textAlign = "right";
        ctx.fillText(row.text, W - M - PAD * 1.5, cy + row.h / 2);
        cy += row.h;
        bookIndexOnPage = 0;
        return;
      }

      let rx = W - M;
      const zebra = bookIndexOnPage % 2 === 0 ? "#ffffff" : "#f8fafc";
      bookIndexOnPage++;
      COLS.forEach((col, ci) => {
        ctx.fillStyle = zebra;
        ctx.fillRect(rx - col.w, cy, col.w, row.h);
        ctx.strokeStyle = "#cbd5e1";
        ctx.strokeRect(rx - col.w, cy, col.w, row.h);

        ctx.fillStyle = ci === 4 && row.sale ? "#be123c" : "#111827";
        ctx.font = ci === 1 || (ci === 4 && row.sale) ? FONT_BOLD : FONT;
        row.cells[ci].forEach((line, li) => {
          const ly = cy + ROW_PAD_Y + li * LINE_H + LINE_H / 2;
          if (col.align === "center") {
            ctx.textAlign = "center";
            ctx.fillText(line, rx - col.w / 2, ly);
          } else {
            ctx.textAlign = "right";
            ctx.fillText(line, rx - PAD, ly);
          }
        });
        rx -= col.w;
      });
      cy += row.h;
    });

    ctx.fillStyle = "#64748b";
    ctx.font = `22px ${family}`;
    ctx.textAlign = "center";
    ctx.fillText(`صفحہ ${p + 1} / ${pages.length}`, W / 2, H - M + 5);

    const blob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.9);
    });
    jpegPages.push({ data: new Uint8Array(await blob.arrayBuffer()), width: W, height: H });

    // براؤزر کو سانس لینے دیں تاکہ صفحہ اٹکے نہیں
    await new Promise((r) => setTimeout(r, 0));
  }

  return buildPdfFromJpegs(jpegPages);
}

function generateSlugFromTitle(title: string): string {
  let result = "";
  for (const ch of title) {
    if (urduToRomanMap[ch] !== undefined) {
      result += urduToRomanMap[ch];
    } else if (/[a-zA-Z0-9\s]/.test(ch)) {
      result += ch;
    } else if (ch === " ") {
      result += "-";
    }
  }
  return result
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

function makeUniqueSlug(baseSlug: string, allBooks: Book[], excludeId: number | null): string {
  const taken = new Set(
    allBooks.filter((b) => b.id !== excludeId).map((b) => (b.slug || "").toLowerCase())
  );
  if (!baseSlug) baseSlug = "book";
  if (!taken.has(baseSlug)) return baseSlug;
  let counter = 2;
  while (taken.has(`${baseSlug}-${counter}`)) counter++;
  return `${baseSlug}-${counter}`;
}

function calculateDeliveryCharge(weight: number): number {
  if (weight <= 1) return 225;
  const extraKg = Math.ceil(weight - 1);
  return 225 + extraKg * 100;
}

function compressImage(file: File, maxWidth = 1000, quality = 0.75): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("canvas context unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("compression failed"));
              return;
            }
            const newName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
            resolve(new File([blob], newName, { type: "image/jpeg" }));
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => reject(new Error("image load failed"));
      img.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error("file read failed"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

export default function BooksPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-emerald-700 text-xs">لوڈ ہو رہا ہے... / Loading...</div>}>
      <BooksPageInner />
    </Suspense>
  );
}

function BooksPageInner() {
  const searchParams = useSearchParams();

  // ڈارک موڈ اور زبان کے لیے اسٹیٹس (Theme & Lang States)
  const [darkMode, setDarkMode] = useState(false);
  const [lang, setLang] = useState<"ur" | "en">("ur");

  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterAuthor, setFilterAuthor] = useState("");
  const [filterLanguage, setFilterLanguage] = useState("");
  const [filterPriceFrom, setFilterPriceFrom] = useState("");
  const [filterPriceTo, setFilterPriceTo] = useState("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [stockTab, setStockTab] = useState<"all" | "in" | "low" | "out" | "noimg" | "sale" | "new" | "restock">("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [visibleCount, setVisibleCount] = useState(60);
  const [saleTargets, setSaleTargets] = useState<number[] | null>(null);
  const [salePct, setSalePct] = useState("");
  const [saleEnd, setSaleEnd] = useState("");
  const [saleBusy, setSaleBusy] = useState(false);
  const [sortBy, setSortBy] = useState("default");

  // PDF: ڈاؤن لوڈ / شیئر / پرنٹ
  const [showPdfOptions, setShowPdfOptions] = useState(false);
  const [pdfStockOnly, setPdfStockOnly] = useState(true);
  const [pdfGrouped, setPdfGrouped] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPreparing, setPdfPreparing] = useState(false);
  const [pdfMessage, setPdfMessage] = useState<string | null>(null);

  const [books, setBooks] = useState<Book[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [offlineSince, setOfflineSince] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [newLanguage, setNewLanguage] = useState("اردو");
  const [newPrice, setNewPrice] = useState("");
  const [newWeight, setNewWeight] = useState("");
  const [newStock, setNewStock] = useState("");
  const [newCostPrice, setNewCostPrice] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  // تصویر ایڈیٹر (کراپ + گھمانا)
  const [showImageEditor, setShowImageEditor] = useState(false);
  const [editingImageSrc, setEditingImageSrc] = useState<string | null>(null);
  const [editingImageFileName, setEditingImageFileName] = useState<string>("image.jpg");
  const [editorBusy, setEditorBusy] = useState(false);
  const [cropBox, setCropBox] = useState({ x: 0, y: 0, w: 100, h: 100 });
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, box: { x: 0, y: 0, w: 0, h: 0 } });

  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCartModal, setShowCartModal] = useState(false);
  const [cartName, setCartName] = useState("");
  const [cartPhone, setCartPhone] = useState("");
  const [cartAddress, setCartAddress] = useState("");
  const [cartSuccess, setCartSuccess] = useState(false);
  const [cartSubmitting, setCartSubmitting] = useState(false);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewBookTitle, setReviewBookTitle] = useState("");
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [renamingCategory, setRenamingCategory] = useState(false);
  const [categoryRenameValue, setCategoryRenameValue] = useState("");
  const [showCategoryRename, setShowCategoryRename] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const [wishlist, setWishlist] = useState<number[]>([]);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const t = {
    ur: {
      welcomeBanner: "مكتبہ الزھراء میں خوش آمدید — آن لائن اسلامک بک سٹور",
      bannerSub: "اگر مطلوبہ كتاب نظر نہ آئے تو واٹس ایپ پر رابطہ كریں",
      contact: "رابطہ کریں",
      dashboard: "ڈیش بورڈ",
      books: "کتب",
      authors: "مصنفین",
      categories: "زمرے",
      orders: "آرڈرز",
      customers: "کسٹمرز",
      invoices: "بل",
      suppliers: "سپلائرز",
      returns: "واپسی/خراب",
      reviews: "ریویوز",
      lowStock: "کم سٹاک",
      expenses: "اخراجات",
      logout: "لاگ آؤٹ",
      ourBooks: "ہماری کتب 📚",
      subHeading: "تمام کتب اور ان کا سٹاک کیٹلاگ",
      cart: "ٹوکری",
      excel: "ایکسل",
      importing: "درآمد...",
      pdf: "PDF",
      labels: "لیبلز",
      addBook: "نئی کتاب",
      searchPlaceholder: "کتاب یا مصنف تلاش کریں...",
      allCategories: "تمام زمرے",
      allAuthors: "تمام مصنفین",
      more: "مزید",
      wishlist: "پسندیدہ",
      inStock: "In Stock",
      outOfStock: "Out of Stock",
      lowStockLabel: "Low Stock",
      addToCart: "ٹوکری میں ڈالیں",
      review: "ریویو",
      edit: "ترمیم",
      delete: "حذف",
      priceNotSet: "قیمت درج نہیں",
      rupees: "روپے",
      gallery: "گیلری",
      camera: "کیمرہ",
      adjustImage: "تصویر ایڈجسٹ کریں",
      left: "بائیں",
      right: "دائیں",
      fullImage: "پوری تصویر",
      confirm: "تصدیق کریں",
      cancel: "منسوخ",
      save: "شامل کریں",
      update: "ترمیم محفوظ کریں",
      saving: "محفوظ...",
      footerDesc: "آن لائن اسلامک بک سٹور جہاں تمام دینی، علمی وادبی کتب مناسب قیمت پر دستیاب ہیں۔",
      address: "پتہ",
      addressDetails: "مکتبہ الزہراء، نزد جامعہ الحسنین فیصل آباد، پاکستان",
      phone: "رابطہ",
    },
    en: {
      welcomeBanner: "Welcome to Maktaba Al-Zahra — Online Islamic Book Store",
      bannerSub: "Contact on WhatsApp if you cannot find your required book",
      contact: "Contact Us",
      dashboard: "Dashboard",
      books: "Books",
      authors: "Authors",
      categories: "Categories",
      orders: "Orders",
      customers: "Customers",
      invoices: "Invoices",
      suppliers: "Suppliers",
      returns: "Returns",
      reviews: "Reviews",
      lowStock: "Low Stock",
      expenses: "Expenses",
      logout: "Logout",
      ourBooks: "Our Books 📚",
      subHeading: "Catalog of all available books and stock",
      cart: "Cart",
      excel: "Excel",
      importing: "Importing...",
      pdf: "PDF",
      labels: "Labels",
      addBook: "Add Book",
      searchPlaceholder: "Search book or author...",
      allCategories: "All Categories",
      allAuthors: "All Authors",
      more: "More",
      wishlist: "Wishlist",
      inStock: "In Stock",
      outOfStock: "Out of Stock",
      lowStockLabel: "Low Stock",
      addToCart: "Add to Cart",
      review: "Review",
      edit: "Edit",
      delete: "Delete",
      priceNotSet: "Price Not Set",
      rupees: "PKR",
      gallery: "Gallery",
      camera: "Camera",
      adjustImage: "Adjust Image",
      left: "Left",
      right: "Right",
      fullImage: "Full Image",
      confirm: "Confirm",
      cancel: "Cancel",
      save: "Save Book",
      update: "Update Book",
      saving: "Saving...",
      footerDesc: "Online Islamic bookstore offering religious and literary books at affordable prices.",
      address: "Address",
      addressDetails: "Maktaba Al-Zahra, Near Jamia Al-Hasanain, Faisalabad, Pakistan",
      phone: "Contact",
    },
  }[lang];

  function getStockStatus(stock: number) {
    if (stock <= 0) return { label: t.outOfStock, color: "text-rose-700 bg-rose-50 border-rose-200" };
    if (stock <= 5) return { label: t.lowStockLabel, color: "text-amber-700 bg-amber-50 border-amber-200" };
    return { label: t.inStock, color: "text-emerald-700 bg-emerald-50 border-emerald-200" };
  }

  useEffect(() => {
    const authorParam = searchParams.get("author");
    if (authorParam) setFilterAuthor(authorParam);
    const categoryParam = searchParams.get("category");
    if (categoryParam) setFilterCategory(categoryParam);
  }, [searchParams]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(WISHLIST_KEY);
      if (stored) setWishlist(JSON.parse(stored));
    } catch {}
  }, []);

  const toggleWishlist = (id: number) => {
    setWishlist((prev) => {
      const updated = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // ری سٹاک کا ریکارڈ (book_flags): کس کتاب کا سٹاک کب بھرا گیا
  const [restockedAt, setRestockedAt] = useState<Record<string, string>>({});
  const loadRestock = async () => {
    const { data, error } = await supabase.from("book_flags").select("book_id, restocked_at");
    if (error || !data) return;
    const m: Record<string, string> = {};
    (data as { book_id: number; restocked_at: string }[]).forEach((r) => {
      m[String(r.book_id)] = r.restocked_at;
    });
    setRestockedAt(m);
  };

  const fetchBooks = async () => {
    loadRestock();
    // پہلے محفوظ کتابیں فوراً دکھائیں، نئی پیچھے سے آ کر بدل دیں گی
    const cached = cacheGet<Book[]>("maktaba-oc-books");
    if (cached && cached.v.length > 0) {
      setBooks((prev) => (prev.length > 0 ? prev : cached.v));
      setLoaded(true);
    } else {
      setLoaded(false);
    }
    const { data, error } = await fetchAllRows<Book>((a, b) =>
      supabase.from("books").select("*").order("id", { ascending: true }).range(a, b)
    );

    if (error || !data) {
      // آف لائن: آخری بار محفوظ کتب دکھائیں
      const c = cacheGet<Book[]>("maktaba-oc-books");
      if (c) {
        setBooks(c.v);
        setOfflineSince(c.t);
      }
      setLoaded(true);
      return;
    }
    setOfflineSince(null);
    cacheSet("maktaba-oc-books", data);
    warmPages(["/books", "/invoices", "/"]);

    if (data) {
      setBooks(data as Book[]);

      const booksWithoutSlug = (data as Book[]).filter((b) => !b.slug);
      if (booksWithoutSlug.length > 0) {
        const currentBooks = data as Book[];
        await Promise.all(
          booksWithoutSlug.map((b) => {
            const base = generateSlugFromTitle(b.title);
            const unique = makeUniqueSlug(base, currentBooks, b.id);
            return unique ? supabase.from("books").update({ slug: unique }).eq("id", b.id) : null;
          })
        );
        const { data: refreshed } = await fetchAllRows<Book>((a, b) =>
          supabase.from("books").select("*").order("id", { ascending: true }).range(a, b)
        );
        if (refreshed) setBooks(refreshed as Book[]);
      }
    }
    setLoaded(true);
  };

  const fetchReviews = async () => {
    const { data } = await supabase.from("reviews").select("*").eq("approved", true);
    if (data) setReviews(data as Review[]);
  };

  useEffect(() => {
    fetchBooks();
    fetchReviews();
  }, []);

  const getBookRating = (title: string) => {
    const bookReviews = reviews.filter((r) => r.book_title === title);
    if (bookReviews.length === 0) return null;
    const avg = bookReviews.reduce((sum, r) => sum + r.rating, 0) / bookReviews.length;
    return { avg: avg.toFixed(1), count: bookReviews.length };
  };

  const resetAllFilters = () => {
    setSearch("");
    setFilterCategory("");
    setFilterAuthor("");
    setFilterLanguage("");
    setFilterPriceFrom("");
    setFilterPriceTo("");
    setInStockOnly(false);
    setShowWishlistOnly(false);
  };

  const searchIds: Set<any> | null = search.trim()
    ? new Set(searchFilter(books, search, (b) => [b.title || "", b.author || ""]).map((b) => b.id))
    : null;

  const filteredBooks = books.filter((book) => {
    const matchesSearch = searchIds === null || searchIds.has(book.id);
    const matchesCategory = filterCategory ? book.category === filterCategory : true;
    const matchesAuthor = filterAuthor ? book.author === filterAuthor : true;
    const matchesLanguage = filterLanguage ? (book.language || "اردو") === filterLanguage : true;
    const matchesStock = inStockOnly ? (book.stock ?? 0) > 0 : true;
    const matchesWishlist = showWishlistOnly ? wishlist.includes(book.id) : true;

    const price = book.price || 0;
    const minPrice = filterPriceFrom !== "" ? parseFloat(filterPriceFrom) : null;
    const maxPrice = filterPriceTo !== "" ? parseFloat(filterPriceTo) : null;

    const matchesPriceFrom = minPrice === null || price >= minPrice;
    const matchesPriceTo = maxPrice === null || price <= maxPrice;

    return (
      matchesSearch &&
      matchesCategory &&
      matchesAuthor &&
      matchesLanguage &&
      matchesStock &&
      matchesWishlist &&
      matchesPriceFrom &&
      matchesPriceTo
    );
  });

  // PDF کھلتے ہی (یا سٹاک/تمام کا انتخاب بدلتے ہی) فائل پہلے سے تیار ہو جاتی ہے
  // تاکہ شیئر کا بٹن دبانے پر فوراً چلے
  const pdfBooksList = pdfStockOnly ? filteredBooks.filter((b) => (b.stock ?? 0) > 0) : filteredBooks;

  useEffect(() => {
    if (!showPdfOptions) {
      setPdfFile(null);
      setPdfMessage(null);
      setPdfPreparing(false);
      return;
    }

    let cancelled = false;
    setPdfPreparing(true);
    setPdfFile(null);
    setPdfMessage(null);

    const list = pdfStockOnly ? filteredBooks.filter((b) => (b.stock ?? 0) > 0) : filteredBooks;

    buildBooksPdf(list, pdfGrouped)
      .then((blob) => {
        if (!cancelled) setPdfFile(new File([blob], PDF_FILE_NAME, { type: "application/pdf" }));
      })
      .catch(() => {
        if (!cancelled) setPdfMessage("PDF بنانے میں مسئلہ آیا، دوبارہ کوشش کریں");
      })
      .finally(() => {
        if (!cancelled) setPdfPreparing(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPdfOptions, pdfStockOnly, pdfGrouped]);

  const downloadPdfFile = () => {
    if (!pdfFile) return;
    const url = URL.createObjectURL(pdfFile);
    const a = document.createElement("a");
    a.href = url;
    a.download = pdfFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setPdfMessage("✅ PDF ڈاؤن لوڈ ہو گئی");
  };

  const sharePdfFile = async () => {
    if (!pdfFile) return;
    setPdfMessage(null);
    const nav: any = navigator;
    try {
      if (nav.canShare && nav.canShare({ files: [pdfFile] })) {
        await nav.share({ files: [pdfFile], title: "مكتبہ الزھراء - فہرست کتب" });
      } else {
        const url = URL.createObjectURL(pdfFile);
        const a = document.createElement("a");
        a.href = url;
        a.download = pdfFile.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setPdfMessage("اس براؤزر میں سیدھا شیئر ممکن نہیں، فائل ڈاؤن لوڈ ہو گئی ہے۔ اسے واٹس ایپ یا ای میل میں منسلک کر کے بھیج دیں۔");
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setPdfMessage("شیئر نہیں ہو سکا، ڈاؤن لوڈ کر کے بھیج دیں");
      }
    }
  };

  const existingCategories = Array.from(new Set(books.map((b) => b.category)));

  const handleRenameCategory = async () => {
    if (!newCategory || newCategory === "__new__" || categoryRenameValue.trim() === "") return;
    setRenamingCategory(true);
    await supabase
      .from("books")
      .update({ category: categoryRenameValue.trim() })
      .eq("category", newCategory);
    setNewCategory(categoryRenameValue.trim());
    setRenamingCategory(false);
    setShowCategoryRename(false);
    fetchBooks();
  };
  const existingAuthors = Array.from(new Set(books.map((b) => b.author)));
  const existingLanguages = Array.from(new Set(books.map((b) => b.language || "اردو")));

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveError(null);
    setEditingImageFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setEditingImageSrc(ev.target?.result as string);
      setCropBox({ x: 0, y: 0, w: 100, h: 100 });
      setShowImageEditor(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const openEditorForCurrentImage = () => {
    if (!imagePreview) return;
    setEditingImageSrc(imagePreview);
    setEditingImageFileName("image.jpg");
    setCropBox({ x: 0, y: 0, w: 100, h: 100 });
    setShowImageEditor(true);
  };

  const closeImageEditor = () => {
    setShowImageEditor(false);
    setEditingImageSrc(null);
    setCropBox({ x: 0, y: 0, w: 100, h: 100 });
  };

  const rotateImage = async (delta: number) => {
    if (!editingImageSrc || editorBusy) return;
    setEditorBusy(true);
    try {
      const img = await loadImage(editingImageSrc);
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalHeight;
      canvas.height = img.naturalWidth;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((delta * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      setEditingImageSrc(canvas.toDataURL("image/jpeg", 0.92));
      setCropBox({ x: 0, y: 0, w: 100, h: 100 });
    } catch {
    } finally {
      setEditorBusy(false);
    }
  };

  const getEditorPoint = (e: React.MouseEvent | React.TouchEvent, area: HTMLDivElement) => {
    const rect = area.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  };

  const startDrag = (e: React.MouseEvent | React.TouchEvent, mode: DragMode, area: HTMLDivElement) => {
    e.stopPropagation();
    const point = getEditorPoint(e, area);
    setDragMode(mode);
    setDragStart({ x: point.x, y: point.y, box: { ...cropBox } });
  };

  const onDragMove = (e: React.MouseEvent | React.TouchEvent, area: HTMLDivElement) => {
    if (!dragMode) return;
    const point = getEditorPoint(e, area);
    const dx = point.x - dragStart.x;
    const dy = point.y - dragStart.y;
    const start = dragStart.box;
    const minSize = 10;

    let { x, y, w, h } = start;

    if (dragMode === "move") {
      x = Math.max(0, Math.min(100 - start.w, start.x + dx));
      y = Math.max(0, Math.min(100 - start.h, start.y + dy));
    }

    if (dragMode === "tl" || dragMode === "bl" || dragMode === "l") {
      const newX = Math.max(0, Math.min(start.x + start.w - minSize, start.x + dx));
      w = start.w + (start.x - newX);
      x = newX;
    }
    if (dragMode === "tr" || dragMode === "br" || dragMode === "r") {
      w = Math.max(minSize, Math.min(100 - start.x, start.w + dx));
    }
    if (dragMode === "tl" || dragMode === "tr" || dragMode === "t") {
      const newY = Math.max(0, Math.min(start.y + start.h - minSize, start.y + dy));
      h = start.h + (start.y - newY);
      y = newY;
    }
    if (dragMode === "bl" || dragMode === "br" || dragMode === "b") {
      h = Math.max(minSize, Math.min(100 - start.y, start.h + dy));
    }

    setCropBox({ x, y, w, h });
  };

  const endDrag = () => setDragMode(null);

  const handleConfirmImageEdit = async () => {
    if (!editingImageSrc) return;
    setCompressing(true);
    setShowImageEditor(false);
    try {
      const img = await loadImage(editingImageSrc);

      const cropX = (cropBox.x / 100) * img.naturalWidth;
      const cropY = (cropBox.y / 100) * img.naturalHeight;
      const cropW = Math.max(1, (cropBox.w / 100) * img.naturalWidth);
      const cropH = Math.max(1, (cropBox.h / 100) * img.naturalHeight);

      const finalCanvas = document.createElement("canvas");
      finalCanvas.width = Math.round(cropW);
      finalCanvas.height = Math.round(cropH);
      const fCtx = finalCanvas.getContext("2d");
      if (!fCtx) throw new Error("canvas unavailable");
      fCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, finalCanvas.width, finalCanvas.height);

      const blob: Blob = await new Promise((resolve, reject) => {
        finalCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.9);
      });
      const finalFile = new File([blob], editingImageFileName.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
      const compressed = await compressImage(finalFile);
      setImageFile(compressed);
      setImagePreview(URL.createObjectURL(compressed));
    } catch {
      setSaveError("تصویر پر کارروائی نہیں ہو سکی، دوبارہ کوشش کریں");
    } finally {
      setCompressing(false);
      setEditingImageSrc(null);
      setCropBox({ x: 0, y: 0, w: 100, h: 100 });
    }
  };

  const removeCurrentImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setExistingImageUrl(null);
  };

  const handleAddBook = async () => {
    if (newTitle.trim() === "") return;
    setUploading(true);
    setSaveError(null);

    const finalCategory = newCategory === "__new__" ? customCategory.trim() : newCategory;
    let imageUrl = existingImageUrl;

    if (imageFile) {
      const fileName = `${Date.now()}-${imageFile.name}`;
      const { error: uploadError } = await supabase.storage.from("book-covers").upload(fileName, imageFile);
      if (uploadError) {
        setSaveError(`تصویر اپلوڈ نہیں ہو سکی: ${uploadError.message}`);
        setUploading(false);
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("book-covers").getPublicUrl(fileName);
      imageUrl = publicUrlData.publicUrl;
    }

    const baseSlug = newSlug.trim() || generateSlugFromTitle(newTitle);
    const uniqueSlug = makeUniqueSlug(baseSlug, books, editingId);

    const bookData = {
      title: newTitle,
      author: newAuthor || "مكتبہ الزھراء",
      category: finalCategory || "عمومی",
      language: newLanguage || "اردو",
      image_url: imageUrl,
      price: parseFloat(newPrice) || 0,
      weight: parseFloat(newWeight) || 1,
      stock: parseInt(newStock) || 0,
      cost_price: parseFloat(newCostPrice) || 0,
      slug: uniqueSlug,
    };

    const { error: saveErr } = editingId
      ? await supabase.from("books").update(bookData).eq("id", editingId)
      : await supabase.from("books").insert(bookData);

    if (saveErr) {
      setSaveError(`محفوظ نہیں ہو سکا: ${saveErr.message}`);
      setUploading(false);
      return;
    }

    setNewTitle("");
    setNewAuthor("");
    setNewCategory("");
    setCustomCategory("");
    setNewLanguage("اردو");
    setNewPrice("");
    setNewWeight("");
    setNewStock("");
    setNewCostPrice("");
    setNewSlug("");
    setEditingId(null);
    setImageFile(null);
    setImagePreview(null);
    setExistingImageUrl(null);
    setUploading(false);
    setShowModal(false);
    fetchBooks();
  };

  // فلٹر بدلنے پر فہرست دوبارہ شروع سے
  useEffect(() => {
    setVisibleCount(60);
  }, [search, stockTab, sortBy]);

  useEffect(() => {
    try {
      const v = localStorage.getItem("maktaba-books-view");
      if (v === "list" || v === "grid") setViewMode(v);
    } catch {}
  }, []);
  const changeView = (v: "grid" | "list") => {
    setViewMode(v);
    try {
      localStorage.setItem("maktaba-books-view", v);
    } catch {}
  };

  const exportShownCsv = () => {
    const rows = [["عنوان", "مصنف", "زمرہ", "قیمت", "سیل قیمت", "خرید قیمت", "سٹاک"]].concat(
      shownBooks.map((b) => [
        b.title,
        b.author || "",
        b.category || "",
        String(b.price ?? ""),
        String(isOnSale(b) ? b.sale_price ?? "" : ""),
        String(b.cost_price ?? ""),
        String(b.stock ?? 0),
      ])
    );
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "books.csv";
    a.click();
  };

  // سیل لگانا / ختم کرنا
  // فیس بک / واٹس ایپ کے لیے تیار اردو پوسٹ (ڈائیلاگ میں دیکھیں، بدلیں، کاپی کریں)
  const [fbPost, setFbPost] = useState<{ book: Book | null; count?: number; text: string; link: string; linkLine: string; waLine: string; img?: string } | null>(null);
  const [fbCopied, setFbCopied] = useState(false);
  const [fbNote, setFbNote] = useState("");
  const [fbStep, setFbStep] = useState<0 | 1>(0);
  const [fbPosting, setFbPosting] = useState(false);
  const [fbDoneId, setFbDoneId] = useState<string | null>(null);
  const [fbFile, setFbFile] = useState<File | null>(null);
  // تصویر پہلے سے تیار رکھیں تاکہ موبائل پر شیئر کا بٹن فوراً چلے
  useEffect(() => {
    const src = fbPost?.img;
    if (!src) {
      setFbFile(null);
      return;
    }
    let dead = false;
    fetch(src)
      .then((r) => r.blob())
      .then((b) => {
        if (!dead) setFbFile(new File([b], `maktaba-post.${(b.type || "").includes("png") ? "png" : "jpg"}`, { type: b.type || "image/jpeg" }));
      })
      .catch(() => {
        if (!dead) setFbFile(null);
      });
    return () => {
      dead = true;
    };
  }, [fbPost?.img]);
  const openFbPost = (b: Book) => {
    const slug = (b as { slug?: string | null }).slug;
    const link = `${SITE_URL}/books/${slug || encodeURIComponent(b.title)}`;
    const sep = "🌹🌺🌸🌷🌸🌺🌹"; // پھولوں کی بیل (کالی لکیر نہیں)
    const sale = isOnSale(b);
    const lines: string[] = [sale ? "🔥 خصوصی رعایت 🔥" : "✨ منتخب کتاب ✨", sep, `📖 ${b.title}`];
    if (b.author && b.author !== "مكتبہ الزھراء" && b.author !== "مکتبہ الزھراء") lines.push(`✍️ مصنف: ${b.author}`);
    const cat = (b.category || "").trim();
    const lang2 = (b.language || "").trim();
    if (cat) lines.push(`📂 زمرہ: ${cat}`);
    if (lang2) lines.push(`🌐 زبان: ${lang2}`);
    lines.push(sep);
    if (sale) {
      lines.push(`🏷️ ${salePercent(b)}% رعایت`);
      lines.push(`❌ اصل ہدیہ: Rs ${Number(b.price).toLocaleString()}`);
      lines.push(`✅ اب صرف: Rs ${effectivePrice(b).toLocaleString()}`);
      if (b.sale_ends_at) lines.push(`⏰ آخری تاریخ: ${String(b.sale_ends_at).slice(0, 10)}`);
    } else if (Number(b.price) > 0) {
      lines.push(`💰 ہدیہ: Rs ${Number(b.price).toLocaleString()}`);
    }
    lines.push(sep);
    lines.push("🚚 پورے پاکستان میں ڈلیوری");
    lines.push("📲 واٹس ایپ پر آرڈر:");
    lines.push("\u200E03055232889\u200E");
    lines.push(`🛒 ویب سائٹ سے آرڈر:\n${link}`);
    lines.push(sep);
    lines.push("🏛️ مکتبہ الزھراء، فیصل آباد");
    lines.push("اسلامی کتب کا معتبر مرکز");
    lines.push("🤲 دوستوں اور اہلِ خانہ تک پہنچانے کے لیے شیئر ضرور کریں");
    const tag = cat ? ` #${cat.replace(/[\s\-،,]+/g, "_")}` : "";
    lines.push(`#مکتبہ_الزھراء #اسلامی_کتب${tag}`);
    setFbCopied(false);
    setFbNote("");
    setFbStep(0);
    setFbDoneId(null);
    setFbPost({ book: b, text: lines.join("\n"), link, linkLine: `🛒 ویب سائٹ سے آرڈر:\n${link}`, waLine: "", img: b.image_url ? `/api/cover?id=${b.id}` : undefined });
  };
  // کئی کتابوں (یا ایک مصنف کی کتابوں) کی ایک ہی مشترکہ پوسٹ
  const openFbGroupPost = (ids: number[]) => {
    const list = books.filter((b) => ids.includes(b.id));
    if (list.length === 0) return;
    const sep = "🌹🌺🌸🌷🌸🌺🌹"; // پھولوں کی بیل (کالی لکیر نہیں)
    const authors: string[] = Array.from(new Set<string>(list.map((b) => (b.author || "").trim()).filter((a) => a && a !== "مكتبہ الزھراء" && a !== "مکتبہ الزھراء")));
    const oneAuthor = authors.length === 1 && list.every((b) => (b.author || "").trim() === authors[0]) ? authors[0] : "";
    const onSale = list.filter((b) => isOnSale(b));
    const lines: string[] = [onSale.length > 0 ? "🔥 خصوصی رعایت 🔥" : "✨ منتخب کتب ✨", sep];
    if (oneAuthor) lines.push(`✍️ مصنف: ${oneAuthor}`);
    lines.push(`📚 کل کتب: ${list.length}`);
    if (onSale.length > 0) {
      const pcts = onSale.map((b) => salePercent(b));
      const lo = Math.min(...pcts), hi = Math.max(...pcts);
      lines.push(`🏷️ ${lo === hi ? `${hi}%` : `${lo}% سے ${hi}% تک`} رعایت`);
      const ends = onSale.map((b) => (b.sale_ends_at ? String(b.sale_ends_at).slice(0, 10) : "")).filter(Boolean).sort();
      if (ends.length > 0) lines.push(`⏰ آخری تاریخ: ${ends[0]}`);
    }
    lines.push(sep);
    const MAX = 15;
    list.slice(0, MAX).forEach((b, i) => {
      const name = oneAuthor || !b.author ? b.title : `${b.title} (${b.author})`;
      if (isOnSale(b)) {
        lines.push(`${i + 1}. ${name}\n   ❌ Rs ${Number(b.price).toLocaleString()}  ✅ Rs ${effectivePrice(b).toLocaleString()}`);
      } else {
        lines.push(`${i + 1}. ${name}\n   💰 Rs ${Number(b.price).toLocaleString()}`);
      }
    });
    if (list.length > MAX) lines.push(`... اور مزید ${list.length - MAX} کتب`);
    lines.push(sep);
    lines.push("🚚 پورے پاکستان میں ڈلیوری");
    lines.push("📲 واٹس ایپ پر آرڈر:");
    lines.push("\u200E03055232889\u200E");
    const link = oneAuthor ? `${SITE_URL}/shop?author=${encodeURIComponent(oneAuthor)}` : `${SITE_URL}/shop`;
    lines.push(`🛒 تمام کتب یہاں دیکھیں:\n${link}`);
    lines.push(sep);
    lines.push("🏛️ مکتبہ الزھراء، فیصل آباد");
    lines.push("اسلامی کتب کا معتبر مرکز");
    lines.push("🤲 دوستوں اور اہلِ خانہ تک پہنچانے کے لیے شیئر ضرور کریں");
    lines.push(`#مکتبہ_الزھراء #اسلامی_کتب${oneAuthor ? " #" + oneAuthor.replace(/[\s\-،,]+/g, "_") : ""}`);
    setFbCopied(false);
    setFbNote("");
    setFbStep(0);
    setFbDoneId(null);
    const pcts2 = onSale.map((b) => salePercent(b));
    const pctText = pcts2.length === 0 ? "" : Math.min(...pcts2) === Math.max(...pcts2) ? String(Math.max(...pcts2)) : `${Math.min(...pcts2)}-${Math.max(...pcts2)}`;
    const img = `/api/og-multi?ids=${list.slice(0, 4).map((b) => b.id).join(",")}&n=${list.length}${pctText ? `&p=${pctText}` : ""}&plain=1`;
    setFbPost({ book: list.length === 1 ? list[0] : null, count: list.length, text: lines.join("\n"), link, linkLine: `🛒 تمام کتب یہاں دیکھیں:\n${link}`, waLine: "", img });
  };
  const toggleFbLink = (on: boolean) => {
    if (!fbPost) return;
    const has = fbPost.text.includes(fbPost.link);
    let t = fbPost.text;
    if (on && !has) {
      const ls = t.split("\n");
      const i = ls.findIndex((l) => l.startsWith("📲"));
      ls.splice(i >= 0 ? i + 2 : ls.length, 0, fbPost.linkLine);
      t = ls.join("\n");
    } else if (!on && has) {
      t = t.replace(`${fbPost.linkLine}\n`, "").replace(fbPost.linkLine, "");
    }
    setFbPost({ ...fbPost, text: t });
  };
  // ایڈمن پینل سے سیدھی پیج پر پوسٹ (تصویر + متن)
  const postToPage = async () => {
    if (!fbPost || fbPosting) return;
    if (!window.confirm("یہ پوسٹ ابھی آپ کے فیس بک پیج پر شائع ہو جائے گی۔ جاری رکھیں؟")) return;
    setFbPosting(true);
    setFbDoneId(null);
    try {
      const res = await fetch("/api/fb-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: fbPost.text, img: fbPost.img || "" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; postId?: string | null };
      if (data.ok) {
        setFbDoneId(data.postId || "ok");
        flashFbNote("✓ پوسٹ آپ کے پیج پر شائع ہو گئی");
      } else {
        flashFbNote(data.error || "پوسٹ نہیں ہو سکی");
      }
    } catch {
      flashFbNote("رابطہ نہیں ہو سکا، دوبارہ کوشش کریں");
    }
    setFbPosting(false);
  };
  const flashFbNote = (msg: string) => {
    setFbNote(msg);
    setTimeout(() => setFbNote(""), 3500);
  };
  const toPngBlob = async (blob: Blob): Promise<Blob> => {
    if (blob.type === "image/png") return blob;
    const bmp = await createImageBitmap(blob);
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext("2d")?.drawImage(bmp, 0, 0);
    return await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
  };
  const copyFbImage = async () => {
    if (!fbPost?.img) return;
    try {
      const res = await fetch(fbPost.img);
      const blob = await toPngBlob(await res.blob());
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flashFbNote("✓ تصویر کاپی ہو گئی، فیس بک کے پوسٹ باکس میں Ctrl+V دبائیں");
    } catch {
      window.open(fbPost.img, "_blank");
      flashFbNote("تصویر کاپی نہیں ہو سکی۔ نئے ٹیب میں کھل گئی ہے، اس پر دایاں کلک کر کے محفوظ کریں");
    }
  };
  // ایک ہی بٹن، دو مرحلے: پہلے تصویر کاپی، پھر وہی بٹن دوبارہ دبانے پر متن کاپی (گیلری میں کچھ محفوظ نہیں ہوتا)
  const copyFbBoth = async () => {
    if (!fbPost) return;
    if (fbStep === 0 && fbPost.img) {
      try {
        const res = await fetch(fbPost.img);
        const blob = await toPngBlob(await res.blob());
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setFbStep(1);
        flashFbNote("✓ تصویر کاپی ہو گئی۔ فیس بک کے پوسٹ باکس میں paste کریں، پھر یہی بٹن دوبارہ دبا کر متن کاپی کریں۔");
        return;
      } catch {
        flashFbNote("اس براؤزر میں تصویر کاپی نہیں ہو سکی۔ نیچے '📲 فیس بک پر بھیجیں' آزمائیں، یا متن کاپی کر لیں۔");
      }
    }
    await copyFbText();
    setFbStep(0);
    flashFbNote("✓ متن کاپی ہو گیا۔ اب پوسٹ باکس میں متن paste کریں۔");
  };
  // موبائل: فون کے شیئر مینو سے تصویر (گیلری میں محفوظ کیے بغیر) فیس بک ایپ کو بھیجیں؛ متن پہلے ہی کاپی ہو جاتا ہے
  const shareFbNative = async () => {
    if (!fbPost) return;
    try {
      navigator.clipboard.writeText(fbPost.text).catch(() => {});
    } catch {
      /* کاپی نہ ہو تو بھی شیئر چلنے دیں */
    }
    const data: ShareData = { text: fbPost.text, files: fbFile ? [fbFile] : undefined };
    if (!fbFile) {
      flashFbNote("تصویر ابھی تیار ہو رہی ہے، ایک لمحے بعد دوبارہ دبائیں۔");
      return;
    }
    try {
      if (navigator.canShare && navigator.canShare(data)) {
        await navigator.share(data);
      } else {
        flashFbNote("اس براؤزر میں شیئر کی سہولت نہیں۔ نیچے والے بٹن استعمال کریں۔");
      }
    } catch {
      /* صارف نے شیئر منسوخ کر دیا */
    }
  };
  const copyFbLink = async () => {
    if (!fbPost) return;
    try {
      await navigator.clipboard.writeText(fbPost.link);
      flashFbNote("✓ لنک کاپی ہو گیا، اسے پوسٹ کے کمنٹ میں paste کریں");
    } catch {
      window.prompt("لنک کاپی کریں:", fbPost.link);
    }
  };
  const copyFbText = async () => {
    if (!fbPost) return;
    try {
      await navigator.clipboard.writeText(fbPost.text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = fbPost.text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
    }
    setFbCopied(true);
    setTimeout(() => setFbCopied(false), 2500);
  };

  const openSale = (ids: number[]) => {
    const first = books.find((b) => b.id === ids[0]);
    setSalePct(ids.length === 1 && first && isOnSale(first) ? String(salePercent(first)) : "");
    setSaleEnd(ids.length === 1 && first?.sale_ends_at ? String(first.sale_ends_at).slice(0, 10) : "");
    setSaleTargets(ids);
  };
  const applySale = async (clear: boolean) => {
    if (!saleTargets || saleTargets.length === 0) return;
    const pct = Number(salePct);
    if (!clear && (!(pct > 0) || pct >= 100)) {
      alert("رعایت کی فیصد 1 سے 99 کے درمیان لکھیں");
      return;
    }
    setSaleBusy(true);
    const updates = saleTargets
      .map((id) => books.find((b) => b.id === id))
      .filter((b): b is Book => !!b && (clear || Number(b.price) > 0))
      .map((b) => ({
        id: b.id,
        sale_price: clear ? null : Math.max(1, Math.round(Number(b.price) * (1 - pct / 100))),
        sale_ends_at: clear ? null : saleEnd || null,
      }));
    const results = await Promise.all(
      updates.map((u) => supabase.from("books").update({ sale_price: u.sale_price, sale_ends_at: u.sale_ends_at }).eq("id", u.id))
    );
    const failed = results.find((r) => r.error);
    setSaleBusy(false);
    if (failed?.error) {
      alert("سیل محفوظ نہیں ہو سکی: " + failed.error.message + "\n(کیا Supabase میں sale.sql چلائی تھی؟)");
      return;
    }
    setBooks((prev) =>
      prev.map((b) => {
        const u = updates.find((x) => x.id === b.id);
        return u ? { ...b, sale_price: u.sale_price, sale_ends_at: u.sale_ends_at } : b;
      })
    );
    setSaleTargets(null);
  };

  // کارڈ ہی سے سٹاک کم/زیادہ کرنے کا تیز طریقہ
  const quickStock = async (book: Book, delta: number) => {
    const next = Math.max(0, (book.stock ?? 0) + delta);
    if (next === (book.stock ?? 0)) return;
    setBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, stock: next } : b)));
    const { error } = await supabase.from("books").update({ stock: next }).eq("id", book.id);
    if (error) {
      setBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, stock: book.stock } : b)));
      alert("سٹاک محفوظ نہیں ہوا: " + error.message);
    }
  };

  const handleEditClick = (book: Book) => {
    setEditingId(book.id);
    setNewTitle(book.title);
    setNewAuthor(book.author);
    setNewCategory(book.category);
    setNewLanguage(book.language || "اردو");
    setNewPrice(book.price ? book.price.toString() : "");
    setNewWeight(book.weight ? book.weight.toString() : "");
    setNewStock(book.stock ? book.stock.toString() : "");
    setNewCostPrice(book.cost_price ? book.cost_price.toString() : "");
    setNewSlug(book.slug || generateSlugFromTitle(book.title));
    setExistingImageUrl(book.image_url || null);
    setImagePreview(book.image_url || null);
    setImageFile(null);
    setSaveError(null);
    setShowModal(true);
  };

  const handleDeleteBook = async (id: number) => {
    await supabase.from("books").delete().eq("id", id);
    setConfirmDeleteId(null);
    fetchBooks();
  };

  const handleExcelImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const data = event.target?.result;
      const workbook = XLSX.read(data, { type: "binary" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

      const usedSlugsThisBatch: string[] = [];

      const booksToInsert = [];
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const title = row[0];
        const author = row[1];
        const price = row[2];
        const category = row[3];
        const language = row[4];
        if (!title || typeof title !== "string" || title.trim() === "") continue;

        const base = generateSlugFromTitle(title.toString().trim() + (author ? " " + author.toString().trim() : ""));
        const combinedExisting = books.map((b) => ({ id: b.id, slug: b.slug || "" } as Book));
        let slug = makeUniqueSlug(base, combinedExisting, null);
        while (usedSlugsThisBatch.includes(slug)) {
          slug = makeUniqueSlug(slug, [{ id: -1, slug } as Book], null);
        }
        usedSlugsThisBatch.push(slug);

        booksToInsert.push({
          title: title.toString().trim(),
          author: author ? author.toString().trim() : "مكتبہ الزھراء",
          category: category && category.toString().trim() !== "" ? category.toString().trim() : "عمومی",
          language: language ? language.toString().trim() : "اردو",
          price: typeof price === "number" ? price : parseFloat(price) || 0,
          weight: 1,
          stock: 0,
          slug,
        });
      }

      if (booksToInsert.length > 0) {
        const { error } = await supabase.from("books").insert(booksToInsert);
        if (error) {
          setImportResult(`خرابی: ${error.message}`);
        } else {
          setImportResult(`✅ ${booksToInsert.length} کتابیں کامیابی سے شامل ہو گئیں`);
          fetchBooks();
        }
      } else {
        setImportResult("کوئی کتاب نہیں ملی، فائل چیک کریں");
      }
      setImporting(false);
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  const addToCart = (book: Book) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.id === book.id);
      if (existing) {
        if (existing.quantity >= (book.stock || 0)) return prev;
        return prev.map((item) =>
          item.id === book.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          id: book.id,
          title: book.title,
          price: effectivePrice(book) || book.price || 0,
          weight: book.weight || 1,
          costPrice: book.cost_price || 0,
          stock: book.stock || 0,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQuantity = (id: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== id) return item;
          const newQty = item.quantity + delta;
          if (newQty <= 0) return null;
          if (newQty > item.stock) return item;
          return { ...item, quantity: newQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const removeFromCart = (id: number) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cartTotalWeight = cart.reduce((sum, item) => sum + item.weight * item.quantity, 0);
  const cartDeliveryCharge = cart.length > 0 ? calculateDeliveryCharge(cartTotalWeight) : 0;
  const cartTotalBill = cartSubtotal + cartDeliveryCharge;

  const sendCartToWhatsApp = () => {
    const itemsList = cart
      .map((item) => `📚 ${item.title} — تعداد: ${item.quantity} — Rs ${item.price * item.quantity}`)
      .join("\n");

    const message = `السلام علیکم، میں نے آرڈر کیا ہے:

${itemsList}

👤 نام: ${cartName}
📞 فون: ${cartPhone}
📍 پتہ: ${cartAddress}

💰 کتابوں کی مجموعی قیمت: ${cartSubtotal} روپے
🚚 ڈیلیوری چارجز: ${cartDeliveryCharge} روپے
💵 کل بل: ${cartTotalBill} روپے`;

    const whatsappUrl = `https://wa.me/923055232889?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, "_blank");
  };

  const handleSubmitCartOrder = async () => {
    if (cartName.trim() === "" || cartPhone.trim() === "" || cart.length === 0) return;
    setCartSubmitting(true);

    const orderGroup = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const orderRows = cart.map((item, index) => ({
      book_title: item.title,
      customer_name: cartName,
      customer_phone: cartPhone,
      customer_address: cartAddress,
      status: "نیا",
      book_price: item.price * item.quantity,
      cost_price: item.costPrice * item.quantity,
      delivery_charge: index === 0 ? cartDeliveryCharge : 0,
      total_amount: index === 0 ? cartTotalBill : item.price * item.quantity,
      quantity: item.quantity,
      order_group: orderGroup,
    }));

    await supabase.from("orders").insert(orderRows);

    for (const item of cart) {
      const { data: freshBook } = await supabase
        .from("books")
        .select("stock")
        .eq("id", item.id)
        .single();
      const liveStock = freshBook?.stock ?? item.stock;
      const newStockValue = Math.max(0, liveStock - item.quantity);
      await supabase.from("books").update({ stock: newStockValue }).eq("id", item.id);
    }

    fetchBooks();
    setCartSubmitting(false);
    setCartSuccess(true);
  };

  const closeCartModal = () => {
    setShowCartModal(false);
    if (cartSuccess) {
      setCart([]);
      setCartName("");
      setCartPhone("");
      setCartAddress("");
      setCartSuccess(false);
    }
  };

  const handleReviewClick = (title: string) => {
    setReviewBookTitle(title);
    setReviewName("");
    setReviewRating(5);
    setReviewComment("");
    setReviewSuccess(false);
    setShowReviewModal(true);
  };

  const handleSubmitReview = async () => {
    if (reviewName.trim() === "" || reviewComment.trim() === "") return;
    setReviewSubmitting(true);
    await supabase.from("reviews").insert({
      book_title: reviewBookTitle,
      customer_name: reviewName,
      rating: reviewRating,
      comment: reviewComment,
      approved: false,
    });
    setReviewSubmitting(false);
    setReviewSuccess(true);
  };

  // فہرست پرنٹ کرنے کا فنکشن
  const handleDownloadPDF = (stockOnly: boolean, grouped: boolean) => {
    const filtered = stockOnly ? filteredBooks.filter((b) => (b.stock ?? 0) > 0) : filteredBooks;
    const booksForPdf = sortBooksForList(filtered, grouped);

    const counts = new Map<string, number>();
    booksForPdf.forEach((b) => {
      const key = (b.category || "عمومی").trim();
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    let lastCat: string | null = null;
    let counter = 0;
    const rows = booksForPdf
      .map((book) => {
        const cat = (book.category || "عمومی").trim();
        let heading = "";
        if (grouped && cat !== lastCat) {
          heading = `<tr><td colspan="6" style="padding:8px;border:1px solid #6ee7b7;background:#d1fae5;color:#065f46;font-weight:bold;">${escapeHtml(cat)} — ${counts.get(cat)} کتابیں</td></tr>`;
          lastCat = cat;
          counter = 0;
        }
        counter++;
        return `${heading}
        <tr style="break-inside:avoid;">
          <td style="padding:8px;border:1px solid #ccc;text-align:center;">${counter}</td>
          <td style="padding:8px;border:1px solid #ccc;">${escapeHtml(book.title)}</td>
          <td style="padding:8px;border:1px solid #ccc;">${escapeHtml(book.author)}</td>
          <td style="padding:8px;border:1px solid #ccc;">${escapeHtml(book.category)}</td>
          <td style="padding:8px;border:1px solid #ccc;text-align:center;">${
            isOnSale(book)
              ? `<s style="color:#94a3b8">${book.price}</s><br/><b style="color:#be123c">${effectivePrice(book)}</b><br/><span style="color:#be123c;font-size:11px;font-weight:bold">${salePercent(book)}% رعایت</span>`
              : book.price || "-"
          }</td>
          <td style="padding:8px;border:1px solid #ccc;text-align:center;">${book.stock ?? "-"}</td>
        </tr>`;
      })
      .join("");

    const html = `
      <html dir="${lang === "ur" ? "rtl" : "ltr"}" lang="${lang}">
        <head>
          <meta charset="UTF-8" />
          <title>مكتبہ الزھراء - فہرست کتب</title>
          <style>
            body { font-family: Arial, "Noto Nastaliq Urdu", sans-serif; padding: 24px; }
            h1 { text-align: center; color: #047857; }
            p { text-align: center; color: #555; margin-top: 4px; }
            table { width: 100%; border-collapse: collapse; margin-top: 24px; font-size: 14px; }
            th { background: #047857; color: white; padding: 8px; border: 1px solid #ccc; }
          </style>
        </head>
        <body>
          <h1>مكتبہ الزھراء</h1>
          <p>فہرست کتب — کل ${booksForPdf.length} کتابیں</p>
          ${booksForPdf.some((b) => isOnSale(b)) ? '<p style="color:#be123c;font-weight:bold">🔥 سرخ قیمت والی کتابوں پر رعایت جاری ہے</p>' : ""}
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>کتاب کا نام</th>
                <th>مصنف</th>
                <th>زمرہ</th>
                <th>قیمت</th>
                <th>سٹاک</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </body>
      </html>`;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 300);
    }
  };

  const handlePrintLabels = (booksToPrint: Book[]) => {
    if (booksToPrint.length === 0) return;

    const labelsHtml = booksToPrint
      .map(
        (b) => `
        <div class="label">
          <div class="label-title">${b.title}</div>
          <div class="label-author">${b.author}</div>
          <div class="label-barcode">${code128Svg(b.barcode || "MZ" + b.id)}</div>
          <div class="label-code">${b.barcode || "MZ" + b.id}</div>
        </div>`
      )
      .join("");

    const html = `
      <html dir="${lang === "ur" ? "rtl" : "ltr"}" lang="${lang}">
        <head>
          <meta charset="UTF-8" />
          <title>لیبلز پرنٹ</title>
          <style>
            body { font-family: Arial, "Noto Nastaliq Urdu", sans-serif; margin: 0; padding: 12px; }
            .labels-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
            .label { border: 1px dashed #999; border-radius: 6px; padding: 10px 6px; text-align: center; break-inside: avoid; }
            .label-title { font-weight: bold; font-size: 13px; line-height: 1.3; }
            .label-author { font-size: 10px; color: #555; margin-top: 3px; }
            .label-price { font-size: 14px; color: #047857; font-weight: bold; margin-top: 5px; }
            .label-barcode { margin: 8px auto 0; direction: ltr; width: 100px; }
            .label-barcode svg { width: 100px !important; height: 30px !important; }
            .label-code { font-size: 9px; color: #333; margin-top: 2px; direction: ltr; letter-spacing: 1px; }
          </style>
        </head>
        <body>
          <div class="labels-grid">${labelsHtml}</div>
        </body>
      </html>`;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 300);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setBulkCategory("");
  };

  const handleBulkCategoryChange = async () => {
    if (selectedIds.length === 0 || !bulkCategory) return;
    setBulkProcessing(true);
    await supabase.from("books").update({ category: bulkCategory }).in("id", selectedIds);
    setBulkProcessing(false);
    clearSelection();
    fetchBooks();
  };

  const handleBulkDeleteConfirmed = async () => {
    setBulkProcessing(true);
    await supabase.from("books").delete().in("id", selectedIds);
    setBulkProcessing(false);
    setConfirmBulkDelete(false);
    clearSelection();
    fetchBooks();
  };

  const menuItems = buildMenu("/books", lang);

  const hasActiveFilters =
    search ||
    filterCategory ||
    filterAuthor ||
    filterLanguage ||
    filterPriceFrom ||
    filterPriceTo ||
    inStockOnly ||
    showWishlistOnly;

  const dupKey = (t: string) => normalizeUrdu(t || "").replace(/[^\p{L}\p{N}]/gu, "");
  const dupCounts = new Map<string, number>();
  books.forEach((b) => {
    const k = dupKey(b.title);
    if (k) dupCounts.set(k, (dupCounts.get(k) || 0) + 1);
  });
  const isDup = (b: Book) => (dupCounts.get(dupKey(b.title)) || 0) > 1;
  const dupTotal = books.filter((b) => isDup(b)).length;

  // نئی کتب: تازہ ترین 30؛ ری سٹاک: پچھلے 14 دن میں سٹاک بھری گئی (سٹاک میں موجود)
  const newSet = new Set(
    [...books]
      .filter((b) => (b.stock ?? 0) > 0)
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, 30)
      .map((b) => String(b.id))
  );
  const restockCut = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const restockTime = (b: Book) => {
    const t = restockedAt[String(b.id)];
    return t ? new Date(t).getTime() : 0;
  };
  const restockSet = new Set(books.filter((b) => (b.stock ?? 0) > 0 && restockTime(b) >= restockCut).map((b) => String(b.id)));

  const shownBooks = (() => {
    const list = filteredBooks.filter((b) => {
      const st = b.stock ?? 0;
      if (stockTab === "in") return st > 5;
      if (stockTab === "low") return st > 0 && st <= 5;
      if (stockTab === "out") return st <= 0;
      if (stockTab === "noimg") return !b.image_url;
      if (stockTab === "sale") return isOnSale(b);
      if (stockTab === "new") return newSet.has(String(b.id));
      if (stockTab === "restock") return restockSet.has(String(b.id));
      return true;
    });
    const arr = [...list];
    if (sortBy === "new" && stockTab === "restock") arr.sort((a, b) => restockTime(b) - restockTime(a));
    else if (sortBy === "new") arr.sort((a, b) => Number(b.id) - Number(a.id));
    else if (sortBy === "name") arr.sort((a, b) => String(a.title).localeCompare(String(b.title), "ur"));
    else if (sortBy === "priceAsc") arr.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    else if (sortBy === "priceDesc") arr.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    else if (sortBy === "stock") arr.sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
    // ڈبل کتابیں سب سے اوپر، ایک ہی نام والی ساتھ ساتھ
    const dups = arr.filter((b) => isDup(b));
    dups.sort((a, b) => dupKey(a.title).localeCompare(dupKey(b.title)) || Number(a.id) - Number(b.id));
    return [...dups, ...arr.filter((b) => !isDup(b))];
  })();
  const statTotal = books.length;
  const statIn = books.filter((b) => (b.stock ?? 0) > 5).length;
  const statLow = books.filter((b) => (b.stock ?? 0) > 0 && (b.stock ?? 0) <= 5).length;
  const statOut = books.filter((b) => (b.stock ?? 0) <= 0).length;
  const statNoImg = books.filter((b) => !b.image_url).length;
  const statValue = books.reduce((s2, b) => s2 + (Number(b.price) || 0) * (b.stock ?? 0), 0);
  const softBtn = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800"
    : "bg-white border-slate-100 text-slate-600 hover:bg-emerald-50/50 shadow-[0_1px_8px_rgba(15,23,42,0.05)]";
  const fieldCls = darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)]";

  return (
    <main
      dir={lang === "ur" ? "rtl" : "ltr"}
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        darkMode ? "bg-slate-950 text-slate-100" : "bg-gradient-to-b from-emerald-50/70 via-slate-50 to-slate-50 text-slate-800"
      }`}
    >
      {/* 1. فلوٹنگ WhatsApp بٹن */}
      <a
        href="https://wa.me/923055232889?text=%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85%20%D8%B9%D9%84%DB%8C%DA%A9%D9%85%D8%8C%20%D9%85%DA%98%DB%8C%D8%AF%20%D9%85%D8%B9%D9%84%D9%88%D9%85%D8%A7%D8%AA%20%DA%86%D8%A7%DB%81%DB%8C%DB%9C"
        target="_blank"
        rel="noopener noreferrer"
        className={`fixed bottom-6 ${lang === "ur" ? "left-6" : "right-6"} z-50 bg-emerald-600 hover:bg-emerald-700 text-white p-3.5 rounded-full shadow-lg transition transform hover:scale-105 flex items-center justify-center group`}
        title={t.contact}
      >
        <MessageCircle size={24} />
        <span className="max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-xs transition-all duration-300 ease-in-out text-xs font-semibold pr-0 group-hover:pr-2">
          {t.contact}
        </span>
      </a>

      {/* اوپر کا بینر و نائٹ/لینگویج سوئچ */}
      <div className={`${darkMode ? "bg-emerald-950" : "bg-gradient-to-l from-emerald-700 to-teal-600"} text-white text-xs py-2 px-4 flex flex-col md:flex-row items-center justify-between gap-2 text-center font-medium`}>
        <div className="flex-1 flex items-center justify-center gap-2 flex-wrap">
          <span>{t.welcomeBanner}</span>
          <span className="hidden md:inline">•</span>
          <span>{t.bannerSub}</span>
          <span className="hidden md:inline">•</span>
          <a href="https://wa.me/923055232889" target="_blank" className="font-bold underline hover:text-emerald-200">
            WA: 03055232889
          </a>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white transition flex items-center gap-1 text-[11px] px-2"
            title="Toggle Dark/Light Mode"
          >
            {darkMode ? <Sun size={14} /> : <Moon size={14} />}
            <span>{darkMode ? "Light" : "Dark"}</span>
          </button>

          <button
            onClick={() => setLang(lang === "ur" ? "en" : "ur")}
            className="p-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white transition flex items-center gap-1 text-[11px] px-2 font-bold"
            title="Switch Language"
          >
            <Globe size={14} />
            <span>{lang === "ur" ? "English" : "اردو"}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-1">
        {mobileMenuOpen && (
          <div onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden" />
        )}

        {/* Sidebar */}
        <aside
          className={`w-60 min-h-screen md:h-screen md:sticky md:top-0 border-r border-l ${
            darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
          } p-4 flex flex-col fixed inset-y-0 ${lang === "ur" ? "right-0" : "left-0"} z-50 flex-shrink-0 transform transition-transform duration-300 shadow-sm ${
            mobileMenuOpen ? "translate-x-0" : lang === "ur" ? "translate-x-full md:translate-x-0" : "-translate-x-full md:translate-x-0"
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <div className="flex items-center gap-2.5">
              <img src="/logo.jpg" alt="logo" className="w-9 h-9 rounded-2xl object-cover ring-2 ring-emerald-200" />
              <h1 className={`text-base font-bold ${darkMode ? "text-white" : "text-slate-800"}`}>مكتبہ الزھراء</h1>
            </div>
            <button onClick={() => setMobileMenuOpen(false)} className="md:hidden text-slate-400 hover:text-slate-600">
              <X size={20} />
            </button>
          </div>

          <nav className="mt-6 space-y-1 flex-1 overflow-y-auto pl-1">
            <p className="text-slate-400 text-[11px] font-semibold px-2 mb-1">{t.books}</p>
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-normal transition-all ${
                    item.active
                      ? darkMode
                        ? "bg-emerald-900/40 text-emerald-300"
                        : "bg-emerald-50 text-emerald-700"
                      : darkMode
                      ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  }`}
                >
                  <Icon size={15} className={item.active ? "text-emerald-500" : "text-slate-300"} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className={`border-t ${darkMode ? "border-slate-800" : "border-slate-100"} pt-3 mt-2 space-y-2`}>
            <button
              onClick={() => {
                document.cookie = "maktaba-auth=; path=/; max-age=0";
                window.location.href = "/login";
              }}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg w-full text-xs font-medium text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
            >
              <LogOut size={16} /> {t.logout}
            </button>
            <p className="text-slate-500 text-[10px] text-center">مكتبہ الزھراء © 2026</p>
          </div>
        </aside>

        {/* الگ سائیڈ فلٹر پینل */}
        {showFilterSidebar && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity" onClick={() => setShowFilterSidebar(false)} />
            <div className={`relative w-80 ${darkMode ? "bg-slate-900 text-white" : "bg-white text-slate-800"} min-h-full p-5 shadow-xl flex flex-col z-10 overflow-y-auto border-r border-slate-200`}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Filter size={16} /> کسٹم فلٹرز
                </h3>
                <button onClick={() => setShowFilterSidebar(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={18} />
                </button>
              </div>

              <div className="mt-5 space-y-4 flex-1 text-xs">
                <div>
                  <label className="font-semibold mb-1.5 block">قیمت حد (Rs)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder="کم سے کم"
                      value={filterPriceFrom}
                      onChange={(e) => setFilterPriceFrom(e.target.value)}
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                    <span className="text-slate-400">-</span>
                    <input
                      type="number"
                      placeholder="زیادہ سے زیادہ"
                      value={filterPriceTo}
                      onChange={(e) => setFilterPriceTo(e.target.value)}
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold mb-1.5 block">زبان (Language)</label>
                  <select
                    value={filterLanguage}
                    onChange={(e) => setFilterLanguage(e.target.value)}
                    className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                  >
                    <option value="">تمام زبانیں</option>
                    <option value="اردو">اردو</option>
                    <option value="عربی">عربی</option>
                    <option value="انگلش">English</option>
                    <option value="فارسی">فارسی</option>
                    {existingLanguages.map(
                      (langItem) =>
                        !["اردو", "عربی", "انگلش", "فارسی"].includes(langItem) && (
                          <option key={langItem} value={langItem}>{langItem}</option>
                        )
                    )}
                  </select>
                </div>

                <div className="pt-1">
                  <label className="flex items-center gap-2 font-medium cursor-pointer border border-emerald-500/20 bg-emerald-500/10 p-2.5 rounded-lg">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    صرف سٹاک میں موجود
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => setShowFilterSidebar(false)}
                  className="flex-1 rounded-lg bg-emerald-600 text-white py-2 text-xs font-semibold hover:bg-emerald-700 transition"
                >
                  لاگو کریں
                </button>
                <button
                  onClick={resetAllFilters}
                  className="rounded-lg border border-slate-200 bg-slate-50 text-slate-600 px-3 py-2 text-xs font-medium hover:bg-slate-100 transition"
                >
                  ریسیٹ
                </button>
              </div>
            </div>
          </div>
        )}

        <section className="flex-1 min-w-0 p-4 md:p-6 max-w-7xl mx-auto pb-28">
          {/* Mobile Header */}
          <div className={`flex items-center justify-between md:hidden mb-4 p-3 rounded-xl border ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`}>
            <button onClick={() => setMobileMenuOpen(true)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
              <Menu size={20} />
            </button>
            <h1 className="text-sm font-bold text-slate-800">مكتبہ الزھراء</h1>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className={`text-xl md:text-2xl font-extrabold ${darkMode ? "text-white" : "text-slate-900"}`}>{t.ourBooks}</h2>
              <p className="text-xs text-slate-400 mt-0.5">{t.subHeading}</p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setShowCartModal(true)}
                className={`relative flex items-center gap-1.5 rounded-xl px-3.5 py-2 border transition text-xs font-semibold ${
                  softBtn
                }`}
              >
                <ShoppingCart size={15} className="text-emerald-600" />
                {t.cart}
                {cartCount > 0 && (
                  <span className="bg-rose-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center -mr-1">
                    {cartCount}
                  </span>
                )}
              </button>

              <label className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 border transition cursor-pointer text-xs font-semibold ${
                softBtn
              }`}>
                <FileSpreadsheet size={15} className="text-emerald-600" />
                {importing ? t.importing : t.excel}
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelImport} disabled={importing} className="hidden" />
              </label>

              <button
                onClick={() => setShowPdfOptions(true)}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 border transition text-xs font-semibold ${
                  softBtn
                }`}
              >
                <FileDown size={15} />
                {t.pdf}
              </button>

              <button
                onClick={() => handlePrintLabels(filteredBooks)}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 border transition text-xs font-semibold ${
                  softBtn
                }`}
              >
                <Printer size={15} />
                {t.labels}
              </button>

              <button
                onClick={() => {
                  setEditingId(null);
                  setNewTitle("");
                  setNewAuthor("");
                  setNewCategory("");
                  setNewLanguage("اردو");
                  setNewPrice("");
                  setNewWeight("");
                  setNewStock("");
                  setNewCostPrice("");
                  setNewSlug("");
                  setImageFile(null);
                  setImagePreview(null);
                  setExistingImageUrl(null);
                  setSaveError(null);
                  setShowModal(true);
                }}
                className="flex items-center gap-1.5 rounded-xl px-4 py-2 bg-gradient-to-l from-emerald-600 to-teal-500 text-white hover:opacity-90 transition shadow-md shadow-emerald-600/20 text-xs font-bold"
              >
                <Plus size={15} />
                <span>{t.addBook}</span>
              </button>
            </div>
          </div>

          {importResult && (
            <div className="mb-4 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs px-3.5 py-2">
              {importResult}
            </div>
          )}

          {/* کتب کا خلاصہ */}
          <div className="mb-5 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
            {[
              { key: "all", label: "کل کتب", value: String(statTotal), tone: "bg-emerald-50 text-emerald-600", icon: "📚" },
              { key: "in", label: "سٹاک میں", value: String(statIn), tone: "bg-sky-50 text-sky-600", icon: "✅" },
              { key: "low", label: "کم سٹاک", value: String(statLow), tone: "bg-amber-50 text-amber-600", icon: "⚠️" },
              { key: "out", label: "ختم", value: String(statOut), tone: "bg-rose-50 text-rose-500", icon: "⛔" },
              { key: "noimg", label: "تصویر کے بغیر", value: String(statNoImg), tone: "bg-violet-50 text-violet-600", icon: "🖼️" },
              { key: "new", label: "نئی کتب", value: String(newSet.size), tone: "bg-emerald-50 text-emerald-700", icon: "🆕" },
              { key: "restock", label: "ری سٹاک (14 دن)", value: String(restockSet.size), tone: "bg-sky-50 text-sky-700", icon: "🔄" },
              { key: "value", label: "سٹاک کی مالیت", value: "Rs " + Math.round(statValue).toLocaleString("en-US"), tone: "bg-teal-50 text-teal-600", icon: "💰" },
            ].map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => c.key !== "value" && setStockTab(c.key as "all" | "in" | "low" | "out" | "noimg" | "sale" | "new" | "restock")}
                className={`text-start rounded-3xl border p-3.5 transition-all hover:-translate-y-0.5 ${
                  darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.05)]"
                } ${stockTab === c.key ? "ring-2 ring-emerald-300" : ""}`}
              >
                <span className={`inline-flex w-9 h-9 items-center justify-center rounded-2xl text-base ${c.tone}`}>{c.icon}</span>
                <p className={`mt-2 text-base md:text-lg font-extrabold truncate ${darkMode ? "text-white" : "text-slate-900"}`} dir="ltr" style={{ textAlign: lang === "ur" ? "right" : "left" }}>
                  {c.value}
                </p>
                <p className="text-[11px] text-slate-400">{c.label}</p>
              </button>
            ))}
          </div>

          {/* فلٹرز سیکشن */}
          <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`lg:col-span-2 rounded-xl border p-2.5 text-xs transition ${fieldCls}`}
            />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className={`rounded-xl border p-2.5 text-xs transition ${fieldCls}`}
            >
              <option value="">{t.allCategories}</option>
              {existingCategories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <select
              value={filterAuthor}
              onChange={(e) => setFilterAuthor(e.target.value)}
              className={`rounded-xl border p-2.5 text-xs transition ${fieldCls}`}
            >
              <option value="">{t.allAuthors}</option>
              {existingAuthors.map((author) => (
                <option key={author} value={author}>{author}</option>
              ))}
            </select>

            <div className="flex gap-2">
              <button
                onClick={() => setShowFilterSidebar(true)}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-medium transition ${softBtn}`}
              >
                <Filter size={14} /> {t.more}
              </button>

              <button
                onClick={() => setShowWishlistOnly((v) => !v)}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs transition font-medium ${
                  showWishlistOnly
                    ? "bg-rose-50 border-rose-300 text-rose-600"
                    : darkMode
                    ? "bg-slate-900 border-slate-800 text-slate-300"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                <Heart size={14} className={showWishlistOnly ? "fill-rose-500" : ""} />
                {t.wishlist}
              </button>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "سب"],
                  ["in", "سٹاک میں"],
                  ["low", "کم سٹاک"],
                  ["out", "ختم"],
                  ["noimg", "تصویر نہیں"],
                  ["sale", "🔥 سیل پر"],
                  ["new", "🆕 نئی"],
                  ["restock", "🔄 ری سٹاک"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setStockTab(k)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                    stockTab === k
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : darkMode
                      ? "bg-slate-900 border-slate-800 text-slate-300"
                      : "bg-white border-slate-100 text-slate-500 hover:bg-emerald-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className={`flex rounded-xl border overflow-hidden ${darkMode ? "border-slate-800" : "border-slate-100 bg-white"}`}>
              <button onClick={() => changeView("grid")} className={`px-3 py-2 text-[11px] font-semibold ${viewMode === "grid" ? "bg-emerald-600 text-white" : "text-slate-500"}`}>▦ کارڈز</button>
              <button onClick={() => changeView("list")} className={`px-3 py-2 text-[11px] font-semibold ${viewMode === "list" ? "bg-emerald-600 text-white" : "text-slate-500"}`}>☰ فہرست</button>
            </div>
            <button
              onClick={() => setSelectedIds(shownBooks.map((b) => b.id))}
              className={`px-3 py-2 rounded-xl text-[11px] font-semibold border transition ${softBtn}`}
            >
              ☑ سب منتخب
            </button>
            <button onClick={exportShownCsv} className={`px-3 py-2 rounded-xl text-[11px] font-semibold border transition ${softBtn}`}>
              ⬇ CSV
            </button>
            <button
              onClick={() => shownBooks.length > 0 && openSale(shownBooks.map((b) => b.id))}
              className="px-3 py-2 rounded-xl text-[11px] font-bold bg-gradient-to-l from-rose-500 to-orange-400 text-white shadow-md shadow-rose-500/20 hover:opacity-90 transition"
              title="موجودہ فہرست کی تمام کتب پر سیل"
            >
              🔥 موجودہ فہرست پر سیل ({shownBooks.length})
            </button>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${fieldCls}`}
            >
              <option value="default">ترتیب: ڈیفالٹ</option>
              <option value="new">نئی کتب پہلے</option>
              <option value="name">نام کے مطابق</option>
              <option value="priceAsc">قیمت: کم سے زیادہ</option>
              <option value="priceDesc">قیمت: زیادہ سے کم</option>
              <option value="stock">سٹاک: کم پہلے</option>
            </select>
          </div>

          {offlineSince !== null && (
            <div className="mb-3 rounded-xl bg-slate-800 text-white text-xs px-3 py-2">
              📴 آف لائن — یہ کتابیں آخری بار ({new Date(offlineSince).toLocaleString("en-GB")}) محفوظ ہوئی تھیں۔ تبدیلی/اضافہ نیٹ آنے پر کریں۔
            </div>
          )}

          {dupTotal > 0 && (
            <div className="mb-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2">
              🔎 {dupTotal} کتابیں ڈبل ہیں (سرخ "ڈبل" نشان) — وہ فہرست میں سب سے اوپر ہیں، ایک نام والی ساتھ ساتھ۔
            </div>
          )}

          {hasActiveFilters && (
            <div className="mb-4 flex items-center gap-2 text-xs text-slate-500">
              <span>{filteredBooks.length} نتائج ملے</span>
              <span>•</span>
              <button onClick={resetAllFilters} className="text-emerald-600 hover:underline">
                تمام فلٹرز صاف کریں
              </button>
            </div>
          )}

          {/* کتب کارڈز گرڈ */}
          {!loaded ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className={`h-64 rounded-xl border p-4 animate-pulse ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`} />
              ))}
            </div>
          ) : (
            <div className={viewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" : "flex flex-col gap-2"}>
              {shownBooks.length === 0 && (
                <div className={`col-span-full py-12 text-center text-xs text-slate-500 rounded-xl border shadow-xs ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`}>
                  <span className="text-3xl mb-2 block">📖</span>
                  <p>کوئی کتاب نہیں ملی</p>
                </div>
              )}

              {viewMode === "grid" && shownBooks.slice(0, visibleCount).map((book) => {
                const ratingInfo = getBookRating(book.title);
                const stockInfo = getStockStatus(book.stock ?? 0);
                const outOfStock = (book.stock ?? 0) <= 0;
                const inCart = cart.find((item) => item.id === book.id);
                const isWished = wishlist.includes(book.id);
                const isSelected = selectedIds.includes(book.id);

                return (
                  <div
                    key={book.id}
                    className={`relative rounded-3xl border p-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg flex flex-col justify-between group ${
                      darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.06)]"
                    } ${isSelected ? "border-emerald-400 ring-2 ring-emerald-200" : ""}`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <button
                          onClick={() => toggleSelect(book.id)}
                          className="text-slate-400 hover:text-emerald-600 transition"
                          title="منتخب کریں"
                        >
                          {isSelected ? <CheckSquare size={16} className="text-emerald-600" /> : <Square size={16} />}
                        </button>

                        <button
                          onClick={() => toggleWishlist(book.id)}
                          className={`p-1 rounded-full transition ${
                            isWished ? "text-rose-500" : "text-slate-300 hover:text-rose-500"
                          }`}
                          title={t.wishlist}
                        >
                          <Heart size={16} className={isWished ? "fill-rose-500" : ""} />
                        </button>
                      </div>

                      <div
                        onClick={() => book.image_url && setZoomedImage(book.image_url)}
                        className={`relative w-full aspect-[4/3] rounded-2xl bg-gradient-to-br from-emerald-50 to-sky-50 flex items-center justify-center overflow-hidden mb-3 ${
                          book.image_url ? "cursor-pointer" : ""
                        }`}
                      >
                        {book.image_url ? (
                          <Image
                            src={book.image_url}
                            alt={book.title}
                            fill
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-slate-300">
                            <BookOpen size={34} />
                            <span className="text-[10px] font-semibold text-violet-400">تصویر شامل کریں</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border ${stockInfo.color}`}>
                          {stockInfo.label} {(book.stock ?? 0) > 0 && `(${book.stock})`}
                        </span>

                        {ratingInfo && (
                          <div className="flex items-center gap-1 text-[11px]">
                            <Star size={12} className="fill-amber-400 text-amber-400" />
                            <span className="font-bold text-slate-700">{ratingInfo.avg}</span>
                          </div>
                        )}
                      </div>

                      <div className={`mb-2 flex items-center justify-between rounded-2xl px-2 py-1 ${darkMode ? "bg-slate-800" : "bg-slate-50"}`}>
                        <span className="text-[10px] text-slate-400">سٹاک فوری تبدیل</span>
                        <div className="flex items-center gap-1" dir="ltr">
                          <button onClick={() => quickStock(book, -1)} className="w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-600 text-sm leading-none hover:bg-rose-50 hover:text-rose-500">−</button>
                          <span className={`min-w-6 text-center text-xs font-bold ${darkMode ? "text-white" : "text-slate-700"}`}>{book.stock ?? 0}</span>
                          <button onClick={() => quickStock(book, 1)} className="w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-600 text-sm leading-none hover:bg-emerald-50 hover:text-emerald-600">+</button>
                        </div>
                      </div>

                      <h3 className={`text-sm font-bold line-clamp-1 mb-0.5 ${darkMode ? "text-white" : "text-slate-800"}`}>{book.title}{isDup(book) && <span className="ms-1 text-[10px] bg-red-500 text-white rounded px-1 py-0.5 align-middle">ڈبل</span>}</h3>
                      <p className="text-xs text-slate-500 truncate mb-2">{book.author}</p>

                      <div className="flex items-center gap-1.5 flex-wrap mb-2">
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
                          {book.category}
                        </span>
                        <span className="rounded-md bg-blue-50 text-blue-700 px-2 py-0.5 text-[10px] font-medium">
                          {book.language || "اردو"}
                        </span>
                      </div>

                      {book.price ? (
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className={`text-base font-extrabold ${isOnSale(book) ? "text-rose-500" : "text-emerald-600"}`}>
                            {effectivePrice(book).toLocaleString()} <span className="text-[11px] font-semibold">{t.rupees}</span>
                            {isOnSale(book) && (
                              <span className="ms-1.5 text-[10px] font-medium text-slate-400 line-through">{Number(book.price).toLocaleString()}</span>
                            )}
                          </p>
                          {(() => {
                            const cost = Number((book as { cost_price?: number | null }).cost_price) || 0;
                            const profit = effectivePrice(book) - cost;
                            return cost > 0 ? (
                              <span
                                className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${
                                  profit >= 0 ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"
                                }`}
                                title="نفع فی کتاب"
                              >
                                نفع {Math.round(profit).toLocaleString()}
                              </span>
                            ) : (
                              <span className="text-[10px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-400" title="خرید قیمت درج نہیں">
                                خرید؟
                              </span>
                            );
                          })()}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic mb-3">{t.priceNotSet}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      {inCart ? (
                        <div className="flex items-center justify-between rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-xs">
                          <button
                            onClick={() => updateCartQuantity(book.id, -1)}
                            className="w-5 h-5 rounded bg-white text-emerald-700 flex items-center justify-center shadow-xs"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="font-bold text-emerald-800">{inCart.quantity} {t.cart}</span>
                          <button
                            onClick={() => updateCartQuantity(book.id, 1)}
                            disabled={inCart.quantity >= (book.stock ?? 0)}
                            className="w-5 h-5 rounded bg-white text-emerald-700 flex items-center justify-center shadow-xs disabled:opacity-40"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addToCart(book)}
                          disabled={outOfStock}
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-white text-xs font-semibold hover:bg-emerald-700 transition disabled:bg-slate-200 disabled:text-slate-400"
                        >
                          <ShoppingCart size={13} />
                          {outOfStock ? t.outOfStock : t.addToCart}
                        </button>
                      )}

                      <div className="flex gap-1.5 text-xs">
                        <button
                          onClick={() => handleReviewClick(book.title)}
                          className={`flex-1 py-1 rounded-lg border text-[11px] transition ${darkMode ? "border-slate-800 text-slate-300" : "border-slate-200 text-slate-600"}`}
                        >
                          {t.review}
                        </button>
                        <button
                          onClick={() => openSale([book.id])}
                          className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition ${isOnSale(book) ? "bg-rose-500 border-rose-500 text-white" : "bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100"}`}
                          title="سیل / ڈسکاؤنٹ"
                        >
                          {isOnSale(book) ? `🔥 -${salePercent(book)}%` : "🏷 سیل"}
                        </button>
                        <button
                          onClick={() => openFbPost(book)}
                          className="px-3 py-1 rounded-xl text-[11px] font-bold text-white shadow-sm shadow-blue-600/25 hover:opacity-90 active:scale-95 transition flex items-center gap-1"
                          style={{ background: "linear-gradient(135deg,#1877F2,#0a5bd3)" }}
                          title="فیس بک / واٹس ایپ کے لیے تیار پوسٹ"
                        >
                          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8.2h2.8l.5-3.3h-3.3V8.4c0-.9.4-1.7 1.8-1.7h1.6V3.8c-.3 0-1.3-.2-2.4-.2-2.5 0-4.2 1.5-4.2 4.3v2.6H7.5v3.3h2.8V22h3.2z" /></svg>
                          پوسٹ
                        </button>
                        <Link
                          href={`/books/${(book as { slug?: string | null }).slug || encodeURIComponent(book.title)}`}
                          target="_blank"
                          className={`px-2.5 py-1 rounded-xl border text-[11px] transition ${darkMode ? "border-slate-800 text-slate-300" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}
                          title="ویب سائٹ پر کتاب کا صفحہ دیکھیں"
                        >
                          👁
                        </Link>
                        <button
                          onClick={() => handleEditClick(book)}
                          className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100 transition text-[11px] font-medium"
                        >
                          {t.edit}
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(book.id)}
                          className="px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 transition text-[11px] font-medium"
                        >
                          {t.delete}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {viewMode === "list" &&
                shownBooks.slice(0, visibleCount).map((book) => {
                  const st = book.stock ?? 0;
                  const cost = Number(book.cost_price) || 0;
                  const profit = effectivePrice(book) - cost;
                  return (
                    <div
                      key={book.id}
                      className={`flex items-center gap-3 rounded-2xl border p-2.5 transition hover:shadow-md ${
                        darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-[0_1px_8px_rgba(15,23,42,0.05)]"
                      } ${selectedIds.includes(book.id) ? "ring-2 ring-emerald-200 border-emerald-300" : ""}`}
                    >
                      <button onClick={() => toggleSelect(book.id)} className="text-slate-400 shrink-0">
                        {selectedIds.includes(book.id) ? <CheckSquare size={18} className="text-emerald-600" /> : <Square size={18} />}
                      </button>
                      <div className="w-11 h-14 rounded-lg overflow-hidden bg-gradient-to-br from-emerald-50 to-sky-50 flex items-center justify-center shrink-0">
                        {book.image_url ? <img src={book.image_url} alt={book.title} loading="lazy" className="w-full h-full object-cover" /> : <BookOpen size={18} className="text-slate-300" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-bold truncate ${darkMode ? "text-white" : "text-slate-800"}`}>{book.title}{isDup(book) && <span className="ms-1 text-[10px] bg-red-500 text-white rounded px-1 py-0.5">ڈبل</span>}</p>
                        <p className="text-[11px] text-slate-400 truncate">{book.author} • {book.category}</p>
                      </div>
                      <div className="hidden sm:flex items-center gap-1" dir="ltr">
                        <button onClick={() => quickStock(book, -1)} className="w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-600 text-sm leading-none hover:bg-rose-50">−</button>
                        <span className={`min-w-7 text-center text-xs font-bold ${st <= 0 ? "text-rose-500" : st <= 5 ? "text-amber-600" : darkMode ? "text-white" : "text-slate-700"}`}>{st}</span>
                        <button onClick={() => quickStock(book, 1)} className="w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-600 text-sm leading-none hover:bg-emerald-50">+</button>
                      </div>
                      <div className="text-end shrink-0 w-24">
                        <p className={`text-sm font-extrabold ${isOnSale(book) ? "text-rose-500" : "text-emerald-600"}`}>
                          {effectivePrice(book).toLocaleString()}
                        </p>
                        {isOnSale(book) ? (
                          <p className="text-[10px] text-slate-400 line-through">{Number(book.price).toLocaleString()}</p>
                        ) : cost > 0 ? (
                          <p className={`text-[10px] font-semibold ${profit >= 0 ? "text-emerald-500" : "text-rose-500"}`}>نفع {Math.round(profit).toLocaleString()}</p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => openSale([book.id])} className={`px-2 py-1 rounded-xl text-[11px] font-semibold border ${isOnSale(book) ? "bg-rose-500 border-rose-500 text-white" : "bg-rose-50 border-rose-200 text-rose-600"}`}>
                          {isOnSale(book) ? `-${salePercent(book)}%` : "🏷"}
                        </button>
                        <button onClick={() => openFbPost(book)} title="فیس بک پوسٹ" className="px-2 py-1 rounded-xl text-white text-[11px] font-bold hover:opacity-90" style={{ background: "linear-gradient(135deg,#1877F2,#0a5bd3)" }}>📣</button>
                        <button onClick={() => handleEditClick(book)} className="px-2 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-medium">✏️</button>
                        <button onClick={() => setConfirmDeleteId(book.id)} className="px-2 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-[11px] font-medium">🗑</button>
                      </div>
                    </div>
                  );
                })}

              {shownBooks.length > visibleCount && (
                <div className="col-span-full flex justify-center pt-2">
                  <button
                    onClick={() => setVisibleCount((n) => n + 60)}
                    className="px-6 py-2.5 rounded-full bg-gradient-to-l from-emerald-600 to-teal-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 hover:opacity-90 transition"
                  >
                    مزید کتب دکھائیں ({shownBooks.length - visibleCount} باقی)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* فوٹر */}
          <footer className={`mt-16 border-t pt-8 pb-6 text-xs ${darkMode ? "border-slate-800 text-slate-400" : "border-slate-200 text-slate-500"}`}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div>
                <h3 className="text-sm font-bold mb-2 flex items-center gap-1.5 text-emerald-600">
                  <BookOpen size={16} /> مكتبہ الزھراء
                </h3>
                <p className="text-[11px] leading-relaxed">{t.footerDesc}</p>
              </div>

              <div>
                <h4 className="font-bold mb-2">{t.address}</h4>
                <p className="flex items-start gap-1.5 text-[11px]">
                  <MapPin size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                  {t.addressDetails}
                </p>
              </div>

              <div>
                <h4 className="font-bold mb-2">{t.phone}</h4>
                <div className="space-y-1 text-[11px]">
                  <p className="flex items-center gap-1.5">
                    <Phone size={13} className="text-emerald-600" /> 0305-5232889
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MessageCircle size={13} className="text-emerald-600" /> WA: 0305-5232889
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 text-center text-[10px] text-slate-400">
              © 2026 مكتبہ الزھراء. جملہ حقوق محفوظ ہیں۔
            </div>
          </footer>
        </section>

        {/* بلک ایکشن بار */}
        {selectedIds.length > 0 && (
          <div className={`fixed bottom-0 inset-x-0 md:inset-x-auto md:right-60 md:left-0 border-t shadow-xl z-40 p-3 ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
            <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-2.5 text-xs">
              <span className="font-bold whitespace-nowrap">{selectedIds.length} کتب منتخب</span>

              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                className={`rounded-lg border p-1.5 flex-1 w-full md:w-auto text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
              >
                <option value="">زمرہ تبدیل کریں...</option>
                {existingCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <div className="flex gap-2 w-full md:w-auto">
                <button
                  onClick={handleBulkCategoryChange}
                  disabled={!bulkCategory || bulkProcessing}
                  className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  لاگو کریں
                </button>
                <button
                  onClick={() => handlePrintLabels(books.filter((b) => selectedIds.includes(b.id)))}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg font-medium hover:bg-slate-50 transition"
                >
                  لیبلز
                </button>
                <button
                  onClick={() => openSale(selectedIds)}
                  className="px-3 py-1.5 bg-rose-500 text-white rounded-lg font-semibold hover:opacity-90 transition"
                >
                  🏷 سیل لگائیں
                </button>
                <button
                  onClick={() => openFbGroupPost(selectedIds)}
                  className="px-3 py-1.5 text-white rounded-lg font-semibold hover:opacity-90 transition"
                  style={{ background: "linear-gradient(135deg,#1877F2,#0a5bd3)" }}
                >
                  📣 فیس بک پوسٹ
                </button>
                <button
                  onClick={() => setConfirmBulkDelete(true)}
                  disabled={bulkProcessing}
                  className="px-3 py-1.5 bg-rose-50 border border-rose-200 text-rose-600 rounded-lg font-semibold hover:bg-rose-100 transition"
                >
                  حذف
                </button>
                <button onClick={clearSelection} className="text-slate-400 hover:text-slate-600 underline text-xs">
                  منسوخ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* فیس بک پوسٹ کا ڈائیلاگ */}
        {fbPost && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => setFbPost(null)}>
            <div className="bg-white rounded-3xl border border-slate-100 w-full max-w-md shadow-2xl text-slate-800 overflow-hidden flex flex-col max-h-[92vh]" onClick={(e) => e.stopPropagation()}>
              <div className="px-5 py-4 flex items-center justify-between shrink-0" style={{ background: "linear-gradient(135deg,#1877F2,#0a5bd3)" }}>
                <div className="text-white">
                  <h3 className="font-extrabold text-sm">فیس بک پوسٹ تیار ہے</h3>
                  <p className="text-[11px] opacity-80 mt-0.5 line-clamp-1">{fbPost.book ? fbPost.book.title : `${fbPost.count || 0} کتابوں کی مشترکہ پوسٹ`}</p>
                </div>
                <button onClick={() => setFbPost(null)} className="w-8 h-8 rounded-full bg-white/15 text-white hover:bg-white/25 transition" aria-label="بند">✕</button>
              </div>
              <div className="p-5 overflow-y-auto overscroll-contain">
                <div className="flex gap-3 mb-3 items-center rounded-2xl bg-slate-50 border border-slate-100 p-2.5">
                  {fbPost.book?.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fbPost.book.image_url as string} alt="" className="w-12 h-16 object-cover rounded-lg shrink-0" />
                  ) : (
                    <div className="w-12 h-16 rounded-lg bg-slate-200 shrink-0 flex items-center justify-center text-lg">📚</div>
                  )}
                  <p className="text-[11px] text-slate-500 leading-relaxed">موبائل پر: "📲 فیس بک پر بھیجیں" دبائیں ← فیس بک چنیں ← اپنا پیج چنیں۔ تصویر خود لگ جائے گی اور متن کاپی ہو چکا ہوتا ہے، تحریر والی جگہ پر انگلی دبا کر Paste کریں۔ گیلری میں کچھ محفوظ نہیں ہوتا۔</p>
                </div>
                {fbPost.img && (
                  <div className="mb-3 rounded-2xl border border-slate-100 bg-slate-50 p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fbPost.img} alt="مشترکہ تصویر" className="w-full max-h-48 object-contain rounded-xl border border-slate-100" onError={() => flashFbNote("تصویر لوڈ نہیں ہو سکی")} />
                    <a
                      href={fbPost.img}
                      target="_blank"
                      rel="noopener noreferrer"
                      download="maktaba-post.png"
                      className="mt-2 block py-2 rounded-xl text-center text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
                    >
                      🖼 تصویر کھولیں اور محفوظ کریں
                    </a>
                  </div>
                )}
                <label className="mb-2 flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer leading-relaxed">
                  <input
                    type="checkbox"
                    checked={fbPost.text.includes(fbPost.link)}
                    onChange={(e) => toggleFbLink(e.target.checked)}
                    className="w-3.5 h-3.5 mt-0.5 rounded text-blue-600"
                  />
                  <span>ویب سائٹ کا لنک خود شامل ہے۔ اگر فیس بک لنک کی حد کا پیغام دے تو یہ نشان ہٹا دیں۔</span>
                </label>
                <textarea
                  value={fbPost.text}
                  onChange={(e) => setFbPost({ ...fbPost, text: e.target.value })}
                  rows={8}
                  className="w-full rounded-2xl border border-slate-200 bg-white p-3 text-sm leading-7 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
                />
                <div className="mt-3 grid grid-cols-1 gap-2">
                  <button
                    onClick={postToPage}
                    disabled={fbPosting}
                    className="w-full py-3.5 rounded-2xl text-sm font-extrabold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                    style={{ background: "linear-gradient(135deg,#16a34a,#15803d)" }}
                  >
                    {fbPosting ? "⏳ پوسٹ ہو رہی ہے..." : fbDoneId ? "✓ پوسٹ ہو گئی (دوبارہ کریں؟)" : "🚀 سیدھا پیج پر پوسٹ کریں (تصویر + متن)"}
                  </button>
                  {typeof navigator !== "undefined" && "share" in navigator && (
                    <button
                      onClick={shareFbNative}
                      className="w-full py-3.5 rounded-2xl text-sm font-extrabold text-white shadow-md transition active:scale-[0.98]"
                      style={{ background: "linear-gradient(135deg,#1877F2,#0a5bd3)" }}
                    >
                      {fbFile ? "📲 فیس بک پر بھیجیں (تصویر + متن)" : "⏳ تصویر تیار ہو رہی ہے..."}
                    </button>
                  )}
                  <button
                    onClick={copyFbBoth}
                    className="w-full py-2.5 rounded-2xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition"
                  >
                    {fbStep === 0 ? "① تصویر کاپی کریں" : "② اب متن کاپی کریں"}
                  </button>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={copyFbText}
                      className="py-2.5 rounded-2xl text-center text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
                    >
                      📝 صرف متن
                    </button>
                    <button
                      onClick={copyFbImage}
                      className="py-2.5 rounded-2xl text-center text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
                    >
                      🖼 صرف تصویر
                    </button>
                    <button
                      onClick={copyFbLink}
                      className="py-2.5 rounded-2xl text-center text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
                    >
                      🔗 صرف لنک
                    </button>
                  </div>
                  {fbNote && <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 leading-relaxed">{fbNote}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={FACEBOOK_URL || "https://www.facebook.com"}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={copyFbText}
                      className="py-2.5 rounded-2xl text-center text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100 hover:bg-blue-100 transition"
                    >
                      فیس بک پیج کھولیں + متن کاپی
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(fbPost.text)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2.5 rounded-2xl text-center text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 hover:bg-emerald-100 transition"
                    >
                      واٹس ایپ پر بھیجیں
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* سیل کا ڈائیلاگ */}
        {saleTargets && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="bg-white rounded-3xl border border-slate-100 p-6 w-full max-w-sm shadow-2xl text-slate-800">
              <h3 className="text-base font-extrabold">🔥 سیل / ڈسکاؤنٹ</h3>
              <p className="text-[11px] text-slate-400 mt-1">{saleTargets.length} کتب پر لاگو ہوگی۔ اصل قیمت محفوظ رہتی ہے، سیل ختم ہونے پر خود واپس آ جاتی ہے۔</p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {[10, 15, 20, 25, 30, 50].map((p) => (
                  <button
                    key={p}
                    onClick={() => setSalePct(String(p))}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${salePct === String(p) ? "bg-rose-500 text-white border-rose-500" : "bg-white border-slate-200 text-slate-600 hover:bg-rose-50"}`}
                  >
                    {p}%
                  </button>
                ))}
              </div>

              <label className="block mt-4 text-xs font-semibold text-slate-600">رعایت کی فیصد</label>
              <input
                type="number"
                min={1}
                max={99}
                value={salePct}
                onChange={(e) => setSalePct(e.target.value)}
                placeholder="مثلاً 20"
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
                dir="ltr"
              />

              <label className="block mt-3 text-xs font-semibold text-slate-600">سیل کی آخری تاریخ (اختیاری)</label>
              <input
                type="date"
                value={saleEnd}
                onChange={(e) => setSaleEnd(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm"
                dir="ltr"
              />

              {saleTargets.length === 1 && (() => {
                const b = books.find((x) => x.id === saleTargets[0]);
                const pct = Number(salePct);
                return b && Number(b.price) > 0 && pct > 0 && pct < 100 ? (
                  <p className="mt-3 text-xs rounded-xl bg-rose-50 text-rose-600 px-3 py-2">
                    {Number(b.price).toLocaleString()} ← <b>{Math.max(1, Math.round(Number(b.price) * (1 - pct / 100))).toLocaleString()}</b> روپے
                  </p>
                ) : null;
              })()}

              <div className="mt-5 flex gap-2">
                <button
                  onClick={() => applySale(false)}
                  disabled={saleBusy}
                  className="flex-1 rounded-xl bg-gradient-to-l from-rose-500 to-orange-400 text-white py-2.5 text-xs font-bold disabled:opacity-50"
                >
                  {saleBusy ? "..." : "سیل لگائیں"}
                </button>
                <button
                  onClick={() => applySale(true)}
                  disabled={saleBusy}
                  className="px-3 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  سیل ختم کریں
                </button>
                <button onClick={() => setSaleTargets(null)} className="px-3 text-xs text-slate-400">بند</button>
              </div>
            </div>
          </div>
        )}

        {/* بلک ڈیلیٹ کنفکرمیشن */}
        {confirmBulkDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-sm shadow-xl text-center ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <h3 className="text-sm font-bold">{selectedIds.length} کتب حذف کریں؟</h3>
              <p className="text-slate-400 text-xs mt-1.5">کیا آپ واقعی منتخب کردہ کتب کا ریکارڈ ختم کرنا چاہتے ہیں؟</p>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={handleBulkDeleteConfirmed}
                  disabled={bulkProcessing}
                  className="flex-1 rounded-lg bg-rose-600 text-white py-1.5 text-xs font-semibold hover:bg-rose-700 transition disabled:opacity-50"
                >
                  {bulkProcessing ? "حذف..." : "حذف کریں"}
                </button>
                <button
                  onClick={() => setConfirmBulkDelete(false)}
                  className="flex-1 rounded-lg border border-slate-200 text-slate-600 py-1.5 text-xs font-medium hover:bg-slate-50 transition"
                >
                  منسوخ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* سمپل ڈیلیٹ کنفرمیشن */}
        {confirmDeleteId !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-sm shadow-xl text-center ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <h3 className="text-sm font-bold">کتاب حذف کریں؟</h3>
              <p className="text-slate-400 text-xs mt-1.5">کیا آپ واقعی اس کتاب کا ریکارڈ ختم کرنا چاہتے ہیں؟</p>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => handleDeleteBook(confirmDeleteId)}
                  className="flex-1 rounded-lg bg-rose-600 text-white py-1.5 text-xs font-semibold hover:bg-rose-700 transition"
                >
                  حذف کریں
                </button>
                <button
                  onClick={() => setConfirmDeleteId(null)}
                  className="flex-1 rounded-lg border border-slate-200 text-slate-600 py-1.5 text-xs font-medium hover:bg-slate-50 transition"
                >
                  منسوخ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PDF: ڈاؤن لوڈ / شیئر / پرنٹ */}
        {showPdfOptions && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className={`rounded-2xl p-6 w-full max-w-sm shadow-xl text-center ${darkMode ? "bg-slate-900 text-white" : "bg-white text-gray-800"}`}>
              <span className="text-4xl">📄</span>
              <h3 className="text-lg font-bold mt-3">فہرست کتب (PDF)</h3>
              <p className={`text-sm mt-1 ${darkMode ? "text-slate-400" : "text-gray-500"}`}>
                موجودہ فلٹرز کے مطابق — {pdfBooksList.length} کتابیں
              </p>

              {/* کون سی کتابیں */}
              <div className={`mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl ${darkMode ? "bg-slate-800" : "bg-gray-100"}`}>
                <button
                  type="button"
                  onClick={() => setPdfStockOnly(true)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    pdfStockOnly
                      ? "bg-emerald-700 text-white shadow-xs"
                      : darkMode
                      ? "text-slate-300 hover:bg-slate-700"
                      : "text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  صرف سٹاک میں
                </button>
                <button
                  type="button"
                  onClick={() => setPdfStockOnly(false)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    !pdfStockOnly
                      ? "bg-emerald-700 text-white shadow-xs"
                      : darkMode
                      ? "text-slate-300 hover:bg-slate-700"
                      : "text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  تمام کتابیں
                </button>
              </div>

              {/* ترتیب */}
              <div className={`mt-2 grid grid-cols-2 gap-1 p-1 rounded-xl ${darkMode ? "bg-slate-800" : "bg-gray-100"}`}>
                <button
                  type="button"
                  onClick={() => setPdfGrouped(true)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    pdfGrouped
                      ? "bg-emerald-700 text-white shadow-xs"
                      : darkMode
                      ? "text-slate-300 hover:bg-slate-700"
                      : "text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  زمرے کے مطابق
                </button>
                <button
                  type="button"
                  onClick={() => setPdfGrouped(false)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    !pdfGrouped
                      ? "bg-emerald-700 text-white shadow-xs"
                      : darkMode
                      ? "text-slate-300 hover:bg-slate-700"
                      : "text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  صرف الف باء
                </button>
              </div>

              {/* حالت */}
              <div className="mt-3 min-h-[20px] text-xs">
                {pdfPreparing ? (
                  <span className="text-emerald-600 animate-pulse">PDF تیار ہو رہی ہے...</span>
                ) : pdfMessage ? (
                  <span className={pdfMessage.startsWith("✅") ? "text-emerald-600" : "text-amber-600"}>{pdfMessage}</span>
                ) : pdfFile ? (
                  <span className="text-slate-400">PDF تیار ہے ({Math.max(1, Math.round(pdfFile.size / 1024))} KB)</span>
                ) : null}
              </div>

              <div className="mt-4 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={downloadPdfFile}
                  disabled={!pdfFile || pdfPreparing}
                  className="w-full rounded-xl bg-emerald-700 text-white py-3 font-medium hover:bg-emerald-800 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Download size={17} /> ڈاؤن لوڈ کریں
                </button>

                <button
                  type="button"
                  onClick={sharePdfFile}
                  disabled={!pdfFile || pdfPreparing}
                  className="w-full rounded-xl bg-blue-600 text-white py-3 font-medium hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Share2 size={17} /> شیئر کریں
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleDownloadPDF(pdfStockOnly, pdfGrouped);
                    setShowPdfOptions(false);
                  }}
                  className={`w-full rounded-xl py-3 font-medium transition flex items-center justify-center gap-2 ${
                    darkMode ? "bg-slate-800 text-slate-200 hover:bg-slate-700" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  <Printer size={17} /> پرنٹ کریں
                </button>

                <button
                  type="button"
                  onClick={() => setShowPdfOptions(false)}
                  className="w-full text-sm text-gray-400 hover:text-gray-600 mt-1"
                >
                  بند کریں
                </button>
              </div>
            </div>
          </div>
        )}

        {/* تصاویر زوم موڈل */}
        {zoomedImage && (
          <div
            onClick={() => setZoomedImage(null)}
            className="fixed inset-0 bg-slate-900/80 flex items-center justify-center z-[70] p-4 cursor-zoom-out"
          >
            <button
              onClick={() => setZoomedImage(null)}
              className="absolute top-4 left-4 text-white bg-white/10 hover:bg-white/20 rounded-full p-2 transition"
            >
              <X size={20} />
            </button>
            <img
              src={zoomedImage}
              alt="بڑی تصویر"
              className="w-full max-w-2xl max-h-[85vh] object-contain rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}

        {/* امیج ایڈیٹر: کاٹنا + گھمانا */}
        {showImageEditor && editingImageSrc && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-md shadow-xl text-center ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <h3 className="text-sm font-bold">{t.adjustImage}</h3>
              <p className="text-[11px] text-slate-400 mt-1">
                فریم کو گھسیٹ کر اور کونوں سے سائز بدلیں
              </p>

              <div className="mt-3 flex items-center justify-center rounded-lg bg-slate-900 p-2">
                <div
                  dir="ltr"
                  className="relative inline-block overflow-hidden select-none touch-none"
                  onMouseMove={(e) => onDragMove(e, e.currentTarget)}
                  onMouseUp={endDrag}
                  onMouseLeave={endDrag}
                  onTouchMove={(e) => onDragMove(e, e.currentTarget)}
                  onTouchEnd={endDrag}
                  onTouchCancel={endDrag}
                >
                  <img
                    src={editingImageSrc}
                    alt="edit preview"
                    draggable={false}
                    className="block max-h-[50vh] max-w-full pointer-events-none rounded-sm"
                  />

                  <div
                    className="absolute border-2 border-emerald-400 cursor-move"
                    style={{
                      left: `${cropBox.x}%`,
                      top: `${cropBox.y}%`,
                      width: `${cropBox.w}%`,
                      height: `${cropBox.h}%`,
                      boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
                    }}
                    onMouseDown={(e) => startDrag(e, "move", e.currentTarget.parentElement as HTMLDivElement)}
                    onTouchStart={(e) => startDrag(e, "move", e.currentTarget.parentElement as HTMLDivElement)}
                  >
                    {CROP_HANDLES.map((h) => (
                      <div
                        key={h.mode}
                        className={`absolute w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow ${h.cls}`}
                        onMouseDown={(e) =>
                          startDrag(e, h.mode, e.currentTarget.parentElement?.parentElement as HTMLDivElement)
                        }
                        onTouchStart={(e) =>
                          startDrag(e, h.mode, e.currentTarget.parentElement?.parentElement as HTMLDivElement)
                        }
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => rotateImage(-90)}
                  disabled={editorBusy}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-50"
                >
                  <RotateCcw size={14} /> {t.left}
                </button>
                <button
                  type="button"
                  onClick={() => rotateImage(90)}
                  disabled={editorBusy}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-50"
                >
                  <RotateCw size={14} /> {t.right}
                </button>
                <button
                  type="button"
                  onClick={() => setCropBox({ x: 0, y: 0, w: 100, h: 100 })}
                  className="rounded-lg border border-slate-200 px-2.5 py-1"
                >
                  {t.fullImage}
                </button>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmImageEdit}
                  disabled={editorBusy}
                  className="flex-1 rounded-lg bg-emerald-600 text-white py-1.5 text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  {t.confirm}
                </button>
                <button
                  type="button"
                  onClick={closeImageEditor}
                  className="flex-1 rounded-lg border border-slate-200 text-slate-600 py-1.5 text-xs font-medium hover:bg-slate-50 transition"
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* نئی کتاب شامل / ترمیم موڈل */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-lg shadow-xl relative max-h-[90vh] overflow-y-auto ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <button onClick={() => setShowModal(false)} className="absolute left-4 top-4 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>

              <h3 className="text-base font-bold mb-4">
                {editingId ? "کتاب میں ترمیم کریں" : "نئی کتاب شامل کریں"}
              </h3>

              {saveError && (
                <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-xs px-3 py-2">
                  {saveError}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block mb-1 font-semibold">کتاب کا نام *</label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => {
                      setNewTitle(e.target.value);
                      if (!editingId) {
                        const prevAuto = generateSlugFromTitle(newTitle + " " + newAuthor);
                        if (!newSlug || newSlug === prevAuto) {
                          setNewSlug(generateSlugFromTitle(e.target.value + " " + newAuthor));
                        }
                      }
                    }}
                    placeholder="مثلاً: كیف عاملہم"
                    className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block mb-1 font-semibold">مصنف</label>
                  <input
                    type="text"
                    value={newAuthor}
                    onChange={(e) => {
                      setNewAuthor(e.target.value);
                      if (!editingId) {
                        const prevAuto = generateSlugFromTitle(newTitle + " " + newAuthor);
                        if (!newSlug || newSlug === prevAuto) {
                          setNewSlug(generateSlugFromTitle(newTitle + " " + e.target.value));
                        }
                      }
                    }}
                    placeholder="مثلاً: صالح المنجد"
                    className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold">زمرہ (Category)</label>
                    {newCategory && newCategory !== "__new__" && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryRenameValue(newCategory);
                          setShowCategoryRename(true);
                        }}
                        className="text-[11px] text-emerald-600 hover:underline flex items-center gap-1"
                      >
                        <Pencil size={11} /> نام بدلیں
                      </button>
                    )}
                  </div>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                  >
                    <option value="">زمرہ منتخب کریں...</option>
                    {existingCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                    <option value="__new__">+ نیا زمرہ بنائیں</option>
                  </select>

                  {newCategory === "__new__" && (
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="نیا زمرہ لکھیں..."
                      className={`mt-2 w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  )}
                </div>

                <div>
                  <label className="block mb-1 font-semibold">زبان (Language)</label>
                  <select
                    value={newLanguage}
                    onChange={(e) => setNewLanguage(e.target.value)}
                    className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                  >
                    <option value="اردو">اردو</option>
                    <option value="عربی">عربی</option>
                    <option value="انگلش">English</option>
                    <option value="فارسی">فارسی</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block mb-1 font-semibold">فروخت قیمت (Rs)</label>
                    <input
                      type="number"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      placeholder="1200"
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-semibold">خریداری قیمت (Cost)</label>
                    <input
                      type="number"
                      value={newCostPrice}
                      onChange={(e) => setNewCostPrice(e.target.value)}
                      placeholder="800"
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block mb-1 font-semibold">وزن (کلو گرام)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={newWeight}
                      onChange={(e) => setNewWeight(e.target.value)}
                      placeholder="1"
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-semibold">سٹاک (تعداد)</label>
                    <input
                      type="number"
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      placeholder="10"
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block mb-1 font-semibold">URL Slug</label>
                  <input
                    type="text"
                    value={newSlug}
                    onChange={(e) => setNewSlug(e.target.value)}
                    placeholder="kif-aamlhum"
                    className={`w-full rounded-lg border p-2 text-xs font-mono text-[11px] ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                  />
                </div>

                <div>
                  <label className="block mb-1 font-semibold">کتاب کی تصویر</label>

                  {imagePreview && (
                    <div className="relative w-24 h-32 mb-2 rounded-lg overflow-hidden border border-slate-200">
                      <button
                        type="button"
                        onClick={openEditorForCurrentImage}
                        className="absolute inset-0 w-full h-full cursor-pointer"
                        title="کلک کر کے تصویر درست کریں"
                      >
                        <img src={imagePreview} alt="preview" className="w-full h-full object-cover" />
                      </button>
                      <button
                        type="button"
                        onClick={removeCurrentImage}
                        className="absolute top-1 right-1 z-10 bg-rose-600 text-white rounded-full p-1 shadow hover:bg-rose-700"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className={`flex items-center justify-center gap-1.5 border border-dashed rounded-lg p-3 text-center transition cursor-pointer text-slate-500 ${darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200"}`}>
                      <Upload size={16} />
                      <span className="text-[11px]">{t.gallery}</span>
                      <input type="file" accept="image/*" onChange={handleImageSelect} className="hidden" />
                    </label>
                    <label className={`flex items-center justify-center gap-1.5 border border-dashed rounded-lg p-3 text-center transition cursor-pointer text-slate-500 ${darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200"}`}>
                      <Camera size={16} />
                      <span className="text-[11px]">{t.camera}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleImageSelect}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleAddBook}
                  disabled={uploading || compressing}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  {uploading ? t.saving : editingId ? t.update : t.save}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* زمرہ نام تبدیل موڈل */}
        {showCategoryRename && (
          <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-sm shadow-xl ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <h3 className="text-sm font-bold mb-3">زمرے کا نیا نام درج کریں</h3>
              <input
                type="text"
                value={categoryRenameValue}
                onChange={(e) => setCategoryRenameValue(e.target.value)}
                className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                autoFocus
              />
              <div className="mt-4 flex gap-2 justify-end">
                <button
                  onClick={() => setShowCategoryRename(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 transition"
                >
                  {t.cancel}
                </button>
                <button
                  onClick={handleRenameCategory}
                  disabled={renamingCategory}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  {renamingCategory ? "تبدیل..." : "تبدیل کریں"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* شاپنگ کارٹ موڈل */}
        {showCartModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-lg shadow-xl relative max-h-[90vh] flex flex-col ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <button onClick={closeCartModal} className="absolute left-4 top-4 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>

              <h3 className="text-base font-bold mb-3 flex items-center gap-1.5">
                <ShoppingCart className="text-emerald-600" size={18} />
                آپ کی ٹوکری ({cartCount} کتب)
              </h3>

              {cartSuccess ? (
                <div className="py-8 text-center space-y-3">
                  <span className="text-4xl block">🎉</span>
                  <h4 className="text-lg font-bold text-emerald-800">آرڈر موصول ہو گیا ہے!</h4>
                  <p className="text-slate-400 text-xs">
                    آپ کا آرڈر کامیابی سے درج کر لیا گیا ہے۔
                  </p>
                  <div className="pt-2 flex flex-col gap-2">
                    <button
                      onClick={sendCartToWhatsApp}
                      className="w-full rounded-lg bg-emerald-600 text-white py-2 text-xs font-semibold hover:bg-emerald-700 transition flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle size={15} /> واٹس ایپ پر آرڈر بھیجیں
                    </button>
                    <button
                      onClick={closeCartModal}
                      className="w-full rounded-lg border border-slate-200 text-slate-600 py-2 text-xs font-medium hover:bg-slate-50 transition"
                    >
                      بند کریں
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  ٹوکری خالی ہے
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto my-3 space-y-3 text-xs">
                  <div className="space-y-1.5">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between p-2.5 rounded-lg border ${darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-100"}`}
                      >
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold truncate">{item.title}</h4>
                          <p className="text-emerald-500 font-semibold text-[11px] mt-0.5">
                            Rs {item.price} × {item.quantity} = Rs {item.price * item.quantity}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className={`flex items-center gap-1 border rounded-md p-0.5 ${darkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"}`}>
                            <button
                              onClick={() => updateCartQuantity(item.id, -1)}
                              className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-white"
                            >
                              <Minus size={11} />
                            </button>
                            <span className="w-5 text-center font-bold text-[11px]">{item.quantity}</span>
                            <button
                              onClick={() => updateCartQuantity(item.id, 1)}
                              disabled={item.quantity >= item.stock}
                              className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30"
                            >
                              <Plus size={11} />
                            </button>
                          </div>
                          <button
                            onClick={() => removeFromCart(item.id)}
                            className="text-rose-500 hover:text-rose-700 p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/20 space-y-1">
                    <div className="flex justify-between">
                      <span>مجموعی قیمت:</span>
                      <span className="font-semibold">Rs {cartSubtotal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>ڈیلیوری چارجز ({cartTotalWeight} kg):</span>
                      <span className="font-semibold">Rs {cartDeliveryCharge}</span>
                    </div>
                    <div className="flex justify-between text-emerald-500 font-bold text-sm pt-1 border-t border-emerald-500/30">
                      <span>کل بل:</span>
                      <span>Rs {cartTotalBill.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="font-semibold block">گاہک کی تفصیلات:</label>
                    <input
                      type="text"
                      placeholder="آپ کا نام *"
                      value={cartName}
                      onChange={(e) => setCartName(e.target.value)}
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                    <input
                      type="text"
                      placeholder="موبائل / واٹس ایپ نمبر *"
                      value={cartPhone}
                      onChange={(e) => setCartPhone(e.target.value)}
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                    <textarea
                      placeholder="مکمل پتہ"
                      value={cartAddress}
                      onChange={(e) => setCartAddress(e.target.value)}
                      rows={2}
                      className={`w-full rounded-lg border p-2 text-xs resize-none ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>
                </div>
              )}

              {!cartSuccess && cart.length > 0 && (
                <div className="pt-3 border-t border-slate-100 flex flex-col gap-1.5">
                  <button
                    onClick={handleSubmitCartOrder}
                    disabled={cartSubmitting || !cartName.trim() || !cartPhone.trim()}
                    className="w-full rounded-lg bg-emerald-600 text-white py-2 text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    {cartSubmitting ? "آرڈر درج..." : "آرڈر مکمل کریں"}
                  </button>
                  <button
                    onClick={sendCartToWhatsApp}
                    className="w-full rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 py-1.5 font-semibold hover:bg-emerald-100 transition flex items-center justify-center gap-1.5 text-xs"
                  >
                    <MessageCircle size={14} /> براہ راست واٹس ایپ پر آرڈر کریں
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ریویو فارم موڈل */}
        {showReviewModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
            <div className={`rounded-xl border p-5 w-full max-w-md shadow-xl relative ${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200"}`}>
              <button onClick={() => setShowReviewModal(false)} className="absolute left-4 top-4 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>

              <h3 className="text-sm font-bold mb-3">ریویو دیں: {reviewBookTitle}</h3>

              {reviewSuccess ? (
                <div className="py-6 text-center space-y-2">
                  <span className="text-3xl block">✨</span>
                  <h4 className="text-base font-bold text-emerald-500">شکریہ!</h4>
                  <p className="text-slate-400 text-xs">
                    آپ کا ریویو موصول ہو گیا ہے اور ایڈمن کی منظوری کے بعد شائع کر دیا جائے گا۔
                  </p>
                  <button
                    onClick={() => setShowReviewModal(false)}
                    className="w-full rounded-lg bg-emerald-600 text-white py-1.5 text-xs font-semibold hover:bg-emerald-700 transition mt-2"
                  >
                    بند کریں
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block mb-1 font-semibold">آپ کا نام *</label>
                    <input
                      type="text"
                      value={reviewName}
                      onChange={(e) => setReviewName(e.target.value)}
                      placeholder="نام لکھیں"
                      className={`w-full rounded-lg border p-2 text-xs ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold">ریٹنگ (ستارے)</label>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className="p-0.5 text-amber-400 hover:scale-110 transition"
                        >
                          <Star
                            size={20}
                            className={star <= reviewRating ? "fill-amber-400" : "text-slate-300"}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold">آپ کی رائے *</label>
                    <textarea
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="کتاب کے بارے میں اپنی رائے کا اظہار کریں..."
                      rows={3}
                      className={`w-full rounded-lg border p-2 text-xs resize-none ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200"}`}
                    />
                  </div>

                  <div className="flex gap-2 justify-end pt-2">
                    <button
                      onClick={() => setShowReviewModal(false)}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 transition"
                    >
                      {t.cancel}
                    </button>
                    <button
                      onClick={handleSubmitReview}
                      disabled={reviewSubmitting || !reviewName.trim() || !reviewComment.trim()}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                    >
                      {reviewSubmitting ? "جمع..." : "ریویو جمع کریں"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}