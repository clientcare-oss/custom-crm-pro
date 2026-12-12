import React, { useId, useState } from "react";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";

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
  const formId = useId();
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

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && onClose()}
      title={`Report a Billing Issue · ${monthLabel}`}
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={isPending}
      data-testid="bg-report-issue-modal"
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose} disabled={isPending}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            disabled={!title.trim()}
            isPending={isPending}
            pendingLabel="Recording..."
          >
            Add to billing review
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSave} className="space-y-6">
        <WaypointFormSection sectionId="issue-summary" heading="Issue summary" showExtendingRule>
          <div data-waypoint-row="issue-title">
            <WaypointField label="What looks wrong?" htmlFor="bg-issue-title" required>
              <input
                id="bg-issue-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Unexpected late fee on Internet bill"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="issue-bill">
            <WaypointField label="Related recurring bill (optional)" htmlFor="bg-issue-bill">
              <select
                id="bg-issue-bill"
                value={billId}
                onChange={(e) => handleBillSelect(e.target.value)}
                className="wp-select"
              >
                <option value="">None / General billing issue</option>
                {bills.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.vendorName} (${Number(b.expectedAmount).toFixed(2)})
                  </option>
                ))}
              </select>
            </WaypointField>
          </div>

          <div data-waypoint-row="issue-amounts" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <WaypointField label="Expected ($)" htmlFor="bg-issue-expected">
              <input
                id="bg-issue-expected"
                type="number"
                step="0.01"
                value={expectedAmount}
                onChange={(e) => setExpectedAmount(e.target.value)}
                placeholder="25.00"
                className="wp-input"
              />
            </WaypointField>
            <WaypointField label="Charged ($)" htmlFor="bg-issue-charged">
              <input
                id="bg-issue-charged"
                type="number"
                step="0.01"
                value={chargedAmount}
                onChange={(e) => setChargedAmount(e.target.value)}
                placeholder="29.00"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="issue-notes">
            <WaypointField label="Details (optional)" htmlFor="bg-issue-desc">
              <textarea
                id="bg-issue-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Note dates, invoice numbers, or what needs investigation…"
                className="wp-textarea resize-y"
              />
            </WaypointField>
          </div>
        </WaypointFormSection>
      </form>
    </WaypointWindow>
  );
}
