import React, { useMemo, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import VoiceInput from "@/components/VoiceInput";
import VoiceTextarea from "@/components/VoiceTextarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Info,
  Landmark,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";

type BillFrequency = "monthly" | "quarterly" | "annual" | "weekly";
type BillPriority = "critical" | "high" | "medium" | "low";
type MatchStatus = "matched" | "duplicate" | "increased" | "needs_review" | "unmatched" | "ignored";
type PaymentStatus = "unpaid" | "paid" | "autopay_on" | "disputed" | "skipped";

const NAVY_SURFACE =
  "rounded-xl border border-[#24436D] bg-[#0B1E38]/95 shadow-[0_10px_28px_rgba(0,0,0,0.75)]";
const BRASS_BTN =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-[13px] font-bold text-[#081529] border border-[#F8E0A1] bg-gradient-to-b from-[#F4DA92] via-[#DBB45F] to-[#B88D3B] shadow-[0_4px_12px_rgba(0,0,0,0.55)] hover:brightness-105 cursor-pointer disabled:opacity-50 transition-all";
const NAVY_BTN =
  "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold text-[#E8F0FA] border border-[#325482] bg-[#122B47] hover:border-[#C9A457] hover:text-[#FFE394] cursor-pointer disabled:opacity-50 transition-colors";
const INPUT_CLS =
  "bg-[#000820] border-[#24436D] text-[#FAF2DE] placeholder:text-[#6680A3] focus-visible:ring-[#D4B062]";

const priorityColor: Record<BillPriority, string> = {
  critical: "border-l-rose-500",
  high: "border-l-amber-400",
  medium: "border-l-[#5B95E5]",
  low: "border-l-slate-500",
};

const statusBadgeStyles: Record<string, string> = {
  matched: "bg-emerald-950/90 text-emerald-300 border-emerald-500/45",
  duplicate: "bg-rose-950/90 text-rose-300 border-rose-500/45",
  increased: "bg-amber-950/90 text-amber-300 border-amber-500/45",
  needs_review: "bg-sky-950/90 text-sky-300 border-sky-500/45",
  unmatched: "bg-[#071528] text-[#9EB4CF] border-[#24436D]",
  ignored: "bg-slate-900/90 text-slate-400 border-slate-700",
};

function useInvalidateAllBillGuardian() {
  const utils = trpc.useUtils();
  return () => {
    utils.billGuardian.getMonthlyWorkspace.invalidate();
    utils.billGuardian.getDashboard.invalidate();
    utils.billGuardian.getAlertSummary.invalidate();
    utils.billGuardian.listBills.invalidate();
    utils.billGuardian.listTransactions.invalidate();
    utils.billGuardian.listAccounts.invalidate();
  };
}

// ─── Add / Edit Recurring Bill Dialog ─────────────────────────────────────────
export function AddBillDialog({
  open,
  onClose,
  editBill,
}: {
  open: boolean;
  onClose: () => void;
  editBill?: any;
}) {
  const invalidateAll = useInvalidateAllBillGuardian();
  const [form, setForm] = useState({
    vendorName: editBill?.vendorName || "",
    expectedAmount: editBill?.expectedAmount || "",
    dueDay: editBill?.dueDay?.toString() || "1",
    frequency: (editBill?.frequency || "monthly") as BillFrequency,
    category: editBill?.category || "General",
    autopay: editBill?.autopay || false,
    priority: (editBill?.priority || "medium") as BillPriority,
    notes: editBill?.notes || "",
    aliases: editBill?.vendorAliases
      ? (() => {
          try {
            return JSON.parse(editBill.vendorAliases).join(", ");
          } catch {
            return String(editBill.vendorAliases);
          }
        })()
      : "",
    paymentLink: editBill?.paymentLink || "",
    paymentLinkNote: editBill?.paymentLinkNote || "",
  });

  const createBill = trpc.billGuardian.createBill.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Recurring bill added to Bill Guardian");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  const updateBill = trpc.billGuardian.updateBill.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Recurring bill updated");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  const handleSubmit = () => {
    const aliases = form.aliases
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);
    const { paymentLink, paymentLinkNote, aliases: _aliases, ...rest } = form;
    const payload = {
      ...rest,
      dueDay: Math.min(31, Math.max(1, parseInt(rest.dueDay, 10) || 1)),
      vendorAliases: aliases,
      paymentLink: paymentLink || undefined,
      paymentLinkNote: paymentLinkNote || undefined,
    };
    if (editBill) updateBill.mutate({ id: editBill.id, ...payload });
    else createBill.mutate(payload);
  };

  const categories = [
    "General",
    "Software & SaaS",
    "Utilities",
    "Insurance",
    "Rent & Facilities",
    "Payroll",
    "Marketing",
    "Banking & Fees",
    "Professional Services",
    "Equipment",
  ];

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-lg bg-[#07162B] border border-[#C9A457]/60 text-[#FAF2DE] shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        <DialogHeader>
          <DialogTitle
            className="text-xl font-bold text-[#FAF2DE] flex items-center gap-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <ShieldCheck className="h-5 w-5 text-[#E5C16C]" />
            {editBill ? "Edit Recurring Bill" : "Add Recurring Bill"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3.5 py-1 max-h-[70vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Vendor Name *</Label>
              <VoiceInput
                className={INPUT_CLS}
                placeholder="e.g. Google Workspace"
                value={form.vendorName}
                onChange={(e) => setForm((f) => ({ ...f, vendorName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Expected Amount ($) *</Label>
              <VoiceInput
                className={INPUT_CLS}
                placeholder="0.00"
                type="number"
                step="0.01"
                value={form.expectedAmount}
                onChange={(e) => setForm((f) => ({ ...f, expectedAmount: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Due Day of Month *</Label>
              <VoiceInput
                className={INPUT_CLS}
                placeholder="1-31"
                type="number"
                min={1}
                max={31}
                value={form.dueDay}
                onChange={(e) => setForm((f) => ({ ...f, dueDay: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Frequency</Label>
              <Select
                value={form.frequency}
                onValueChange={(v) => setForm((f) => ({ ...f, frequency: v as BillFrequency }))}
              >
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="annual">Annual</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Category</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
              >
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(v) => setForm((f) => ({ ...f, priority: v as BillPriority }))}
              >
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3 pt-5">
              <Switch
                checked={form.autopay}
                onCheckedChange={(v) => setForm((f) => ({ ...f, autopay: v }))}
              />
              <Label className="text-xs font-semibold text-[#FAF2DE]">Autopay enabled</Label>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold text-[#D6E0EE]">
              Known Vendor Aliases (comma-separated)
            </Label>
            <VoiceInput
              className={INPUT_CLS}
              placeholder="GOOGLE *WORKSPACE, QUO COMMUNICATIONS"
              value={form.aliases}
              onChange={(e) => setForm((f) => ({ ...f, aliases: e.target.value }))}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold text-[#D6E0EE]">Notes</Label>
            <VoiceTextarea
              className={INPUT_CLS}
              placeholder="Notes about this recurring bill..."
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              rows={2}
            />
          </div>

          <div className="border-t border-[#1E3A63] pt-3 space-y-2.5">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Payment Portal URL</Label>
              <VoiceInput
                className={INPUT_CLS}
                placeholder="https://pay.vendor.com/login"
                value={form.paymentLink}
                onChange={(e) => setForm((f) => ({ ...f, paymentLink: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Payment Instructions</Label>
              <VoiceTextarea
                className={INPUT_CLS}
                placeholder="Card ending in 4421, login email..."
                value={form.paymentLinkNote}
                onChange={(e) => setForm((f) => ({ ...f, paymentLinkNote: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
        </div>
        <DialogFooter className="border-t border-[#1E3A63] pt-3">
          <button type="button" onClick={onClose} className={NAVY_BTN}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!form.vendorName || !form.expectedAmount || createBill.isPending || updateBill.isPending}
            className={BRASS_BTN}
          >
            {editBill ? "Save Changes" : "Add Bill"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Import Transactions Dialog (CSV Paste or File + Auto-Reconcile) ──────────
export function ImportTransactionsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const invalidateAll = useInvalidateAllBillGuardian();
  const { data: accounts } = trpc.billGuardian.listAccounts.useQuery(undefined, { enabled: open });
  const [raw, setRaw] = useState("");
  const [bankAccountId, setBankAccountId] = useState<string>("none");
  const [autoReconcile, setAutoReconcile] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const runMatching = trpc.billGuardian.runMatching.useMutation({
    onSuccess: (r) => {
      invalidateAll();
      toast.success(`Reconciled ${r.matched} of ${r.total} transactions`);
    },
  });

  const importTx = trpc.billGuardian.importTransactions.useMutation({
    onSuccess: async (data) => {
      invalidateAll();
      toast.success(`Imported ${data.count} transactions`);
      if (autoReconcile) {
        try {
          await runMatching.mutateAsync();
        } catch {
          // import still succeeded
        }
      }
      setRaw("");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRaw(String(reader.result || ""));
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleImport = () => {
    const lines = raw.trim().split(/\r?\n/).filter(Boolean);
    const transactions: Array<{
      description: string;
      amount: string;
      transactionDate: string;
      category?: string;
      bankAccountId?: number;
    }> = [];

    for (const line of lines) {
      const parts = line.split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
      if (parts.length < 3) continue;
      // Skip common CSV header lines
      if (/^description$/i.test(parts[0]) && /^amount$/i.test(parts[1])) continue;
      const numericCheck = Number(parts[1].replace(/[$,\s]/g, ""));
      if (!Number.isFinite(numericCheck)) continue;
      transactions.push({
        description: parts[0],
        amount: String(Math.abs(numericCheck)),
        transactionDate: parts[2],
        category: parts[3] || undefined,
        bankAccountId: bankAccountId !== "none" ? Number(bankAccountId) : undefined,
      });
    }

    if (transactions.length === 0) {
      toast.error("No valid CSV rows found. Use: Description, Amount, YYYY-MM-DD");
      return;
    }
    importTx.mutate({ transactions });
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-w-lg bg-[#07162B] border border-[#C9A457]/60 text-[#FAF2DE] shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        <DialogHeader>
          <DialogTitle
            className="text-xl font-bold text-[#FAF2DE] flex items-center gap-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <FileSpreadsheet className="h-5 w-5 text-[#E5C16C]" />
            Import Bank Transactions (CSV)
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="rounded-lg bg-[#000820] border border-[#24436D] p-3 text-xs text-[#C8D6E8] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#FFE394]">CSV format (one row per line):</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="text-[11px] font-semibold text-[#93C5FD] hover:text-[#FFE394] underline cursor-pointer"
              >
                Load .csv file
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>
            <code className="block text-[11px] text-[#93C5FD] font-mono bg-[#07162B] px-2.5 py-1.5 rounded border border-[#1E3B68]">
              Description, Amount, Date (YYYY-MM-DD), Category (optional)
            </code>
          </div>

          {accounts && accounts.length > 0 && (
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Bank Account (optional)</Label>
              <Select value={bankAccountId} onValueChange={setBankAccountId}>
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue placeholder="Select bank account" />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  <SelectItem value="none">Unspecified account</SelectItem>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={String(acc.id)}>
                      {acc.bankName} · {acc.accountName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <VoiceTextarea
            placeholder={"GOOGLE *WORKSPACE, 60.00, 2026-12-03\nQUO PHONE, 29.00, 2026-12-08"}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={7}
            className="font-mono text-xs bg-[#000820] border-[#24436D] text-[#FAF2DE] placeholder:text-[#5B7497]"
          />

          <label className="flex items-center gap-2 text-xs text-[#D6E0EE] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoReconcile}
              onChange={(e) => setAutoReconcile(e.target.checked)}
              className="rounded border-[#C9A457] accent-[#D4B062]"
            />
            <span>Run vendor-alias reconciliation and price-increase detection after import</span>
          </label>
        </div>
        <DialogFooter className="border-t border-[#1E3A63] pt-3">
          <button type="button" onClick={onClose} className={NAVY_BTN}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={!raw.trim() || importTx.isPending}
            className={BRASS_BTN}
          >
            <Upload className="h-4 w-4" />
            {importTx.isPending ? "Importing…" : "Import Transactions"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Recurring Bills Tab ──────────────────────────────────────────────────────
export function BillsTab({ onAdd }: { onAdd: () => void }) {
  const { data: bills, isLoading } = trpc.billGuardian.listBills.useQuery();
  const invalidateAll = useInvalidateAllBillGuardian();
  const [editBill, setEditBill] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const deleteBill = trpc.billGuardian.deleteBill.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Recurring bill removed");
    },
    onError: (e) => toast.error(e.message),
  });

  const updateStatus = trpc.billGuardian.updateBill.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Bill status updated");
    },
    onError: (e) => toast.error(e.message),
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    (bills || []).forEach((b) => {
      if (b.category) set.add(b.category);
    });
    return Array.from(set);
  }, [bills]);

  const filteredBills = useMemo(() => {
    return (bills || []).filter((b) => {
      if (categoryFilter !== "all" && b.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (b.vendorName || "").toLowerCase().includes(q) ||
          (b.category || "").toLowerCase().includes(q) ||
          (b.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bills, categoryFilter, searchQuery]);

  if (isLoading) {
    return <div className={cn(NAVY_SURFACE, "p-10 text-center text-[#A9BED8]")}>Loading recurring bills…</div>;
  }

  return (
    <div className="space-y-4">
      <div className={cn(NAVY_SURFACE, "p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3")}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-[#8AAEDB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recurring bills…"
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#000820] border border-[#24436D] text-xs text-[#FAF2DE] placeholder:text-[#6680A3] focus:outline-none focus:border-[#D4B062]"
            />
          </div>
          {categories.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer",
                  categoryFilter === "all"
                    ? "bg-[#122B47] text-[#FFE394] border-[#C9A457]"
                    : "bg-[#040D1E] text-[#A9BED8] border-[#1E3554] hover:text-white"
                )}
              >
                All ({bills?.length || 0})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer",
                    categoryFilter === cat
                      ? "bg-[#122B47] text-[#FFE394] border-[#C9A457]"
                      : "bg-[#040D1E] text-[#A9BED8] border-[#1E3554] hover:text-white"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" onClick={onAdd} className={BRASS_BTN}>
          <Plus className="h-4 w-4" />
          <span>Add Recurring Bill</span>
        </button>
      </div>

      {!filteredBills.length ? (
        <div className={cn(NAVY_SURFACE, "p-12 text-center")}>
          <CreditCard className="h-8 w-8 text-[#E5C16C] mx-auto mb-3" />
          <p className="text-lg font-bold text-[#FAF2DE]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
            No Recurring Bills Found
          </p>
          <p className="text-xs text-[#B6C8DF] mt-1 mb-4">
            Add your recurring monthly expenses so Bill Guardian can track clearance and price increases.
          </p>
          <button type="button" onClick={onAdd} className={BRASS_BTN}>
            <Plus className="h-4 w-4" />
            <span>Add Recurring Bill</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredBills.map((bill) => {
            let aliasText = "";
            if (bill.vendorAliases) {
              try {
                aliasText = JSON.parse(bill.vendorAliases).join(", ");
              } catch {
                aliasText = String(bill.vendorAliases);
              }
            }
            return (
              <div
                key={bill.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#0B1E38]/95 border border-[#24436D] hover:border-[#C9A457]/60 px-4 py-3 border-l-4 transition-all",
                  priorityColor[(bill.priority as BillPriority) || "medium"]
                )}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[15px] text-[#FAF2DE]">{bill.vendorName}</span>
                    {bill.autopay && (
                      <span className="text-[11px] font-semibold bg-[#122B47] text-[#93C5FD] border border-[#3B6DA6] px-2 py-0.5 rounded-full">
                        Autopay
                      </span>
                    )}
                    <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-[#000820] border border-[#24436D] text-[#B6C8DF]">
                      {bill.frequency}
                    </span>
                  </div>
                  <p className="text-xs text-[#A9BED8] mt-1">
                    {bill.category} · Due day <strong className="text-[#FFE394]">{bill.dueDay}</strong> of each month
                  </p>
                  {aliasText && (
                    <p className="text-[11px] text-[#8AAEDB] mt-0.5 font-mono">
                      Aliases: {aliasText}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <span
                    className="text-lg font-bold text-[#FFE394]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    ${Number(bill.expectedAmount).toFixed(2)}
                  </span>

                  <Select
                    value={(bill.paymentStatus as PaymentStatus) || "unpaid"}
                    onValueChange={(v) =>
                      updateStatus.mutate({ id: bill.id, paymentStatus: v as PaymentStatus })
                    }
                  >
                    <SelectTrigger className="h-8 w-[124px] text-xs bg-[#000820] border-[#24436D] text-[#FAF2DE]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                      <SelectItem value="unpaid">Unpaid</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="autopay_on">Autopay On</SelectItem>
                      <SelectItem value="disputed">Disputed</SelectItem>
                      <SelectItem value="skipped">Skipped</SelectItem>
                    </SelectContent>
                  </Select>

                  {bill.paymentLink && (
                    <button
                      type="button"
                      onClick={() => window.open(bill.paymentLink!, "_blank")}
                      title="Open vendor portal"
                      className="h-8 w-8 rounded-lg bg-[#000820] border border-[#24436D] hover:border-[#E5C16C] text-[#93C5FD] flex items-center justify-center cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditBill(bill)}
                    title="Edit bill"
                    className="h-8 w-8 rounded-lg bg-[#000820] border border-[#24436D] hover:border-[#E5C16C] text-[#D6E0EE] flex items-center justify-center cursor-pointer"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBill.mutate({ id: bill.id })}
                    title="Delete bill"
                    className="h-8 w-8 rounded-lg bg-[#000820] border border-rose-500/40 hover:bg-rose-950 text-rose-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editBill && (
        <AddBillDialog open={!!editBill} onClose={() => setEditBill(null)} editBill={editBill} />
      )}
    </div>
  );
}

// ─── Transactions Tab ─────────────────────────────────────────────────────────
export function TransactionsTab({ onImport }: { onImport: () => void }) {
  const { data: transactions, isLoading } = trpc.billGuardian.listTransactions.useQuery();
  const { data: bills } = trpc.billGuardian.listBills.useQuery();
  const invalidateAll = useInvalidateAllBillGuardian();
  const [overrideId, setOverrideId] = useState<number | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<MatchStatus>("matched");
  const [overrideBillId, setOverrideBillId] = useState<string>("");
  const [overrideNotes, setOverrideNotes] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const runMatching = trpc.billGuardian.runMatching.useMutation({
    onSuccess: (r) => {
      invalidateAll();
      toast.success(`Reconciliation complete — ${r.matched} matched across ${r.total} transactions`);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteTx = trpc.billGuardian.deleteTransaction.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Transaction removed");
    },
  });

  const overrideMatch = trpc.billGuardian.overrideMatch.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Transaction match updated");
      setOverrideId(null);
    },
  });

  const filteredTx = useMemo(() => {
    return (transactions || []).filter((tx) => {
      if (statusFilter !== "all" && tx.matchStatus !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (tx.description || "").toLowerCase().includes(q) ||
          (tx.matchNotes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, statusFilter, searchQuery]);

  if (isLoading) {
    return <div className={cn(NAVY_SURFACE, "p-10 text-center text-[#A9BED8]")}>Loading bank transactions…</div>;
  }

  return (
    <div className="space-y-4">
      <div className={cn(NAVY_SURFACE, "p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3")}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-[#8AAEDB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bank transactions…"
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#000820] border border-[#24436D] text-xs text-[#FAF2DE] placeholder:text-[#6680A3] focus:outline-none focus:border-[#D4B062]"
            />
          </div>
          {(["all", "matched", "increased", "duplicate", "needs_review", "unmatched"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold capitalize border cursor-pointer",
                  statusFilter === st
                    ? "bg-[#122B47] text-[#FFE394] border-[#C9A457]"
                    : "bg-[#040D1E] text-[#A9BED8] border-[#1E3554] hover:text-white"
                )}
              >
                {st.replace("_", " ")}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            disabled={runMatching.isPending}
            onClick={() => runMatching.mutate()}
            className={NAVY_BTN}
          >
            {runMatching.isPending ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#E5C16C]" />
            )}
            <span>{runMatching.isPending ? "Reconciling…" : "Run Reconciliation"}</span>
          </button>
          <button type="button" onClick={onImport} className={BRASS_BTN}>
            <Upload className="h-4 w-4" />
            <span>Import CSV</span>
          </button>
        </div>
      </div>

      {!filteredTx.length ? (
        <div className={cn(NAVY_SURFACE, "p-12 text-center")}>
          <Building2 className="h-8 w-8 text-[#8AAEDB] mx-auto mb-3" />
          <p className="text-lg font-bold text-[#FAF2DE]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
            No Bank Transactions Imported
          </p>
          <p className="text-xs text-[#B6C8DF] mt-1 mb-4">
            Import CSV statements to verify cleared payments and surface price increases or duplicates.
          </p>
          <button type="button" onClick={onImport} className={BRASS_BTN}>
            <Upload className="h-4 w-4" />
            <span>Import Transactions</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTx.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#0B1E38]/95 border border-[#24436D] hover:border-[#C9A457]/55 px-4 py-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-[#FAF2DE] truncate">{tx.description}</span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize",
                      statusBadgeStyles[tx.matchStatus] || statusBadgeStyles.unmatched
                    )}
                  >
                    {tx.matchStatus === "matched" && <CheckCircle2 className="w-3 h-3" />}
                    {(tx.matchStatus === "increased" || tx.matchStatus === "duplicate") && (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {tx.matchStatus === "unmatched" && <Eye className="w-3 h-3" />}
                    {tx.matchStatus.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-[#A9BED8] mt-1">
                  {new Date(tx.transactionDate).toISOString().slice(0, 10)} ·{" "}
                  <strong className="text-[#FFE394]">${Number(tx.amount).toFixed(2)}</strong>
                  {tx.matchNotes && <span className="ml-2 text-[#D6E0EE] italic">{tx.matchNotes}</span>}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className={cn(NAVY_BTN, "h-8 px-3 text-xs")}
                  onClick={() => {
                    setOverrideId(tx.id);
                    setOverrideStatus(tx.matchStatus as MatchStatus);
                    setOverrideBillId(tx.matchedBillId?.toString() || "none");
                    setOverrideNotes(tx.matchNotes || "");
                  }}
                >
                  Override
                </button>
                <button
                  type="button"
                  onClick={() => deleteTx.mutate({ id: tx.id })}
                  title="Remove transaction"
                  className="h-8 w-8 rounded-lg bg-[#000820] border border-rose-500/40 hover:bg-rose-950 text-rose-400 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={overrideId !== null} onOpenChange={() => setOverrideId(null)}>
        <DialogContent className="max-w-sm bg-[#07162B] border border-[#C9A457]/60 text-[#FAF2DE]">
          <DialogHeader>
            <DialogTitle
              className="text-lg font-bold text-[#FAF2DE]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Override Transaction Match
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Match Status</Label>
              <Select value={overrideStatus} onValueChange={(v) => setOverrideStatus(v as MatchStatus)}>
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  <SelectItem value="matched">Matched</SelectItem>
                  <SelectItem value="increased">Price Increased</SelectItem>
                  <SelectItem value="duplicate">Duplicate</SelectItem>
                  <SelectItem value="needs_review">Needs Review</SelectItem>
                  <SelectItem value="ignored">Ignored</SelectItem>
                  <SelectItem value="unmatched">Unmatched</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Linked Recurring Bill</Label>
              <Select value={overrideBillId} onValueChange={setOverrideBillId}>
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue placeholder="Select bill…" />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  <SelectItem value="none">None</SelectItem>
                  {bills?.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.vendorName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Notes</Label>
              <VoiceInput
                className={INPUT_CLS}
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                placeholder="Optional reconciliation note…"
              />
            </div>
          </div>
          <DialogFooter className="border-t border-[#1E3A63] pt-3">
            <button type="button" onClick={() => setOverrideId(null)} className={NAVY_BTN}>
              Cancel
            </button>
            <button
              type="button"
              className={BRASS_BTN}
              onClick={() =>
                overrideMatch.mutate({
                  transactionId: overrideId!,
                  matchStatus: overrideStatus,
                  billId: overrideBillId && overrideBillId !== "none" ? Number(overrideBillId) : undefined,
                  matchNotes: overrideNotes,
                  isManuallyVerified: true,
                })
              }
            >
              Save Override
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Bank Accounts Tab ────────────────────────────────────────────────────────
export function AccountsTab() {
  const { data: accounts, isLoading } = trpc.billGuardian.listAccounts.useQuery();
  const invalidateAll = useInvalidateAllBillGuardian();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ bankName: "", accountName: "", accountType: "checking" });

  const addAccount = trpc.billGuardian.addAccount.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Bank account added");
      setShowAdd(false);
      setForm({ bankName: "", accountName: "", accountType: "checking" });
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteAccount = trpc.billGuardian.deleteAccount.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Account removed");
    },
  });

  if (isLoading) {
    return <div className={cn(NAVY_SURFACE, "p-10 text-center text-[#A9BED8]")}>Loading bank accounts…</div>;
  }

  return (
    <div className="space-y-4">
      <div className={cn(NAVY_SURFACE, "p-4 flex items-center justify-between gap-3")}>
        <div className="flex items-center gap-2.5">
          <Landmark className="h-5 w-5 text-[#E5C16C]" />
          <p className="text-sm font-semibold text-[#FAF2DE]">
            {accounts?.length || 0} Tracked Bank &amp; Card Accounts
          </p>
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className={BRASS_BTN}>
          <Plus className="h-4 w-4" />
          <span>Add Account</span>
        </button>
      </div>

      <div className="rounded-xl bg-[#07162B] border border-[#C9A457]/40 p-4 text-xs text-[#D6E0EE]">
        <p className="font-bold text-[#FFE394] mb-1 flex items-center gap-1.5">
          <Info className="h-4 w-4 text-[#E5C16C]" />
          CSV Statement Reconciliation
        </p>
        <p className="leading-relaxed">
          Register your operating bank accounts and corporate cards below, then import monthly CSV statements from{" "}
          <strong>Import Transactions</strong> to reconcile cleared payments and detect fee increases or duplicates.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {accounts?.map((acc) => (
          <div
            key={acc.id}
            className="flex items-center gap-3.5 rounded-xl bg-[#0B1E38]/95 border border-[#24436D] hover:border-[#C9A457]/55 px-4 py-3.5"
          >
            <div className="w-10 h-10 rounded-lg bg-[#000820] border border-[#2A4A77] flex items-center justify-center text-[#E5C16C] shrink-0">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm text-[#FAF2DE] truncate">{acc.bankName}</p>
              <p className="text-xs text-[#A9BED8] capitalize">
                {acc.accountName} · <span className="text-[#FFE394]">{acc.accountType}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => deleteAccount.mutate({ id: acc.id })}
              title="Remove account"
              className="h-8 w-8 rounded-lg bg-[#000820] border border-rose-500/40 hover:bg-rose-950 text-rose-400 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-sm bg-[#07162B] border border-[#C9A457]/60 text-[#FAF2DE]">
          <DialogHeader>
            <DialogTitle
              className="text-lg font-bold text-[#FAF2DE]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Add Bank or Card Account
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Bank / Institution Name</Label>
              <VoiceInput
                className={INPUT_CLS}
                placeholder="e.g. Chase Business"
                value={form.bankName}
                onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Account Name</Label>
              <VoiceInput
                className={INPUT_CLS}
                placeholder="e.g. Operating Checking ****4421"
                value={form.accountName}
                onChange={(e) => setForm((f) => ({ ...f, accountName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#D6E0EE]">Account Type</Label>
              <Select
                value={form.accountType}
                onValueChange={(v) => setForm((f) => ({ ...f, accountType: v }))}
              >
                <SelectTrigger className={INPUT_CLS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#07162B] border-[#24436D] text-[#FAF2DE]">
                  <SelectItem value="checking">Checking</SelectItem>
                  <SelectItem value="savings">Savings</SelectItem>
                  <SelectItem value="credit_card">Credit Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="border-t border-[#1E3A63] pt-3">
            <button type="button" onClick={() => setShowAdd(false)} className={NAVY_BTN}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!form.bankName || !form.accountName || addAccount.isPending}
              onClick={() => addAccount.mutate(form)}
              className={BRASS_BTN}
            >
              Add Account
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
