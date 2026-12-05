import React from "react";
import { CheckCircle, CreditCard, Download, Lock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BillingInvoiceItem, RawDbInvoice, SavedCardDisplay } from "./billingHelpers";

interface UpdateCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardForm: {
    cardNumber: string;
    cardholder: string;
    exp: string;
    cvc: string;
    zipCode: string;
  };
  onChangeCardForm: (next: UpdateCardModalProps["cardForm"]) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSaving: boolean;
}

export function UpdateCardModal({
  open,
  onOpenChange,
  cardForm,
  onChangeCardForm,
  onSubmit,
  isSaving,
}: UpdateCardModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#081A33] border border-[#C5A059]/45 text-white max-w-md shadow-[0_24px_60px_rgba(0,2,12,0.92)] rounded-xl">
        <DialogHeader className="border-b border-white/10 pb-3">
          <DialogTitle className="flex items-center gap-2 text-base font-serif font-semibold text-[#FAF3E0]">
            <CreditCard className="h-5 w-5 text-[#DFBE77]" />
            Update Payment Method
          </DialogTitle>
          <DialogDescription className="text-xs text-[#B6CAE0]">
            Enter your credit or debit card for recurring monthly advocacy billing.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2 text-xs">
          <div className="space-y-1">
            <label className="text-[#DCE6F2] font-medium block">Cardholder Name</label>
            <input
              type="text"
              required
              value={cardForm.cardholder}
              onChange={(e) => onChangeCardForm({ ...cardForm, cardholder: e.target.value })}
              placeholder="Jenkins Family"
              className="w-full bg-[#041022] border border-white/15 focus:border-[#DFBE77] rounded-lg p-2.5 text-sm text-white outline-none transition-colors"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[#DCE6F2] font-medium block">Card Number</label>
            <input
              type="text"
              required
              value={cardForm.cardNumber}
              onChange={(e) => onChangeCardForm({ ...cardForm, cardNumber: e.target.value })}
              placeholder="4242 4242 4242 4242"
              className="w-full bg-[#041022] border border-white/15 focus:border-[#DFBE77] rounded-lg p-2.5 text-sm text-white font-mono outline-none transition-colors"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[#DCE6F2] font-medium block">Exp (MM/YY)</label>
              <input
                type="text"
                required
                value={cardForm.exp}
                onChange={(e) => onChangeCardForm({ ...cardForm, exp: e.target.value })}
                placeholder="08/28"
                className="w-full bg-[#041022] border border-white/15 focus:border-[#DFBE77] rounded-lg p-2.5 text-sm text-white font-mono outline-none text-center"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[#DCE6F2] font-medium block">CVC</label>
              <input
                type="text"
                required
                value={cardForm.cvc}
                onChange={(e) => onChangeCardForm({ ...cardForm, cvc: e.target.value })}
                placeholder="123"
                className="w-full bg-[#041022] border border-white/15 focus:border-[#DFBE77] rounded-lg p-2.5 text-sm text-white font-mono outline-none text-center"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[#DCE6F2] font-medium block">ZIP / Postal</label>
              <input
                type="text"
                required
                value={cardForm.zipCode}
                onChange={(e) => onChangeCardForm({ ...cardForm, zipCode: e.target.value })}
                placeholder="30303"
                className="w-full bg-[#041022] border border-white/15 focus:border-[#DFBE77] rounded-lg p-2.5 text-sm text-white font-mono outline-none text-center"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#9FB7D4] leading-relaxed flex items-center gap-1.5 pt-1">
            <Lock className="h-3.5 w-3.5 text-[#5CE082] shrink-0" />
            Your card details are encrypted and processed under PCI-DSS standards.
          </p>

          <DialogFooter className="border-t border-white/10 pt-3 gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="text-[#C2D4E8] hover:text-white text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] hover:brightness-110 text-[#07152B] font-bold text-xs rounded-lg shadow-md cursor-pointer"
            >
              {isSaving ? "Saving..." : "Save Payment Method"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface FastPaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeInvoice: RawDbInvoice | null;
  cardData: SavedCardDisplay;
  paymentSuccessData: { invoiceNumber?: string; amountPaid?: number | string } | null;
  useDifferentMethod: boolean;
  onToggleDifferentMethod: (useDiff: boolean) => void;
  newCardForm: {
    cardNumber: string;
    brand: string;
    last4: string;
    exp: string;
    cvc: string;
    zipCode: string;
  };
  onChangeNewCardForm: (next: FastPaymentModalProps["newCardForm"]) => void;
  saveForFuture: boolean;
  onToggleSaveForFuture: (save: boolean) => void;
  onExecuteSavedPayment: () => void;
  onExecuteNewPayment: (e: React.FormEvent) => void;
  onDownloadReceipt: (inv: BillingInvoiceItem) => void;
  isPayingSaved: boolean;
  isPayingNew: boolean;
}

export function FastPaymentModal({
  open,
  onOpenChange,
  activeInvoice,
  cardData,
  paymentSuccessData,
  useDifferentMethod,
  onToggleDifferentMethod,
  newCardForm,
  onChangeNewCardForm,
  saveForFuture,
  onToggleSaveForFuture,
  onExecuteSavedPayment,
  onExecuteNewPayment,
  onDownloadReceipt,
  isPayingSaved,
  isPayingNew,
}: FastPaymentModalProps) {
  const amountDue = Number(activeInvoice?.total || activeInvoice?.amount || 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[#081A33] border border-[#DFBE77]/45 text-white rounded-xl p-6 shadow-[0_24px_60px_rgba(0,2,12,0.92)]">
        {paymentSuccessData ? (
          <div className="text-center space-y-4 py-3">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mx-auto text-emerald-400 shadow-lg">
              <CheckCircle className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <DialogTitle className="text-2xl font-serif text-[#FFF4D4]">
                Payment Successful
              </DialogTitle>
              <DialogDescription className="text-xs text-[#C6B697]">
                Thank you! Your payment for Invoice #{activeInvoice?.invoiceNumber} has been confirmed.
              </DialogDescription>
            </div>

            <div className="p-4 rounded-lg bg-[#041022] border border-[#3A2C18] space-y-2 text-xs text-[#D8C7A5] font-mono">
              <div className="flex justify-between">
                <span>Amount Paid:</span>
                <span className="text-white font-bold text-sm">${amountDue.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Status:</span>
                <span className="text-emerald-400 font-bold">Paid in Full</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                onClick={() =>
                  onDownloadReceipt({
                    id: String(activeInvoice?.id || "paid"),
                    invoiceNumber: activeInvoice?.invoiceNumber || "INV-PAID",
                    date: "Today",
                    description: activeInvoice?.title || "Advocacy Services",
                    amount: amountDue,
                    status: "Paid",
                  })
                }
                variant="outline"
                className="border border-[#DFBE77]/40 text-[#DFBE77] hover:bg-[#FFE394]/10 bg-transparent text-xs h-9 px-4 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download Receipt
              </Button>
              <Button
                onClick={() => onOpenChange(false)}
                className="bg-[#142642] hover:bg-[#1a3258] text-[#FFF4D4] text-xs h-9 px-5 rounded-lg border border-[#DFBE77]/30 cursor-pointer"
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <DialogHeader>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#C8BDA5] tracking-wider block">
                    Waypoint Invoice #{activeInvoice?.invoiceNumber}
                  </span>
                  <DialogTitle className="text-xl font-serif text-[#FFF4D4]">
                    {activeInvoice?.title ||
                      activeInvoice?.notes ||
                      "Special Education Advocacy Services"}
                  </DialogTitle>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#C8BDA5] font-mono block">Amount Due</span>
                  <span className="text-xl font-mono font-bold text-[#FFE394]">
                    ${amountDue.toFixed(2)}
                  </span>
                </div>
              </div>
            </DialogHeader>

            {!useDifferentMethod ? (
              <div className="space-y-4 pt-1">
                <div className="p-4 rounded-lg bg-[#041022] border border-[#DFBE77]/35 space-y-2">
                  <span className="text-[10px] uppercase font-mono font-bold text-[#C8BDA5] block">
                    Pay With Saved Payment Method
                  </span>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#081A33] border border-[#3A2C18] flex items-center justify-center">
                        <CreditCard className="w-5 h-5 text-[#FAD77B]" />
                      </div>
                      <div>
                        <span className="text-sm font-bold text-white block uppercase">
                          {cardData.brand} •••• {cardData.last4}
                        </span>
                        <span className="text-[11px] text-[#A6B9D0]">
                          Exp {cardData.expMonth}/{cardData.expYear.slice(-2)} · Default Autopay Card
                        </span>
                      </div>
                    </div>
                    <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-mono">
                      Verified
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    onClick={onExecuteSavedPayment}
                    disabled={isPayingSaved}
                    className="w-full h-11 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] hover:brightness-110 text-[#07162B] font-extrabold text-sm rounded-lg shadow-lg border border-[#FFE394]/70 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Lock className="w-4 h-4 text-[#07162B]" />
                    <span>
                      {isPayingSaved ? "Processing Payment..." : `Pay $${amountDue.toFixed(2)} Now`}
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onToggleDifferentMethod(true)}
                    className="text-xs text-[#DFBE77] hover:text-[#FFE394] hover:bg-[#FFE394]/10 h-8 cursor-pointer"
                  >
                    Use a different card or payment method →
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={onExecuteNewPayment} className="space-y-4 pt-1">
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs text-[#DFBE77] font-semibold block">Card Number</label>
                    <Input
                      value={newCardForm.cardNumber}
                      onChange={(e) =>
                        onChangeNewCardForm({ ...newCardForm, cardNumber: e.target.value })
                      }
                      placeholder="4242 •••• •••• 4242"
                      className="bg-[#041022] border border-[#DFBE77]/40 text-white font-mono text-sm"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-[#DFBE77] font-semibold block">
                        Expiration (MM/YY)
                      </label>
                      <Input
                        value={newCardForm.exp}
                        onChange={(e) =>
                          onChangeNewCardForm({ ...newCardForm, exp: e.target.value })
                        }
                        placeholder="12/28"
                        className="bg-[#041022] border border-[#DFBE77]/40 text-white font-mono text-sm"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[#DFBE77] font-semibold block">
                        Security Code (CVC)
                      </label>
                      <Input
                        value={newCardForm.cvc}
                        onChange={(e) =>
                          onChangeNewCardForm({ ...newCardForm, cvc: e.target.value })
                        }
                        placeholder="123"
                        maxLength={4}
                        className="bg-[#041022] border border-[#DFBE77]/40 text-white font-mono text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="saveCardBox"
                      checked={saveForFuture}
                      onChange={(e) => onToggleSaveForFuture(e.target.checked)}
                      className="rounded border-[#DFBE77]/40 bg-[#041022] text-[#C5A059]"
                    />
                    <label htmlFor="saveCardBox" className="text-xs text-[#D8C7A5] cursor-pointer">
                      Save this card to my family account for future payments
                    </label>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    type="submit"
                    disabled={isPayingNew}
                    className="w-full h-11 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] hover:brightness-110 text-[#07162B] font-extrabold text-sm rounded-lg shadow-lg border border-[#FFE394]/70 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Lock className="w-4 h-4 text-[#07162B]" />
                    <span>
                      {isPayingNew
                        ? "Processing Payment..."
                        : `Authorize & Pay $${amountDue.toFixed(2)}`}
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onToggleDifferentMethod(false)}
                    className="text-xs text-slate-400 hover:text-white h-8 cursor-pointer"
                  >
                    ← Back to saved card
                  </Button>
                </div>
              </form>
            )}

            <p className="text-[10px] text-center text-[#9FB7D4] flex items-center justify-center gap-1.5 pt-2 border-t border-white/10">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Payments are securely encrypted with 256-bit bank-grade TLS.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
