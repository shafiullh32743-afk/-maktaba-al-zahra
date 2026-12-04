// lib/search.ts — اردو/رومن/فونیٹک تلاش
const URDU_ROMAN: Record<string, string> = {
  ا: "a", ب: "b", پ: "p", ت: "t", ٹ: "t", ث: "s", ج: "j", چ: "c", ح: "h", خ: "k",
  د: "d", ڈ: "d", ذ: "z", ر: "r", ڑ: "r", ز: "z", ژ: "z", س: "s", ش: "s", ص: "s",
  ض: "z", ط: "t", ظ: "z", ع: "a", غ: "g", ف: "f", ق: "k", ک: "k", گ: "g", ل: "l",
  م: "m", ن: "n", ں: "n", و: "w", ہ: "h", ھ: "h", ء: "", ی: "y", ے: "y",
};

export function normalizeUrdu(input: string): string {
  return (input || "")
    .toLowerCase()
    .replace(/[ً-ٰٟۖ-ۭ‌-‏]/g, "")
    .replace(/[كڪ]/g, "ک")
    .replace(/[يىئۍ]/g, "ی")
    .replace(/ۓ/g, "ے")
    .replace(/[ھ]/g, "ہ")
    .replace(/[هۀۂة]/g, "ہ")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, " ")
    .trim();
}

function toRomanish(s: string): string {
  let out = "";
  for (const ch of s) out += URDU_ROMAN[ch] !== undefined ? URDU_ROMAN[ch] : ch;
  return out;
}

// آواز کا ڈھانچہ: حروفِ علت اور دہرائے حروف ہٹا کر
function skeleton(s: string): string {
  const r = toRomanish(normalizeUrdu(s))
    .replace(/[^a-z0-9]/g, "")
    .replace(/ph/g, "f")
    .replace(/[ckq]/g, "k")
    .replace(/[szx]/g, "s")
    .replace(/[aeiouwyh]/g, "")
    .replace(/(.)\1+/g, "$1");
  return r;
}

/** 0 = نہیں ملا، 1 = آواز سے ملا، 2 = ہوبہو (نارمل کے بعد) ملا */
export function searchScore(text: string, query: string): number {
  const q = normalizeUrdu(query);
  if (!q) return 2;
  const t = normalizeUrdu(text);
  if (t.includes(q)) return 2;
  const qs = skeleton(query);
  if (qs.length < 2) return 0;
  return skeleton(text).includes(qs) ? 1 : 0;
}

/** فہرست چھانٹیں: ہوبہو ملنے والے ہوں تو صرف وہی، ورنہ آواز والے */
export function searchFilter<T>(items: T[], query: string, get: (x: T) => string[]): T[] {
  if (!query.trim()) return items;
  const sc = items.map((x) => ({ x, s: Math.max(0, ...get(x).map((t) => searchScore(t, query))) }));
  const exact = sc.filter((r) => r.s === 2);
  return (exact.length ? exact : sc.filter((r) => r.s === 1)).map((r) => r.x);
}