// lib/offline.ts — آف لائن کے لیے مقامی محفوظ ڈیٹا اور بلوں کی قطار

export function cacheSet(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify({ t: Date.now(), v: value }));
  } catch {
    // جگہ کم ہو تو خاموشی سے چھوڑ دیں
  }
}

export function cacheGet<T>(key: string): { t: number; v: T } | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { t: number; v: T }) : null;
  } catch {
    return null;
  }
}

// اہم صفحات اور ان کی جاوا اسکرپٹ/سٹائل فائلیں پہلے سے محفوظ کروا لیں تاکہ نیٹ بند ہونے پر بھی کھل سکیں
const CACHE_NAME = "maktaba-v4"; // sw.js والا نام ہی ہونا چاہیے

export async function warmPages(urls: string[]) {
  if (typeof navigator === "undefined" || !navigator.onLine || typeof caches === "undefined") return;
  const host = location.hostname;
  if (host === "localhost" || host === "127.0.0.1") return;
  try {
    const last = Number(localStorage.getItem("maktaba-warm-t") || 0);
    if (Date.now() - last < 60 * 60 * 1000) return; // گھنٹے میں ایک بار
    localStorage.setItem("maktaba-warm-t", String(Date.now()));
  } catch {}

  try {
    const cache = await caches.open(CACHE_NAME);
    const assets = new Set<string>();
    for (const u of urls) {
      try {
        const res = await fetch(u, { headers: { Accept: "text/html" }, credentials: "include" });
        if (!res.ok || res.redirected) continue;
        const html = await res.clone().text();
        await cache.put(u, res);
        const found = html.match(/(?:\/_next\/)?static\/(?:chunks|css)\/[A-Za-z0-9_\-.~%\/]+?\.(?:js|css)/g) || [];
        found.forEach((f) => assets.add(f.startsWith("/_next/") ? f : "/_next/" + f));
      } catch {}
    }
    for (const a of assets) {
      try {
        if (await cache.match(a)) continue;
        const r = await fetch(a);
        if (r.ok) await cache.put(a, r);
      } catch {}
    }
  } catch {}
}

export function isNetworkError(msg: string) {
  return /fetch|network|offline|load failed|timeout/i.test(msg || "");
}

export interface QueuedLine {
  book_id: number | null;
  title: string;
  manual?: boolean;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface QueuedInvoice {
  tempId: number; // منفی نمبر
  invoiceData: Record<string, unknown>;
  lines: QueuedLine[];
  isZakat: boolean;
  zakatNote: string;
  createdAt: string;
  customerName: string;
  remoteId?: number; // بل سرور پر بن چکا ہو تو اس کا نمبر
  linesDone?: number;
  zakatDone?: boolean;
}

const QUEUE_KEY = "maktaba-offline-queue-v1";

export function readQueue(): QueuedInvoice[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedInvoice[]) : [];
  } catch {
    return [];
  }
}

export function writeQueue(q: QueuedInvoice[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch {}
}

// سپابیس ایک بار میں 1000 قطاریں دیتا ہے؛ اس سے زیادہ ہوں تو باقی صفحے بھی لے آئیں (سب ایک ساتھ)
export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  const first = await build(0, pageSize - 1);
  if (first.error || !first.data) return first;
  if (first.data.length < pageSize) return first;
  let all = first.data;
  for (let from = pageSize; ; from += pageSize) {
    const r = await build(from, from + pageSize - 1);
    if (r.error || !r.data) return r;
    all = all.concat(r.data);
    if (r.data.length < pageSize) break;
  }
  return { data: all, error: null };
}