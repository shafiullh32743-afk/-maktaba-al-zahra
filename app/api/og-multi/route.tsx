import { ImageResponse } from "next/og";
import { supabase } from "@/lib/supabaseClient";

// کئی کتابوں کی مشترکہ شیئر تصویر (1200×630): زیادہ سے زیادہ 4 سرورق پورے اور صاف
// پتہ: /api/og-multi?ids=1,2,3,4&n=کل_تعداد&p=رعایت_فیصد
export const revalidate = 3600;

const W = 1200;
const H = 630;

async function coverDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "image/jpeg";
    if (!/png|jpe?g|gif/i.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const ids = (sp.get("ids") || "")
    .split(",")
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x) && x > 0)
    .slice(0, 4);
  const total = Math.max(ids.length, Math.min(500, Number(sp.get("n")) || ids.length));
  const pct = (sp.get("p") || "").replace(/[^0-9\-]/g, "").slice(0, 7);
  const plain = sp.get("plain") === "1"; // صرف سرورق، سفید پس منظر، کوئی لکھائی نہیں

  let covers: (string | null)[] = [];
  if (ids.length > 0) {
    const { data } = await supabase.from("books_public").select("id,image_url").in("id", ids);
    const byId = new Map<number, string | null>((data || []).map((b: any) => [Number(b.id), b.image_url || null]));
    covers = await Promise.all(ids.map(async (id) => (byId.get(id) ? await coverDataUri(String(byId.get(id))) : null)));
  }
  const k = Math.max(1, covers.length);
  const gap = 24;
  const padX = 60;
  const boxW = Math.floor((W - padX * 2 - gap * (k - 1)) / k);
  const boxH = plain ? 540 : 360;

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          flexDirection: "column",
          background: plain ? "#ffffff" : "linear-gradient(135deg, #0a2f2c 0%, #0f5750 60%, #14706a 100%)",
          color: "#ffffff",
          padding: plain ? `20px ${padX}px` : `34px ${padX}px 30px`,
          justifyContent: plain ? "center" : "flex-start",
        }}
      >
        {!plain && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 30, letterSpacing: 7, color: "#e6c878", fontWeight: 700 }}>MAKTABA AL-ZAHRA</div>
            <div style={{ display: "flex", fontSize: 22, color: "#bfe3dc", marginTop: 6 }}>Islamic Books • Faisalabad</div>
          </div>
          {pct ? (
            <div style={{ display: "flex", background: "#e11d48", color: "#fff", fontSize: 40, fontWeight: 800, padding: "10px 30px", borderRadius: 999 }}>
              {pct.includes("-") ? `SALE ${pct.replace("-", "–")}% OFF` : `SALE ${pct}% OFF`}
            </div>
          ) : (
            <div style={{ display: "flex", background: "#e6c878", color: "#3b2d07", fontSize: 34, fontWeight: 800, padding: "10px 30px", borderRadius: 999 }}>
              SELECTED BOOKS
            </div>
          )}
        </div>

        )}

        {/* سرورق */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginTop: plain ? 0 : 26 }}>
          {covers.map((c, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: boxW,
                height: boxH + 24,
                background: plain ? "#ffffff" : "#f6f1e3",
                borderRadius: 22,
                padding: 12,
                marginLeft: i === 0 ? 0 : gap,
                boxShadow: plain ? "none" : "0 18px 44px rgba(0,0,0,0.4)",
              }}
            >
              {c ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c} width={boxW - 24} height={boxH} style={{ objectFit: "contain" }} alt="" />
              ) : (
                <div style={{ display: "flex", fontSize: 44, color: "#0f5750", fontWeight: 800 }}>BOOK</div>
              )}
            </div>
          ))}
        </div>

        {!plain && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 26 }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800, color: "#fde68a" }}>
            {total > 1 ? `${total} Books` : "1 Book"}
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "#d7efe9" }}>Delivery all over Pakistan  •  WhatsApp 0305 5232889</div>
        </div>
        )}
      </div>
    ),
    {
      width: W,
      height: H,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" },
    }
  );
}