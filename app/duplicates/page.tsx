"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { normalizeUrdu } from "@/lib/search";

interface Book {
  id: number;
  title: string;
  author: string | null;
  price?: number | null;
  stock?: number | null;
  category?: string | null;
}

const key = (s: string) => normalizeUrdu(s).replace(/[^\p{L}\p{N}]/gu, "");

export default function DuplicatesPage() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("books")
      .select("id,title,author,price,stock,category")
      .order("title");
    setBooks((data as Book[]) || []);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const map = new Map<string, Book[]>();
  for (const b of books) {
    const k = key(b.title || "");
    if (!k) continue;
    map.set(k, [...(map.get(k) || []), b]);
  }
  const groups = Array.from(map.values()).filter((g) => g.length > 1);

  const del = async (b: Book) => {
    if (!confirm(`"${b.title}" (نمبر ${b.id}) حذف کریں؟ یہ واپس نہیں آئے گی۔`)) return;
    const { error } = await supabase.from("books").delete().eq("id", b.id);
    setMsg(error ? "حذف نہیں ہوئی: " + error.message : "حذف ہو گئی ✅");
    load();
  };

  return (
    <div dir="rtl" style={{ maxWidth: 800, margin: "0 auto", padding: 16, fontFamily: "inherit" }}>
      <Link href="/books" style={{ color: "#0a7" }}>← کتب</Link>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: "12px 0" }}>🔎 ڈبل کتابیں</h1>
      {msg && <p style={{ background: "#eef", padding: 8, borderRadius: 8 }}>{msg}</p>}
      {loading ? (
        <p>لوڈ ہو رہا ہے...</p>
      ) : groups.length === 0 ? (
        <p>✅ کوئی ڈبل کتاب نہیں ملی۔ (کل کتابیں: {books.length})</p>
      ) : (
        <>
          <p>{groups.length} نام ڈبل ملے۔ جو کتاب رکھنی ہے اسے چھوڑیں، فالتو کو حذف کریں۔</p>
          {groups.map((g, i) => (
            <div key={i} style={{ border: "1px solid #ddd", borderRadius: 12, padding: 10, margin: "10px 0" }}>
              {g.map((b) => (
                <div key={b.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px dashed #eee", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <b>{b.title}</b>
                    <div style={{ fontSize: 12, color: "#666" }}>
                      {b.author || "—"} · قیمت {b.price ?? "—"} · اسٹاک {b.stock ?? 0} · نمبر {b.id}
                    </div>
                  </div>
                  <button onClick={() => del(b)} style={{ background: "#e33", color: "#fff", border: 0, borderRadius: 8, padding: "6px 12px" }}>
                    حذف
                  </button>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}