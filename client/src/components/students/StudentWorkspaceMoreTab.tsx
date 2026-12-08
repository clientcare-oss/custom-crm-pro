import React, { useState, useMemo, useEffect } from "react";
import { useLocation } from "wouter";
import { 
  SquarePen, Compass, Users, 
  UsersRound, ClipboardCheck, Landmark, Wrench, 
  CalendarDays, Clock, Coins, Link2, Star, Shield,
  MoreHorizontal, FileSearch, FolderSearch
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import PageIdBadge from "@/components/PageIdBadge";
import { StudentReviewTrackerView } from "./reviews/StudentReviewTrackerView";
import StudentCaseCompassConsole from "./compass/StudentCaseCompassConsole";

interface StudentWorkspaceMoreTabProps {
  studentId: string | number;
  caseId?: string;
  studentName?: string;
  parentContactId?: number;
  parentName?: string;
  parentEmail?: string;
  parentPhone?: string;
  studentGrade?: string;
  initialSubView?: "grid" | "reviews" | "compass";
  onSubViewChange?: (subView: "grid" | "reviews" | "compass") => void;
  onOpenContactHistory?: () => void;
}

interface WorkspaceItem {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  external?: boolean;
}

/**
 * Custom satin-brass calendar icon matching the reference image:
 * Top hanger tabs, rounded outer calendar frame, horizontal header dividing line,
 * and distinct square day cells.
 */
function TimelineCalendarIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Top hanger tabs */}
      <line x1="8" y1="2.2" x2="8" y2="5.5" strokeWidth="2.2" />
      <line x1="16" y1="2.2" x2="16" y2="5.5" strokeWidth="2.2" />
      
      {/* Outer rounded calendar container */}
      <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
      
      {/* Header divider line */}
      <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
      
      {/* Day square cells directly matching the portfolio reference layout */}
      <rect x="6.5" y="12" width="2.4" height="2.2" rx="0.5" fill="currentColor" stroke="none" />
      <rect x="10.8" y="12" width="2.4" height="2.2" rx="0.5" fill="currentColor" stroke="none" />
      <rect x="15.1" y="12" width="2.4" height="2.2" rx="0.5" fill="currentColor" stroke="none" />
      <rect x="6.5" y="15.8" width="2.4" height="2.2" rx="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function StudentWorkspaceMoreTab({
  studentId,
  caseId,
  studentName,
  parentContactId,
  parentName,
  parentEmail,
  parentPhone,
  studentGrade,
  initialSubView = "grid",
  onSubViewChange,
  onOpenContactHistory,
}: StudentWorkspaceMoreTabProps) {
  const [, setLocation] = useLocation();
  const [selectedId, setSelectedId] = useState<string>("records-review-engine");
  const [activeSubView, setActiveSubView] = useState<"grid" | "reviews" | "compass">(initialSubView);

  const numericStudentId = Number(studentId);
  const { data: reviewSummaryData } = trpc.recordsReviewEngine.getSummaryByStudent.useQuery(
    { studentContactId: numericStudentId },
    { enabled: Number.isFinite(numericStudentId) && numericStudentId > 0 }
  );
  const reviewSession = reviewSummaryData?.session ?? null;

  useEffect(() => {
    if (initialSubView) {
      setActiveSubView(initialSubView);
    }
  }, [initialSubView]);

  const recordsReviewDescription = useMemo(() => {
    if (!reviewSession) {
      return "Open this student's dedicated 10-screen records review.";
    }
    if (reviewSession.status === "completed") {
      return `Completed (Screen ${reviewSession.currentStep}/10) — reopen anytime.`;
    }
    if (reviewSession.status === "in_progress" || reviewSession.currentStep > 1) {
      const editorSuffix = reviewSession.lastEditedByName
        ? ` · Last: ${reviewSession.lastEditedByName}`
        : "";
      return `Resume Screen ${reviewSession.currentStep} of 10${editorSuffix}.`;
    }
    return "Open this student's dedicated 10-screen records review.";
  }, [reviewSession]);

  const items: WorkspaceItem[] = useMemo(() => [
    {
      id: "records-review-engine",
      title: "Records Review Engine",
      description: recordsReviewDescription,
      icon: FolderSearch,
      onClick: () => {
        setSelectedId("records-review-engine");
        if (studentId) {
          sessionStorage.setItem("lastStudentProfileUrl", `/students/${studentId}?tab=more`);
          sessionStorage.setItem("lastStudentProfileId", String(studentId));
          if (studentName) {
            sessionStorage.setItem("lastStudentProfileName", studentName);
          }
        }
        setLocation(`/students/${studentId}/records-review`);
      },
    },
    {
      id: "records-iep-review",
      title: "Records & IEP Review",
      description: "Start or resume records and IEP review in Step 1.",
      icon: FileSearch,
      onClick: () => {
        setSelectedId("records-iep-review");
        if (studentId) {
          sessionStorage.setItem("lastStudentProfileUrl", `/students/${studentId}?tab=more`);
          sessionStorage.setItem("lastStudentProfileId", String(studentId));
          if (studentName) {
            sessionStorage.setItem("lastStudentProfileName", studentName);
          }
        }
        setLocation(`/meeting-workspace/${studentId}?tab=assemble&step=iep_intel`);
      },
    },
    {
      id: "parent-profile-history",
      title: "Parent Profile & History",
      description: "Audit trail, verification & contact concerns.",
      icon: Shield,
      onClick: () => {
        setSelectedId("parent-profile-history");
        onOpenContactHistory?.();
      },
    },
    {
      id: "activity-timeline",
      title: "Activity Timeline",
      description: "Every case action in one place.",
      icon: TimelineCalendarIcon,
      onClick: () => {
        setSelectedId("activity-timeline");
        setLocation(`/contacts/${studentId}?tab=activity-timeline`);
      },
    },
    {
      id: "voyage-log",
      title: "Voyage Log",
      description: "Record case updates.",
      icon: SquarePen,
      onClick: () => {
        setSelectedId("voyage-log");
        setLocation(`/tools/voyage-recorder`);
      },
    },
    {
      id: "case-compass",
      title: "Case Compass",
      description: "Priorities and next steps.",
      icon: Compass,
      onClick: () => {
        setSelectedId("case-compass");
        setActiveSubView("compass");
        onSubViewChange?.("compass");
      },
    },
    {
      id: "lawyer-status",
      title: "Lawyer Status",
      description: "Track legal involvement.",
      icon: Users,
      onClick: () => {
        setSelectedId("lawyer-status");
        setLocation(`/contacts/${studentId}?tab=details`);
      },
    },
    {
      id: "meeting-workspace",
      title: "Meeting Workspace",
      description: "Prepare and guide the meeting.",
      icon: UsersRound,
      onClick: () => {
        setSelectedId("meeting-workspace");
        setLocation(`/meeting-workspace/${studentId}`);
      },
    },
    {
      id: "post-meeting-review",
      title: "Post-Meeting Review",
      description: "Confirm decisions and follow-up.",
      icon: ClipboardCheck,
      onClick: () => {
        setSelectedId("post-meeting-review");
        setLocation(`/post-meeting-review/${studentId}`);
      },
    },
    {
      id: "state-complaint",
      title: "State Complaint",
      description: "Build the complaint and evidence.",
      icon: Landmark,
      onClick: () => {
        setSelectedId("state-complaint");
        if (studentId) {
          sessionStorage.setItem("lastStudentProfileUrl", `/students/${studentId}`);
          sessionStorage.setItem("lastStudentProfileId", String(studentId));
          if (studentName) {
            sessionStorage.setItem("lastStudentProfileName", studentName);
          }
        }
        window.dispatchEvent(new CustomEvent("waypoint:collapse-sidebar"));
        setLocation(studentId ? `/state-complaint-builder?studentId=${studentId}` : `/state-complaint-builder`);
      },
    },
    {
      id: "tools",
      title: "Tools",
      description: "Open your advocacy toolkit.",
      icon: Wrench,
      onClick: () => {
        setSelectedId("tools");
        setLocation(`/tools`);
      },
    },
    {
      id: "appointments",
      title: "Appointments",
      description: "View and schedule sessions.",
      icon: CalendarDays,
      onClick: () => {
        setSelectedId("appointments");
        setLocation(`/appointments`);
      },
    },
    {
      id: "time-management",
      title: "Time Management",
      description: "Track time spent on the case.",
      icon: Clock,
      onClick: () => {
        setSelectedId("time-management");
        setLocation(`/contacts/${studentId}?tab=time-tracker`);
      },
    },
    {
      id: "parent-portal-controls",
      title: "Parent Portal Controls",
      description: "Manage parent access and visibility.",
      icon: Users,
      onClick: () => {
        setSelectedId("parent-portal-controls");
        const targetUrl = caseId ? `/portal?caseId=${caseId}` : `/portal`;
        window.open(targetUrl, "_blank");
      },
      external: true,
    },
    {
      id: "billing",
      title: "Billing",
      description: "Payments, invoices, and balance.",
      icon: Coins,
      onClick: () => {
        setSelectedId("billing");
        setLocation(`/invoices`);
      },
    },
    {
      id: "referral",
      title: "Referral",
      description: "Track referrals and credits.",
      icon: Link2,
      onClick: () => {
        setSelectedId("referral");
        setLocation(`/contacts/${studentId}?tab=referral`);
      },
    },
    {
      id: "reviews",
      title: "Reviews",
      description: "Request tracker & Google verification.",
      icon: Star,
      onClick: () => {
        setSelectedId("reviews");
        setActiveSubView("reviews");
        onSubViewChange?.("reviews");
      },
    },
  ], [studentId, caseId, studentName, setLocation, onOpenContactHistory, onSubViewChange, recordsReviewDescription]);

  if (activeSubView === "reviews") {
    return (
      <StudentReviewTrackerView
        studentId={studentId}
        studentName={studentName}
        parentContactId={parentContactId}
        parentName={parentName}
        parentEmail={parentEmail}
        parentPhone={parentPhone}
        onBackToMore={() => {
          setActiveSubView("grid");
          onSubViewChange?.("grid");
        }}
      />
    );
  }

  if (activeSubView === "compass") {
    return (
      <StudentCaseCompassConsole
        studentId={typeof studentId === "string" ? parseInt(studentId, 10) || 0 : studentId}
        studentName={studentName || "Student"}
        caseId={caseId}
        onBackToMore={() => {
          setActiveSubView("grid");
          onSubViewChange?.("grid");
        }}
      />
    );
  }

  return (
    <div className="w-full min-h-[500px] p-5 sm:p-7 md:p-8 select-none">
      {/* ─── Page ID Displayer Hook ─── */}
      <PageIdBadge id="PG-030-MORE" name="Student Workspace → More Hub" />

      {/* ─── Header & Sub-ID Banner ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#3A2C18]/60">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0c2449] to-[#030e20] border border-[#2b5894]/80 flex items-center justify-center text-[#F1CB6C] shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
            <MoreHorizontal className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 
                className="text-lg sm:text-xl font-bold text-[#F7F2E8] tracking-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                More Hub & Case Extensions
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase bg-[#C5A059]/15 text-[#FFE394] border border-[#C5A059]/40 shadow-sm">
                PG-030-MORE
              </span>
            </div>
            <p className="text-xs text-[#93AECD] mt-0.5">
              Extended advocacy tools, review management, timelines, and specialized case extensions.
            </p>
          </div>
        </div>
      </div>

      {/* ─── Grid: Responsive columns allowing long titles like "Activity Timeline" to fit on 1 line ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
        {items.map((item) => {
          const Icon = item.icon;
          const isSelected = selectedId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={cn(
                // Base layout & dimensions: identical padding, height, and alignment across all buttons
                "group relative w-full h-[88px] min-h-[88px] rounded-[12px] px-3.5 sm:px-4 py-3 flex items-center gap-3 sm:gap-3.5 overflow-hidden",
                "text-left select-none cursor-pointer transition-all duration-150 ease-out",
                // Keyboard focus outline in restrained warm brass
                "focus-visible:outline-none focus-visible:ring-1.5 focus-visible:ring-[#D4AF37]/90 focus-visible:border-[#C59E45]",
                // Surface: 100% solid opaque royal-navy brushed plaque with thin gold outline and 3D depth
                "bg-gradient-to-b from-[#133262] via-[#0B2042] to-[#061329]",
                // Thin metallic gold border
                "border border-[#D4AF37]/65",
                // Layered shadows: top specular highlight, bottom dark edge, deep external drop shadow
                "shadow-[inset_0_1px_0.5px_rgba(255,235,175,0.22),inset_0_-2px_3px_rgba(0,0,0,0.9),0_8px_22px_rgba(0,0,0,0.75),0_2px_6px_rgba(0,0,0,0.75)]",
                // Hover: Gently brightens solid surface and thin gold edge
                "hover:from-[#19407A] hover:via-[#0E2954] hover:to-[#081835]",
                "hover:border-[#FFE394]",
                "hover:shadow-[inset_0_1px_1px_rgba(255,243,196,0.32),inset_0_-2px_3px_rgba(0,0,0,0.9),0_10px_26px_rgba(0,0,0,0.85),0_0_14px_rgba(212,175,55,0.22)]",
                // Pressed state: Slightly compresses shadow to feel physically pressed
                "active:translate-y-[0.5px] active:shadow-[inset_0_1.5px_2.5px_rgba(0,0,0,0.9),0_1px_2px_rgba(0,0,0,0.5)]",
                // Selected state: Restrained brass outline
                isSelected && "border-[#C59E45]/85 ring-1 ring-[#D4AF37]/50 shadow-[0_0_14px_rgba(212,175,55,0.22),inset_0_1px_1px_rgba(255,255,255,0.18),inset_0_-1.5px_2px_rgba(0,0,0,0.85)]"
              )}
            >
              {/* ─── Consistent icon area directly on button surface (no square box) ─── */}
              <div className="w-[44px] min-w-[44px] h-full flex items-center justify-center shrink-0">
                <Icon className="w-[32px] h-[32px] sm:w-[34px] sm:h-[34px] text-[#F1CB6C] stroke-[1.9] drop-shadow-[0_2px_3.5px_rgba(0,0,0,0.85)] group-hover:text-[#FDE295] group-hover:scale-[1.03] transition-all" />
              </div>

              {/* ─── Content Area: Left-aligned, refined serif title & muted blue description ─── */}
              <div className="min-w-0 flex-1 flex flex-col justify-center text-left overflow-hidden">
                <h4
                  className="font-medium text-[14px] sm:text-[14.5px] xl:text-[15px] text-[#F7F2E8] tracking-tight leading-snug truncate drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.85)] group-hover:text-[#FFF8EE] transition-colors"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {item.title}
                </h4>
                <p className="text-[11.5px] lg:text-[12px] text-[#93AECD] leading-[1.3] mt-0.5 line-clamp-2 group-hover:text-[#A8C4E6] transition-colors">
                  {item.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
