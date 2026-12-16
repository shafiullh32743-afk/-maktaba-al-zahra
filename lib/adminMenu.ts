import {
  LayoutDashboard,
  BookOpen,
  PenLine,
  FolderTree,
  ShoppingCart,
  Users,
  Receipt,
  Banknote,
  Moon,
  Truck,
  RotateCcw,
  Star,
  PackageMinus,
  Wallet,
  TrendingUp,
  Download,
  Copy,
  Camera,
} from "lucide-react";

// ایڈمن سائیڈ بار کی ایک ہی فہرست — ہر صفحہ اسی سے مینو بناتا ہے۔
// نیا صفحہ شامل کرنا ہو تو صرف یہاں ایک سطر بڑھائیں، سب صفحات میں خود آ جائے گا۔
export const ADMIN_MENU = [
  { href: "/", ur: "ڈیش بورڈ", en: "Dashboard", icon: LayoutDashboard },
  { href: "/books", ur: "کتب", en: "Books", icon: BookOpen },
  { href: "/authors", ur: "مصنفین", en: "Authors", icon: PenLine },
  { href: "/categories", ur: "زمرے", en: "Categories", icon: FolderTree },
  { href: "/orders", ur: "آرڈرز", en: "Orders", icon: ShoppingCart },
  { href: "/customers", ur: "کسٹمرز", en: "Customers", icon: Users },
  { href: "/invoices", ur: "بل", en: "Bills", icon: Receipt },
  { href: "/debts", ur: "قرض", en: "Debts", icon: Banknote },
  { href: "/zakat", ur: "زکوٰۃ", en: "Zakat", icon: Moon },
  { href: "/suppliers", ur: "سپلائرز", en: "Suppliers", icon: Truck },
  { href: "/returns", ur: "واپسی/خراب", en: "Returns", icon: RotateCcw },
  { href: "/reviews", ur: "ریویوز", en: "Reviews", icon: Star },
  { href: "/low-stock", ur: "کم سٹاک", en: "Low stock", icon: PackageMinus },
  { href: "/expenses", ur: "اخراجات", en: "Expenses", icon: Wallet },
  { href: "/reports", ur: "رپورٹس", en: "Reports", icon: TrendingUp },
  { href: "/backup", ur: "بیک اپ", en: "Backup", icon: Download },
  { href: "/duplicates", ur: "ڈپلیکیٹ کتب", en: "Duplicates", icon: Copy },
  { href: "/scan", ur: "بارکوڈ سکین", en: "Barcode scan", icon: Camera },
];

// badges: کسی مینو کے ساتھ گنتی دکھانی ہو تو، مثلاً { "/low-stock": 5 }
export function buildMenu(active: string, lang: "ur" | "en" = "ur", badges: Record<string, number> = {}) {
  return ADMIN_MENU.map((m) => ({
    href: m.href,
    label: lang === "ur" ? m.ur : m.en,
    icon: m.icon,
    active: m.href === active,
    badge: badges[m.href] ?? 0,
  }));
}