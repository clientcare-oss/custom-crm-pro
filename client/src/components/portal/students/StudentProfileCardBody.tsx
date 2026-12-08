import React from "react";
import { AlertTriangle, Calendar, Mail } from "lucide-react";
import { StudentPolaroidPhoto } from "@/components/shared/StudentPolaroidPhoto";

export interface StudentProfileLedgerRow {
  label: string;
  value: string;
}

export interface StudentProfileAppointmentItem {
  id: string | number;
  title: string;
  date: string;
  time: string;
}

export interface StudentProfileCardBodyProps {
  studentId?: number;
  studentFirstName?: string;
  studentFullName: string;
  planLine: string;
  ledgerRows: StudentProfileLedgerRow[];
  paymentDeclined: boolean;
  appointments: StudentProfileAppointmentItem[];
  onMessageAdvocate: () => void;
  onUpdatePaymentMethod: () => void;
  onOpenScheduler?: () => void;
}

/**
 * Two-column matte slate-blue student profile card interior inside the connected
 * mechanical assembly. Preserves live student data bindings, family-level billing
 * & contact fields, raised warm champagne-gold serif typography, and existing actions.
 */
export function StudentProfileCardBody({
  studentId,
  studentFirstName,
  studentFullName,
  planLine,
  ledgerRows,
  paymentDeclined,
  appointments,
  onMessageAdvocate,
  onUpdatePaymentMethod,
  onOpenScheduler,
}: StudentProfileCardBodyProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-stretch">
      {/* LEFT COLUMN: Raised Champagne-Gold Student Profile + Brass-Clipped Polaroid + Clean 10-Row Ledger */}
      <div className="lg:col-span-6 flex flex-col justify-between min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="adm-mech-eyebrow">Student Profile</div>
            <h2 data-testid="dossier-student-name" className="adm-mech-student-name">
              {studentFullName}
            </h2>
            <p className="adm-mech-plan-line">{planLine}</p>
            <div className="adm-mech-status-row">
              <span aria-hidden="true" className="adm-mech-status-dot" />
              <span className="text-[#d2e2f2]">Case Connected</span>
              <span className="text-white/30">|</span>
              <span className="text-[#e2c68c] font-medium">Active</span>
            </div>
          </div>

          <StudentPolaroidPhoto
            studentId={studentId}
            studentFirstName={studentFirstName}
            studentFullName={studentFullName}
            variant="portal"
          />
        </div>

        <dl className="adm-mech-ledger">
          {ledgerRows.map((row) => (
            <div key={row.label} className="adm-mech-ledger-row">
              <dt className="adm-mech-ledger-label">{row.label}</dt>
              <dd className="adm-mech-ledger-value truncate" title={row.value}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* RIGHT COLUMN: Family Payment Notice, Satin Blue Message Advocate Bar, Appointments & Quote */}
      <div className="lg:col-span-6 flex flex-col justify-between gap-4 min-w-0">
        <div className="space-y-4">
          {paymentDeclined && (
            <button
              type="button"
              data-testid="dossier-payment-declined"
              onClick={onUpdatePaymentMethod}
              className="adm-mech-payment-row"
              title="Update your card on file"
            >
              <span className="adm-mech-payment-badge" aria-hidden="true">
                <AlertTriangle className="w-4 h-4 text-[#f0d088]" strokeWidth={2} />
              </span>
              <span className="min-w-0">
                <span className="block adm-mech-payment-title">PAYMENT DECLINED</span>
                <span className="block adm-mech-payment-copy">
                  Please update your card on file to keep coverage active.
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="dossier-message-advocate-btn"
            onClick={onMessageAdvocate}
            className="adm-mech-msg-btn"
          >
            <Mail className="w-[19px] h-[19px] text-[#e9d19a] shrink-0" strokeWidth={1.7} />
            <span>Message Advocate</span>
          </button>

          <div className="adm-mech-appts-panel">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold tracking-[0.09em] uppercase text-[#d2e0ee]">
                <Calendar className="w-3.5 h-3.5 text-[#e2c68c]" />
                <span>UPCOMING APPOINTMENTS</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider bg-[#1d395c] text-[#cbe0f6] border border-sky-300/25">
                {appointments.length} BOOKED
              </span>
            </div>

            <div className="my-3 space-y-2">
              {appointments.length > 0 ? (
                appointments.slice(0, 3).map((apt) => (
                  <div key={apt.id} className="adm-mech-appt-row">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span aria-hidden="true" className="adm-mech-appt-rivet" />
                      <span className="text-[14px] font-medium text-[#f2f6fb] truncate">
                        {apt.title}
                      </span>
                    </div>
                    <span className="text-[13.5px] text-[#e6cd96] font-serif shrink-0">
                      {apt.date} · {apt.time}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#b4c8dc]/80 py-3 text-center">
                  No upcoming appointments scheduled.
                </p>
              )}
            </div>

            <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={onOpenScheduler}
                className="font-medium text-[#e6cd96] hover:text-[#f8e4b6] cursor-pointer transition-colors"
              >
                {appointments.length > 0 ? "View / Manage Sessions" : "Book Session"}
              </button>
              <span className="text-[#c0d2e6] text-[12px]">Zoom / Phone Support</span>
            </div>
          </div>
        </div>

        <div className="pt-1 flex items-center gap-3">
          <span
            aria-hidden="true"
            className="w-[2px] h-5 rounded-full bg-gradient-to-b from-[#e8cf97] to-[#9b7a3d] shrink-0"
          />
          <p className="font-serif italic text-[#e4cd98] text-[15px] leading-snug">
            “Advocacy turns potential into possibility.”
          </p>
        </div>
      </div>
    </div>
  );
}

export default StudentProfileCardBody;
