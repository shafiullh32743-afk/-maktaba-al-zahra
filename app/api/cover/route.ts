import { supabase } from "@/lib/supabaseClient";

// کتاب کا سرورق اپنی ہی سائٹ سے لوٹاتا ہے تاکہ ایڈمن پینل میں تصویر کاپی/شیئر ہو سکے
// پتہ: /api/cover?id=کتاب_کا_نمبر
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isFinite(id) || id <= 0) return new Response("bad id", { status: 400 });

  const { data } = await supabase.from("books_public").select("image_url").eq("id", id).limit(1);
  const url = data && data[0] ? (data[0] as { image_url?: string | null }).image_url : null;
  if (!url) return new Response("no image", { status: 404 });

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return new Response("fetch failed", { status: 502 });
    const type = res.headers.get("content-type") || "image/jpeg";
    const buf = await res.arrayBuffer();
    return new Response(buf, {
      headers: { "Content-Type": type, "Cache-Control": "private, max-age=300" },
    });
  } catch {
    return new Response("error", { status: 502 });
  }
}