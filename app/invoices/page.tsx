"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { searchFilter } from "@/lib/search";
import {
  LayoutDashboard,
  BookOpen,
  PenLine,
  FolderTree,
  Receipt,
  Banknote,
  Moon,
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
  Plus,
  Trash2,
  Printer,
  Search,
  FileText,
  TrendingUp,
  AlertCircle,
  Eye,
  Share2,
  Camera,
  ChevronDown,
  Pencil,
  Clock,
  CalendarDays,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { cacheGet, cacheSet, warmPages, fetchAllRows, isNetworkError, readQueue, writeQueue, QueuedInvoice } from "@/lib/offline";
import { buildMenu } from "@/lib/adminMenu";

interface Customer {
  id: number;
  name: string;
  phone?: string;
  whatsapp_number?: string;
  address?: string;
  email?: string;
}

interface Book {
  id: number;
  title: string;
  price: number;
  stock: number;
  barcode?: string | null;
}

interface SelectedItem {
  book_id: number | null;
  manual?: boolean;
  title: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface Invoice {
  id: number;
  invoice_number: string;
  customer_id: number | null;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  payment_status: "unpaid" | "partial" | "paid";
  amount_paid: number;
  due_date: string | null;
  stock_added_at?: string | null;
  created_at: string;
  walk_in_name?: string;
  remarks?: string;
  customers?: { name: string; phone?: string; address?: string; email?: string };
  pending?: boolean; // آف لائن بنا، سنک باقی
}

// ڈیلیوری کے نام کے آپشن (اردو نام بل کی لائن میں محفوظ ہوتا ہے، پرنٹ میں انگریزی)
const DELIVERY_OPTIONS: { ur: string; en: string }[] = [
  { ur: "ڈیلیوری چارجز", en: "Delivery Charges" },
  { ur: "TCS ڈیلیوری", en: "TCS Delivery" },
  { ur: "لیپرڈز ڈیلیوری", en: "Leopards Delivery" },
  { ur: "ڈاک خرچ", en: "Postage" },
];
const DELIVERY_TITLE = DELIVERY_OPTIONS[0].ur;
const isDeliveryName = (t?: string | null) => !!t && DELIVERY_OPTIONS.some((o) => o.ur === t);

interface LineItem {
  book_id: number | null;
  item_title?: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  books?: { title: string };
}

// پاکستانی نمبر کو واٹس ایپ کے فارمیٹ (92...) میں بدلیں
function toWhatsappNumber(phone?: string) {
  let digits = (phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("920")) digits = "92" + digits.slice(3);
  else if (digits.startsWith("0")) digits = "92" + digits.slice(1);
  else if (digits.length === 10 && digits.startsWith("3")) digits = "92" + digits;
  return digits;
}

function generateInvoiceNumber(): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${stamp}${rand}`;
}

function statusLabel(status: string) {
  if (status === "paid")
    return { label: "ادا شدہ", color: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (status === "partial")
    return { label: "جزوی ادائیگی", color: "bg-amber-50 text-amber-700 border-amber-200" };
  return { label: "غیر ادا شدہ", color: "bg-rose-50 text-rose-700 border-rose-200" };
}

const invoiceStyles = `
  body { font-family: Arial, "Noto Nastaliq Urdu", sans-serif; padding: 16px; direction: rtl; color: #111827; background: #ffffff; }
  .invoice-wrapper { width: 100%; max-width: 440px; box-sizing: border-box; margin: 0 auto; background: white; padding: 16px; font-size: 12px; border: 1px dashed #cbd5e1; border-radius: 8px; overflow-wrap: anywhere; word-break: break-word; }
  .invoice-wrapper * { box-sizing: border-box; max-width: 100%; }
  .header { text-align: center; border-bottom: 1px dashed #94a3b8; padding-bottom: 10px; margin-bottom: 10px; }
  .logo-img { height: 90px; width: auto; max-width: 100%; object-fit: contain; margin: 0 auto 6px; display: block; }
  .header h1 { margin: 0; font-size: 18px; font-weight: bold; color: #047857; }
  .header p { margin: 2px 0; font-size: 11px; color: #475569; }
  .meta-box { border-bottom: 1px dashed #94a3b8; padding-bottom: 8px; margin-bottom: 8px; font-size: 11px; }
  .meta-box div { display: flex; justify-content: space-between; margin-bottom: 2px; }
  table.items { width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 8px; font-size: 11px; }
  table.items th { border-bottom: 1px solid #94a3b8; padding-bottom: 4px; text-align: right; font-weight: bold; color: #334155; }
  table.items td { padding: 4px 0; border-bottom: 1px dotted #e2e8f0; }
  .totals-box { border-top: 1px dashed #94a3b8; padding-top: 8px; font-size: 11px; }
  .grand-total { font-weight: bold; font-size: 14px; color: #047857; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 4px 0; margin-top: 4px; display: flex; justify-content: space-between; }
  .footer-note { text-align: center; margin-top: 12px; font-size: 10px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 6px; }
`;

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterRange, setFilterRange] = useState<"" | "today" | "week" | "month">("");
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null);
  const [editingDraftNumber, setEditingDraftNumber] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [walkInName, setWalkInName] = useState("");
  const [remarks, setRemarks] = useState("");
  const [isZakat, setIsZakat] = useState(false);
  const [online, setOnline] = useState(true);
  const [queueN, setQueueN] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);
  const selectedItemsRef = useRef<SelectedItem[]>([]);
  selectedItemsRef.current = selectedItems;

  // بارکوڈ سکین
  const [barcodeInput, setBarcodeInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const [manualSubtotal, setManualSubtotal] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [deliveryCharge, setDeliveryCharge] = useState("");
  const [deliveryName, setDeliveryName] = useState(DELIVERY_TITLE);
  const [discountMode, setDiscountMode] = useState<"amount" | "percent">("amount");
  const [amountPaid, setAmountPaid] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [sharingId, setSharingId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [currentBookId, setCurrentBookId] = useState("");
  const [bookSearch, setBookSearch] = useState("");
  const [currentQty, setCurrentQty] = useState("1");
  // کئی کتابیں ایک ساتھ منتخب کرنے کے لیے
  const [pickedIds, setPickedIds] = useState<number[]>([]);
  const [pickQty, setPickQty] = useState<Record<number, string>>({});
  const [pickMsg, setPickMsg] = useState("");

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // دستی کتاب (جو دکان کی فہرست میں نہیں)
  const [manualTitle, setManualTitle] = useState("");
  const [manualQty, setManualQty] = useState("1");
  const [manualPrice, setManualPrice] = useState("");

  // بل کو سٹاک میں شامل کرنا
  const [stockInvoice, setStockInvoice] = useState<Invoice | null>(null);
  const [stockLines, setStockLines] = useState<{ book_id: number; title: string; billQty: number; addQty: string }[]>([]);
  const [stockManualCount, setStockManualCount] = useState(0);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockSaving, setStockSaving] = useState(false);
  const [stockMsg, setStockMsg] = useState("");

  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [previewItems, setPreviewItems] = useState<LineItem[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // محفوظ شدہ (ابھی تصدیق نہ ہوئے) بل
  type DraftRow = { id: number; payload: QueuedInvoice; customer_name: string | null; total: number; created_at: string };
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [confirmDraft, setConfirmDraft] = useState<DraftRow | null>(null);
  const [confirmPaid, setConfirmPaid] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);

  const loadDrafts = async () => {
    const { data, error } = await supabase.from("invoice_drafts").select("*").order("id", { ascending: false });
    if (!error && data) setDrafts(data as DraftRow[]);
  };

  useEffect(() => {
    loadDrafts();
  }, []);

  const openConfirmDraft = (d: DraftRow) => {
    setConfirmDraft(d);
    setConfirmPaid(String(Number(d.payload.invoiceData.total_amount) || d.total || 0));
  };

  // ادائیگی کے بعد تصدیق: بل بنے گا، سٹاک گھٹے گا، (زکوٰۃ کی نیت ہو تو) زکوٰۃ میں بھی درج ہو گا
  const doConfirmDraft = async () => {
    if (!confirmDraft) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      alert("تصدیق کے لیے نیٹ ضروری ہے");
      return;
    }
    setDraftBusy(true);
    const p = confirmDraft.payload;
    const total = Number(p.invoiceData.total_amount) || 0;
    const paid = parseFloat(confirmPaid) || 0;
    let status: "unpaid" | "partial" | "paid" = "unpaid";
    if (paid >= total && total > 0) status = "paid";
    else if (paid > 0) status = "partial";
    const entry: QueuedInvoice = {
      ...p,
      tempId: -Date.now(),
      invoiceData: { ...p.invoiceData, amount_paid: paid, payment_status: status },
      createdAt: new Date().toISOString(),
      remoteId: undefined,
      linesDone: undefined,
      zakatDone: undefined,
    };
    writeQueue([entry, ...readQueue()]);
    const { error } = await supabase.from("invoice_drafts").delete().eq("id", confirmDraft.id);
    if (error) alert("بل بن گیا مگر محفوظ شدہ فہرست سے ہٹانے میں مسئلہ: " + error.message);
    setConfirmDraft(null);
    setDraftBusy(false);
    await loadDrafts();
    await fetchData();
    syncQueue();
  };

  const cancelDraft = async (d: DraftRow) => {
    if (!window.confirm(`بل #${String(d.payload.invoiceData.invoice_number || "")} منسوخ کریں؟ یہ ہمیشہ کے لیے ہٹ جائے گا۔`)) return;
    await supabase.from("invoice_drafts").delete().eq("id", d.id);
    loadDrafts();
  };

  const removeDraftRow = async (id: number) => {
    await supabase.from("invoice_drafts").delete().eq("id", id);
    loadDrafts();
  };

  // محفوظ شدہ بل کو فارم میں کھولیں تاکہ کتابیں بڑھائی/گھٹائی جا سکیں
  const openEditDraft = (d: DraftRow) => {
    const p = d.payload;
    resetForm();
    const cid = p.invoiceData.customer_id;
    if (cid) setSelectedCustomerId(String(cid));
    else if (p.invoiceData.walk_in_name || p.customerName) {
      setSelectedCustomerId("__new__");
      setWalkInName(String(p.invoiceData.walk_in_name || p.customerName || ""));
    }
    setRemarks(String(p.invoiceData.remarks || ""));
    setIsZakat(!!p.isZakat);
    const bookLines = p.lines.filter((l) => !(l.manual && isDeliveryName(l.title)));
    const delLine = p.lines.find((l) => l.manual && isDeliveryName(l.title));
    if (delLine) {
      setDeliveryCharge(String(delLine.total_price));
      setDeliveryName(delLine.title);
    }
    setSelectedItems(
      bookLines.map((l) => ({
        book_id: l.book_id,
        manual: l.manual,
        title: l.title,
        quantity: l.quantity,
        unit_price: l.unit_price,
        total_price: l.total_price,
      }))
    );
    if (bookLines.length === 0) setManualSubtotal(String(p.invoiceData.subtotal || ""));
    setDiscountMode("amount");
    setDiscountAmount(String(p.invoiceData.discount_amount || 0));
    setAmountPaid(String(p.invoiceData.amount_paid || 0));
    setDueDate(String(p.invoiceData.due_date || ""));
    setEditingDraftId(d.id);
    setEditingDraftNumber(String(p.invoiceData.invoice_number || ""));
    setShowModal(true);
  };

  // محفوظ شدہ بل کو عام بل کی شکل دیں تاکہ پرنٹ / شیئر ہو سکے
  const draftInvoice = (d: DraftRow): Invoice => ({ ...pendingToInvoices([d.payload])[0], pending: false });
  const draftItems = (d: DraftRow): LineItem[] =>
    d.payload.lines.map((l) => ({
      book_id: l.book_id,
      item_title: l.title,
      quantity: l.quantity,
      unit_price: l.unit_price,
      total_price: l.total_price,
    }));

  // قطار میں موجود بلوں کو فہرست کے لیے عارضی بل بنائیں
  const pendingToInvoices = (q: QueuedInvoice[]): Invoice[] =>
    q.map((x) => ({
      id: x.tempId,
      invoice_number: String(x.invoiceData.invoice_number || ""),
      customer_id: (x.invoiceData.customer_id as number | null) ?? null,
      subtotal: Number(x.invoiceData.subtotal) || 0,
      discount_amount: Number(x.invoiceData.discount_amount) || 0,
      total_amount: Number(x.invoiceData.total_amount) || 0,
      payment_status: (x.invoiceData.payment_status as Invoice["payment_status"]) || "unpaid",
      amount_paid: Number(x.invoiceData.amount_paid) || 0,
      due_date: (x.invoiceData.due_date as string | null) ?? null,
      created_at: x.createdAt,
      walk_in_name: (x.invoiceData.walk_in_name as string | undefined) || undefined,
      remarks: (x.invoiceData.remarks as string | undefined) || undefined,
      pending: true,
    }));

  // جو بل ابھی سنک نہیں ہوئے ان کا سٹاک مقامی فہرست سے بھی گھٹا دیں
  const applyQueueToBooks = (list: Book[], q: QueuedInvoice[]): Book[] => {
    const used = new Map<number, number>();
    q.forEach((x) => x.lines.forEach((l) => l.book_id !== null && used.set(l.book_id, (used.get(l.book_id) || 0) + l.quantity)));
    return list.map((b) => (used.has(b.id) ? { ...b, stock: Math.max(0, b.stock - (used.get(b.id) || 0)) } : b));
  };

  const fetchData = async () => {
    const early = cacheGet<{ invoices: Invoice[]; customers: Customer[]; books: Book[] }>("maktaba-oc-invoices");
    if (early && invoices.length === 0 && early.v.books.length > 0) {
      // محفوظ ڈیٹا فوراً دکھائیں
      const q0 = readQueue();
      setInvoices([...pendingToInvoices(q0), ...early.v.invoices]);
      setCustomers(early.v.customers);
      setBooks(applyQueueToBooks(early.v.books, q0));
      setLoaded(true);
    } else if (invoices.length === 0) {
      setLoaded(false);
    }
    const q = readQueue();
    setQueueN(q.length);
    let invoicesData: Invoice[] | null = null;
    let customersData: Customer[] | null = null;
    let booksData: Book[] | null = null;
    try {
      const [r1, r2, r3] = await Promise.all([
        supabase.from("invoices").select("*, customers(name, phone, address, email)").order("id", { ascending: false }),
        supabase.from("customers").select("id, name, phone, whatsapp_number, address, email"),
        fetchAllRows<Book>((a, b) => supabase.from("books").select("id, title, price, stock, barcode").order("id", { ascending: true }).range(a, b)),
      ]);
      if (!r1.error && !r2.error && !r3.error && r1.data && r2.data && r3.data) {
        invoicesData = r1.data as Invoice[];
        customersData = r2.data as Customer[];
        booksData = r3.data as Book[];
      }
    } catch {
      // نیٹ نہیں
    }

    if (invoicesData && customersData && booksData) {
      cacheSet("maktaba-oc-invoices", { invoices: invoicesData.slice(0, 150), customers: customersData, books: booksData });
    } else {
      const c = cacheGet<{ invoices: Invoice[]; customers: Customer[]; books: Book[] }>("maktaba-oc-invoices");
      if (c) {
        invoicesData = c.v.invoices;
        customersData = c.v.customers;
        booksData = c.v.books;
      }
    }

    setInvoices([...pendingToInvoices(q), ...(invoicesData || [])]);
    if (customersData) setCustomers(customersData);
    if (booksData) setBooks(applyQueueToBooks(booksData, q));
    setLoaded(true);
  };

  // قطار کے بل سرور پر بھیجیں
  const syncQueue = async () => {
    if (syncingRef.current) return;
    if (readQueue().length === 0) return;
    syncingRef.current = true;
    setSyncing(true);
    let done = 0;
    try {
      for (const first of readQueue()) {
        const save = (patch: Partial<QueuedInvoice>) =>
          writeQueue(readQueue().map((x) => (x.tempId === first.tempId ? { ...x, ...patch } : x)));
        let item = readQueue().find((x) => x.tempId === first.tempId) || first;

        if (!item.remoteId) {
          const { data: inv, error } = await supabase.from("invoices").insert(item.invoiceData).select().single();
          if (error || !inv) throw new Error(error?.message || "fail");
          save({ remoteId: inv.id as number, linesDone: 0 });
          item = { ...item, remoteId: inv.id as number, linesDone: 0 };
        }
        const remoteId = item.remoteId as number;
        for (let i = item.linesDone || 0; i < item.lines.length; i++) {
          const l = item.lines[i];
          const { error: itemErr } = await supabase.from("invoice_items").insert({
            invoice_id: remoteId,
            book_id: l.book_id,
            ...(l.manual ? { item_title: l.title } : {}),
            quantity: l.quantity,
            unit_price: l.unit_price,
            total_price: l.total_price,
          });
          if (itemErr) throw new Error(itemErr.message);
          if (l.book_id !== null) {
            const { data: row } = await supabase.from("books").select("stock").eq("id", l.book_id).single();
            if (row) await supabase.from("books").update({ stock: Math.max(0, (Number(row.stock) || 0) - l.quantity) }).eq("id", l.book_id);
          }
          save({ linesDone: i + 1 });
        }
        if (item.isZakat && !item.zakatDone) {
          await supabase.from("zakat_payments").insert({
            amount: Number(item.invoiceData.total_amount) || 0,
            note: item.zakatNote,
            counts: true,
            invoice_id: remoteId,
          });
        }
        writeQueue(readQueue().filter((x) => x.tempId !== first.tempId));
        done++;
      }
    } catch {
      // باقی اگلی بار نیٹ آنے پر
    }
    syncingRef.current = false;
    setSyncing(false);
    if (done > 0) fetchData();
    else setQueueN(readQueue().length);
  };

  useEffect(() => {
    setOnline(navigator.onLine);
    const goOn = () => {
      setOnline(true);
      syncQueue();
    };
    const goOff = () => setOnline(false);
    window.addEventListener("online", goOn);
    window.addEventListener("offline", goOff);
    return () => {
      window.removeEventListener("online", goOn);
      window.removeEventListener("offline", goOff);
    };
  }, []);

  useEffect(() => {
    fetchData().then(() => {
      if (navigator.onLine) {
        syncQueue();
        warmPages(["/invoices", "/books", "/"]);
      }
    });
  }, []);

  const getCustomerInfo = (inv: Invoice) => {
    let name = "CASH SALES - WALKING CUSTOMER";
    let phone = "";
    let address = "فیصل آباد، پاکستان";
    let email = "";

    if (inv.customers?.name) {
      name = inv.customers.name;
      phone = inv.customers.phone || "";
      address = inv.customers.address || "فیصل آباد، پاکستان";
      email = inv.customers.email || "";
    } else if (inv.customer_id) {
      const matched = customers.find((c) => c.id === inv.customer_id);
      if (matched) {
        name = matched.name;
        phone = matched.phone || "";
        address = matched.address || "فیصل آباد، پاکستان";
        email = matched.email || "";
      }
    } else if (inv.walk_in_name) {
      name = inv.walk_in_name;
    }
    return { name, phone, address, email };
  };

  const handleAddItem = () => {
    if (!currentBookId) return;
    const book = books.find((b) => b.id === parseInt(currentBookId));
    if (!book) return;

    const qty = parseInt(currentQty) || 1;
    if (qty <= 0) return;

    if (qty > book.stock) {
      alert(`دستیاب اسٹاک میں صرف ${book.stock} کتابیں موجود ہیں!`);
      return;
    }

    const existingIndex = selectedItems.findIndex((item) => item.book_id === book.id);
    if (existingIndex > -1) {
      const updated = [...selectedItems];
      const newQty = updated[existingIndex].quantity + qty;
      if (newQty > book.stock) {
        alert(`کل تعداد دستیاب اسٹاک (${book.stock}) سے تجاوز کر رہی ہے!`);
        return;
      }
      updated[existingIndex].quantity = newQty;
      updated[existingIndex].total_price = newQty * book.price;
      setSelectedItems(updated);
    } else {
      setSelectedItems([
        ...selectedItems,
        {
          book_id: book.id,
          title: book.title,
          quantity: qty,
          unit_price: book.price,
          total_price: qty * book.price,
        },
      ]);
    }

    setCurrentBookId("");
    setCurrentQty("1");
  };

  const togglePick = (id: number) => {
    setPickedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setPickMsg("");
  };

  // منتخب سب کتابیں ایک کلک میں بل میں شامل (پہلے سے موجود کتاب کی تعداد بڑھ جاتی ہے)
  const addPickedBooks = () => {
    if (pickedIds.length === 0) return;
    const next = [...selectedItemsRef.current];
    const warnings: string[] = [];
    let added = 0;
    pickedIds.forEach((id) => {
      const book = books.find((b) => b.id === id);
      if (!book) return;
      const qty = Math.max(1, parseInt(pickQty[id] || "1") || 1);
      const idx = next.findIndex((it) => it.book_id === book.id);
      const have = idx > -1 ? next[idx].quantity : 0;
      let newQty = have + qty;
      if (newQty > book.stock) {
        warnings.push(`"${book.title}" کا اسٹاک صرف ${book.stock} ہے`);
        newQty = book.stock;
      }
      if (newQty <= have) return;
      if (idx > -1) {
        next[idx] = { ...next[idx], quantity: newQty, total_price: newQty * book.price };
      } else {
        next.push({
          book_id: book.id,
          title: book.title,
          quantity: newQty,
          unit_price: book.price,
          total_price: newQty * book.price,
        });
      }
      added += 1;
    });
    selectedItemsRef.current = next;
    setSelectedItems(next);
    setPickedIds([]);
    setPickQty({});
    setPickMsg(
      warnings.length > 0 ? `⚠️ ${warnings.join("، ")}` : `✅ ${added} کتابیں بل میں شامل ہو گئیں`
    );
  };

  const handleRemoveItem = (index: number) => {
    setSelectedItems(selectedItems.filter((_, i) => i !== index));
  };

  // بارکوڈ سے کتاب بل میں شامل کریں (ہر سکین پر تعداد 1)
  const addBookByCode = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    const m = code.match(/^MZ(\d+)$/i);
    const book =
      books.find((b) => (b.barcode || "").trim() === code) || (m ? books.find((b) => b.id === parseInt(m[1])) : undefined);
    if (!book) {
      setScanMsg(`❌ بارکوڈ ${code} والی کتاب نہیں ملی`);
      return;
    }
    const current = selectedItemsRef.current;
    const idx = current.findIndex((it) => it.book_id === book.id);
    const newQty = idx > -1 ? current[idx].quantity + 1 : 1;
    if (newQty > book.stock) {
      setScanMsg(`⚠️ "${book.title}" کا سٹاک صرف ${book.stock} ہے`);
      return;
    }
    let next: SelectedItem[];
    if (idx > -1) {
      next = current.map((it, i) =>
        i === idx ? { ...it, quantity: newQty, total_price: newQty * book.price } : it
      );
    } else {
      next = [
        ...current,
        { book_id: book.id, title: book.title, quantity: 1, unit_price: book.price, total_price: book.price },
      ];
    }
    selectedItemsRef.current = next;
    setSelectedItems(next);
    setScanMsg(`✅ ${book.title} — تعداد ${newQty}`);
  };

  const stopScanner = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      }
    } catch {}
    scannerRef.current = null;
    setScanning(false);
  };

  const startScanner = async () => {
    setScanMsg("");
    setScanning(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      await new Promise((r) => setTimeout(r, 150));
      const scanner = new Html5Qrcode("invoice-barcode-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 120 } },
        (decodedText: string) => {
          // ایک ہی بارکوڈ بار بار نہ پڑھے
          const now = Date.now();
          if (lastScanRef.current.code === decodedText && now - lastScanRef.current.time < 2000) return;
          lastScanRef.current = { code: decodedText, time: now };
          addBookByCode(decodedText);
        },
        () => {}
      );
    } catch {
      scannerRef.current = null;
      setScanning(false);
      setScanMsg("کیمرا نہیں کھل سکا۔ براؤزر/ایپ کو کیمرے کی اجازت دیں۔");
    }
  };

  useEffect(() => {
    if (!showModal) stopScanner();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showModal]);

  useEffect(() => {
    return () => {
      stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // واٹس ایپ پر بقایا کی یاددہانی
  const sendDuesReminder = (name: string, phone: string, invs: Invoice[]) => {
    const dues = invs
      .map((inv) => ({ inv, bal: (Number(inv.total_amount) || 0) - (Number(inv.amount_paid) || 0) }))
      .filter((x) => x.inv.payment_status !== "paid" && x.bal > 0);
    if (dues.length === 0) return;
    const total = dues.reduce((sum, x) => sum + x.bal, 0);
    const line = "━━━━━━━━━━━━━━━";
    const text =
      `السلام علیکم *${name}*!\n` +
      `مکتبۃ الزھراء کی طرف سے یاددہانی: آپ کے ذمے درج ذیل رقم باقی ہے:\n\n` +
      dues
        .map(
          (x, i) =>
            `${i + 1}. بل #${x.inv.invoice_number} (${new Date(x.inv.created_at).toLocaleDateString("en-GB")}): Rs ${Math.round(x.bal).toLocaleString()}`
        )
        .join("\n") +
      `\n${line}\n` +
      `*کل بقایا: Rs ${Math.round(total).toLocaleString()}*\n` +
      `${line}\n` +
      `براہِ کرم سہولت کے مطابق ادائیگی فرما دیں۔ جزاک اللہ خیراً\n` +
      `*مکتبۃ الزھراء* — 0305-5232889`;
    const number = toWhatsappNumber(phone);
    const url = number
      ? `https://wa.me/${number}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  };

  // دستی کتاب: نام، تعداد اور قیمت خود لکھیں (سٹاک میں کمی نہیں ہوتی)
  const handleAddManualItem = () => {
    const title = manualTitle.trim();
    const qty = parseInt(manualQty) || 0;
    const price = parseFloat(manualPrice);
    if (!title || qty <= 0 || isNaN(price) || price < 0) {
      alert("دستی کتاب کا نام، تعداد اور قیمت تینوں درج کریں");
      return;
    }
    setSelectedItems([
      ...selectedItems,
      { book_id: null, manual: true, title, quantity: qty, unit_price: price, total_price: qty * price },
    ]);
    setManualTitle("");
    setManualQty("1");
    setManualPrice("");
  };

  const itemsSubtotal = selectedItems.reduce((sum, item) => sum + item.total_price, 0);
  const itemsQtyTotal = selectedItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const effectiveSubtotal = selectedItems.length > 0 ? itemsSubtotal : parseFloat(manualSubtotal) || 0;
  // رعایت: روپوں میں یا فیصد کے حساب سے (فیصد ہو تو رقم خود نکلے گی)
  const discountInput = parseFloat(discountAmount) || 0;
  const discountRupees =
    discountMode === "percent"
      ? Math.round((effectiveSubtotal * Math.min(Math.max(discountInput, 0), 100)) / 100)
      : discountInput;
  const deliveryAmt = Math.max(0, parseFloat(deliveryCharge) || 0);
  const computedTotal = Math.max(0, effectiveSubtotal - discountRupees) + deliveryAmt;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const rangeFrom =
    filterRange === "today"
      ? startOfToday.getTime()
      : filterRange === "week"
      ? startOfToday.getTime() - 6 * 86400000
      : filterRange === "month"
      ? new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1).getTime()
      : 0;
  const todayInvoices = invoices.filter((i) => new Date(i.created_at).getTime() >= startOfToday.getTime());
  const todaySales = todayInvoices.reduce((sum, i) => sum + (Number(i.total_amount) || 0), 0);
  const todayCount = todayInvoices.length;
  const statusCounts = {
    all: invoices.length,
    unpaid: invoices.filter((i) => i.payment_status === "unpaid").length,
    partial: invoices.filter((i) => i.payment_status === "partial").length,
    paid: invoices.filter((i) => i.payment_status === "paid").length,
  };

  const filteredInvoices = invoices.filter((inv) => {
    const term = search.trim().toLowerCase();
    const cust = getCustomerInfo(inv);
    const matchesSearch =
      term === "" ||
      inv.invoice_number.toLowerCase().includes(term) ||
      cust.name.toLowerCase().includes(term);
    const matchesStatus = filterStatus ? inv.payment_status === filterStatus : true;
    const matchesRange = rangeFrom === 0 || new Date(inv.created_at).getTime() >= rangeFrom;
    return matchesSearch && matchesStatus && matchesRange;
  });

  const totalOutstanding = invoices
    .filter((i) => i.payment_status !== "paid")
    .reduce((sum, i) => sum + (i.total_amount - i.amount_paid), 0);

  const totalRevenue = invoices.reduce((sum, i) => sum + (i.total_amount || 0), 0);
  const totalBillsCount = invoices.length;

  // ایک گاہک کی تمام انوائسز ایک جگہ جمع کریں
  const customerGroups = (() => {
    const map = new Map<
      string,
      { key: string; name: string; phone: string; invoices: Invoice[]; total: number; balance: number }
    >();
    filteredInvoices.forEach((inv) => {
      const cust = getCustomerInfo(inv);
      const key = inv.customer_id ? `c-${inv.customer_id}` : `n-${cust.name.trim().toLowerCase()}`;
      let g = map.get(key);
      if (!g) {
        g = { key, name: cust.name, phone: cust.phone, invoices: [], total: 0, balance: 0 };
        map.set(key, g);
      }
      g.invoices.push(inv);
      g.total += Number(inv.total_amount) || 0;
      if (inv.payment_status !== "paid") {
        g.balance += (Number(inv.total_amount) || 0) - (Number(inv.amount_paid) || 0);
      }
    });
    return Array.from(map.values());
  })();

  const resetForm = () => {
    setEditingDraftId(null);
    setEditingDraftNumber("");
    setSelectedCustomerId("");
    setWalkInName("");
    setRemarks("");
    setIsZakat(false);
    setSelectedItems([]);
    setManualSubtotal("");
    setDiscountAmount("0");
    setDeliveryCharge("");
    setDeliveryName(DELIVERY_TITLE);
    setDiscountMode("amount");
    setAmountPaid("0");
    setDueDate("");
    setSaveError(null);
    setCurrentBookId("");
    setCurrentQty("1");
    setPickedIds([]);
    setPickQty({});
    setPickMsg("");
    setBookSearch("");
    setManualTitle("");
    setManualQty("1");
    setManualPrice("");
  };

  const openAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const handleSave = async (asDraft = false) => {
    if (effectiveSubtotal <= 0) {
      setSaveError("براہ کرم کتابیں شامل کریں یا فرعی مجموعہ درج کریں!");
      return;
    }

    const draftIdAtSave = editingDraftId;
    if (draftIdAtSave && typeof navigator !== "undefined" && !navigator.onLine) {
      setSaveError("محفوظ شدہ بل میں ترمیم کے لیے نیٹ ضروری ہے");
      return;
    }

    setSaving(true);
    setSaveError(null);

    const total = computedTotal;
    const paid = parseFloat(amountPaid) || 0;
    let status: "unpaid" | "partial" | "paid" = "unpaid";
    if (paid >= total && total > 0) status = "paid";
    else if (paid > 0) status = "partial";

    const invoiceData = {
      invoice_number: editingDraftNumber || generateInvoiceNumber(),
      customer_id:
        selectedCustomerId && selectedCustomerId !== "__new__"
          ? parseInt(selectedCustomerId)
          : null,
      walk_in_name: selectedCustomerId === "__new__" ? walkInName.trim() || null : null,
      remarks: remarks.trim() || null,
      subtotal: effectiveSubtotal,
      discount_amount: discountRupees,
      total_amount: total,
      amount_paid: paid,
      payment_status: status,
      due_date: dueDate || null,
    };

    // آف لائن: بل مقامی قطار میں محفوظ، نیٹ آتے ہی خود سرور پر چلا جائے گا
    const makeEntry = (): QueuedInvoice => {
      const custName =
        selectedCustomerId && selectedCustomerId !== "__new__"
          ? customers.find((c) => c.id === parseInt(selectedCustomerId))?.name || ""
          : walkInName.trim();
      return {
        tempId: -Date.now(),
        invoiceData,
        lines: [
          ...selectedItems.map((it) => ({
            book_id: it.book_id,
            title: it.title,
            manual: it.manual,
            quantity: it.quantity,
            unit_price: it.unit_price,
            total_price: it.total_price,
          })),
          ...(deliveryAmt > 0
            ? [{ book_id: null, title: deliveryName, manual: true, quantity: 1, unit_price: deliveryAmt, total_price: deliveryAmt }]
            : []),
        ],
        isZakat: isZakat && total > 0,
        zakatNote: `بل ${invoiceData.invoice_number}${remarks.trim() ? " · " + remarks.trim() : ""}`,
        createdAt: new Date().toISOString(),
        customerName: custName,
      };
    };

    const queueThis = () => {
      const entry = makeEntry();
      writeQueue([entry, ...readQueue()]);
      if (draftIdAtSave) removeDraftRow(draftIdAtSave);
      setSaving(false);
      setShowModal(false);
      resetForm();
      fetchData();
      alert(`📴 نیٹ نہیں ہے، بل #${invoiceData.invoice_number} آف لائن محفوظ ہو گیا۔ نیٹ آتے ہی خود سرور پر چلا جائے گا۔`);
    };

    // محفوظ کریں: بل ابھی بنتا نہیں، سٹاک نہیں گھٹتا — بعد میں تصدیق یا منسوخ
    if (asDraft) {
      const entry = makeEntry();
      const draftBody = { payload: entry, customer_name: entry.customerName || null, total };
      const { error: dErr } = draftIdAtSave
        ? await supabase.from("invoice_drafts").update(draftBody).eq("id", draftIdAtSave)
        : await supabase.from("invoice_drafts").insert(draftBody);
      if (dErr) {
        const msg = "بل محفوظ نہیں ہو سکا: " + dErr.message + "\n\nپہلے Supabase میں invoice-drafts-setup.sql چلانی ضروری ہے، اور نیٹ بھی چاہیے۔";
        setSaveError(msg);
        alert(msg);
        setSaving(false);
        return;
      }
      setSaving(false);
      setShowModal(false);
      resetForm();
      loadDrafts();
      alert(
        draftIdAtSave
          ? `بل #${invoiceData.invoice_number} کی تبدیلیاں محفوظ ہو گئیں۔`
          : `بل #${invoiceData.invoice_number} محفوظ ہو گیا۔ ادائیگی کے بعد اوپر "محفوظ شدہ بل" سے تصدیق کریں، یا منسوخ کریں۔`
      );
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      queueThis();
      return;
    }

    let inserted = false;
    try {
      const { data: newInvoice, error: invErr } = await supabase
        .from("invoices")
        .insert(invoiceData)
        .select()
        .single();

      if (invErr || !newInvoice) {
        throw new Error(invErr?.message || "محفوظ کرنے میں ناکامی ہوئی");
      }
      inserted = true;

      const itemsToSave =
        deliveryAmt > 0
          ? [...selectedItems, { book_id: null, manual: true, title: deliveryName, quantity: 1, unit_price: deliveryAmt, total_price: deliveryAmt } as (typeof selectedItems)[number]]
          : selectedItems;
      if (itemsToSave.length > 0) {
        for (const item of itemsToSave) {
          const { error: itemErr } = await supabase.from("invoice_items").insert({
            invoice_id: newInvoice.id,
            book_id: item.book_id,
            ...(item.manual ? { item_title: item.title } : {}),
            quantity: item.quantity,
            unit_price: item.unit_price,
            total_price: item.total_price,
          });
          if (itemErr) throw new Error(itemErr.message);

          // دستی کتاب کا سٹاک نہیں گھٹتا
          const targetBook = item.book_id !== null ? books.find((b) => b.id === item.book_id) : undefined;
          if (targetBook) {
            await supabase
              .from("books")
              .update({ stock: targetBook.stock - item.quantity })
              .eq("id", item.book_id);
          }
        }
      }

      // زکوٰۃ کی نیت والا بل: بل کی رقم خود زکوٰۃ کی ادائیگی میں شمار ہو
      if (isZakat && total > 0) {
        const { error: zErr } = await supabase.from("zakat_payments").insert({
          amount: total,
          note: `بل ${newInvoice.invoice_number || newInvoice.id}${remarks.trim() ? " · " + remarks.trim() : ""}`,
          counts: true,
          invoice_id: newInvoice.id,
        });
        if (zErr) alert("بل محفوظ ہو گیا مگر زکوٰۃ میں درج نہیں ہوا: " + zErr.message + "\n(zakat-setup3.sql چلائی ہے؟)");
      }

      if (draftIdAtSave) {
        await supabase.from("invoice_drafts").delete().eq("id", draftIdAtSave);
        loadDrafts();
      }

      setSaving(false);
      setShowModal(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      // نیٹ ٹوٹ گیا اور بل سرور پر نہیں بنا → آف لائن قطار میں ڈال دیں
      if (!inserted && isNetworkError(String(err?.message || err))) {
        queueThis();
        return;
      }
      setSaveError(`محفوظ کرنے میں ناکامی: ${err.message}`);
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (id < 0) {
      // سنک نہ ہوا آف لائن بل: صرف قطار سے ہٹائیں
      writeQueue(readQueue().filter((x) => x.tempId !== id));
      setConfirmDeleteId(null);
      fetchData();
      return;
    }
    // اس بل سے بنی ہوئی زکوٰۃ کی ادائیگی (جو ابھی سال میں شمار نہ ہوئی) بھی ہٹائیں
    await supabase.from("zakat_payments").delete().eq("invoice_id", id).eq("settled", false);
    await supabase.from("invoices").delete().eq("id", id);
    setConfirmDeleteId(null);
    fetchData();
  };

  const handleMarkPaid = async (invoice: Invoice) => {
    if (invoice.id < 0) {
      alert("یہ بل ابھی سنک نہیں ہوا۔ نیٹ آنے کے بعد ادائیگی لگائیں۔");
      return;
    }
    await supabase
      .from("invoices")
      .update({ payment_status: "paid", amount_paid: invoice.total_amount })
      .eq("id", invoice.id);
    fetchData();
  };

  // کئی انوائسز ایک کلک سے ادا شدہ کریں
  const markManyPaid = async (list: Invoice[], label: string) => {
    const unpaid = list.filter((i) => i.payment_status !== "paid");
    if (unpaid.length === 0) return;
    const sum = unpaid.reduce((t, i) => t + ((Number(i.total_amount) || 0) - (Number(i.amount_paid) || 0)), 0);
    if (!window.confirm(`${label}: ${unpaid.length} انوائسز (بقایا ${Math.round(sum).toLocaleString()} روپے) ادا شدہ کر دیں؟`)) return;
    await Promise.all(
      unpaid.map((i) =>
        supabase.from("invoices").update({ payment_status: "paid", amount_paid: i.total_amount }).eq("id", i.id)
      )
    );
    fetchData();
  };

  const openStockModal = async (invoice: Invoice) => {
    setStockInvoice(invoice);
    setStockLines([]);
    setStockManualCount(0);
    setStockMsg("");
    setStockLoading(true);
    const items = await fetchLineItems(invoice.id);
    const lines = items
      .filter((it) => it.book_id !== null)
      .map((it) => ({
        book_id: it.book_id as number,
        title: it.books?.title || "کتاب",
        billQty: it.quantity,
        addQty: String(it.quantity),
      }));
    setStockLines(lines);
    setStockManualCount(items.filter((it) => it.book_id === null).length);
    setStockLoading(false);
  };

  const closeStockModal = () => {
    setStockInvoice(null);
    setStockLines([]);
    setStockMsg("");
  };

  const confirmStockAdd = async () => {
    if (!stockInvoice) return;
    const toAdd = stockLines
      .map((l) => ({ ...l, qty: parseInt(l.addQty) || 0 }))
      .filter((l) => l.qty > 0);
    if (toAdd.length === 0) {
      setStockMsg("کم از کم ایک کتاب کی تعداد 1 یا زیادہ لکھیں");
      return;
    }
    setStockSaving(true);
    setStockMsg("");
    try {
      for (const l of toAdd) {
        // تازہ ترین سٹاک پڑھ کر اس میں جمع کریں
        const { data: row, error: readErr } = await supabase.from("books").select("stock").eq("id", l.book_id).single();
        if (readErr || !row) throw new Error(readErr?.message || "کتاب نہیں ملی");
        const { error: upErr } = await supabase
          .from("books")
          .update({ stock: (Number(row.stock) || 0) + l.qty })
          .eq("id", l.book_id);
        if (upErr) throw new Error(upErr.message);
      }
      // نشانی لگائیں کہ یہ بل سٹاک میں شامل ہو چکا (کالم نہ ہو تو نظر انداز)
      await supabase.from("invoices").update({ stock_added_at: new Date().toISOString() }).eq("id", stockInvoice.id);
      setStockSaving(false);
      closeStockModal();
      fetchData();
    } catch (err: any) {
      setStockMsg(`سٹاک میں شامل نہیں ہو سکا: ${err.message}`);
      setStockSaving(false);
    }
  };

  const buildInvoiceHtml = (invoice: Invoice, allItems: LineItem[]) => {
    const isDel = (it: LineItem) => isDeliveryName(it.item_title || it.books?.title);
    const delFound = allItems.find(isDel);
    const delOpt = DELIVERY_OPTIONS.find((o) => o.ur === (delFound?.item_title || delFound?.books?.title || "")) || DELIVERY_OPTIONS[0];
    const delName = `${delOpt.en} (${delOpt.ur})`;
    const items = allItems.filter((it) => !isDel(it));
    const deliveryTotal = allItems.filter(isDel).reduce((sum, it) => sum + (Number(it.total_price) || 0), 0);
    const cust = getCustomerInfo(invoice);
    const dateObj = new Date(invoice.created_at);
    const dateStr = dateObj.toLocaleDateString("en-GB");
    const timeStr = dateObj.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    const totalItemsQty = items.reduce((sum, it) => sum + it.quantity, 0);

    const itemsRows = items
      .map(
        (it, index) => `
        <tr>
          <td style="text-align: center; padding-top: 4px;">${index + 1}</td>
          <td style="font-weight: bold; padding-top: 4px;">${it.item_title || it.books?.title || "کتاب"}</td>
          <td style="text-align: center;">${it.quantity}</td>
          <td style="text-align: left;">${Number(it.unit_price).toFixed(2)}</td>
          <td style="text-align: left; font-weight: bold;">${Number(it.total_price).toFixed(2)}</td>
        </tr>`
      )
      .join("");

    return `
      <div class="invoice-wrapper">
      
        <div class="header">
        <img src="${window.location.origin}/logo.jpg" alt="مکتبۃ الزہراء لوگو" class="logo-img" />
          <h1>مكتبۃ الزھراء</h1>
          <p>نزد جامعہ الحسنین، فیصل آباد</p>
          <p>Phone #: 0305-5232889 | Email: maktabaalzahra32@gmail.com</p>
        </div>

        <div class="meta-box">
          <div>
            <span>No. ${invoice.invoice_number}</span>
            <span dir="ltr" style="unicode-bidi: isolate;">${dateStr} ${timeStr}</span>
          </div>
          <div><span>M/s: ${cust.name.toUpperCase()}</span></div>
          <div><span>Address: ${cust.address}</span></div>
          ${cust.phone ? `<div><span>Phone: ${cust.phone}</span></div>` : ""}
          ${cust.email ? `<div><span>Email: ${cust.email}</span></div>` : ""}
          ${invoice.remarks ? `<div><span>Remarks: ${invoice.remarks}</span></div>` : ""}
        </div>

        ${
          items.length > 0
            ? `<table class="items">
                <thead>
                  <tr>
                    <th style="width: 8%; text-align: center;">#</th>
                    <th style="width: 37%;">Item Name</th>
                    <th style="width: 15%; text-align: center;">Qty</th>
                    <th style="width: 20%; text-align: left;">Price</th>
                    <th style="width: 20%; text-align: left;">Total</th>
                  </tr>
                </thead>
                <tbody>${itemsRows}</tbody>
              </table>`
            : ""
        }

        <div class="totals-box">
          <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
            <span>Total items:</span>
            <span style="font-weight: bold;">${totalItemsQty || items.length}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
            <span>Gross Total:</span>
            <span style="font-weight: bold;">${Number(invoice.subtotal).toFixed(2)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
            <span>Disc${
              Number(invoice.discount_amount) > 0 && Number(invoice.subtotal) > 0
                ? ` (${parseFloat(((Number(invoice.discount_amount) / Number(invoice.subtotal)) * 100).toFixed(2))}%)`
                : ""
            }:</span>
            <span style="font-weight: bold;">${Number(invoice.discount_amount).toFixed(2)}</span>
          </div>
          ${
            deliveryTotal > 0
              ? `<div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
            <span>${delName}:</span>
            <span style="font-weight: bold;">${deliveryTotal.toFixed(2)}</span>
          </div>`
              : ""
          }
          <div class="grand-total">
            <span>Net Total:</span>
            <span>${Number(invoice.total_amount).toFixed(2)}</span>
          </div>
        </div>

        <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px;">
          <span style="font-weight: bold;">Shafi</span>
          <span>Paid: ${Number(invoice.amount_paid).toFixed(2)}</span>
        </div>

        <div class="footer-note">
          (Computer Software developed by Maktaba Al-Zahra. Ph: 0305-5232889 | SMS: 0320-9398989)
        </div>
      </div>`;
  };

  const fetchLineItems = async (invoiceId: number): Promise<LineItem[]> => {
    if (invoiceId < 0) {
      const q = readQueue().find((x) => x.tempId === invoiceId);
      return (q?.lines || []).map((l) => ({
        book_id: l.book_id,
        item_title: l.title,
        quantity: l.quantity,
        unit_price: l.unit_price,
        total_price: l.total_price,
        books: { title: l.title },
      }));
    }
    const { data } = await supabase
      .from("invoice_items")
      .select("*, books(title)")
      .eq("invoice_id", invoiceId);
    return (data as LineItem[]) || [];
  };

  const handlePrintInvoice = async (invoice: Invoice, itemsOverride?: LineItem[]) => {
    const items = itemsOverride ?? (await fetchLineItems(invoice.id));
    const html = `
      <html dir="ltr" lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>${invoice.invoice_number}</title>
          <style>${invoiceStyles}
            html, body { margin: 0; width: 100%; }
            body { padding: 8px; box-sizing: border-box; }
            @page { margin: 6mm; }
            @media print { body { background: white; padding: 0; } .invoice-wrapper { border: none; box-shadow: none; padding: 0; max-width: 100%; } }
          </style>
        </head>
       <body>${buildInvoiceHtml(invoice, items)}<script>window.onload = function () { window.focus(); window.print(); };</script></body>
      </html>`;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
    }
  };

  // بل کی PDF بنا کر شیئر کریں (فون پر شیئر مینو، کمپیوٹر پر ڈاؤنلوڈ)
  const shareInvoicePdf = async (invoice: Invoice, itemsOverride?: LineItem[]) => {
    setSharingId(invoice.id);
    let frame: HTMLIFrameElement | null = null;
    try {
      const items = itemsOverride ?? (await fetchLineItems(invoice.id));
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);

      frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;left:0;top:0;width:480px;height:1600px;border:0;opacity:0;pointer-events:none;z-index:-1;";
      document.body.appendChild(frame);
      const doc = frame.contentDocument;
      if (!doc) throw new Error("no iframe document");
      doc.open();
      doc.write(
        `<!DOCTYPE html><html dir="ltr"><head><meta charset="UTF-8" /><style>${invoiceStyles}
          html, body { margin: 0; background: #ffffff; direction: ltr !important; }
          body { padding: 10px !important; width: 480px; box-sizing: border-box; }
          .invoice-wrapper { direction: rtl; width: 460px !important; max-width: none !important; margin: 0 !important; }
          .invoice-wrapper, .invoice-wrapper * { line-height: 1.7 !important; }
          table.items th { padding: 4px 0 8px !important; }
          table.items td { padding: 6px 0 !important; }
          .totals-box > div { padding: 3px 0; }
        </style></head><body>${buildInvoiceHtml(invoice, items)}</body></html>`
      );
      doc.close();

      // لوگو لوڈ ہونے کا انتظار
      await Promise.all(
        Array.from(doc.images).map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) resolve();
              else {
                img.onload = () => resolve();
                img.onerror = () => resolve();
              }
            })
        )
      );
      try {
        await doc.fonts.ready;
      } catch {}

      const target = (doc.querySelector(".invoice-wrapper") as HTMLElement) || doc.body;
      const canvas = await html2canvas(target, {
        scale: 2.5,
        backgroundColor: "#ffffff",
        useCORS: true,
        windowWidth: 480,
        width: target.offsetWidth,
        height: target.offsetHeight,
        scrollX: 0,
        scrollY: 0,
      });

      // رسید جیسا ایک ہی لمبا صفحہ (چھوٹا سائز)
      // بل کے چاروں طرف خالی حاشیہ، تاکہ کنارے نہ کٹیں
      const margin = 14;
      const imgW = 340;
      const ratio = imgW / canvas.width;
      const imgH = canvas.height * ratio;
      const pageW = imgW + margin * 2;
      const pageH = Math.max(imgH + margin * 2, 200);
      const pdf = new jsPDF({ unit: "pt", format: [pageW, pageH], compress: true });
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", margin, margin, imgW, imgH);

      const blob = pdf.output("blob");
      const fileName = `${invoice.invoice_number}.pdf`;
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Invoice ${invoice.invoice_number}` });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        alert("PDF ڈاؤنلوڈ ہو گئی ہے۔ اسے واٹس ایپ میں منسلک (Attach → Document) کر کے بھیج دیں۔");
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        alert("PDF نہیں بن سکی۔ براہِ کرم پرنٹ والا بٹن استعمال کریں۔");
      }
    } finally {
      if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
      setSharingId(null);
    }
  };

  const handlePreviewInvoice = async (invoice: Invoice) => {
    setPreviewLoading(true);
    setPreviewInvoice(invoice);
    const items = await fetchLineItems(invoice.id);
    setPreviewItems(items);
    setPreviewLoading(false);
  };

  const menuItems = buildMenu("/invoices");

  return (
    <main dir="rtl" className="min-h-screen flex bg-slate-50/60 font-sans overflow-x-hidden">
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden"
        />
      )}

      <aside
        className={`w-60 min-h-screen md:h-screen md:sticky md:top-0 border-l border-slate-200 bg-white p-4 flex flex-col fixed inset-y-0 right-0 z-50 flex-shrink-0 transform transition-transform duration-300 shadow-sm ${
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
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-normal transition-colors ${
                  item.active
                    ? "bg-emerald-50 text-emerald-700 shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon size={15} className={item.active ? "text-emerald-600" : "text-slate-400"} />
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

      <section className="flex-1 min-w-0 w-full p-4 md:p-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between md:hidden mb-4 bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <Menu size={20} />
          </button>
          <h1 className="text-sm font-bold text-slate-800">مكتبہ الزھراء</h1>
        </div>

        {/* ---------- سرخی ---------- */}
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-5 sm:p-7 shadow-xl shadow-emerald-900/15">
          <div className="pointer-events-none absolute -left-10 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 right-10 h-48 w-48 rounded-full bg-teal-300/10 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur">
                <FileText size={24} />
              </span>
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-white">بل / انوائس</h2>
                <p className="mt-1 text-xs text-emerald-50/80">
                  کل {invoices.length} انوائسز · {customerGroups.length} گاہک{drafts.length > 0 ? ` · ${drafts.length} محفوظ شدہ` : ""}
                </p>
              </div>
            </div>

            <button
              onClick={openAddModal}
              className="group inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-emerald-800 shadow-lg shadow-emerald-950/25 ring-1 ring-white/60 transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-50 hover:shadow-xl active:translate-y-0 active:scale-[0.98] sm:w-auto"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition duration-200 group-hover:rotate-90">
                <Plus size={18} strokeWidth={3} />
              </span>
              <span>نئی انوائس بنائیں</span>
            </button>
          </div>
        </div>

        {(!online || queueN > 0) && (
          <div className={`mb-5 rounded-2xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 ${online ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-slate-800 border-slate-700 text-white"}`}>
            <span>
              {!online ? "📴 آف لائن ہیں — بل بن سکتے ہیں، نیٹ آتے ہی خود محفوظ ہو جائیں گے۔" : ""}
              {queueN > 0 ? ` ⏳ ${queueN} بل سنک کے منتظر ہیں` : ""}
            </span>
            {online && queueN > 0 && (
              <button onClick={syncQueue} disabled={syncing} className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white disabled:opacity-60">
                {syncing ? "سنک ہو رہا ہے..." : "ابھی سنک کریں"}
              </button>
            )}
          </div>
        )}

        {/* ---------- خلاصہ ---------- */}
        {loaded && (
          <div className="mb-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              { label: "آج کی فروخت", value: `${todaySales.toLocaleString()} روپے`, sub: `${todayCount} بل`, icon: <CalendarDays size={18} />, accent: "bg-emerald-500", bubble: "bg-emerald-50 text-emerald-600", valueCls: "text-slate-900" },
              { label: "کل آمدنی", value: `${totalRevenue.toLocaleString()} روپے`, sub: "تمام بلوں کا مجموعہ", icon: <TrendingUp size={18} />, accent: "bg-sky-500", bubble: "bg-sky-50 text-sky-600", valueCls: "text-slate-900" },
              { label: "بقایا رقم", value: `${totalOutstanding.toLocaleString()} روپے`, sub: "غیر ادا شدہ", icon: <AlertCircle size={18} />, accent: "bg-rose-500", bubble: "bg-rose-50 text-rose-600", valueCls: "text-rose-600" },
              { label: "کل انوائسز", value: String(totalBillsCount), sub: `${statusCounts.paid} ادا شدہ`, icon: <FileText size={18} />, accent: "bg-violet-500", bubble: "bg-violet-50 text-violet-600", valueCls: "text-slate-900" },
            ].map((c) => (
              <div key={c.label} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className={`absolute inset-x-0 top-0 h-1 ${c.accent}`} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-400">{c.label}</p>
                    <p className={`mt-1.5 truncate text-lg font-extrabold ${c.valueCls}`}>{c.value}</p>
                    <p className="mt-0.5 text-[10.5px] text-slate-400">{c.sub}</p>
                  </div>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${c.bubble}`}>{c.icon}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---------- محفوظ شدہ بل ---------- */}
        {drafts.length > 0 && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <Clock size={16} /> محفوظ شدہ بل <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px]">{drafts.length}</span>
              </p>
              <p className="hidden sm:block text-[11px] text-amber-700">ادائیگی کے بعد تصدیق کریں، ترمیم کریں یا منسوخ</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {drafts.map((d) => {
                const age = Math.floor((Date.now() - new Date(d.created_at).getTime()) / 86400000);
                const qty = d.payload.lines.reduce((s2, l) => s2 + (Number(l.quantity) || 0), 0);
                return (
                  <div key={d.id} className="rounded-xl border border-amber-100 bg-white p-3.5 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">👤 {d.customer_name || "گاہک کا نام نہیں"}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400" dir="ltr" style={{ textAlign: "right" }}>
                          #{String(d.payload.invoiceData.invoice_number || "")} · {age <= 0 ? "آج" : `${age} دن پہلے`}
                        </p>
                      </div>
                      <div className="text-left shrink-0">
                        <p className="text-sm font-extrabold text-slate-900">{Number(d.total).toLocaleString()} روپے</p>
                        <p className="text-[11px] text-slate-400">
                          {d.payload.lines.length} عنوان · {qty} کتابیں
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                      <button onClick={() => openEditDraft(d)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">
                        <Pencil size={12} /> ترمیم
                      </button>
                      <button
                        onClick={() => shareInvoicePdf(draftInvoice(d), draftItems(d))}
                        disabled={sharingId === d.payload.tempId}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                      >
                        <Share2 size={12} /> {sharingId === d.payload.tempId ? "بن رہی ہے..." : "شیئر"}
                      </button>
                      <button onClick={() => handlePrintInvoice(draftInvoice(d), draftItems(d))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50">
                        <Printer size={12} /> پرنٹ
                      </button>
                      <span className="flex-1" />
                      <button onClick={() => cancelDraft(d)} className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50">
                        ❌ منسوخ
                      </button>
                      <button onClick={() => openConfirmDraft(d)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-700">
                        ✅ تصدیق
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {confirmDraft && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={() => !draftBusy && setConfirmDraft(null)}>
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-base font-bold text-slate-900">بل کی تصدیق</h3>
              <p className="mt-1 text-xs text-slate-500">
                {confirmDraft.customer_name || "گاہک"} · #{String(confirmDraft.payload.invoiceData.invoice_number || "")}
              </p>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                <span className="text-xs font-semibold text-slate-500">کل رقم</span>
                <span className="text-lg font-extrabold text-slate-900">{Number(confirmDraft.total).toLocaleString()} روپے</span>
              </div>
              <label className="mt-4 block text-xs font-semibold text-slate-600">ادا شدہ رقم</label>
              <input
                type="number"
                value={confirmPaid}
                onChange={(e) => setConfirmPaid(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100"
              />
              <p className="mt-2 text-[11px] text-slate-400">تصدیق پر بل بن جائے گا اور کتابوں کا سٹاک گھٹ جائے گا۔</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button onClick={() => setConfirmDraft(null)} disabled={draftBusy} className="rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  واپس
                </button>
                <button onClick={doConfirmDraft} disabled={draftBusy} className="rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50">
                  {draftBusy ? "ہو رہا ہے..." : "✅ تصدیق کریں"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------- تلاش اور فلٹر ---------- */}
        <div className="mb-5 space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="relative">
            <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="انوائس نمبر یا گاہک کے نام سے تلاش کریں..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-3 text-sm transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["", "سب", statusCounts.all],
                  ["unpaid", "غیر ادا شدہ", statusCounts.unpaid],
                  ["partial", "جزوی", statusCounts.partial],
                  ["paid", "ادا شدہ", statusCounts.paid],
                ] as const
              ).map(([k, label, n]) => (
                <button
                  key={k}
                  onClick={() => setFilterStatus(k)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                    filterStatus === k ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label} <span className={filterStatus === k ? "text-white/70" : "text-slate-400"}>{n}</span>
                </button>
              ))}
            </div>
            <span className="hidden h-5 w-px bg-slate-200 sm:block" />
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["", "ہمیشہ"],
                  ["today", "آج"],
                  ["week", "7 دن"],
                  ["month", "اس مہینے"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setFilterRange(k)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                    filterRange === k ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loaded && totalOutstanding > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5">
            <p className="text-xs font-semibold text-amber-800">
              {filterStatus || search.trim() || filterRange ? "نظر آنے والی انوائسز میں" : "کل"} بقایا
            </p>
            <button
              onClick={() => markManyPaid(filteredInvoices, "نظر آنے والی")}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
            >
              ✅ تمام غیر ادا شدہ کو ادا شدہ کریں
            </button>
          </div>
        )}

        {/* ---------- فہرست ---------- */}
        {!loaded ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
            <span className="mb-3 block text-5xl">🧾</span>
            <p className="text-sm font-semibold text-slate-600">کوئی انوائس موجود نہیں ہے</p>
            <p className="mt-1 text-xs text-slate-400">اوپر "نئی انوائس بنائیں" سے شروع کریں</p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {customerGroups.map((group) => {
              const open = search.trim() !== "" || !!expandedGroups[group.key];
              return (
                <div key={group.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <button
                    onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))}
                    className="flex w-full min-w-0 items-center justify-between gap-3 p-4 text-right transition hover:bg-slate-50/70"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-sm font-bold text-white shadow-sm">
                        {(group.name || "?").trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{group.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {group.invoices.length} انوائسز{group.phone ? ` · ${group.phone}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-left">
                        <p className="text-sm font-extrabold text-slate-900">{group.total.toLocaleString()} روپے</p>
                        {group.balance > 0 ? (
                          <p className="text-[11px] font-bold text-rose-600">بقایا {group.balance.toLocaleString()}</p>
                        ) : (
                          <p className="text-[11px] font-semibold text-emerald-600">✓ حساب صاف</p>
                        )}
                      </div>
                      <ChevronDown size={18} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
                    </div>
                  </button>

                  {open && (
                    <div className="grid grid-cols-1 gap-3.5 border-t border-slate-100 bg-slate-50/60 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      {group.balance > 0 && (
                        <div className="col-span-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5">
                          <p className="text-xs font-bold text-rose-700">کل بقایا: {Math.round(group.balance).toLocaleString()} روپے</p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => sendDuesReminder(group.name, group.phone, group.invoices)}
                              className="rounded-lg bg-[#25D366] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#20BD5A]"
                            >
                              💬 واٹس ایپ پر یاددہانی
                            </button>
                            <button
                              onClick={() => markManyPaid(group.invoices, group.name)}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                            >
                              ✅ سب ادا شدہ
                            </button>
                          </div>
                        </div>
                      )}

                      {group.invoices.map((inv) => {
                        const status = statusLabel(inv.payment_status);
                        const balance = inv.total_amount - inv.amount_paid;
                        const cust = getCustomerInfo(inv);
                        const total = Number(inv.total_amount) || 0;
                        const pct = total > 0 ? Math.min(100, Math.round(((Number(inv.amount_paid) || 0) / total) * 100)) : 0;
                        const accent = inv.payment_status === "paid" ? "bg-emerald-500" : inv.payment_status === "partial" ? "bg-amber-400" : "bg-rose-400";

                        return (
                          <div key={inv.id} className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                            <div className={`h-1 ${accent}`} />
                            <div className="flex-1 p-4">
                              <div className="mb-2.5 flex items-center justify-between gap-2">
                                <p className="text-sm font-extrabold text-slate-900" dir="ltr">
                                  #{inv.invoice_number}
                                  {inv.pending && <span className="ms-1.5 rounded border border-amber-200 bg-amber-100 px-1 py-0.5 text-[9px] text-amber-700">⏳ سنک باقی</span>}
                                </p>
                                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${status.color}`}>{status.label}</span>
                              </div>

                              <p className="truncate text-xs font-semibold text-slate-600">👤 {cust.name}</p>
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                                <CalendarDays size={12} /> {new Date(inv.created_at).toLocaleDateString("ur-PK")}
                              </p>

                              <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                                <div className="rounded-lg bg-slate-50 py-2">
                                  <p className="text-[10px] text-slate-400">کل</p>
                                  <p className="text-xs font-extrabold text-slate-900">{total.toLocaleString()}</p>
                                </div>
                                <div className="rounded-lg bg-emerald-50 py-2">
                                  <p className="text-[10px] text-emerald-600">ادا شدہ</p>
                                  <p className="text-xs font-extrabold text-emerald-700">{(Number(inv.amount_paid) || 0).toLocaleString()}</p>
                                </div>
                                <div className={`rounded-lg py-2 ${balance > 0 ? "bg-rose-50" : "bg-slate-50"}`}>
                                  <p className={`text-[10px] ${balance > 0 ? "text-rose-500" : "text-slate-400"}`}>باقی</p>
                                  <p className={`text-xs font-extrabold ${balance > 0 ? "text-rose-600" : "text-slate-400"}`}>{Math.max(0, balance).toLocaleString()}</p>
                                </div>
                              </div>

                              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                <div className={`h-full rounded-full ${accent}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                              {inv.payment_status !== "paid" && balance > 0 && (
                                <button
                                  onClick={() => sendDuesReminder(cust.name, cust.phone, [inv])}
                                  className="rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700 transition hover:bg-green-100"
                                  title="واٹس ایپ پر اس بل کی یاددہانی"
                                >
                                  💬 یاددہانی
                                </button>
                              )}
                              {inv.payment_status !== "paid" && (
                                <button
                                  onClick={() => handleMarkPaid(inv)}
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                                >
                                  ادا شدہ
                                </button>
                              )}
                              <button
                                onClick={() => openStockModal(inv)}
                                className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-100"
                                title="اس بل کی کتابیں سٹاک میں شامل کریں"
                              >
                                + سٹاک
                              </button>
                              <span className="flex-1" />
                              <button onClick={() => handlePreviewInvoice(inv)} className="rounded-md p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900" title="پیش نظارہ">
                                <Eye size={15} />
                              </button>
                              <button onClick={() => handlePrintInvoice(inv)} className="rounded-md p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900" title="پرنٹ کریں">
                                <Printer size={15} />
                              </button>
                              <button
                                onClick={() => shareInvoicePdf(inv)}
                                disabled={sharingId === inv.id}
                                className="rounded-md p-1.5 text-emerald-600 transition hover:bg-white hover:text-emerald-800 disabled:opacity-40"
                                title="PDF شیئر کریں"
                              >
                                <Share2 size={15} />
                              </button>
                              <button onClick={() => setConfirmDeleteId(inv.id)} className="rounded-md p-1.5 text-slate-400 transition hover:bg-white hover:text-rose-600" title="حذف کریں">
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {confirmDeleteId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 w-full max-w-sm shadow-xl text-center relative animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-sm font-bold text-slate-800">انوائس حذف کریں؟</h3>
            <p className="text-slate-500 text-xs mt-1.5">کیا آپ واقعی اس انوائس کو حذف کرنا چاہتے ہیں؟</p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => handleDelete(confirmDeleteId)}
                className="flex-1 rounded-lg bg-rose-600 text-white py-1.5 text-xs font-semibold hover:bg-rose-700 transition"
              >
                حذف کریں
              </button>
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 rounded-lg border border-slate-200 text-slate-600 py-1.5 text-xs font-medium hover:bg-slate-50 transition"
              >
                منسوخ
              </button>
            </div>
          </div>
        </div>
      )}

      {stockInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-800">بل {stockInvoice.invoice_number} — سٹاک میں شامل کریں</h3>
              <button onClick={closeStockModal} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>

            {stockInvoice.stock_added_at && (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                ⚠️ یہ بل پہلے {new Date(stockInvoice.stock_added_at).toLocaleDateString("en-GB")} کو سٹاک میں شامل ہو چکا ہے۔ دوبارہ شامل کریں گے تو سٹاک دوبارہ بڑھے گا۔
              </div>
            )}

            <p className="text-[11px] text-slate-500 mb-2">
              ہر کتاب کی جتنی تعداد سٹاک میں جمع کرنی ہے وہ لکھیں۔ بل والی تعداد پہلے سے لکھی ہے، آپ کم یا زیادہ کر سکتے ہیں۔ 0 لکھنے پر وہ کتاب شامل نہیں ہوگی۔
            </p>

            {stockLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">لوڈنگ جاری ہے...</div>
            ) : stockLines.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">اس بل میں سٹاک والی کوئی کتاب نہیں ہے۔</div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2">کتاب</th>
                      <th className="p-2 text-center">بل میں</th>
                      <th className="p-2 text-center">سٹاک میں جمع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stockLines.map((l, idx) => (
                      <tr key={l.book_id}>
                        <td className="p-2 font-medium">{l.title}</td>
                        <td className="p-2 text-center text-slate-500">{l.billQty}</td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            min="0"
                            value={l.addQty}
                            onChange={(e) =>
                              setStockLines(stockLines.map((x, i) => (i === idx ? { ...x, addQty: e.target.value } : x)))
                            }
                            className="w-16 rounded-lg border border-slate-200 p-1.5 text-center text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {stockManualCount > 0 && (
              <p className="mt-2 text-[11px] text-slate-400">
                اس بل میں {stockManualCount} دستی کتاب بھی ہے، وہ فہرست میں نہیں اس لیے سٹاک میں شامل نہیں ہو سکتی۔
              </p>
            )}

            {stockMsg && <p className="mt-2 text-[11px] text-rose-600">{stockMsg}</p>}

            <div className="mt-4 flex gap-2">
              <button
                onClick={confirmStockAdd}
                disabled={stockSaving || stockLoading || stockLines.length === 0}
                className="flex-1 rounded-lg bg-sky-600 text-white py-2 text-xs font-semibold hover:bg-sky-700 transition disabled:opacity-40"
              >
                {stockSaving ? "شامل ہو رہا ہے..." : "سٹاک میں شامل کریں"}
              </button>
              <button
                onClick={closeStockModal}
                className="flex-1 rounded-lg border border-slate-200 text-slate-600 py-2 text-xs font-medium hover:bg-slate-50 transition"
              >
                منسوخ
              </button>
            </div>
          </div>
        </div>
      )}

      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto relative animate-in fade-in zoom-in-95 duration-150 p-5">
            <button
              onClick={() => {
                setPreviewInvoice(null);
                setPreviewItems([]);
              }}
              className="absolute left-4 top-4 text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
            >
              <X size={18} />
            </button>
            <style>{invoiceStyles}</style>
            {previewLoading ? (
              <div className="p-10 text-center text-xs text-slate-400">لوڈنگ جاری ہے...</div>
            ) : (
              <div className="p-2" dangerouslySetInnerHTML={{ __html: buildInvoiceHtml(previewInvoice, previewItems) }} />
            )}
            <div className="pt-4 border-t border-slate-100 flex gap-2 justify-end">
              <button
                onClick={() => {
                  setPreviewInvoice(null);
                  setPreviewItems([]);
                }}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium hover:bg-slate-50 transition"
              >
                بند کریں
              </button>
              <button
                onClick={() => shareInvoicePdf(previewInvoice)}
                disabled={sharingId === previewInvoice.id}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-emerald-600 text-emerald-700 text-xs font-semibold hover:bg-emerald-50 transition disabled:opacity-40"
              >
                <Share2 size={15} />
                <span>{sharingId === previewInvoice.id ? "PDF بن رہی ہے..." : "شیئر کریں"}</span>
              </button>
              <button
                onClick={() => handlePrintInvoice(previewInvoice)}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition shadow-xs"
              >
                <Printer size={15} />
                <span>پرنٹ کریں</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!showModal && (
        <button
          onClick={openAddModal}
          aria-label="نئی انوائس"
          className="fixed bottom-20 left-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl shadow-emerald-900/30 transition active:scale-95 md:hidden"
        >
          <Plus size={26} strokeWidth={2.5} />
        </button>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="relative max-h-[93vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-gradient-to-l from-emerald-800 to-emerald-700 px-5 py-4 shadow-md">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {editingDraftId ? `محفوظ شدہ بل میں ترمیم · #${editingDraftNumber}` : "نئی انوائس بنائیں"}
                </h3>
                <p className="mt-0.5 text-[11px] text-emerald-100/80">
                  {editingDraftId ? "کتابیں بڑھائیں یا گھٹائیں، پھر تبدیلیاں محفوظ کریں یا انوائس بنا دیں" : "کتابیں چنیں، رعایت اور ادائیگی لکھیں"}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
                className="rounded-xl bg-white/10 p-2 text-white transition hover:bg-white/25"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-5">
            <div className="md:col-span-3 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-semibold">گاہک منتخب کریں (اختیاری)</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    setSelectedCustomerId(e.target.value);
                    if (e.target.value !== "__new__") setWalkInName("");
                  }}
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                >
                  <option value="">CASH SALES - WALKING CUSTOMER</option>
                  <option value="__new__">+ نیا نام شامل کریں</option>
                  {Array.isArray(customers) && customers.length > 0 ? (
                    customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ""}
                      </option>
                    ))
                  ) : (
                    <option disabled>کوئی گاہک موجود نہیں</option>
                  )}
                </select>

                {selectedCustomerId === "__new__" && (
                  <input
                    type="text"
                    placeholder="گاہک کا نام درج کریں"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    autoFocus
                  />
                )}
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">ریمارکس (Remarks)</label>
                <input
                  type="text"
                  placeholder="مثال: ریفرنس یا اسپیشل نوٹ"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 leading-relaxed cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={isZakat} onChange={(e) => setIsZakat(e.target.checked)} />
                <span>
                  🌙 <b>یہ بل زکوٰۃ کی نیت سے ہے</b> — بل کی کل رقم خود زکوٰۃ کی ادا شدہ رقم میں شمار ہو جائے گی
                </span>
              </label>

              <div className="bg-emerald-50/60 border border-emerald-200 p-3 rounded-lg">
                <label className="text-xs font-bold text-emerald-800 mb-1.5 block">
                  📖 کتاب شامل کریں (خودکار حساب اور اسٹاک اپ ڈیٹ)
                </label>
                <input
                  type="text"
                  placeholder="کتاب تلاش کریں..."
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                  className="mb-2 w-full rounded-lg border border-slate-200 p-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                {(() => {
                  const filtered = searchFilter(books, bookSearch, (b) => [b.title]);
                  const pickable = filtered.filter((b) => b.stock > 0);
                  return (
                    <>
                      <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-500">
                          {filtered.length} کتابیں — منتخب: <b className="text-emerald-700">{pickedIds.length}</b>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPickedIds(Array.from(new Set([...pickedIds, ...pickable.map((b) => b.id)])))}
                            className="px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                          >
                            سب منتخب
                          </button>
                          <button
                            type="button"
                            onClick={() => setPickedIds([])}
                            className="px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                          >
                            ہٹائیں
                          </button>
                        </span>
                      </div>
                      <div className="max-h-56 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                        {filtered.length === 0 && <p className="p-3 text-center text-[11px] text-slate-400">کوئی کتاب نہیں ملی</p>}
                        {filtered.map((b) => {
                          const checked = pickedIds.includes(b.id);
                          const out = b.stock <= 0;
                          return (
                            <label
                              key={b.id}
                              className={`flex items-center gap-2 px-2.5 py-2 text-xs ${
                                out ? "opacity-40" : "cursor-pointer hover:bg-emerald-50/60"
                              } ${checked ? "bg-emerald-50" : ""}`}
                            >
                              <input
                                type="checkbox"
                                disabled={out}
                                checked={checked}
                                onChange={() => togglePick(b.id)}
                                className="w-4 h-4 rounded text-emerald-600 shrink-0"
                              />
                              <span className="flex-1 min-w-0 truncate text-slate-700">{b.title}</span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {b.price} روپے | {out ? "ختم" : `اسٹاک ${b.stock}`}
                              </span>
                              {checked && (
                                <input
                                  type="number"
                                  min="1"
                                  max={b.stock}
                                  value={pickQty[b.id] ?? "1"}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => setPickQty({ ...pickQty, [b.id]: e.target.value })}
                                  className="w-12 rounded-md border border-slate-300 p-1 text-center text-xs shrink-0"
                                  aria-label="تعداد"
                                />
                              )}
                            </label>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={addPickedBooks}
                        disabled={pickedIds.length === 0}
                        className="mt-2 w-full bg-emerald-600 text-white px-3 py-2.5 rounded-lg text-xs font-bold hover:bg-emerald-700 transition disabled:opacity-40"
                      >
                        ➕ منتخب کتابیں بل میں شامل کریں ({pickedIds.length})
                      </button>
                      {pickMsg && <p className="mt-1.5 text-[11px] text-slate-600">{pickMsg}</p>}
                    </>
                  );
                })()}
              </div>

              <div className="bg-sky-50/60 border border-sky-200 p-3 rounded-lg">
                <label className="text-xs font-bold text-sky-800 mb-1.5 block">📷 بارکوڈ سے کتاب شامل کریں</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addBookByCode(barcodeInput);
                        setBarcodeInput("");
                      }
                    }}
                    dir="ltr"
                    placeholder="سکینر سے سکین کریں یا بارکوڈ لکھ کر Enter دبائیں"
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 p-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={scanning ? stopScanner : startScanner}
                    className={`flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                      scanning ? "bg-rose-600 text-white hover:bg-rose-700" : "bg-sky-600 text-white hover:bg-sky-700"
                    }`}
                  >
                    <Camera size={14} />
                    {scanning ? "بند" : "کیمرا"}
                  </button>
                </div>
                {scanning && <div id="invoice-barcode-reader" className="mt-2 w-full overflow-hidden rounded-lg" />}
                {scanMsg && <p className="mt-1.5 text-[11px] text-slate-600">{scanMsg}</p>}
              </div>

              <div className="bg-amber-50/60 border border-amber-200 p-3 rounded-lg">
                <label className="text-xs font-bold text-amber-800 mb-1.5 block">
                  ✍️ دستی کتاب (جو فہرست میں نہیں ہے) — سٹاک میں کمی نہیں ہوگی
                </label>
                <input
                  type="text"
                  placeholder="کتاب کا نام"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  className="mb-2 w-full rounded-lg border border-slate-200 p-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    value={manualQty}
                    onChange={(e) => setManualQty(e.target.value)}
                    className="w-16 rounded-lg border border-slate-200 p-2 text-center text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    placeholder="تعداد"
                  />
                  <input
                    type="number"
                    min="0"
                    value={manualPrice}
                    onChange={(e) => setManualPrice(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 p-2 text-center text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    placeholder="فی کتاب قیمت (روپے)"
                  />
                  <button
                    type="button"
                    onClick={handleAddManualItem}
                    className="bg-amber-600 text-white px-3 py-2 rounded-lg text-xs font-semibold hover:bg-amber-700 transition"
                  >
                    شامل کریں
                  </button>
                </div>
              </div>

            </div>

            <div className="md:col-span-2 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-slate-800">🧾 بل کی کتابیں</p>
                <p className="text-[11px] font-semibold text-emerald-700">
                  {selectedItems.length} عنوان · {itemsQtyTotal} کتابیں
                </p>
              </div>
              {selectedItems.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 py-6 text-center text-[11px] text-slate-400">
                  ابھی کوئی کتاب شامل نہیں — بائیں طرف سے کتاب چنیں
                </div>
              )}

              {selectedItems.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 w-8 text-center">#</th>
                        <th className="p-2">کتاب</th>
                        <th className="p-2 text-center">تعداد</th>
                        <th className="p-2">قیمت</th>
                        <th className="p-2">کل</th>
                        <th className="p-2 text-center">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="p-2 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="p-2 font-medium">
                            {item.title}
                            {item.manual && (
                              <span className="mr-1 text-[9px] font-semibold text-amber-700 bg-amber-100 rounded px-1 py-0.5">دستی</span>
                            )}
                          </td>
                          <td className="p-2 text-center">{item.quantity}</td>
                          <td className="p-2">{item.unit_price} روپے</td>
                          <td className="p-2 font-bold text-emerald-700">{item.total_price} روپے</td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-rose-500 hover:text-rose-700 p-1"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-emerald-50 text-emerald-800 font-bold">
                        <td className="p-2" colSpan={2}>کل کتابیں: {selectedItems.length} عنوان</td>
                        <td className="p-2 text-center">{itemsQtyTotal}</td>
                        <td className="p-2" colSpan={3}>جلدیں</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">
                  فرعی مجموعہ (روپے) {selectedItems.length > 0 && "(خودکار حساب)"}
                </label>
                <input
                  type="number"
                  placeholder="مثال: 1500"
                  value={selectedItems.length > 0 ? itemsSubtotal : manualSubtotal}
                  disabled={selectedItems.length > 0}
                  onChange={(e) => setManualSubtotal(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 disabled:bg-slate-100 font-bold"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-semibold">
                    رعایت / ڈسکاؤنٹ ({discountMode === "percent" ? "فیصد" : "روپے"})
                  </label>
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setDiscountMode("amount")}
                      className={`px-2.5 py-1 ${discountMode === "amount" ? "bg-emerald-600 text-white" : "bg-white text-slate-600"}`}
                    >
                      روپے
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountMode("percent")}
                      className={`px-2.5 py-1 ${discountMode === "percent" ? "bg-emerald-600 text-white" : "bg-white text-slate-600"}`}
                    >
                      %
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                {discountMode === "percent" && (
                  <p className="mt-1 text-[11px] text-emerald-700 font-semibold">
                    = {discountRupees.toLocaleString()} روپے کی رعایت
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-slate-700 font-semibold">🚚 ڈیلیوری خرچ (اختیاری)</label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {DELIVERY_OPTIONS.map((o) => (
                    <button
                      key={o.ur}
                      type="button"
                      onClick={() => setDeliveryName(o.ur)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                        deliveryName === o.ur ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-emerald-50"
                      }`}
                    >
                      {o.ur}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  value={deliveryCharge}
                  onChange={(e) => setDeliveryCharge(e.target.value)}
                  placeholder="رقم لکھیں، مثلاً 300"
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <p className="mt-1 text-[10.5px] text-slate-400">رقم لکھیں تو بل میں "{deliveryName}" کے نام سے الگ جمع ہو گی (رعایت اس پر نہیں لگتی)</p>
              </div>

              <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 p-4 text-white shadow-md">
                <div className="flex items-center justify-between text-[11px] text-emerald-100">
                  <span>فرعی مجموعہ</span>
                  <span>{effectiveSubtotal.toLocaleString()} روپے</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-emerald-100">
                  <span>رعایت</span>
                  <span>- {discountRupees.toLocaleString()} روپے</span>
                </div>
                {deliveryAmt > 0 && (
                  <div className="mt-1 flex items-center justify-between text-[11px] text-emerald-100">
                    <span>{deliveryName}</span>
                    <span>+ {deliveryAmt.toLocaleString()} روپے</span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between border-t border-white/20 pt-2">
                  <span className="text-xs font-bold">کل واجب الادا</span>
                  <span className="text-xl font-extrabold">{computedTotal.toLocaleString()} روپے</span>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-slate-700 font-semibold">ادا شدہ رقم (روپے)</label>
                  <button
                    type="button"
                    onClick={() => setAmountPaid(String(computedTotal))}
                    className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                  >
                    پوری رقم
                  </button>
                </div>
                <input
                  type="number"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <p className="mt-1 text-[11px] font-semibold text-rose-600">
                  باقی رقم: {Math.max(0, computedTotal - (parseFloat(amountPaid) || 0)).toLocaleString()} روپے
                </p>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">
                  آخری تاریخ (اختیاری)
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>
              {saveError && (
                <p className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-600">{saveError}</p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  منسوخ
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={saving}
                  className="rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  {editingDraftId ? "📝 تبدیلیاں محفوظ" : "📝 محفوظ کریں"}
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={saving}
                  className="col-span-2 rounded-xl bg-gradient-to-l from-emerald-600 to-emerald-700 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-700/20 transition hover:from-emerald-700 hover:to-emerald-800 disabled:opacity-50"
                >
                  {saving ? "محفوظ ہو رہا ہے..." : "✅ انوائس بنائیں"}
                </button>
              </div>
            </div>
            </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}