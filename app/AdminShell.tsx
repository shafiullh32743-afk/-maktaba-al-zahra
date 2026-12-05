"use client";

import { useState, ReactNode } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  BookOpen,
  PenLine,
  FolderTree,
  Receipt,
  Users,
  ShoppingCart,
  Truck,
  RotateCcw,
  Star,
  PackageMinus,
  Wallet,
  LogOut,
  Menu,
  X,
  Banknote,
  Moon,
} from "lucide-react";

const ITEMS = [
  { href: "/", label: "ڈیش بورڈ", icon: LayoutDashboard },
  { href: "/books", label: "کتب", icon: BookOpen },
  { href: "/authors", label: "مصنفین", icon: PenLine },
  { href: "/categories", label: "زمرے", icon: FolderTree },
  { href: "/orders", label: "آرڈرز", icon: ShoppingCart },
  { href: "/customers", label: "کسٹمرز", icon: Users },
  { href: "/invoices", label: "بل", icon: Receipt },
  { href: "/debts", label: "قرض", icon: Banknote },
  { href: "/zakat", label: "زکوٰۃ", icon: Moon },
  { href: "/suppliers", label: "سپلائرز", icon: Truck },
  { href: "/returns", label: "واپسی/خراب", icon: RotateCcw },
  { href: "/reviews", label: "ریویوز", icon: Star },
  { href: "/low-stock", label: "کم سٹاک", icon: PackageMinus },
  { href: "/expenses", label: "اخراجات", icon: Wallet },
];

// ایڈمن صفحات کا مشترک سائیڈ بار (موبائل پر مینو بٹن کے ساتھ)
export default function AdminShell({ active, children }: { active: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <main dir="rtl" className="min-h-screen flex bg-slate-50/60 font-sans">
      {open && <div onClick={() => setOpen(false)} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden" />}

      <aside
        className={`w-60 min-h-screen md:h-screen md:sticky md:top-0 border-l border-slate-200 bg-white p-4 flex flex-col fixed inset-y-0 right-0 z-50 flex-shrink-0 transform transition-transform duration-300 shadow-sm ${
          open ? "translate-x-0" : "translate-x-full md:translate-x-0"
        }`}
      >
        <div className="flex items-center justify-between px-2 py-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shadow-sm">
              <BookOpen className="text-white" size={17} />
            </div>
            <h1 className="text-base font-bold text-slate-800">مكتبہ الزھراء</h1>
          </div>
          <button onClick={() => setOpen(false)} className="md:hidden text-slate-400 hover:text-slate-600">
            <X size={20} />
          </button>
        </div>

        <nav className="mt-6 space-y-1 flex-1 overflow-y-auto pl-1">
          <p className="text-slate-400 text-[11px] font-semibold px-2 mb-1">مینو</p>
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const on = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  on ? "bg-emerald-50 text-emerald-700 shadow-xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon size={16} className={on ? "text-emerald-600" : "text-slate-400"} />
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

      <section className="flex-1 min-w-0 p-4 md:p-6 max-w-5xl mx-auto">
        <div className="flex items-center justify-between md:hidden mb-4 bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <button onClick={() => setOpen(true)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
            <Menu size={20} />
          </button>
          <h1 className="text-sm font-bold text-slate-800">مكتبہ الزھراء</h1>
        </div>
        {children}
      </section>
    </main>
  );
}