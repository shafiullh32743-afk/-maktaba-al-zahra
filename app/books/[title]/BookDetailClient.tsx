"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  PenLine,
  FolderTree,
  Star,
  ArrowRight,
  User,
  Users,
  Receipt,
  Truck,
  Gift,
  Ticket,
  RotateCcw,
  Tag,
  Share2,
  Heart,
  MessageCircle,
  Menu,
  X,
  ShoppingCart,
  PackageMinus,
  Wallet,
  LogOut,
  Edit,
  Save,
  Trash2,
  ShoppingBag,
  Check,
  ShieldCheck,
  BadgeCheck,
  Link2,
  Eye,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { addToCart, getCartCount } from "@/lib/cart";
import { effectivePrice, isOnSale, salePercent, saleActive } from "@/lib/sale";

// فیس بک کا آئیکن (lucide-react میں شامل نہیں، اس لیے خود بنایا گیا ہے)
function FacebookIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5 3.66 9.15 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.5 1.49-3.89 3.78-3.89 1.1 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.44 2.91h-2.34V22c4.78-.79 8.44-4.94 8.44-9.94Z" />
    </svg>
  );
}

interface Book {
  id: string;
  title: string;
  slug?: string;
  author: string;
  category: string;
  price?: number;
  image_url?: string;
  views?: number;
  sale_price?: number | null;
  sale_ends_at?: string | null;
   weight?: number;
  stock?: number;
}

interface Review {
  id: string;
  book_title: string;
  customer_name: string;
  rating: number;
  comment: string;
  approved: boolean;
}

const WISHLIST_KEY = "maktaba-wishlist";

type Props = {
  initialBook: Book;
  initialReviews: Review[];
  initialRelated: Book[];
};

