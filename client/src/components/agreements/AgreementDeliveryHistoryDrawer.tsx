import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Ban,
  Bell,
  CheckCircle2,
  Clock,
  Eye,
  ExternalLink,
  FileCheck2,
  FileText,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";

export interface DeliveryHistoryEvent {
  id: number;
  eventType: string;
  recipientEmail: string | null;
  summary: string;
  actorName: string | null;
  createdAt: string;
}

interface AgreementDeliveryHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  agreementTitle: string;
  familyLabel: string;
  templateVersion: number;
  displayStatus: string;
  events: DeliveryHistoryEvent[];
  vaultFiled: boolean;
  vaultFileUrl: string | null;
  documentHash?: string | null;
  canVoid: boolean;
  onVoid?: (reason: string) => Promise<void>;
  isVoiding?: boolean;
}

function getEventIcon(eventType: string) {
  switch (eventType) {
    case "sent":
      return <Send className="w-3.5 h-3.5 text-[#E5C16C]" />;
    case "reminder_sent":
      return <Bell className="w-3.5 h-3.5 text-[#F6D37B]" />;
    case "viewed":
      return <Eye className="w-3.5 h-3.5 text-[#7FB3F5]" />;
    case "signed":
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" />;
    case "filed_in_vault":
      return <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />;
    case "voided":
      return <Ban className="w-3.5 h-3.5 text-[#F87171]" />;
    default:
      return <FileText className="w-3.5 h-3.5 text-[#B8CBE0]" />;
  }
}

export function AgreementDeliveryHistoryDrawer({
  open,
  onClose,
  agreementTitle,
  familyLabel,
  templateVersion,
  displayStatus,
  events,
  vaultFiled,
  vaultFileUrl,
  documentHash,
  canVoid,
  onVoid,
  isVoiding = false,
}: AgreementDeliveryHistoryDrawerProps) {
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        data-testid="agreements-delivery-history-modal"
        className="max-w-lg bg-[#061326] border border-[#C9A457]/60 text-[#FAF2DE] shadow-[0_24px_64px_rgba(0,0,0,0.92)] p-0 overflow-hidden"
      >
        <DialogHeader
          className="px-5 pt-4 pb-3.5 border-b border-[#223F66]"
          style={{
            background: "linear-gradient(180deg, #122B47 0%, #091A31 100%)",
          }}
        >
          <div className="text-[11px] uppercase tracking-[0.14em] text-[#D4B062] font-semibold">
            Delivery &amp; Signature History
          </div>
          <DialogTitle
            className="text-[19px] font-bold text-[#FAF2DE] mt-0.5"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {agreementTitle} — {familyLabel}
          </DialogTitle>
          <div className="text-[12px] text-[#C8D6E8] flex items-center gap-2 flex-wrap pt-0.5">
            <span>Version {templateVersion}</span>
            <span>·</span>
            <span>Status: {displayStatus}</span>
          </div>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {events.length === 0 ? (
            <div className="rounded-lg bg-[#0B1E38] border border-[#24436D] p-5 text-center text-[13px] text-[#B8CBE0]">
              No delivery events recorded yet.
            </div>
          ) : (
            <ol className="space-y-2.5">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  data-testid={`delivery-event-${ev.eventType}`}
                  className="flex items-start gap-3 rounded-lg bg-[#0B1E38]/90 border border-[#24436D] px-3.5 py-2.5"
                >
                  <div className="mt-0.5 w-7 h-7 rounded-full bg-[#000820] border border-[#325482] flex items-center justify-center shrink-0">
                    {getEventIcon(ev.eventType)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold text-[#FAF2DE] leading-snug">
                      {ev.summary}
                    </div>
                    <div className="mt-1 flex items-center gap-2 flex-wrap text-[11.5px] text-[#9EB4CF]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                      {ev.recipientEmail && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {ev.recipientEmail}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {vaultFiled && vaultFileUrl && (
            <div className="rounded-lg bg-[#0C2B22] border border-[#2E7D5B] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileCheck2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#ECFDF5]">
                    Signed copy filed in Document Vault
                  </div>
                  {documentHash && (
                    <div className="text-[10.5px] font-mono text-[#A7F3D0]/80 truncate">
                      SHA-256: {documentHash.slice(0, 24)}…
                    </div>
                  )}
                </div>
              </div>
              <a
                href={vaultFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold bg-[#124534] border border-[#3E9E75] text-[#ECFDF5] hover:brightness-110 shrink-0"
              >
                <span>Open PDF</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {canVoid && onVoid && (
            <div className="pt-2 border-t border-[#1E3B63]">
              {!confirmVoid ? (
                <button
                  type="button"
                  onClick={() => setConfirmVoid(true)}
                  className="text-[12px] text-rose-300/80 hover:text-rose-200 underline underline-offset-2 cursor-pointer"
                >
                  Void this agreement
                </button>
              ) : (
                <div className="rounded-lg bg-[#2A1118] border border-rose-500/45 p-3 space-y-2">
                  <div className="text-[12px] font-semibold text-rose-200">
                    Void agreement? This cancels signature collection for this copy.
                  </div>
                  <input
                    type="text"
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="Reason (optional)…"
                    className="w-full rounded bg-[#000820] border border-rose-500/40 px-2.5 py-1.5 text-[12px] text-[#FAF2DE]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isVoiding}
                      onClick={async () => {
                        await onVoid(voidReason);
                        setConfirmVoid(false);
                        setVoidReason("");
                      }}
                      className="px-3 py-1 rounded text-[12px] font-bold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                    >
                      {isVoiding ? "Voiding…" : "Confirm void"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmVoid(false)}
                      className="px-3 py-1 text-[12px] text-[#CBD8EA] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
