import { createClient } from "@supabase/supabase-js";
import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// براؤزر میں: لاگ اِن سیشن کوکیز میں محفوظ ہوتا ہے (تاکہ سرور بھی پہچان سکے)
// سرور پر (sitemap، کتاب کا صفحہ): سادہ کلائنٹ، جو صرف عوامی ڈیٹا پڑھتا ہے
export const supabase =
  typeof window === "undefined"
    ? createClient(supabaseUrl, supabaseAnonKey)
    : createBrowserClient(supabaseUrl, supabaseAnonKey, {
        global: {
          // کمزور سگنل میں پڑھنے کی درخواست لٹکی نہ رہے: 8 سیکنڈ بعد ناکام، تاکہ محفوظ شدہ ڈیٹا دکھایا جا سکے
          // (لکھنے کی درخواستوں پر وقت کی حد نہیں، تاکہ دہری انٹری نہ بنے)
          fetch: (input: RequestInfo | URL, init?: RequestInit) => {
            const method = String(init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
            if (method !== "GET" && method !== "HEAD") return fetch(input, init);
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 8000);
            if (init?.signal) init.signal.addEventListener("abort", () => ctrl.abort());
            return fetch(input, { ...init, signal: ctrl.signal })
              .catch((e) => {
                throw new Error(ctrl.signal.aborted ? "Network timeout" : (e as Error)?.message || "Network error");
              })
              .finally(() => clearTimeout(t));
          },
        },
      });