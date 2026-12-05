import React from "react";
import "@/styles/studentBook.css";

export interface FamilyStudentTabRecord {
  id: number | string;
  firstName?: string | null;
  lastName?: string | null;
  dateOfBirth?: string | Date | null;
  age?: string | number | null;
}

export function resolveStudentAgeBadge(student: FamilyStudentTabRecord): string | null {
  const dobRaw = student?.dateOfBirth;
  if (dobRaw) {
    const birthDate = new Date(dobRaw);
    if (!Number.isNaN(birthDate.getTime())) {
      const today = new Date();
      let calculated = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        calculated--;
      }
      if (calculated > 0 && calculated < 100) {
        return String(calculated);
      }
    }
  }
  if (student?.age !== undefined && student?.age !== null && String(student.age).trim() !== "") {
    return String(student.age).trim();
  }
  return null;
}

interface StudentBookTabsProps {
  students: FamilyStudentTabRecord[];
  activeStudentId?: number | string | null;
  onSelectStudent?: (studentId: number) => void;
}

/** Crisp 4K-sharp brushed antique-gold archival folder index tab plate (zero bitmap upscaling blur) */
function BrushedGoldTabPlate({ uid, active }: { uid: string; active: boolean }) {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, "");
  const bodyGradId = `sbt-body-${safeUid}`;
  const sheenGradId = `sbt-sheen-${safeUid}`;
  const bevelGradId = `sbt-bevel-${safeUid}`;
  const grainPatId = `sbt-grain-${safeUid}`;
  const clipId = `sbt-clip-${safeUid}`;

  // Smooth archival book index-tab silhouette with gentle concave base shoulders & rounded upper corners
  const tabPath =
    "M 1,44 C 11,44 15,34 21,14 C 24,5 29.5,2 38,2 L 202,2 C 210.5,2 216,5 219,14 C 225,34 229,44 239,44 Z";
  const topRimPath =
    "M 16,30 C 18.2,24 19.8,18.5 21.6,13.6 C 24.4,5.6 29.8,2.8 38,2.8 L 202,2.8 C 210.2,2.8 215.6,5.6 218.4,13.6 C 220.2,18.5 221.8,24 224,30";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 44"
      preserveAspectRatio="none"
      className="adm-student-tab-plate"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={tabPath} />
        </clipPath>

        {/* Primary vertical brushed-brass metal tone */}
        <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          {active ? (
            <>
              <stop offset="0%" stopColor="#FCE7A2" />
              <stop offset="16%" stopColor="#F0CB72" />
              <stop offset="48%" stopColor="#D7A447" />
              <stop offset="82%" stopColor="#BA842A" />
              <stop offset="100%" stopColor="#8F5E17" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#C19C56" />
              <stop offset="18%" stopColor="#A7803D" />
              <stop offset="52%" stopColor="#8B6529" />
              <stop offset="84%" stopColor="#6D4C1B" />
              <stop offset="100%" stopColor="#4C330F" />
            </>
          )}
        </linearGradient>

        {/* Horizontal cylindrical satin-gold studio reflection sweep */}
        <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={active ? "rgba(72,42,6,0.28)" : "rgba(22,12,2,0.42)"} />
          <stop offset="18%" stopColor={active ? "rgba(255,244,200,0.20)" : "rgba(255,228,158,0.10)"} />
          <stop offset="44%" stopColor={active ? "rgba(255,249,222,0.34)" : "rgba(255,232,170,0.16)"} />
          <stop offset="72%" stopColor={active ? "rgba(255,238,184,0.14)" : "rgba(255,218,140,0.06)"} />
          <stop offset="100%" stopColor={active ? "rgba(72,42,6,0.30)" : "rgba(22,12,2,0.46)"} />
        </linearGradient>

        {/* Crisp upper chamfer bevel highlight */}
        <linearGradient id={bevelGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={active ? "rgba(255,235,168,0.30)" : "rgba(220,185,112,0.18)"} />
          <stop offset="28%" stopColor={active ? "rgba(255,250,224,0.92)" : "rgba(246,216,144,0.52)"} />
          <stop offset="68%" stopColor={active ? "rgba(255,246,204,0.78)" : "rgba(232,196,120,0.36)"} />
          <stop offset="100%" stopColor={active ? "rgba(218,176,94,0.30)" : "rgba(182,142,74,0.18)"} />
        </linearGradient>

        {/* Ultra-fine horizontal brushed-brass hairline texture (vector-crisp at any DPI) */}
        <pattern id={grainPatId} width="60" height="4" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0.8" x2="60" y2="0.8" stroke="rgba(255,248,214,0.11)" strokeWidth="0.55" />
          <line x1="0" y1="2.4" x2="60" y2="2.4" stroke="rgba(68,40,8,0.11)" strokeWidth="0.55" />
        </pattern>
      </defs>

      {/* Main metallic body */}
      <path d={tabPath} fill={`url(#${bodyGradId})`} />

      {/* Satin reflection + fine horizontal brushed-brass grain clipped cleanly to silhouette */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="240" height="44" fill={`url(#${sheenGradId})`} />
        <rect x="0" y="0" width="240" height="44" fill={`url(#${grainPatId})`} />
        {/* Subtle recessed shadow along the base where the tab tucks into the leather book */}
        <rect
          x="0"
          y="37"
          width="240"
          height="7"
          fill={active ? "rgba(56,34,6,0.22)" : "rgba(12,7,2,0.52)"}
        />
      </g>

      {/* Crisp inner top bevel specular catch-light */}
      <path
        d={topRimPath}
        fill="none"
        stroke={`url(#${bevelGradId})`}
        strokeWidth="1.25"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />

      {/* Razor-sharp antique-brass perimeter contour */}
      <path
        d={tabPath}
        fill="none"
        stroke={active ? "#6E4912" : "#3E280A"}
        strokeWidth="1.1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function StudentBookTabs({
  students,
  activeStudentId,
  onSelectStudent,
}: StudentBookTabsProps) {
  if (!students || students.length === 0) return null;

  return (
    <div
      role="tablist"
      aria-label="Students in your family"
      data-testid="student-book-golden-tabs"
      className="adm-student-tabs-rail"
    >
      {students.map((student, idx) => {
        const isActive =
          activeStudentId !== undefined && activeStudentId !== null
            ? String(student.id) === String(activeStudentId)
            : idx === 0;
        const fullName = `${student.firstName || "Student"} ${student.lastName || ""}`.trim();
        const ageLabel = resolveStudentAgeBadge(student);
        const tabLabel = ageLabel ? `${fullName} · ${ageLabel}` : fullName;

        return (
          <button
            key={student.id ?? idx}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={`student-book-tab-${student.id}`}
            data-active={isActive ? "true" : "false"}
            onClick={() => {
              const numericId = Number(student.id);
              if (Number.isFinite(numericId) && numericId > 0) {
                onSelectStudent?.(numericId);
              }
            }}
            title={`Switch to ${fullName}`}
            className={`adm-student-book-tab ${
              isActive ? "adm-student-book-tab-active" : "adm-student-book-tab-inactive"
            }`}
          >
            <BrushedGoldTabPlate uid={`${student.id ?? idx}-${idx}`} active={isActive} />
            <span className="adm-student-tab-label truncate">{tabLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
