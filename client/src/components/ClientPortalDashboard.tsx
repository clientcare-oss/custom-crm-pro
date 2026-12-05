import React from "react";
import { useTheme } from "@/contexts/ThemeContext";
import CaseCompassCard from "./CaseCompassCard";
import { ParentOfferCard } from "./portal/ParentOfferCard";

interface ClientPortalDashboardProps {
  displayName: string;
  effectiveStudent?: any;
  studentAppointments?: any[];
  messages?: any[];
  studentTasks?: any[];
  studentFiles?: any[];
  studentCompass?: any;
  onNavigateTab: (tabId: string) => void;
  onOpenScheduler: () => void;
  onUploadClick: () => void;
  portalStudents?: any[];
  selectedStudentId?: number | null;
  onSelectStudent?: (id: number) => void;
  onOpenIepLinkDialog?: (studentId: number, studentName: string) => void;
  allMyAppointments?: any[];
  isAdminView?: boolean;
}

export default function ClientPortalDashboard({
  effectiveStudent,
  studentAppointments = [],
  studentTasks = [],
  onNavigateTab,
  portalStudents = [],
  allMyAppointments = [],
  isAdminView = false,
}: ClientPortalDashboardProps) {
  const { theme } = useTheme();
  const isLight = theme === "blue";

  const pendingTask = studentTasks.find((t: any) => t.status !== "Done");
  const activeStudent = portalStudents[0] || effectiveStudent;

  const fallbackPreviewSessions = (() => {
    const todayEarly = new Date();
    const todayLater = new Date();
    if (todayEarly.getHours() < 22) {
      todayEarly.setHours(todayEarly.getHours() + 1, 0, 0, 0);
      todayLater.setHours(todayEarly.getHours() + 1, 30, 0, 0);
    } else {
      todayEarly.setHours(22, 30, 0, 0);
      todayLater.setHours(23, 30, 0, 0);
    }

    const plus4Days = new Date();
    plus4Days.setDate(plus4Days.getDate() + 4);
    plus4Days.setHours(9, 0, 0, 0);

    const plus7Days = new Date();
    plus7Days.setDate(plus7Days.getDate() + 7);
    plus7Days.setHours(9, 0, 0, 0);

    const studentLabel = effectiveStudent
      ? `${effectiveStudent.firstName || ""} ${effectiveStudent.lastName || ""}`.trim()
      : "Waypoint Family";

    return [
      {
        id: "preview-discovery",
        title: "Free Discovery Call",
        meetingType: "discovery",
        startTime: todayEarly.toISOString(),
        location: `Phone Call · ${studentLabel}`,
        status: "Confirmed",
        videoLink: null,
      },
      {
        id: "preview-blueprint",
        title: "Blueprint Session",
        meetingType: "blueprint",
        startTime: todayLater.toISOString(),
        location: studentLabel,
        status: "Confirmed",
        videoLink: "https://meet.google.com/waypoint-blueprint",
      },
      {
        id: "preview-advocate",
        title: "1:1 Advocate Session",
        meetingType: "advocate_session",
        startTime: plus4Days.toISOString(),
        location: studentLabel,
        status: "Confirmed",
        videoLink: "https://meet.google.com/waypoint-advocate",
      },
      {
        id: "preview-iep",
        title: "Annual IEP Meeting",
        meetingType: "iep",
        startTime: plus7Days.toISOString(),
        location: "Lincoln Elementary",
        status: "Scheduled",
        videoLink: null,
      },
    ];
  })();

  const upcomingAppointments = (() => {
    const sourceList = (allMyAppointments.length > 0 ? allMyAppointments : studentAppointments) || [];
    const filtered = effectiveStudent?.id
      ? sourceList.filter((a: any) => a.clientId === effectiveStudent.id && a.status !== "Cancelled")
      : sourceList.filter((a: any) => a.status !== "Cancelled");
    return filtered.length > 0 ? filtered : fallbackPreviewSessions;
  })();

  return (
    <div
      className={`w-full font-sans transition-colors duration-[300ms] ease-in-out ${
        isLight ? "text-slate-800" : "text-slate-100"
      }`}
    >
      {/* Recommended Support Offer (only renders when an active offer exists) */}
      {activeStudent?.id && (
        <div className="px-4 sm:px-6 lg:px-8 pt-4 max-w-7xl mx-auto empty:hidden">
          <ParentOfferCard
            studentId={activeStudent.id}
            studentName={activeStudent.firstName || activeStudent.name || "Student"}
            isLight={isLight}
          />
        </div>
      )}

      {/* Seamless Full-Bleed Case Compass */}
      <div className={isLight ? "px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-7xl mx-auto" : "w-full pb-8"}>
        <CaseCompassCard
          caseId={effectiveStudent?.caseId ?? undefined}
          isAdminView={isAdminView}
          seamlessPortal={!isLight}
          upcomingAppointments={upcomingAppointments}
          upcomingDeadline={pendingTask ? { title: pendingTask.title, dueDate: pendingTask.dueDate } : null}
          onAddMeeting={() => onNavigateTab("appointments")}
          addMeetingLabel="Add Meeting"
        />
      </div>
    </div>
  );
}
