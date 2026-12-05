import React from "react";
import { CheckCircle2, ChevronRight, Clock, CreditCard, Download } from "lucide-react";
import type { BillingInvoiceItem, RawDbInvoice } from "./billingHelpers";

interface BillingReceiptsDrawerProps {
  invoices: BillingInvoiceItem[];
  unpaidCount: number;
  isOpen: boolean;
  onToggleOpen: () => void;
  onPayInvoice: (raw: RawDbInvoice) => void;
  onDownloadReceipt: (inv: BillingInvoiceItem) => void;
}

/**
 * Photorealistic Square-Cornered Admiralty "Payment receipts" Drawer Bar (PG-023-MBR)
 * Features a 4K antique-brass half-moon cabinet cup pull centered flush on the bottom edge.
 * Clicking the drawer bar, "View receipts >", or the brass cup pull smoothly opens the
 * itemized payment receipts and invoices ledger right underneath.
 */
export function BillingReceiptsDrawer({
  invoices,
  unpaidCount,
  isOpen,
  onToggleOpen,
  onPayInvoice,
  onDownloadReceipt,
}: BillingReceiptsDrawerProps) {
  return (
    <section
      aria-label="Payment receipts"
      data-testid="billing-receipts-drawer"
      className="adm-billing-drawer-section"
    >
      {/* Square-Cornered Machined Navy Drawer Front + 4K Half-Moon Brass Cup Pull */}
      <button
        type="button"
        data-testid="billing-receipts-toggle"
        aria-expanded={isOpen}
        onClick={onToggleOpen}
        className={`adm-billing-drawer-bar ${isOpen ? "is-open" : ""}`}
      >
        <span className="adm-billing-drawer-title">Payment receipts</span>

        <span className="adm-billing-drawer-right">
          {unpaidCount > 0 && (
            <span className="adm-billing-due-pill">
              {unpaidCount} due
            </span>
          )}
          <span className="adm-billing-drawer-action">
            <span>{isOpen ? "Hide receipts" : "View receipts"}</span>
            <ChevronRight
              className={`w-4 h-4 transition-transform duration-200 ${
                isOpen ? "rotate-90" : ""
              }`}
              strokeWidth={1.75}
            />
          </span>
        </span>

        {/* 4K Antique-Brass Half-Moon Nautical Drawer Cup Pull mounted flush at bottom center */}
        <span aria-hidden="true" className="adm-billing-cup-pull">
          <img
            src="/assets/portal-billing/billing-brass-cup-pull.png?v=1"
            alt=""
            draggable={false}
          />
        </span>
      </button>

      {/* Expandable Itemized Receipts & Invoices Interior Well */}
      {isOpen && (
        <div
          data-testid="billing-receipts-panel"
          className="adm-billing-drawer-well animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[#9DB4CE] uppercase text-[10px] font-mono tracking-wider">
                  <th className="py-3 px-4 sm:px-5">Date</th>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 sm:px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3.5 px-4 sm:px-5 text-[#C8D8EA] whitespace-nowrap">
                      {inv.date}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-[#E5C57B] whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-4 text-[#F3F7FC] font-medium">
                      {inv.description}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#FAF3E0] whitespace-nowrap">
                      ${inv.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      {inv.status === "Paid" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-500/15 text-[#6CE28D] border border-emerald-500/30">
                          <CheckCircle2 className="h-3 w-3" />
                          Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/15 text-[#F4D182] border border-amber-400/35">
                          <Clock className="h-3 w-3" />
                          Due
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                      {inv.status !== "Paid" ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (inv.rawInvoice) {
                              onPayInvoice(inv.rawInvoice);
                            } else if (inv.stripePaymentUrl) {
                              window.open(inv.stripePaymentUrl, "_blank");
                            } else {
                              onPayInvoice({
                                id: inv.id,
                                invoiceNumber: inv.invoiceNumber,
                                title: inv.description,
                                total: inv.amount,
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold text-[11px] hover:brightness-110 transition-all cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>Pay Now</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onDownloadReceipt(inv)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11.5px] text-[#C8D9EC] hover:text-[#FFF4D4] hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5 text-[#DFBE77]" />
                          <span>Receipt</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