export default function BookDetailClient({ initialBook, initialReviews, initialRelated }: Props) {
  const router = useRouter();
  const [book, setBook] = useState<Book | null>(initialBook);
  const [reviews] = useState<Review[]>(initialReviews);
  const [relatedBooks] = useState<Book[]>(initialRelated);
  const [loaded] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [addedToCart, setAddedToCart] = useState(false);
  const [viewCount, setViewCount] = useState(initialBook.views ?? 0);
  const [sameAuthor, setSameAuthor] = useState<Book[]>([]);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    // اسی مصنف کی دیگر کتب
    let alive = true;
    supabase
      .from("books_public")
      .select("*")
      .eq("author", initialBook.author)
      .neq("id", initialBook.id)
      .limit(4)
      .then(({ data }) => {
        if (alive && data) setSameAuthor(data as Book[]);
      });
    return () => {
      alive = false;
    };
  }, [initialBook.id, initialBook.author]);

  // ایڈٹ اور اپ ڈیٹ کے لیے سٹیٹس (States)
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<Partial<Book>>(initialBook);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    // ایڈمن کی جانچ: لاگ ان کوکی موجود ہو تو ایڈٹ/ڈیلیٹ بٹن نظر آئیں گے
    setIsAdmin(/(^|;\s*)maktaba-auth=[^;]+/.test(document.cookie));
    try {
      const stored = localStorage.getItem(WISHLIST_KEY);
      const list: number[] = stored ? JSON.parse(stored) : [];
      setIsLiked(list.includes(Number(initialBook.id)));
    } catch {
      // storage error handling
    }
  }, [initialBook.id]);

  useEffect(() => {
    // ہر وزٹ پر کتاب کے "ویوز" کی تعداد ایک بڑھا دیں (صرف عام گاہکوں کے لیے، ایڈمن کی وزٹ شمار نہ ہو)
    if (!/(^|;\s*)maktaba-auth=[^;]+/.test(document.cookie)) {
      const newCount = (initialBook.views ?? 0) + 1;
      setViewCount(newCount);
      supabase.rpc("increment_book_views", { p_id: initialBook.id }).then();
    }
  }, [initialBook.id]);

  useEffect(() => {
    // عام گاہکوں کے لیے ٹوکری میں موجود اشیا کی تعداد
    const refresh = () => setCartCount(getCartCount());
    refresh();
    window.addEventListener("maktaba-cart-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("maktaba-cart-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const handleAddToCart = () => {
    if (!book) return;
    for (let i = 0; i < qty; i++) addToCart({
      id: book.id,
      title: book.title,
      author: book.author,
      price: effectivePrice(book) || book.price,
      slug: book.slug,
      image_url: book.image_url,
       weight: book.weight,
    });
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 1200);
  };

  // کتاب کی معلومات اپ ڈیٹ کرنے کا فنکشن
  const handleUpdateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book) return;

    setIsSaving(true);
    const { error } = await supabase
      .from("books")
      .update({
        title: editFormData.title,
        author: editFormData.author,
        category: editFormData.category,
        price: editFormData.price,
        image_url: editFormData.image_url,
      })
      .eq("id", book.id);

    setIsSaving(false);

    if (error) {
      alert("تبدیلی محفوظ کرنے میں مسئلہ آیا: " + error.message);
    } else {
      alert("کتاب کی معلومات کامیابی سے تبدیل ہو گئی ہیں!");
      setBook({ ...book, ...editFormData } as Book);
      setIsEditing(false);
    }
  };

  // کتاب ڈیلیٹ کرنے کا فنکشن
  const handleDeleteBook = async () => {
    if (!book) return;
    if (confirm("کیا آپ واقعی اس کتاب کو ڈیلیٹ کرنا چاہتے ہیں؟")) {
      const { error } = await supabase.from("books").delete().eq("id", book.id);
      if (error) {
        alert("کتاب ڈیلیٹ کرنے میں مسئلہ آیا: " + error.message);
      } else {
        alert("کتاب کامیابی سے ڈیلیٹ کر دی گئی ہے!");
        router.push("/books");
      }
    }
  };

  // آرڈر بٹن: کتاب ٹوکری میں ڈال کر سیدھا آرڈر فارم (ٹوکری) پر لے جائیں
  const handleWhatsAppOrder = () => {
    if (!book) return;
    for (let i = 0; i < qty; i++) addToCart({
      id: book.id,
      title: book.title,
      author: book.author,
      price: effectivePrice(book) || book.price,
      slug: book.slug,
      image_url: book.image_url,
      weight: book.weight,
    });
    router.push("/cart");
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFacebookShare = () => {
    const url = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(window.location.href);
    window.open(url, "_blank");
  };

  const handleWhatsAppShare = () => {
    if (!book) return;
    const message = book.title + " - " + window.location.href;
    const url = "https://wa.me/?text=" + encodeURIComponent(message);
    window.open(url, "_blank");
  };

  const toggleLike = () => {
    if (!book) return;
    const bid = Number(book.id);
    try {
      const stored = localStorage.getItem(WISHLIST_KEY);
      let list: number[] = stored ? JSON.parse(stored) : [];
      if (list.includes(bid)) {
        list = list.filter((x) => x !== bid);
      } else {
        list.push(bid);
      }
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    } catch {
      // storage unavailable
    }
    setIsLiked((prev) => !prev);
  };

  const unitPrice = book ? effectivePrice(book) : 0;
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const menuItems = [
    { href: "/", label: "ڈیش بورڈ", icon: LayoutDashboard },
    { href: "/books", label: "کتب", icon: BookOpen, active: true },
    { href: "/authors", label: "مصنفین", icon: PenLine },
    { href: "/categories", label: "زمرے", icon: FolderTree },
    { href: "/orders", label: "آرڈرز", icon: ShoppingCart },
    { href: "/customers", label: "کسٹمرز", icon: Users },
    { href: "/bills", label: "بل", icon: Receipt },
    { href: "/suppliers", label: "سپلائرز", icon: Truck },
    { href: "/loyalty", label: "لائلٹی پوائنٹس", icon: Gift },
    { href: "/coupons", label: "کوپنز", icon: Ticket },
    { href: "/returns", label: "واپسی/خراب", icon: RotateCcw },
    { href: "/reviews", label: "ریویوز", icon: Star },
    { href: "/low-stock", label: "کم سٹاک", icon: PackageMinus },
    { href: "/expenses", label: "اخراجات", icon: Wallet },
  ];

  return (
    <main className="min-h-screen flex bg-gradient-to-b from-emerald-50/60 via-slate-50 to-slate-50 font-sans" dir="rtl">
      {isAdmin && mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden"
        />
      )}

      {/* Sidebar - صرف ایڈمن کے لیے (لاگ اِن کے بعد) */}
      {isAdmin && (
        <aside
          className={`w-60 min-h-screen md:h-screen md:sticky md:top-0 border-r border-slate-200 bg-white p-4 flex flex-col fixed inset-y-0 right-0 z-50 transform transition-transform duration-300 shadow-sm ${
            mobileMenuOpen ? "translate-x-0" : "translate-x-full md:translate-x-0"
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shadow-sm">
                <BookOpen className="text-white" size={17} />
              </div>
              <h1 className="text-base font-bold text-slate-800">مكتبہ الزھراء</h1>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden text-slate-400 hover:text-slate-600"
            >
              <X size={20} />
            </button>
          </div>

          <nav className="mt-6 space-y-1 flex-1 overflow-y-auto pl-1">
            <p className="text-slate-400 text-[11px] font-semibold px-2 mb-1">مینو</p>
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    item.active
                      ? "bg-emerald-50 text-emerald-700 shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon size={16} className={item.active ? "text-emerald-600" : "text-slate-400"} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-100 pt-3 mt-2 space-y-2">
            <button
              onClick={() => {
                document.cookie = "maktaba-auth=; path=/; max-age=0";
                window.location.href = "/login";
              }}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg w-full text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors"
            >
              <LogOut size={16} className="text-slate-400" />
              لاگ آؤٹ
            </button>
            <p className="text-slate-400 text-[10px] text-center">مكتبہ الزھراء © 2026</p>
          </div>
        </aside>
      )}

      <section className="flex-1 p-4 md:p-6 max-w-7xl mx-auto">
        {/* Mobile Header - صرف ایڈمن کے لیے */}
        {isAdmin && (
          <div className="flex items-center justify-between md:hidden mb-4 bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-sm font-bold text-slate-800">مكتبہ الزھراء</h1>
          </div>
        )}

        {/* عوامی (کسٹمر) ہیڈر - لاگ اِن کے بغیر دیکھنے والوں کے لیے */}
        {!isAdmin && (
          <div className="flex items-center justify-between mb-4 bg-white/90 backdrop-blur p-3 rounded-2xl border border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.06)] sticky top-2 z-30">
            <Link href="/" className="flex items-center gap-2.5">
              <img src="/logo.jpg" alt="مكتبہ الزھراء" className="w-8 h-8 rounded-lg object-cover shadow-sm" />
              <h1 className="text-sm md:text-base font-bold text-slate-800">مكتبہ الزھراء</h1>
            </Link>
            <nav className="flex items-center gap-3 md:gap-4 text-xs font-semibold text-slate-600">
              <Link href="/shop" className="hover:text-emerald-600 transition">کتب</Link>
              <Link href="/shop" className="hidden sm:flex items-center gap-1 hover:text-emerald-600 transition">
                <FolderTree size={13} /> زمرے
              </Link>
              <Link href="/about" className="hover:text-emerald-600 transition">ہمارے بارے میں</Link>
              <Link href="/contact" className="hover:text-emerald-600 transition">رابطہ</Link>
                           <Link
                href="/cart"
                className="relative flex items-center justify-center rounded-lg bg-orange-50 hover:bg-orange-100 transition p-2"
              >
                <ShoppingCart size={17} className="text-orange-500" />
                {cartCount > 0 && (
                  <span className="absolute -top-2 -left-2 bg-rose-500 text-white text-[9px] font-bold rounded-full w-3.5 h-3.5 flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </Link>
            </nav>
          </div>
        )}

        <div className="w-full">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <Link
              href={isAdmin ? "/books" : "/shop"}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-blue-600 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-xs transition"
            >
              <ArrowRight size={15} /> واپس کتب کی فہرست
            </Link>
            {book && (
              <p className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-400 flex-1 mx-3 truncate">
                <Link href="/shop" className="hover:text-emerald-600">دکان</Link> /
                <span>{book.category}</span> /
                <span className="text-slate-600 font-semibold truncate">{book.title}</span>
              </p>
            )}

            {book && isAdmin && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-xs transition"
                >
                  <Edit size={14} />
                  {isEditing ? "منسوخ کریں" : "کتاب تبدیل کریں"}
                </button>

                <button
                  onClick={handleDeleteBook}
                  className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-xs transition"
                >
                  <Trash2 size={14} /> ڈیلیٹ کریں
                </button>
              </div>
            )}
          </div>

          {!loaded ? (
            <div className="flex items-center justify-center h-64">
              <p className="text-xs font-medium text-slate-400 animate-pulse">معلومات لوڈ ہو رہی ہیں...</p>
            </div>
          ) : !book ? (
            <div className="p-10 bg-white rounded-xl shadow-xs border border-slate-200 text-center">
              <BookOpen className="mx-auto text-slate-300 mb-2" size={36} />
              <p className="text-sm text-slate-500 font-semibold">مطلوبہ کتاب نہیں ملی</p>
            </div>
          ) : isEditing && isAdmin ? (
            /* ایڈٹ فارم (Edit Mode) */
            <form onSubmit={handleUpdateBook} className="bg-white p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
              <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">کتاب کی معلومات میں تبدیلی کریں</h2>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">کتاب کا عنوان</label>
                <input
                  type="text"
                  value={editFormData.title || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">مصنف کا نام</label>
                <input
                  type="text"
                  value={editFormData.author || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, author: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">زمرہ</label>
                  <input
                    type="text"
                    value={editFormData.category || ""}
                    onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">قیمت (PKR)</label>
                  <input
                    type="number"
                    value={editFormData.price || 0}
                    onChange={(e) => setEditFormData({ ...editFormData, price: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">تصویر کا لنک (Image URL)</label>
                <input
                  type="text"
                  value={editFormData.image_url || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, image_url: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center gap-1.5 shadow-xs transition"
                >
                  <Save size={15} /> {isSaving ? "سیو ہو رہا ہے..." : "تبدیلی محفوظ کریں"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-lg transition"
                >
                  منسوخ کریں
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* کتاب کا مرکزی ڈسپلے کارڈ */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-[0_6px_30px_rgba(15,23,42,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-0">
                <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between order-2 lg:order-1">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-100">
                        <Tag size={12} /> {book.category}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={toggleLike}
                          className={`p-2 rounded-lg border transition ${
                            isLiked
                              ? "bg-rose-50 border-rose-200 text-rose-500"
                              : "bg-slate-50 border-slate-200 text-slate-400 hover:text-rose-500"
                          }`}
                        >
                          <Heart size={16} className={isLiked ? "fill-rose-500" : ""} />
                        </button>
                        <button
                          onClick={handleShare}
                          className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 transition relative"
                          title="لنک کاپی کریں"
                        >
                          <Share2 size={16} />
                          {copied && (
                            <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] py-0.5 px-1.5 rounded shadow-xs">
                              کاپی ہو گیا!
                            </span>
                          )}
                        </button>
                      </div>
                    </div>

                    <h1 className="mt-4 text-2xl md:text-3xl font-extrabold text-slate-900 leading-snug">{book.title}</h1>

                    <p className="mt-2 text-slate-600 flex items-center gap-2 text-sm font-medium">
                      <User size={16} className="text-blue-600" />
                      مصنف / ناشر: <span className="text-slate-800 font-semibold">{book.author}</span>
                    </p>

                    {avgRating && (
                      <div className="mt-3 flex items-center gap-1 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200/60 w-fit">
                        <Star size={14} className="fill-amber-400 text-amber-400" />
                        <span className="font-bold text-slate-800 text-xs">{avgRating}</span>
                        <span className="text-[10px] text-slate-400">({reviews.length} ریویوز)</span>
                      </div>
                    )}

                    <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                      <Eye size={13} /> دیکھا گیا: {viewCount.toLocaleString()} بار
                    </p>

                    {book.price ? (
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <div className="inline-flex items-baseline gap-1 rounded-2xl bg-gradient-to-l from-emerald-50 to-teal-50 border border-emerald-100 px-5 py-2.5">
                          <span className="text-xs font-semibold text-emerald-500">Rs</span>
                          <span className="text-3xl font-extrabold text-emerald-700 tracking-tight">
                            {unitPrice.toLocaleString()}
                          </span>
                          {isOnSale(book) && (
                            <span className="ms-2 text-sm text-slate-400 line-through">Rs {Number(book.price).toLocaleString()}</span>
                          )}
                        </div>
                        {isOnSale(book) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 text-white px-3 py-1.5 text-[11px] font-extrabold shadow-md shadow-rose-500/30">
                            🔥 سیل — {salePercent(book)}% رعایت
                            {book.sale_ends_at && saleActive(book.sale_ends_at) ? <span className="font-medium opacity-90"> • {String(book.sale_ends_at).slice(0, 10)} تک</span> : null}
                          </span>
                        )}
                        {book.stock !== undefined && book.stock !== null && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold border ${
                              book.stock <= 0
                                ? "bg-rose-50 text-rose-600 border-rose-100"
                                : book.stock <= 5
                                ? "bg-amber-50 text-amber-700 border-amber-100"
                                : "bg-emerald-50 text-emerald-700 border-emerald-100"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${book.stock <= 0 ? "bg-rose-500" : book.stock <= 5 ? "bg-amber-500" : "bg-emerald-500"}`} />
                            {book.stock <= 0 ? "فی الحال دستیاب نہیں" : book.stock <= 5 ? `صرف ${book.stock} نسخے باقی` : "سٹاک میں موجود"}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="mt-5 inline-block bg-slate-100 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-semibold">
                        مفت دستیاب
                      </div>
                    )}

                    {/* اعتماد کے بیجز */}
                    <div className="mt-5 bg-slate-50/80 border border-slate-100 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <Truck size={15} className="text-blue-600 shrink-0" />
                        پاکستان بھر میں تیز ترسیل
                      </div>
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <ShieldCheck size={15} className="text-blue-600 shrink-0" />
                        محفوظ اور قابلِ اعتماد ادائیگی
                      </div>
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <BadgeCheck size={15} className="text-blue-600 shrink-0" />
                        مستند اور معتبر بک سٹور
                      </div>
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        <Gift size={15} className="text-blue-600 shrink-0" />
                        کیش آن ڈلیوری اور آن لائن آرڈر کی سہولت
                      </div>
                    </div>

                    {!isAdmin && (
                      <div className="mt-5 flex items-center gap-3">
                        <span className="text-xs font-semibold text-slate-500">تعداد:</span>
                        <div className="flex items-center gap-1 bg-slate-50 border border-slate-100 rounded-full p-1" dir="ltr">
                          <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-rose-50">−</button>
                          <span className="min-w-8 text-center text-sm font-bold text-slate-800">{qty}</span>
                          <button onClick={() => setQty((q) => Math.min(book.stock && book.stock > 0 ? book.stock : 20, q + 1))} className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50">+</button>
                        </div>
                        {book.price ? <span className="text-xs text-slate-400">کل: <b className="text-slate-700">Rs {(unitPrice * qty).toLocaleString()}</b></span> : null}
                      </div>
                    )}

                    {!isAdmin && (
                      <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
                        <button
                          onClick={handleAddToCart}
                          className={`flex-1 font-bold py-3 px-5 rounded-2xl flex items-center justify-center gap-2 text-sm shadow-md shadow-blue-600/20 transition ${
                            addedToCart
                              ? "bg-emerald-600 text-white"
                              : "bg-blue-600 hover:bg-blue-700 text-white"
                          }`}
                        >
                          {addedToCart ? (
                            <>
                              <Check size={16} /> ٹوکری میں شامل ہو گئی
                            </>
                          ) : (
                            <>
                              <ShoppingBag size={16} /> ٹوکری میں شامل کریں
                            </>
                          )}
                        </button>
                        <button
                          onClick={handleWhatsAppOrder}
                          className="flex-1 bg-gradient-to-l from-emerald-600 to-teal-500 hover:opacity-90 text-white font-bold py-3 px-5 rounded-2xl flex items-center justify-center gap-2 text-sm shadow-md shadow-emerald-600/20 transition"
                        >
                          <ShoppingCart size={16} /> ابھی آرڈر کریں
                        </button>
                      </div>
                    )}

                    {/* سوشل شیئر آئیکنز */}
                    <div className="mt-5 flex items-center gap-2.5">
                      <span className="text-[11px] font-semibold text-slate-400">شیئر کریں:</span>
                      <button
                        onClick={handleFacebookShare}
                        title="فیس بک پر شیئر کریں"
                        className="w-8 h-8 rounded-full bg-[#1877F2]/10 text-[#1877F2] flex items-center justify-center hover:bg-[#1877F2]/20 transition"
                      >
                        <FacebookIcon size={15} />
                      </button>
                      <button
                        onClick={handleWhatsAppShare}
                        title="واٹس ایپ پر شیئر کریں"
                        className="w-8 h-8 rounded-full bg-[#25D366]/10 text-[#25D366] flex items-center justify-center hover:bg-[#25D366]/20 transition"
                      >
                        <MessageCircle size={15} />
                      </button>
                      <button
                        onClick={handleShare}
                        title="لنک کاپی کریں"
                        className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 transition"
                      >
                        <Link2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* قارئین کی رائے (Reviews) */}
                  {reviews.length > 0 && (
                    <div className="mt-8 pt-5 border-t border-slate-100">
                      <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                        <Star size={15} className="text-amber-500 fill-amber-400" /> قارئین کی رائے
                      </h3>
                      <div className="space-y-2 max-h-48 overflow-y-auto pl-1">
                        {reviews.map((r) => (
                          <div key={r.id} className="rounded-2xl bg-slate-50 p-3 border border-slate-100">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-800 text-xs">{r.customer_name}</span>
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star key={s} size={11} className={s <= r.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
                                ))}
                              </div>
                            </div>
                            <p className="mt-1 text-slate-600 text-xs">{r.comment}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* تصویر والا حصہ */}
                <div className="lg:col-span-5 bg-gradient-to-br from-emerald-50 via-sky-50 to-violet-50 p-8 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-slate-100 order-1 lg:order-2">
                  <div className="relative h-96 w-64 rounded-2xl overflow-hidden shadow-[0_20px_50px_rgba(15,23,42,0.25)] border-4 border-white lg:-rotate-2 hover:rotate-0 transition-transform duration-500">
                    {book.image_url ? (
                      <img
                        src={book.image_url}
                        alt={`${book.title} — ${book.author}`}
                        title={book.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-slate-400">
                        <BookOpen size={48} />
                        <span className="mt-2 text-xs font-medium">سرورق دستیاب نہیں</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* اسی مصنف کی دیگر کتب */}
              {sameAuthor.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-sm font-bold text-slate-800 mb-3">{book.author} کی دیگر کتابیں</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {sameAuthor.map((rb) => (
                      <Link
                        key={rb.id}
                        href={`/books/${rb.slug || encodeURIComponent(rb.title)}`}
                        className="bg-white rounded-2xl border border-slate-100 p-3 shadow-[0_2px_12px_rgba(15,23,42,0.06)] hover:-translate-y-1 hover:shadow-lg transition-all block"
                      >
                        <div className="relative h-28 w-full rounded-xl bg-slate-50 flex items-center justify-center overflow-hidden">
                          {rb.image_url ? (
                            <img src={rb.image_url} alt={`${rb.title} — ${rb.author}`} loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <BookOpen size={24} className="text-slate-300" />
                          )}
                        </div>
                        <p className="mt-2 text-xs font-semibold text-slate-800 line-clamp-1">{rb.title}</p>
                        {rb.price ? <p className="mt-1 text-[11px] font-bold text-emerald-600">Rs {Number(rb.price).toLocaleString()}</p> : null}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* متعلقہ کتب (Related Books) */}
              {relatedBooks.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-sm font-bold text-slate-800 mb-3">متعلقہ کتابیں</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {relatedBooks.map((rb) => (
                      <Link
                        key={rb.id}
                        href={`/books/${rb.slug || encodeURIComponent(rb.title)}`}
                        className="bg-white rounded-2xl border border-slate-100 p-3 shadow-[0_2px_12px_rgba(15,23,42,0.06)] hover:-translate-y-1 hover:shadow-lg transition-all block"
                      >
                        <div className="relative h-28 w-full rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden border border-slate-100">
                          {rb.image_url ? (
                            <img src={rb.image_url} alt={rb.title} className="w-full h-full object-cover" />
                          ) : (
                            <BookOpen size={24} className="text-slate-300" />
                          )}
                        </div>
                        <p className="mt-2 text-xs font-semibold text-slate-800 line-clamp-1">{rb.title}</p>
                        {rb.price ? (
                          <p className="mt-1 text-[11px] font-bold text-emerald-600">Rs {Number(rb.price).toLocaleString()}</p>
                        ) : (
                          <p className="mt-1 text-[10px] text-slate-400">مفت</p>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* موبائل پر نیچے چپکی ہوئی خریداری پٹی */}
        {!isAdmin && book && !isEditing && (
          <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-100 p-3 flex items-center gap-2 shadow-[0_-4px_20px_rgba(15,23,42,0.08)]">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400 truncate max-w-28">{book.title}</p>
              {book.price ? <p className="text-sm font-extrabold text-emerald-600">Rs {(unitPrice * qty).toLocaleString()}</p> : null}
            </div>
            <button onClick={handleAddToCart} className="flex-1 bg-blue-600 text-white font-bold text-xs py-3 rounded-2xl">
              {addedToCart ? "شامل ہو گئی ✓" : "ٹوکری میں شامل کریں"}
            </button>
            <button onClick={handleWhatsAppOrder} className="p-3 rounded-2xl bg-emerald-600 text-white" aria-label="ابھی آرڈر کریں">
              <ShoppingCart size={18} />
            </button>
          </div>
        )}

        {/* عوامی فوٹر - صرف کسٹمرز کے لیے */}
        {!isAdmin && (
          <footer className="mt-10 mb-16 lg:mb-0 pt-6 border-t border-slate-200 flex flex-col items-center gap-2.5">
            <img src="/logo.jpg" alt="مكتبہ الزھراء" className="h-9 w-auto rounded-md opacity-90" />
            <p className="text-slate-400 text-xs text-center">
              © 2026 مكتبہ الزھراء. جملہ حقوق محفوظ ہیں۔
            </p>
          </footer>
        )}
      </section>
    </main>
  );
}