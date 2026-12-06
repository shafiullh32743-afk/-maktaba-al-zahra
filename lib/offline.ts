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

// اہم صفحات پہلے سے محفوظ کروا لیں تاکہ نیٹ بند ہونے پر کھل سکیں
export function warmPages(urls: string[]) {
  if (typeof navigator === "undefined" || !navigator.onLine) return;
  urls.forEach((u) => {
    fetch(u, { headers: { Accept: "text/html" }, credentials: "include" }).catch(() => {});
  });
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