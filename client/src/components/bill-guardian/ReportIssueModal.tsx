import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertTriangle } from "lucide-react";

interface ReportIssueModalProps {
  open: boolean;
  monthKey: string;
  monthLabel: string;
  bills: Array<{ id: number; vendorName: string; expectedAmount: string }>;
  onClose: () => void;
  onSubmit: (payload: {
    monthKey: string;
    title: string;
    description?: string;
    billId?: number | null;
    expectedAmount?: string | null;
    chargedAmount?: string | null;
  }) => Promise<void>;
  isPending?: boolean;
}

export function ReportIssueModal({
  open,
  monthKey,
  monthLabel,
  bills,
  onClose,
  onSubmit,
  isPending = false,
}: ReportIssueModalProps) {
  const [title, setTitle] = useState("");
  const [billId, setBillId] = useState<string>("");
  const [expectedAmount, setExpectedAmount] = useState("");
  const [chargedAmount, setChargedAmount] = useState("");
  const [description, setDescription] = useState("");

  const handleBillSelect = (val: string) => {
    setBillId(val);
    const chosen = bills.find((b) => String(b.id) === val);
    if (chosen && !expectedAmount) {
      setExpectedAmount(String(chosen.expectedAmount));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isPending) return;
    await onSubmit({
      monthKey,
      title: title.trim(),
      description: description.trim() || undefined,
      billId: billId ? Number(billId) : null,
      expectedAmount: expectedAmount.trim() || null,
      chargedAmount: chargedAmount.trim() || null,
    });
    setTitle("");
    setBillId("");
    setExpectedAmount("");
    setChargedAmount("");
    setDescription("");
    onClose();
  };

  const inputCls =
    "w-full rounded-lg bg-[#000820] border border-[#24436D] px-3 py-2 text-[13px] text-[#FAF2DE] placeholder:text-[#6680A3] focus:outline-none focus:border-[#D4B062]";

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        data-testid="bg-report-issue-modal"
        className="max-w-lg bg-[#07162B] border border-[#C9A457]/65 text-[#FAF2DE] shadow-[0_24px_64px_rgba(0,0,0,0.92)]"
      >
        <DialogHeader>
          <DialogTitle
            className="text-xl font-bold text-[#FAF2DE] flex items-center gap-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <AlertTriangle className="w-5 h-5 text-[#E5C16C]" />
            <span>Report a Billing Issue · {monthLabel}</span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-3.5 pt-1">
          <div className="space-y-1">
            <label htmlFor="bg-issue-title" className="text-[12px] font-semibold text-[#D6E0EE]">
              What looks wrong? *
            </label>
            <input
              id="bg-issue-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Unexpected late fee on Internet bill"
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="bg-issue-bill" className="text-[12px] font-semibold text-[#D6E0EE]">
              Related recurring bill (optional)
            </label>
            <select
              id="bg-issue-bill"
              value={billId}
              onChange={(e) => handleBillSelect(e.target.value)}
              className={inputCls}
            >
              <option value="">None / General billing issue</option>
              {bills.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.vendorName} (${Number(b.expectedAmount).toFixed(2)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="bg-issue-expected" className="text-[12px] font-semibold text-[#D6E0EE]">
                Expected ($)
              </label>
              <input
                id="bg-issue-expected"
                type="number"
                step="0.01"
                value={expectedAmount}
                onChange={(e) => setExpectedAmount(e.target.value)}
                placeholder="25.00"
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="bg-issue-charged" className="text-[12px] font-semibold text-[#D6E0EE]">
                Charged ($)
              </label>
              <input
                id="bg-issue-charged"
                type="number"
                step="0.01"
                value={chargedAmount}
                onChange={(e) => setChargedAmount(e.target.value)}
                placeholder="29.00"
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="bg-issue-desc" className="text-[12px] font-semibold text-[#D6E0EE]">
              Details (optional)
            </label>
            <textarea
              id="bg-issue-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Note dates, invoice numbers, or what needs investigation…"
              className={inputCls}
            />
          </div>

          <DialogFooter className="border-t border-[#1E3B63] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-[13px] font-semibold bg-[#0B1E38] border border-[#2C4B74] text-[#D6E0EE] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || isPending}
              className="px-5 py-2 rounded-lg text-[13px] font-bold text-[#081529] border border-[#F8E0A1] cursor-pointer disabled:opacity-50"
              style={{
                background:
                  "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
              }}
            >
              {isPending ? "Recording…" : "Add to Billing Review"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
