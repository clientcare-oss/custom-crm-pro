import React from "react";
import {
  CheckCircle2,
  History,
  Pencil,
  Lock,
  Unlock,
  AlertTriangle,
  Package,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import type { CatalogServiceItem, CatalogFolderItem } from "./serviceTypes";

interface ServiceDetailModalProps {
  open: boolean;
  onClose: () => void;
  service: CatalogServiceItem | null;
  folders: CatalogFolderItem[];
  onEdit: (service: CatalogServiceItem) => void;
}

export const ServiceDetailModal: React.FC<ServiceDetailModalProps> = ({
  open,
  onClose,
  service,
  folders,
  onEdit,
}) => {
  if (!service) return null;

  const folder = folders.find((f) => f.id === service.folderId);
  const formattedPrice = (service.standardPrice / 100).toLocaleString("en-US", {
    style: "currency",
    currency: service.currency || "USD",
    maximumFractionDigits: 0,
  });

  const { data: auditEvents } = trpc.services.events.useQuery(
    { serviceId: service.id, limit: 10 },
    { enabled: open && !!service.id }
  );

  const { data: packageAllowancesData } = trpc.services.getPackageAllowances.useQuery(
    { planKey: service.serviceCode, planName: service.name },
    { enabled: open && !!service.isAdvocacyPackage }
  );

  let deliverables: any[] = [];
  try {
    if (Array.isArray(service.includedItems)) {
      deliverables = service.includedItems;
    } else if (typeof service.includedItems === "string") {
      deliverables = JSON.parse(service.includedItems);
    }
  } catch {
    deliverables = [];
  }

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={service.clientFacingTitle || service.name}
      description={`${service.serviceCode}${folder ? ` · ${folder.name}` : ""}`}
      variant="medium"
      surface="ivory"
      showClip
      data-testid="service-detail-window"
      footerLeft={<span>Service Catalog Record · {service.serviceCode}</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose}>Close</WaypointSecondaryButton>
          <WaypointPrimaryAction
            onClick={() => {
              onClose();
              onEdit(service);
            }}
          >
            <Pencil className="w-4 h-4" />
            <span>Edit service</span>
          </WaypointPrimaryAction>
        </>
      }
    >
      <div className="space-y-6">
        {/* Price & Turnaround Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 wp-repeatable-card">
          <div>
            <div className="text-xs font-semibold text-[#4B5870]">Standard Price</div>
            <div className="text-xl font-extrabold text-[#101A30] mt-0.5">{formattedPrice}</div>
            <div className="text-xs text-[#4B5870]">
              {service.billingType === "recurring"
                ? `per ${service.billingInterval || "mo"}`
                : "one-time"}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#4B5870]">Turnaround Time</div>
            <div className="text-sm font-bold text-[#101A30] mt-1">
              {service.deliveryTimeLabel || "Standard"}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#4B5870]">Status</div>
            <div className="mt-1">
              {service.isArchived ? (
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                  Archived
                </span>
              ) : service.isActive ? (
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                  Active
                </span>
              ) : (
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-slate-200 text-slate-800 border border-slate-300">
                  Inactive
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#4B5870]">Stripe Sync</div>
            <div className="text-xs font-bold text-[#101A30] mt-1 capitalize">
              {service.stripeSyncStatus.replace(/_/g, " ")}
            </div>
          </div>
        </div>

        {/* Advocacy Package Allowances Section */}
        {service.isAdvocacyPackage && (
          <WaypointFormSection
            sectionId="service-allowances"
            heading="Included services & allowances"
            headerRight={
              packageAllowancesData?.isLocked ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#122B47] text-[#F6DF9D] border border-[#C5A059]/60">
                  <Lock className="w-3 h-3" />
                  Locked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EFE6D6] text-[#101A30] border border-[#101A30]/20">
                  <Unlock className="w-3 h-3" />
                  Unlocked
                </span>
              )
            }
          >
            <div className="flex items-center gap-2 text-xs text-[#4B5870] -mt-2">
              <Package className="w-4 h-4 text-[#122B47] shrink-0" />
              <span>
                Standard client entitlements connected to Student → Details → Service Allowances &amp; Usage.
              </span>
            </div>

            {packageAllowancesData?.allowances && packageAllowancesData.allowances.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-[#101A30]/20 bg-[#FCFAF6]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#101A30]/15 bg-[#EFE6D6] text-[11px] uppercase font-bold text-[#101A30] tracking-wider">
                      <th className="py-2.5 px-3">Service</th>
                      <th className="py-2.5 px-2 text-center">Included</th>
                      <th className="py-2.5 px-2 text-center">Allowance</th>
                      <th className="py-2.5 px-2 text-center">Quantity</th>
                      <th className="py-2.5 px-3 text-right">Tracking</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#101A30]/10 font-medium text-[#101A30]">
                    {packageAllowancesData.allowances.map((item) => {
                      const isInc = item.allowanceType !== "not_included";
                      return (
                        <tr key={item.serviceKey} className="hover:bg-[#F5EDE0]/70 transition-colors">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-xs text-[#101A30]">{item.serviceName}</div>
                            <div className="text-[10px] font-mono text-[#4B5870]">{item.serviceKey}</div>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {isInc ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold">
                                ✓
                              </span>
                            ) : (
                              <span className="text-[#788292] text-xs">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {item.allowanceType === "unlimited" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#122B47] text-[#F6DF9D]">
                                Unlimited (∞)
                              </span>
                            ) : item.allowanceType === "limited" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#EFE6D6] text-[#101A30] border border-[#101A30]/20">
                                Limited
                              </span>
                            ) : (
                              <span className="text-[#4B5870] text-xs">Not Included</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-bold text-[#101A30]">
                            {item.allowanceType === "unlimited" ? (
                              <span className="text-sm">∞</span>
                            ) : item.allowanceType === "limited" ? (
                              <span className="text-emerald-800 text-xs">{item.baseAllowance}</span>
                            ) : (
                              <span className="text-[#788292] text-xs">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="text-xs text-[#4B5870] capitalize">
                              {item.trackingMethod || "Calendar"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-[#FDF7E8] border border-[#C5A059]/60 text-[#6E490A] text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#9A6B16] shrink-0" />
                <span>No service allowances configured yet for this package. Click &quot;Edit service&quot; to configure.</span>
              </div>
            )}
          </WaypointFormSection>
        )}

        {/* Descriptions */}
        <div className="space-y-4">
          {service.shortDescription && (
            <div>
              <div className="text-xs font-bold text-[#4B5870] uppercase tracking-wider mb-1">
                Short description
              </div>
              <p className="text-sm text-[#101A30] leading-relaxed">{service.shortDescription}</p>
            </div>
          )}

          {service.fullDescription && (
            <div>
              <div className="text-xs font-bold text-[#4B5870] uppercase tracking-wider mb-1">
                Scope of service
              </div>
              <p className="text-sm text-[#2A3750] leading-relaxed whitespace-pre-line">
                {service.fullDescription}
              </p>
            </div>
          )}

          {service.internalInstructions && (
            <div className="p-4 rounded-lg bg-[#FDF7E8] border border-[#C5A059]/60">
              <div className="text-xs font-bold text-[#6E490A] mb-1">
                Internal advocate instructions
              </div>
              <p className="text-xs sm:text-sm text-[#3C4A63] leading-relaxed">
                {service.internalInstructions}
              </p>
            </div>
          )}
        </div>

        {/* Included Deliverables */}
        {deliverables.length > 0 && (
          <div>
            <div className="text-xs font-bold text-[#4B5870] uppercase tracking-wider mb-2">
              Included deliverables ({deliverables.length})
            </div>
            <div className="space-y-2">
              {deliverables.map((item: any) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-[#FCFAF6] border border-[#101A30]/15 text-sm text-[#101A30]"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Audit Change History */}
        <div className="pt-2 border-t border-[#101A30]/15">
          <div className="text-xs font-bold text-[#4B5870] uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            <span>Change history</span>
          </div>
          {auditEvents && auditEvents.length > 0 ? (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {auditEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-[#FCFAF6] border border-[#101A30]/15 text-xs text-[#2A3750]"
                >
                  <span className="font-semibold text-[#101A30]">
                    {evt.eventType.replace(/_/g, " ")}
                  </span>
                  <span className="text-[#4B5870]">by {evt.actor}</span>
                  <span className="text-[#4B5870] font-mono text-[11px]">
                    {new Date(evt.timestamp).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#4B5870] italic p-3 bg-[#FCFAF6] rounded-lg border border-[#101A30]/10">
              No recent changes recorded.
            </div>
          )}
        </div>
      </div>
    </WaypointWindow>
  );
};
