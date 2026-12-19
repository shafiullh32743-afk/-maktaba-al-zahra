"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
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
  Truck,
  RotateCcw,
  Star,
  PackageMinus,
  Wallet,
  Search,
  ArrowUpRight,
  UserCheck,
  Plus,
  Edit2,
  BookMarked,
  Sun,
  Moon,
  Globe,
  Banknote as DebtIcon,
  Moon as ZakatIcon,
  Flame,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { buildMenu } from "@/lib/adminMenu";
import { isOnSale, salePercent } from "@/lib/sale";

interface Book {
  id: string | number;
  title: string;
  slug?: string;
  author: string;
  price?: number | null;
  sale_price?: number | null;
  sale_ends_at?: string | null;
}

export default function AuthorsPage() {
  const [darkMode, setDarkMode] = useState(false);
  const [lang, setLang] = useState<"ur" | "en">("ur");
  const [books, setBooks] = useState<Book[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [authorNameInput, setAuthorNameInput] = useState("");
  const [editingAuthor, setEditingAuthor] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ڈیٹا حاصل کرنے کا فنکشن
  const fetchBooks = async () => {
    setLoaded(false);
    const { data, error } = await supabase.from("books").select("*");
    if (!error && data) {
      setBooks(data);
    }
    setLoaded(true);
  };

  useEffect(() => {
    fetchBooks();
  }, []);

  const authorMap: Record<string, Book[]> = {};
  books.forEach((book) => {
    if (book.author) {
      const trimmedAuthor = book.author.trim();
      if (!authorMap[trimmedAuthor]) authorMap[trimmedAuthor] = [];
      authorMap[trimmedAuthor].push(book);
    }
  });

  const authors = Object.keys(authorMap);

  const filteredAuthors = authors.filter((author) => {
    const matchesAuthor = author.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesBook = authorMap[author].some((book) =>
      book.title.toLowerCase().includes(searchTerm.toLowerCase())
    );
    return matchesAuthor || matchesBook;
  });

  // ---- مصنف کی تمام کتب پر سیل ----
  const [saleAuthor, setSaleAuthor] = useState<string | null>(null);
  const [salePct, setSalePct] = useState("");
  const [saleEnd, setSaleEnd] = useState("");
  const [saleBusy, setSaleBusy] = useState(false);

  const openSale = (author: string) => {
    const list = authorMap[author] || [];
    const on = list.filter((b) => isOnSale(b));
    setSalePct(on.length > 0 ? String(salePercent(on[0])) : "");
    const end = on.find((b) => b.sale_ends_at)?.sale_ends_at;
    setSaleEnd(end ? String(end).slice(0, 10) : "");
    setSaleAuthor(author);
  };

  const applyAuthorSale = async (clear: boolean) => {
    if (!saleAuthor) return;
    const pct = Number(salePct);
    if (!clear && (!(pct > 0) || pct >= 100)) {
      alert("رعایت کی فیصد 1 سے 99 کے درمیان لکھیں");
      return;
    }
    setSaleBusy(true);
    const updates = (authorMap[saleAuthor] || [])
      .filter((b) => clear || Number(b.price) > 0)
      .map((b) => ({
        id: b.id,
        sale_price: clear ? null : Math.max(1, Math.round(Number(b.price) * (1 - pct / 100))),
        sale_ends_at: clear ? null : saleEnd || null,
      }));
    const results = await Promise.all(
      updates.map((u) => supabase.from("books").update({ sale_price: u.sale_price, sale_ends_at: u.sale_ends_at }).eq("id", u.id))
    );
    setSaleBusy(false);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      alert("سیل محفوظ نہیں ہو سکی: " + failed.error.message);
      return;
    }
    setBooks((prev) =>
      prev.map((b) => {
        const u = updates.find((x) => x.id === b.id);
        return u ? { ...b, sale_price: u.sale_price, sale_ends_at: u.sale_ends_at } : b;
      })
    );
    setSaleAuthor(null);
  };

  const handleSaveAuthor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorNameInput.trim()) return;

    setIsSubmitting(true);

    if (editingAuthor) {
      const { error } = await supabase
        .from("books")
        .update({ author: authorNameInput.trim() })
        .eq("author", editingAuthor);

      if (!error) {
        await fetchBooks();
        closeModal();
      } else {
        alert(lang === "ur" ? "مصنف اپڈیٹ کرنے میں مسئلہ پیش آیا!" : "Error updating author!");
      }
    } else {
      alert(lang === "ur" ? "نیا مصنف کامیابی سے شامل کر لیا گیا ہے!" : "Author added successfully!");
      closeModal();
    }

    setIsSubmitting(false);
  };

  const openModalForEdit = (author: string) => {
    setEditingAuthor(author);
    setAuthorNameInput(author);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingAuthor(null);
    setAuthorNameInput("");
  };

  const t = {
    ur: {
      welcomeBanner: "مكتبہ الزھراء میں خوش آمدید — آن لائن اسلامک بک سٹور",
      menu: "مینو",
      dashboard: "ڈیش بورڈ",
      books: "کتب",
      authors: "مصنفین",
      categories: "زمرے",
      orders: "آرڈرز",
      customers: "کسٹمرز",
      bills: "بل / انوائس",
      suppliers: "سپلائرز",
      returns: "واپسی/خراب",
      reviews: "ریویوز",
      lowStock: "کم سٹاک",
      expenses: "اخراجات",
      logout: "لاگ آؤٹ",
      title: "مصنفین ✍️",
      subtitle: "تمام مصنفین اور ان کی تخلیقات کی فہرست",
      searchPlaceholder: "مصنف یا کتاب تلاش کریں...",
      addAuthor: "نیا مصنف",
      booksCount: "کتب",
      moreBooks: "مزید کتابیں",
      viewAllBooks: "تمام کتب دیکھیں",
      noResults: "کوئی مصنف یا کتاب نہیں ملی",
      noAuthorsYet: "ابھی کوئی مصنف موجود نہیں",
      modalTitleEdit: "مصنف کا نام تبدیل کریں",
      modalTitleAdd: "نیا مصنف شامل کریں",
      modalDescEdit: "اس سے ان کی تمام منسلک کتب میں مصنف کا نام اپڈیٹ ہو جائے گا۔",
      modalDescAdd: "نئے مصنف کا اندراج درج کریں۔",
      authorNameLabel: "مصنف کا نام",
      authorPlaceholder: "مثال: مولانا ابو الکلام آزاد",
      cancel: "منسوخ",
      save: "محفوظ کریں",
      saving: "محفوظ ہو رہا ہے...",
    },
    en: {
      welcomeBanner: "Welcome to Maktaba Al-Zahra — Online Islamic Book Store",
      menu: "Menu",
      dashboard: "Dashboard",
      books: "Books",
      authors: "Authors",
      categories: "Categories",
      orders: "Orders",
      customers: "Customers",
      bills: "Bills / Invoices",
      suppliers: "Suppliers",
      returns: "Returns",
      reviews: "Reviews",
      lowStock: "Low Stock",
      expenses: "Expenses",
      logout: "Logout",
      title: "Authors ✍️",
      subtitle: "List of all authors and their creations",
      searchPlaceholder: "Search author or book...",
      addAuthor: "New Author",
      booksCount: "books",
      moreBooks: "more books",
      viewAllBooks: "View all books",
      noResults: "No author or book found",
      noAuthorsYet: "No authors available yet",
      modalTitleEdit: "Edit Author Name",
      modalTitleAdd: "Add New Author",
      modalDescEdit: "This will update the author's name across all their linked books.",
      modalDescAdd: "Enter the new author's name.",
      authorNameLabel: "Author Name",
      authorPlaceholder: "e.g., Allama Iqbal",
      cancel: "Cancel",
      save: "Save",
      saving: "Saving...",
    },
  }[lang];

  const menuItems = buildMenu("/authors", lang);

  return (
    <main
      dir={lang === "ur" ? "rtl" : "ltr"}
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50/60 text-slate-800"
      }`}
    >
      {/* اوپر کا بینر و نائٹ/لینگویج سوئچ */}
      <div className={`${darkMode ? "bg-emerald-950" : "bg-emerald-800"} text-white text-xs py-2 px-4 flex flex-col md:flex-row items-center justify-between gap-2 text-center font-medium`}>
        <div className="flex-1 text-center">
          <span>{t.welcomeBanner}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-1 rounded bg-emerald-700 hover:bg-gradient-to-l from-emerald-600 to-teal-500 text-white transition flex items-center gap-1 text-[11px] px-2"
          >
            {darkMode ? <Sun size={14} /> : <Moon size={14} />}
            <span>{darkMode ? "Light" : "Dark"}</span>
          </button>

          <button
            onClick={() => setLang(lang === "ur" ? "en" : "ur")}
            className="p-1 rounded bg-emerald-700 hover:bg-gradient-to-l from-emerald-600 to-teal-500 text-white transition flex items-center gap-1 text-[11px] px-2 font-bold"
          >
            <Globe size={14} />
            <span>{lang === "ur" ? "English" : "اردو"}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-1">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden"
          />
        )}

        {/* Sidebar */}
        <aside
          className={`w-60 min-h-screen md:h-screen md:sticky md:top-0 border-l border-r ${
            darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.05)]"
          } p-4 flex flex-col fixed inset-y-0 ${
            lang === "ur" ? "right-0" : "left-0"
          } z-50 transform transition-transform duration-300 shadow-sm ${
            mobileMenuOpen
              ? "translate-x-0"
              : lang === "ur"
              ? "translate-x-full md:translate-x-0"
              : "-translate-x-full md:translate-x-0"
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <div className="flex items-center gap-2.5">
              <img src="/logo.jpg" alt="logo" className="w-9 h-9 rounded-2xl object-cover ring-2 ring-emerald-200" />
              <h1 className={`text-base font-bold ${darkMode ? "text-white" : "text-slate-800"}`}>مكتبہ الزھراء</h1>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden text-slate-400 hover:text-slate-600"
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation */}
          <nav className="mt-6 space-y-1 flex-1 overflow-y-auto pl-1">
            <p className="text-slate-400 text-[11px] font-semibold px-2 mb-1">{t.menu}</p>
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-normal transition-colors ${
                    item.active
                      ? darkMode
                        ? "bg-emerald-900/50 text-emerald-300"
                        : "bg-emerald-50 text-emerald-700 shadow-[0_2px_14px_rgba(15,23,42,0.05)]"
                      : darkMode
                      ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon size={15} className={item.active ? "text-emerald-600" : "text-slate-400"} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Footer / Logout */}
          <div className={`border-t ${darkMode ? "border-slate-800" : "border-slate-100"} pt-3 mt-2 space-y-2`}>
            <button
              onClick={() => {
                document.cookie = "maktaba-auth=; path=/; max-age=0";
                window.location.href = "/login";
              }}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg w-full text-xs font-medium text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
            >
              <LogOut size={16} />
              {t.logout}
            </button>
            <p className="text-slate-500 text-[10px] text-center">مكتبہ الزھراء © 2026</p>
          </div>
        </aside>

        {/* Main Content Area */}
        <section className="flex-1 p-4 md:p-6 max-w-7xl mx-auto min-w-0">
          {/* Mobile Header */}
          <div className={`flex items-center justify-between md:hidden mb-4 p-3 rounded-xl border ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.05)]"}`}>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-sm font-bold">مكتبہ الزھراء</h1>
          </div>

          {/* Title & Actions Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className={`text-xl font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>{t.title}</h2>
              <p className="text-xs text-slate-400 mt-0.5">{t.subtitle}</p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
              {/* Search Input */}
              <div className="relative w-full sm:w-64">
                <Search className={`absolute ${lang === "ur" ? "right-3" : "left-3"} top-1/2 -translate-y-1/2 text-slate-400`} size={15} />
                <input
                  type="text"
                  placeholder={t.searchPlaceholder}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`w-full ${lang === "ur" ? "pr-9 pl-3" : "pl-9 pr-3"} py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition shadow-[0_2px_14px_rgba(15,23,42,0.05)] ${
                    darkMode ? "bg-slate-900 border-slate-800 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-800"
                  }`}
                />
              </div>

              {/* Add Author Button */}
              <button
                onClick={() => {
                  setEditingAuthor(null);
                  setAuthorNameInput("");
                  setIsModalOpen(true);
                }}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-500 text-white text-xs font-semibold hover:opacity-90 transition shadow-[0_2px_14px_rgba(15,23,42,0.05)]"
              >
                <Plus size={15} />
                <span>{t.addAuthor}</span>
              </button>
            </div>
          </div>

          {/* Loading / Cards Grid */}
          {!loaded ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className={`rounded-xl border p-4 h-44 animate-pulse ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.05)]"}`}>
                  <div className={`h-5 rounded w-1/3 mb-3 ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}></div>
                  <div className={`h-4 rounded w-2/3 mb-2 ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}></div>
                  <div className={`h-3 rounded w-1/2 mb-1 ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}></div>
                </div>
              ))}
            </div>
          ) : filteredAuthors.length === 0 ? (
            <div className={`rounded-xl border p-12 text-center shadow-[0_2px_14px_rgba(15,23,42,0.05)] ${darkMode ? "bg-slate-900 border-slate-800 text-slate-400" : "bg-white border-slate-200 text-slate-500"}`}>
              <PenLine className="mx-auto text-slate-300 mb-2" size={32} />
              <p className="text-xs">
                {searchTerm ? t.noResults : t.noAuthorsYet}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredAuthors.map((author) => (
                <div
                  key={author}
                  className={`rounded-xl border p-4 shadow-[0_2px_14px_rgba(15,23,42,0.05)] transition-all flex flex-col justify-between group ${
                    darkMode ? "bg-slate-900 border-slate-800 hover:border-slate-700" : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-lg ${darkMode ? "bg-emerald-950 text-emerald-400" : "bg-emerald-50 text-emerald-600"}`}>
                          <UserCheck size={18} />
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
                          {authorMap[author].length} {t.booksCount}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                      {(() => {
                        const onN = authorMap[author].filter((b) => isOnSale(b)).length;
                        return (
                          <button
                            onClick={() => openSale(author)}
                            title="اس مصنف کی تمام کتب پر سیل"
                            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                              onN > 0 ? "border-rose-500 bg-rose-500 text-white" : darkMode ? "border-rose-900 bg-rose-950 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                            }`}
                          >
                            <Flame size={12} />
                            {onN > 0 ? `سیل ${salePercent(authorMap[author].find((b) => isOnSale(b)) as Book)}%` : "سیل"}
                          </button>
                        );
                      })()}
                      <button
                        onClick={() => openModalForEdit(author)}
                        className={`p-1 rounded-md transition ${darkMode ? "text-slate-400 hover:text-emerald-400 hover:bg-slate-800" : "text-slate-400 hover:text-emerald-600 hover:bg-slate-50"}`}
                        title="ترمیم کریں"
                      >
                        <Edit2 size={14} />
                      </button>
                      </div>
                    </div>

                    <Link
                      href={`/books?author=${encodeURIComponent(author)}`}
                      className="group-hover:text-emerald-500 transition-colors"
                    >
                      <h3 className={`text-sm font-bold ${darkMode ? "text-white" : "text-slate-800"}`}>{author}</h3>
                    </Link>

                    {/* کتب کی فہرست */}
                    <ul className={`mt-3 space-y-1 divide-y ${darkMode ? "divide-slate-800" : "divide-slate-50"}`}>
                      {authorMap[author].slice(0, 4).map((book) => (
                        <li key={book.id} className="pt-1 first:pt-0">
                          <Link
                            href={`/books/${encodeURIComponent(book.slug || book.title)}`}
                            className={`text-xs transition flex items-center gap-1.5 truncate ${darkMode ? "text-slate-400 hover:text-emerald-400" : "text-slate-500 hover:text-emerald-600"}`}
                          >
                            <BookMarked size={12} className="text-slate-400 shrink-0" />
                            <span className="truncate">{book.title}</span>
                          </Link>
                        </li>
                      ))}
                      {authorMap[author].length > 4 && (
                        <li className="pt-1 text-[10px] text-slate-400 font-medium">
                          + {authorMap[author].length - 4} {t.moreBooks}
                        </li>
                      )}
                    </ul>
                  </div>

                  <div className={`mt-4 pt-3 border-t ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
                    <Link
                      href={`/books?author=${encodeURIComponent(author)}`}
                      className="flex items-center justify-between text-xs font-semibold text-emerald-500 hover:underline"
                    >
                      <span>{t.viewAllBooks}</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          {saleAuthor && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
              <div className={`relative w-full max-w-md rounded-2xl border p-5 shadow-xl ${darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"}`}>
                <button onClick={() => setSaleAuthor(null)} className="absolute left-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <X size={18} />
                </button>
                <h3 className="flex items-center gap-2 text-base font-extrabold">
                  <Flame size={18} className="text-rose-500" /> سیل لگائیں
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {saleAuthor} کی تمام {(authorMap[saleAuthor] || []).length} کتب پر
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {[10, 15, 20, 25, 30, 40, 50].map((p) => (
                    <button
                      key={p}
                      onClick={() => setSalePct(String(p))}
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                        salePct === String(p) ? "border-rose-500 bg-rose-500 text-white" : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-rose-50"
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <label className="block">
                    <span className="mb-1 block font-semibold">رعایت فیصد</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={salePct}
                      onChange={(e) => setSalePct(e.target.value)}
                      placeholder="مثلاً 20"
                      className="w-full rounded-lg border border-slate-200 bg-white p-2 text-slate-800 focus:border-rose-400 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold">آخری تاریخ (اختیاری)</span>
                    <input
                      type="date"
                      value={saleEnd}
                      onChange={(e) => setSaleEnd(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white p-2 text-slate-800 focus:border-rose-400 focus:outline-none"
                    />
                  </label>
                </div>

                {Number(salePct) > 0 && Number(salePct) < 100 && (
                  <div className="mt-3 max-h-36 space-y-1 overflow-y-auto rounded-lg bg-rose-50 p-2.5 text-[11px] text-rose-900">
                    {(authorMap[saleAuthor] || []).slice(0, 6).map((b) => (
                      <div key={b.id} className="flex justify-between gap-2">
                        <span className="truncate">{b.title}</span>
                        <span className="shrink-0 font-bold">
                          <s className="opacity-60">{Number(b.price) || 0}</s> → {Math.max(1, Math.round((Number(b.price) || 0) * (1 - Number(salePct) / 100)))}
                        </span>
                      </div>
                    ))}
                    {(authorMap[saleAuthor] || []).length > 6 && <p className="opacity-70">… اور {(authorMap[saleAuthor] || []).length - 6} کتابیں</p>}
                  </div>
                )}

                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => applyAuthorSale(false)}
                    disabled={saleBusy}
                    className="flex-1 rounded-xl bg-gradient-to-l from-rose-600 to-rose-500 py-2.5 text-sm font-bold text-white shadow disabled:opacity-60"
                  >
                    {saleBusy ? "لگ رہی ہے..." : "🔥 سیل لگائیں"}
                  </button>
                  {(authorMap[saleAuthor] || []).some((b) => isOnSale(b) || Number(b.sale_price) > 0) && (
                    <button
                      onClick={() => applyAuthorSale(true)}
                      disabled={saleBusy}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
                    >
                      سیل ختم کریں
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal for Add / Edit Author */}
          {isModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
              <div className={`rounded-xl border shadow-xl w-full max-w-md p-5 relative animate-in fade-in zoom-in-95 duration-150 ${darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"}`}>
                <button
                  onClick={closeModal}
                  className="absolute left-4 top-4 text-slate-400 hover:text-slate-600"
                >
                  <X size={18} />
                </button>

                <h3 className="text-base font-bold mb-1">
                  {editingAuthor ? t.modalTitleEdit : t.modalTitleAdd}
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  {editingAuthor ? t.modalDescEdit : t.modalDescAdd}
                </p>

                <form onSubmit={handleSaveAuthor} className="space-y-4">
                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${darkMode ? "text-slate-300" : "text-slate-700"}`}>
                      {t.authorNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={authorNameInput}
                      onChange={(e) => setAuthorNameInput(e.target.value)}
                      placeholder={t.authorPlaceholder}
                      className={`w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 ${
                        darkMode ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-800"
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium ${darkMode ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-4 py-1.5 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-500 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isSubmitting ? t.saving : t.save}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}