import type { FamilyHeaderStudentRecord } from "./familyHeaderHelpers";
import { formatDossierPhone } from "./dossierBeamGeometry";
import type { StudentProfileLedgerRow } from "./StudentProfileCardBody";

export interface MechanicalStudentProfileRecord extends FamilyHeaderStudentRecord {
  schoolName?: string | null;
  company?: string | null;
  previousSchool?: string | null;
  countyDistrict?: string | null;
  district?: string | null;
  caseId?: string | null;
  iepEligibility?: string | null;
  eligibilityCategory?: string | null;
  primaryEligibility?: string | null;
  medicalDiagnoses?: string | null;
  diagnosis?: string | null;
}

export interface ResolvedMechanicalProfile {
  studentFullName: string;
  studentAge: string;
  planLine: string;
  ledgerRows: StudentProfileLedgerRow[];
}

function resolveCleanGrade(raw?: string | null): string {
  if (!raw) return "Grade Not Specified";
  const g = String(raw).trim();
  if (/^\d+$/.test(g)) return `${g}th Grade`;
  return g;
}

function resolveAgeNumber(
  student?: MechanicalStudentProfileRecord | null,
  fallback = "14"
): string {
  const dobRaw = student?.dateOfBirth;
  if (dobRaw) {
    const birthDate = new Date(dobRaw);
    if (!Number.isNaN(birthDate.getTime())) {
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age -= 1;
      if (age > 0 && age < 100) return String(age);
    }
  }
  if (
    student?.age !== undefined &&
    student?.age !== null &&
    String(student.age).trim() !== ""
  ) {
    return String(student.age).replace(/^age\s*/i, "").trim();
  }
  return fallback;
}

/**
 * Resolves live student-specific profile rows while keeping family-level fields
 * (`Parent`, `Phone`) strictly tied to the family record. Sanitizes prohibited
 * terminology (AGENTS.md Rule F).
 */
export function resolveMechanicalStudentProfile(params: {
  displayedStudent: MechanicalStudentProfileRecord;
  effectiveStudent?: MechanicalStudentProfileRecord | null;
  studentDetail?: any;
  parentFullName: string;
  parentPhone: string;
}): ResolvedMechanicalProfile {
  const { displayedStudent, effectiveStudent, studentDetail, parentFullName, parentPhone } = params;
  const isEffectiveSynced =
    Boolean(effectiveStudent) && String(effectiveStudent?.id) === String(displayedStudent.id);

  const firstName =
    displayedStudent?.firstName ||
    (isEffectiveSynced ? studentDetail?.contact?.firstName : null) ||
    "Student";
  const lastName =
    displayedStudent?.lastName ??
    (isEffectiveSynced ? studentDetail?.contact?.lastName : null) ??
    "";
  const studentFullName = `${firstName} ${lastName}`.trim();

  const planType =
    displayedStudent?.planType ||
    (isEffectiveSynced ? studentDetail?.contact?.planType : null) ||
    "IEP";
  const rawCaseType =
    displayedStudent?.jobTitle === "Student"
      ? "Evaluation & Support"
      : displayedStudent?.caseType || "Evaluation & Support";
  const safeCaseType = rawCaseType
    .replace(/master\s+(iep\s+)?coach(ing)?/gi, "Full Representation")
    .trim();
  const planLine = planType.includes("(")
    ? planType.replace("(", "- ").replace(")", "")
    : `${planType} - ${
        safeCaseType.toLowerCase() === "student support" ? "Evaluation & Support" : safeCaseType
      }`;

  const studentAge = resolveAgeNumber(
    displayedStudent,
    isEffectiveSynced ? resolveAgeNumber(studentDetail?.contact, "14") : "14"
  );
  const cleanGrade = resolveCleanGrade(
    displayedStudent?.gradeLevel || (isEffectiveSynced ? studentDetail?.contact?.gradeLevel : null)
  );
  const displayDistrict =
    displayedStudent?.countyDistrict ||
    displayedStudent?.district ||
    (isEffectiveSynced
      ? studentDetail?.contact?.countyDistrict || studentDetail?.contact?.district
      : null) ||
    "Paulding County School District";
  const studentSchool =
    displayedStudent?.schoolName ||
    displayedStudent?.company ||
    (isEffectiveSynced
      ? studentDetail?.contact?.schoolName || studentDetail?.contact?.company
      : null) ||
    "Lincoln Elementary";
  const transferSchool =
    displayedStudent?.previousSchool ||
    (isEffectiveSynced ? studentDetail?.contact?.previousSchool : null) ||
    studentSchool;
  const studentGtid =
    displayedStudent?.caseId ||
    (isEffectiveSynced ? studentDetail?.contact?.caseId : null) ||
    (displayedStudent?.id
      ? `WP-2026-${String(displayedStudent.id).slice(-4).padStart(4, "0")}`
      : "WP-2026-0001");
  const displayEligibility =
    displayedStudent?.iepEligibility ||
    displayedStudent?.eligibilityCategory ||
    displayedStudent?.primaryEligibility ||
    (isEffectiveSynced ? studentDetail?.contact?.iepEligibility : null) ||
    "Specific Learning Disability (SLD)";
  const displayMedicalDiagnoses =
    displayedStudent?.medicalDiagnoses ||
    displayedStudent?.diagnosis ||
    (isEffectiveSynced ? studentDetail?.contact?.medicalDiagnoses : null) ||
    "Advocacy Client";

  const ledgerRows: StudentProfileLedgerRow[] = [
    { label: "Age:", value: studentAge },
    { label: "Grade:", value: cleanGrade },
    { label: "District:", value: displayDistrict },
    { label: "Current School:", value: studentSchool },
    { label: "Original School:", value: transferSchool },
    { label: "GTID:", value: studentGtid },
    { label: "Eligibility:", value: displayEligibility },
    { label: "Medical Diagnoses:", value: displayMedicalDiagnoses },
    { label: "Parent:", value: parentFullName },
    { label: "Phone:", value: formatDossierPhone(parentPhone) },
  ];

  return {
    studentFullName,
    studentAge,
    planLine,
    ledgerRows,
  };
}
