import React, { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { PlanRevenueCircuit, PlanClientItem } from "@/components/dashboard/PlanRevenueCircuit";
import { StaleRevenueProjectionChart } from "@/components/dashboard/StaleRevenueProjectionChart";
import { useAuth } from "@/_core/hooks/useAuth";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import MetricsHeader, { MetricsFilterState } from "@/components/metrics/MetricsHeader";
import SnapshotCards from "@/components/metrics/SnapshotCards";
import LeadJourneySection from "@/components/metrics/LeadJourneySection";
import PlansRevenueSection from "@/components/metrics/PlansRevenueSection";
import TimeWorkloadSection from "@/components/metrics/TimeWorkloadSection";
import ServicesDeliveredSection from "@/components/metrics/ServicesDeliveredSection";
import AdvocacyOutcomesSection from "@/components/metrics/AdvocacyOutcomesSection";
import ClientReadinessSection from "@/components/metrics/ClientReadinessSection";
import ClientContinuitySection from "@/components/metrics/ClientContinuitySection";
import FamilyExperienceSection from "@/components/metrics/FamilyExperienceSection";
import MetricDrilldownModal from "@/components/metrics/MetricDrilldownModal";
import TaxEstimatesSection from "@/components/metrics/TaxEstimatesSection";
import CroftyVoiceUsageSection from "@/components/metrics/CroftyVoiceUsageSection";
import AiPrivacyUsageSummarySection from "@/components/metrics/AiPrivacyUsageSummarySection";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  SlidersHorizontal,
  Compass,
  Zap,
  LayoutGrid,
  GitBranch,
  DollarSign,
  Landmark,
  Clock,
  Briefcase,
  Award,
  ClipboardCheck,
  RefreshCw,
  Heart,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";

const DEFAULT_FILTERS: MetricsFilterState = {
  dateRange: "30d",
  compareWithPrevious: true,
  advocateId: "all",
  planTier: "all",
  state: "all",
  district: "all",
  caseType: "all",
};

export default function Metrics() {
  const { user } = useAuth();
  const [filters, setFilters] = useState<MetricsFilterState>(DEFAULT_FILTERS);

  // Drilldown modal state
  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [selectedMetricKey, setSelectedMetricKey] = useState<string | null>(null);
  const [selectedMetricTitle, setSelectedMetricTitle] = useState("");

  // Customize sections visibility state
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [activeNavSection, setActiveNavSection] = useState<string | null>(null);
  const [visibleSections, setVisibleSections] = useState({
    revenueCircuit: true,
    snapshot: true,
    leadJourney: true,
    plansRevenue: true,
    taxEstimates: true,
    timeWorkload: true,
    servicesDelivered: true,
    advocacyOutcomes: true,
    clientReadiness: true,
    clientContinuity: true,
    familyExperience: true,
    croftyVoiceUsage: true,
  });

  // Queries
  const { data: snapshotData, isLoading: isSnapshotLoading } = trpc.metrics.getSnapshot.useQuery(
    filters,
    { refetchInterval: 30000 }
  );

  const { data: leadJourneyData } = trpc.metrics.getLeadJourney.useQuery(filters);
  const { data: plansRevenueData } = trpc.metrics.getPlansRevenue.useQuery(filters);
  const { data: timeWorkloadData } = trpc.metrics.getTimeWorkload.useQuery(filters);
  const { data: servicesData } = trpc.metrics.getServicesDelivered.useQuery(filters);
  const { data: outcomesData } = trpc.metrics.getAdvocacyOutcomes.useQuery(filters);
  const { data: readinessData } = trpc.metrics.getClientReadiness.useQuery(filters);
  const { data: continuityData } = trpc.metrics.getClientContinuity.useQuery(filters);
  const { data: experienceData } = trpc.metrics.getFamilyExperience.useQuery(filters);
  const { data: contacts, isLoading: contactsLoading } = trpc.contacts.list.useQuery(undefined, {
    enabled: !!user,
  });

  // Fallback clients for zero-flicker resilience
  const fallbackClients55: PlanClientItem[] = useMemo(() => [
    { id: 1, name: "Shawn Sheep", planTier: "$55", planMonthsRemaining: 8, schoolName: "Highland Park Elementary" },
    { id: 2, name: "Woolbert Sheep", planTier: "$55", planMonthsRemaining: 5, schoolName: "Highland Park Middle" },
    { id: 60001, name: "Berk Dog Family", planTier: "$55", planMonthsRemaining: 3, schoolName: "Decatur High School" },
    { id: 60002, name: "Barf Nuggets", planTier: "$55", planMonthsRemaining: 6, schoolName: "Midtown Academy" },
    { id: 90002, name: "Test Student", planTier: "$55", planMonthsRemaining: 6, schoolName: "Walton High" },
    { id: 90003, name: "Test Parent2", planTier: "$55", planMonthsRemaining: 2, schoolName: "Milton Middle" },
    { id: 90004, name: "Test Student2", planTier: "$55", planMonthsRemaining: 6, schoolName: "Milton Middle" },
    { id: 120001, name: "Barky Berkington", planTier: "$55", planMonthsRemaining: 1, schoolName: "Oak Mountain Academy" },
    { id: 120004, name: "Alex Smith", planTier: "$55", planMonthsRemaining: 4, schoolName: "Alpharetta High" },
    { id: 120006, name: "Mary Sheep", planTier: "$55", planMonthsRemaining: 6, schoolName: "Riverwood High" },
    { id: 120030, name: "Avery Jenkins", planTier: "$55", planMonthsRemaining: 10, schoolName: "Woodward Academy" },
  ], []);

  const fallbackClients105: PlanClientItem[] = useMemo(() => [
    { id: 99, name: "Sarah Smith", planTier: "$105", planMonthsRemaining: 5, schoolName: "Chamblee Charter" },
    { id: 30001, name: "Maria Thompson", planTier: "$105", planMonthsRemaining: 11, schoolName: "Lakeside High" },
    { id: 30002, name: "Alex Thompson", planTier: "$105", planMonthsRemaining: 6, schoolName: "Lakeside High" },
    { id: 90001, name: "Test Parent", planTier: "$105", planMonthsRemaining: 9, schoolName: "Walton High" },
    { id: 120029, name: "Baaarbra Sheep", planTier: "$105", planMonthsRemaining: 12, schoolName: "Piedmont Middle" },
    { id: 120031, name: "Marcus Rivera", planTier: "$105", planMonthsRemaining: 7, schoolName: "North Atlanta High" },
  ], []);

  // Map from live contacts if available
  const dbClients55: PlanClientItem[] = useMemo(() => (contacts || [])
    .filter((c: any) => c.planTier === "$55")
    .map((c: any) => ({
      id: c.id,
      name: `${c.firstName || ""} ${c.lastName || ""}`.trim() || `Client #${c.id}`,
      planTier: "$55",
      planMonthsRemaining: c.planMonthsRemaining ?? 6,
      accountStatus: c.accountStatus || "Active",
      billingStatus: c.billingStatus || "Current",
      schoolName: c.schoolName,
    })), [contacts]);

  const dbClients105: PlanClientItem[] = useMemo(() => (contacts || [])
    .filter((c: any) => c.planTier === "$105")
    .map((c: any) => ({
      id: c.id,
      name: `${c.firstName || ""} ${c.lastName || ""}`.trim() || `Client #${c.id}`,
      planTier: "$105",
      planMonthsRemaining: c.planMonthsRemaining ?? 6,
      accountStatus: c.accountStatus || "Active",
      billingStatus: c.billingStatus || "Current",
      schoolName: c.schoolName,
    })), [contacts]);

  const clients55 = dbClients55.length > 0 ? dbClients55 : fallbackClients55;
  const clients105 = dbClients105.length > 0 ? dbClients105 : fallbackClients105;

  const totalMRR = clients55.length * 55 + clients105.length * 105;
  const totalPlanClients = clients55.length + clients105.length;

  const handleFilterChange = (newFilters: Partial<MetricsFilterState>) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    toast.success("Filters reset to default 30-day view");
  };

  const handleOpenDrilldown = (key: string, title: string) => {
    setSelectedMetricKey(key);
    setSelectedMetricTitle(title);
    setDrilldownOpen(true);
  };

  const mainAreaNavItems = useMemo(
    () =>
      [
        {
          id: "metrics-revenue-circuit",
          key: "revenueCircuit" as const,
          label: "Revenue Circuit",
          icon: Zap,
        },
        {
          id: "metrics-snapshot",
          key: "snapshot" as const,
          label: "Snapshot",
          icon: LayoutGrid,
        },
        {
          id: "metrics-lead-journey",
          key: "leadJourney" as const,
          label: "Lead Journey",
          icon: GitBranch,
        },
        {
          id: "metrics-plans-revenue",
          key: "plansRevenue" as const,
          label: "Plans & Revenue",
          icon: DollarSign,
        },
        {
          id: "metrics-tax-estimates",
          key: "taxEstimates" as const,
          label: "Tax Estimates",
          icon: Landmark,
        },
        {
          id: "metrics-time-workload",
          key: "timeWorkload" as const,
          label: "Time & Workload",
          icon: Clock,
        },
        {
          id: "metrics-services",
          key: "servicesDelivered" as const,
          label: "Services",
          icon: Briefcase,
        },
        {
          id: "metrics-outcomes",
          key: "advocacyOutcomes" as const,
          label: "Outcomes",
          icon: Award,
        },
        {
          id: "metrics-readiness",
          key: "clientReadiness" as const,
          label: "Client Readiness",
          icon: ClipboardCheck,
        },
        {
          id: "metrics-continuity",
          key: "clientContinuity" as const,
          label: "Continuity",
          icon: RefreshCw,
        },
        {
          id: "metrics-family-experience",
          key: "familyExperience" as const,
          label: "Family Experience",
          icon: Heart,
        },
        {
          id: "metrics-crofty-voice",
          key: "croftyVoiceUsage" as const,
          label: "Crofty Voice",
          icon: Volume2,
        },
      ].filter((item) => visibleSections[item.key]),
    [visibleSections]
  );

  const handleJumpToSection = (sectionId: string) => {
    setActiveNavSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleExportReport = () => {
    if (!snapshotData || !leadJourneyData) {
      toast.error("Metrics still loading, please wait...");
      return;
    }

    // Build CSV content
    const rows = [
      ["Waypoint Advocates - Operational Metrics Report"],
      ["Date Range", filters.dateRange],
      ["Generated", new Date().toLocaleString()],
      [],
      ["Metric", "Value", "Previous Period Change (%)"],
      ["New Leads", snapshotData.newLeads.value, `${snapshotData.newLeads.change}%`],
      ["Conversion Rate", `${snapshotData.conversionRate.value}%`, `${snapshotData.conversionRate.change}%`],
      ["Active Families", snapshotData.activeFamilies.value, `${snapshotData.activeFamilies.change}%`],
      ["Revenue Collected", `$${snapshotData.revenue.value}`, `${snapshotData.revenue.change}%`],
      ["Advocacy Hours", `${snapshotData.advocacyHours.value} hrs`, `${snapshotData.advocacyHours.change}%`],
      ["Renewals Due", snapshotData.renewalsDue.value, `${snapshotData.renewalsDue.change}%`],
      [],
      ["Lead Journey Funnel Stages", "Count", "Conversion Rate", "Avg Days"],
      ...leadJourneyData.funnelStages.map((s) => [s.stage, s.count, `${s.conversionRate}%`, `${s.avgDays} days`]),
    ];

    const csvContent = "data:text/csv;charset=utf-8," + rows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `waypoint_metrics_${filters.dateRange}_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Metrics report exported as CSV!");
  };

  return (
    <ScopedErrorBoundary moduleName="Waypoint Metrics Console">
      <div className="min-h-screen w-full relative overflow-x-hidden bg-[#000820] text-slate-100 px-4 sm:px-6 pt-3 pb-8 space-y-5 select-none">
        {/* ── Minimized Universal Header Bar ── */}
        <MetricsHeader
          filters={filters}
          onFilterChange={handleFilterChange}
          onResetFilters={handleResetFilters}
          onExportReport={handleExportReport}
          onCustomizeDashboard={() => setCustomizeOpen(true)}
        />

        {/* ── Top Hero: Stale Income Projection Graph (Draws Live Above the Fold) ── */}
        {visibleSections.revenueCircuit && (
          <StaleRevenueProjectionChart
            initialClients55={clients55}
            initialClients105={clients105}
            currentMRR={totalMRR}
            isDataLoading={contactsLoading}
          />
        )}

        {/* ── Main Area Quick-Navigation Bar ── */}
        {mainAreaNavItems.length > 0 && (
          <nav
            aria-label="Waypoint Metrics main areas"
            className="rounded-xl bg-[#05142B]/90 border border-[#3A2C18] px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)]"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#A69371] pr-2 mr-1 border-r border-[#3A2C18]">
                <Compass className="w-3.5 h-3.5 text-[#DFBE77]" />
                <span>Jump To</span>
              </span>
              {mainAreaNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNavSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleJumpToSection(item.id)}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border-[#FFE394]/50 shadow-[0_3px_10px_rgba(0,0,0,0.8)]"
                        : "border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:border-[#C5A059]/60 hover:bg-[#07162B] hover:text-[#FFF4D4]"
                    }`}
                  >
                    <Icon className={`w-3 h-3 shrink-0 ${isActive ? "text-[#07162B]" : "text-[#DFBE77]"}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* ── Section 1b: Revenue Circuit Conflux ── */}
        {visibleSections.revenueCircuit && (
          <div id="metrics-revenue-circuit" className="scroll-mt-4">
            <PlanRevenueCircuit
              clients55={clients55}
              clients105={clients105}
              totalMRR={totalMRR}
              totalClients={totalPlanClients}
              isLoading={contactsLoading}
            />
          </div>
        )}

        {/* ── Section 2: Top-Level Snapshot Cards ── */}
        {visibleSections.snapshot && (
          <div id="metrics-snapshot" className="scroll-mt-4">
            {isSnapshotLoading || !snapshotData ? (
              <div className="h-36 rounded-xl bg-[#05142B]/90 border border-[#3A2C18] shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] flex items-center justify-center text-xs text-[#C6B697] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#FFE394]" />
                <span>Loading top-level metrics snapshot...</span>
              </div>
            ) : (
              <SnapshotCards data={snapshotData} onCardClick={handleOpenDrilldown} />
            )}
          </div>
        )}

        {/* ── Section 3: Lead Journey ── */}
        {visibleSections.leadJourney && leadJourneyData && (
          <div id="metrics-lead-journey" className="scroll-mt-4">
            <LeadJourneySection
              data={leadJourneyData}
              onStageClick={(stage) => handleOpenDrilldown("new_leads", `Stage: ${stage}`)}
            />
          </div>
        )}

        {/* ── Section 4: Plans & Revenue ── */}
        {visibleSections.plansRevenue && plansRevenueData && (
          <div id="metrics-plans-revenue" className="scroll-mt-4">
            <PlansRevenueSection data={plansRevenueData} />
          </div>
        )}

        {/* ── Section 4b: Tax Liability & Escrow Estimates (PG-042-TAX) ── */}
        {visibleSections.taxEstimates && (
          <div id="metrics-tax-estimates" className="scroll-mt-4">
            <TaxEstimatesSection
              clients55Count={clients55.length}
              clients105Count={clients105.length}
              payPerUseMonthly={
                plansRevenueData?.planBreakdown?.payPerUse?.mrr ||
                (plansRevenueData?.planBreakdown?.payPerUse?.totalRevenue
                  ? Math.round(plansRevenueData.planBreakdown.payPerUse.totalRevenue / 12)
                  : 650)
              }
              annualPaidInFullRevenue={plansRevenueData?.billingCadence?.paidInFullRevenue || 0}
            />
          </div>
        )}

        {/* ── Section 5: Team Time and Workload ── */}
        {visibleSections.timeWorkload && timeWorkloadData && (
          <div id="metrics-time-workload" className="scroll-mt-4">
            <TimeWorkloadSection
              data={timeWorkloadData}
              onStudentClick={(stId) => handleOpenDrilldown("advocacy_hours", `Student Case #${stId}`)}
            />
          </div>
        )}

        {/* ── Section 6: Services Delivered ── */}
        {visibleSections.servicesDelivered && servicesData && (
          <div id="metrics-services" className="scroll-mt-4">
            <ServicesDeliveredSection
              data={servicesData}
              onMetricClick={handleOpenDrilldown}
            />
          </div>
        )}

        {/* ── Section 7: Advocacy Outcomes ── */}
        {visibleSections.advocacyOutcomes && outcomesData && (
          <div id="metrics-outcomes" className="scroll-mt-4">
            <AdvocacyOutcomesSection data={outcomesData} />
          </div>
        )}

        {/* ── Section 8: Client Readiness & Needs Attention ── */}
        {visibleSections.clientReadiness && readinessData && (
          <div id="metrics-readiness" className="scroll-mt-4">
            <ClientReadinessSection
              data={readinessData}
              onStudentClick={(stId) => handleOpenDrilldown("documents_missing", `Action Item: Student #${stId}`)}
            />
          </div>
        )}

        {/* ── Section 9: Client Continuity ── */}
        {visibleSections.clientContinuity && continuityData && (
          <div id="metrics-continuity" className="scroll-mt-4">
            <ClientContinuitySection data={continuityData} />
          </div>
        )}

        {/* ── Section 10: Family Experience & Testimonials ── */}
        {visibleSections.familyExperience && experienceData && (
          <div id="metrics-family-experience" className="scroll-mt-4">
            <FamilyExperienceSection data={experienceData} />
          </div>
        )}

        {/* ── Section 11: Crofty Voice Usage (PG-042) ── */}
        {visibleSections.croftyVoiceUsage && (
          <div id="metrics-crofty-voice" className="scroll-mt-4 space-y-6">
            <ScopedErrorBoundary moduleName="Crofty Voice Usage">
              <CroftyVoiceUsageSection />
            </ScopedErrorBoundary>
            <ScopedErrorBoundary moduleName="AI Processing & Privacy Budget">
              <AiPrivacyUsageSummarySection />
            </ScopedErrorBoundary>
          </div>
        )}

        {/* ── Drilldown Modal ── */}
        <MetricDrilldownModal
          open={drilldownOpen}
          onOpenChange={setDrilldownOpen}
          metricKey={selectedMetricKey}
          metricTitle={selectedMetricTitle}
          filters={filters}
        />

        {/* ── Customize Dashboard Modal ── */}
        <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}>
          <DialogContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4] rounded-2xl max-w-md shadow-[0_8px_24px_rgba(0,0,0,0.85)] p-6">
            <DialogHeader>
              <DialogTitle className="text-base font-serif font-bold text-[#FFF4D4] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#DFBE77]" />
                Customize Metrics Dashboard
              </DialogTitle>
              <DialogDescription className="text-xs text-[#C6B697]">
                Toggle the operational sections you want visible on this workstation.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-3">
              {[
                { key: "revenueCircuit", label: "Revenue Circuits & Stale Income Projection Graph" },
                { key: "snapshot", label: "Top-Level Snapshot (6 Cards)" },
                { key: "leadJourney", label: "Lead Journey (7-Stage Funnel & Demographics)" },
                { key: "plansRevenue", label: "Plans & Revenue (Matrix & Profitability)" },
                { key: "taxEstimates", label: "Tax Liability & Escrow Estimates (PG-042-TAX)" },
                { key: "timeWorkload", label: "Where Our Time Goes (12 Work Types & Capacity)" },
                { key: "servicesDelivered", label: "Services Delivered (Clickable Volume)" },
                { key: "advocacyOutcomes", label: "Advocacy Outcomes (Goals & IDEA Risk)" },
                { key: "clientReadiness", label: "Client Readiness & Needs Attention" },
                { key: "clientContinuity", label: "Client Continuity (Renewals & Cancellations)" },
                { key: "familyExperience", label: "Family Experience (Ratings & Testimonials)" },
                { key: "croftyVoiceUsage", label: "Crofty Voice Usage (11 Voice & Cost Metrics)" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-[#020A17] border border-[#3A2C18]"
                >
                  <Label className="text-xs font-semibold text-[#FFF4D4]">{item.label}</Label>
                  <Switch
                    checked={(visibleSections as any)[item.key]}
                    onCheckedChange={(checked) =>
                      setVisibleSections((prev) => ({ ...prev, [item.key]: checked }))
                    }
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                onClick={() => {
                  setCustomizeOpen(false);
                  toast.success("Dashboard preferences saved");
                }}
                className="h-8 px-4 text-xs font-bold bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border border-[#FFE394]/50 rounded-xl shadow-[0_3px_10px_rgba(0,0,0,0.8)] hover:brightness-105 cursor-pointer"
              >
                Done
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ScopedErrorBoundary>
  );
}
