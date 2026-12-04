import React, { useState, useRef, useEffect } from "react";
import {
  Calendar,
  LogOut,
  ChevronDown,
  Check,
  Plus,
  UploadCloud,
  Camera,
  HardDrive,
} from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";

export interface StudentOption {
  id: number | string;
  firstName: string;
  lastName: string;
  studentIdNumber?: string;
  grade?: string;
}

interface ClientPortalHeaderProps {
  displayName: string;
  studentName?: string;
  studentIdNumber?: string;
  students?: StudentOption[];
  selectedStudentId?: number | string;
  onSelectStudent?: (student: StudentOption) => void;
  onAddStudent?: () => void;
  parentContactId?: number | null;
  theme: string;
  onToggleTheme: () => void;
  onOpenIepLinkDialog: () => void;
  onOpenScheduler: () => void;
  onUploadDocs?: () => void;
  onScanWithCamera?: () => void;
  onUploadFromDevice?: () => void;
  onLogout: () => void;
}

export function ClientPortalHeader({
  displayName,
  studentName = "Student",
  studentIdNumber = "",
  students,
  selectedStudentId,
  onSelectStudent,
  onAddStudent,
  parentContactId,
  theme,
  onOpenScheduler,
  onUploadDocs,
  onScanWithCamera,
  onUploadFromDevice,
  onLogout,
}: ClientPortalHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
  const uploadMenuRef = useRef<HTMLDivElement>(null);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const avatarMenuRef = useRef<HTMLDivElement>(null);

  // Dynamically resolve available students from props without Liam Jenkins fallback
  const availableStudents: StudentOption[] = React.useMemo(() => {
    const cleaned = (students || []).filter(
      (s) => !String(s.firstName || "").includes("[DEV Parent]")
    );
    if (cleaned.length > 0) return cleaned;
    if (studentName && studentName.trim() && studentName !== "Student" && !studentName.includes("[DEV Parent]")) {
      const parts = studentName.trim().split(" ");
      const firstName = parts[0] || "Student";
      const lastName = parts.slice(1).join(" ") || "";
      return [{
        id: selectedStudentId || "student",
        firstName,
        lastName,
        studentIdNumber: studentIdNumber || (selectedStudentId ? String(selectedStudentId) : undefined),
      }];
    }
    return [{
      id: "student",
      firstName: studentName && !studentName.includes("[DEV Parent]") ? studentName : "Student",
      lastName: "",
      studentIdNumber: studentIdNumber || "",
    }];
  }, [students, studentName, selectedStudentId, studentIdNumber]);

  // Track currently selected student ID reactively
  const [internalSelectedId, setInternalSelectedId] = useState<string | number | undefined>(selectedStudentId);

  useEffect(() => {
    if (selectedStudentId !== undefined) {
      setInternalSelectedId(selectedStudentId);
    }
  }, [selectedStudentId]);

  // Compute active student reactively from availableStudents or props
  const currentStudent: StudentOption = React.useMemo(() => {
    if (internalSelectedId && availableStudents.length > 0) {
      const match = availableStudents.find((s) => String(s.id) === String(internalSelectedId));
      if (match) return match;
    }
    if (availableStudents.length > 0) return availableStudents[0];
    const parts = (studentName || "Student").trim().split(" ");
    return {
      id: internalSelectedId || "student",
      firstName: parts[0] || "Student",
      lastName: parts.slice(1).join(" ") || "",
      studentIdNumber: studentIdNumber || "",
    };
  }, [availableStudents, internalSelectedId, studentName, studentIdNumber]);

  // Close popovers on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDropdownOpen(false);
      }
      if (uploadMenuRef.current && !uploadMenuRef.current.contains(target)) {
        setUploadMenuOpen(false);
      }
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(target)) {
        setAvatarMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleStudentSelect = (student: StudentOption) => {
    setInternalSelectedId(student.id);
    setDropdownOpen(false);
    toast.success(`Switched active student to ${student.firstName} ${student.lastName}`);
    onSelectStudent?.(student);
  };

  const initials = displayName
    ? displayName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "BH";

  const isLight = theme === "blue";
  const currentStudentFullName =
    `${currentStudent.firstName} ${currentStudent.lastName}`.trim() ||
    studentName ||
    "Student";
  const resolvedStudentId =
    currentStudent.studentIdNumber ||
    (currentStudent.id && String(currentStudent.id) !== "student"
      ? String(currentStudent.id)
      : "");

  return (
    <header
      className={`relative z-40 shrink-0 overflow-visible transition-colors duration-[300ms] ease-in-out ${
        isLight ? "border-b border-slate-200" : "adm-header-bar"
      }`}
      style={{ minHeight: "76px" }}
    >
      {/* Seamless Admiralty Matte Navy Textured Header Backdrop */}
      <div
        className="adm-portal-header-bg absolute inset-0 transition-opacity duration-[300ms] ease-in-out pointer-events-none overflow-hidden"
        style={{ opacity: isLight ? 0 : 1 }}
      />
      {/* Light background panel */}
      <div
        className="absolute inset-0 transition-opacity duration-[300ms] ease-in-out pointer-events-none"
        style={{
          background: `linear-gradient(to right, #f8fafc 0%, #e2e8f0 40%, rgba(226,232,240,0.7) 70%, rgba(226,232,240,0.4) 100%), url('/compass-bg.jpg') center/cover no-repeat`,
          opacity: isLight ? 1 : 0,
        }}
      />

      <div className="relative z-40 flex items-center justify-between px-6 lg:px-7 py-2.5 gap-4 overflow-visible">
        {/* Left: Unified Welcome + Interactive Student Switcher + Student ID */}
        <div className="relative z-50 min-w-0 shrink-0 overflow-visible" ref={dropdownRef}>
          {/* Line 1: Welcome Family */}
          <p
            className={`text-[12px] font-medium leading-tight tracking-[0.01em] transition-colors duration-[300ms] ease-in-out ${
              isLight ? "text-amber-700" : "text-[#DFC482]"
            }`}
          >
            Welcome,{" "}
            {parentContactId ? (
              <Link
                href={`/contacts/${parentContactId}`}
                className={`transition-colors ${
                  isLight
                    ? "hover:text-amber-900 hover:underline"
                    : "hover:text-[#F6DC9A] hover:underline"
                }`}
              >
                {displayName}
              </Link>
            ) : (
              <span>{displayName}</span>
            )}
          </p>

          {/* Line 2: Clickable Student Name + Gold Chevron Switcher */}
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
            className="group flex items-center gap-2 mt-[1px] text-left cursor-pointer focus:outline-none"
            title="Switch active student"
          >
            <h1
              className={`text-[22px] sm:text-[24px] font-semibold leading-[1.14] tracking-[0.01em] truncate transition-colors duration-200 ${
                isLight
                  ? "text-slate-900 group-hover:text-slate-700"
                  : "text-[#FAF6EC] group-hover:text-white drop-shadow-[0_1px_2px_rgba(2,8,18,0.55)]"
              }`}
              style={{ fontFamily: "'Playfair Display', 'Libre Baskerville', Georgia, serif" }}
            >
              {currentStudentFullName}
            </h1>
            <ChevronDown
              className={`h-[17px] w-[17px] mt-[3px] shrink-0 stroke-[1.9] transition-all duration-200 ${
                isLight
                  ? "text-amber-700 group-hover:text-amber-900"
                  : "text-[#E0C178] group-hover:text-[#F8DE98]"
              } ${dropdownOpen ? "rotate-180" : ""}`}
            />
          </button>

          {/* Line 3: Student ID */}
          {resolvedStudentId && (
            <p
              className={`text-[11px] font-normal leading-tight mt-[2px] tracking-[0.015em] transition-colors duration-[300ms] ease-in-out ${
                isLight ? "text-slate-500" : "text-[#96ACC4]"
              }`}
            >
              Student ID: {resolvedStudentId}
            </p>
          )}

          {/* Student Switcher Dropdown */}
          {dropdownOpen && (
            <div
              className={`absolute top-full mt-2.5 left-0 z-[999] w-72 rounded-2xl border shadow-2xl p-2 space-y-1 backdrop-blur-xl animate-in fade-in-50 zoom-in-95 ${
                isLight
                  ? "bg-white border-slate-200"
                  : "bg-[#07152B]/98 border-[#C5A059]/35 shadow-[0_18px_40px_rgba(0,0,0,0.78)]"
              }`}
            >
              <p
                className={`text-[10px] font-extrabold tracking-widest uppercase px-3 py-1.5 ${
                  isLight ? "text-slate-400" : "text-[#DFC482]/70"
                }`}
              >
                SELECT STUDENT
              </p>

              {/* Student Items List */}
              <div className="space-y-1">
                {availableStudents.map((st) => {
                  const isCurrent = String(st.id) === String(currentStudent.id);
                  const stInitials = `${st.firstName[0] || ""}${st.lastName[0] || ""}`.toUpperCase();

                  return (
                    <div
                      key={st.id}
                      onClick={() => handleStudentSelect(st)}
                      className={`rounded-xl p-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                        isCurrent
                          ? isLight
                            ? "border border-amber-500/40 bg-amber-50/70"
                            : "border border-[#DFC078]/45 bg-white/[0.05]"
                          : isLight
                            ? "border border-transparent hover:bg-slate-100"
                            : "border border-transparent hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                            isCurrent
                              ? isLight
                                ? "border border-amber-600 bg-amber-100 text-amber-800"
                                : "border border-[#E5C67E] bg-[#0C1F3D] text-[#F2D58E]"
                              : isLight
                                ? "border border-slate-300 bg-slate-100 text-slate-600"
                                : "border border-blue-400/30 bg-[#0C1F3D] text-blue-300"
                          }`}
                        >
                          {stInitials}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-bold truncate leading-tight ${
                              isCurrent
                                ? isLight
                                  ? "text-amber-800"
                                  : "text-[#F2D58E]"
                                : isLight
                                  ? "text-slate-800"
                                  : "text-white"
                            }`}
                          >
                            {st.firstName} {st.lastName}
                          </p>
                          <p
                            className={`text-[10px] leading-tight pt-0.5 ${
                              isLight ? "text-slate-500" : "text-blue-200/60"
                            }`}
                          >
                            ID: {st.studentIdNumber || st.id}
                          </p>
                        </div>
                      </div>

                      {isCurrent && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border ${
                              isLight
                                ? "bg-amber-100 text-amber-800 border-amber-300"
                                : "bg-[#E5C67E]/15 text-[#F2D58E] border-[#E5C67E]/25"
                            }`}
                          >
                            Viewing
                          </span>
                          <Check
                            className={`h-4 w-4 stroke-[3] ${
                              isLight ? "text-amber-700" : "text-[#F2D58E]"
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add Another Student Option */}
              <div className={`border-t pt-1 mt-1 ${isLight ? "border-slate-200" : "border-white/5"}`}>
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    if (onAddStudent) {
                      onAddStudent();
                    } else {
                      toast.info("Add Student flow initiated. Contact advocate or submit enrollment form.");
                    }
                  }}
                  className={`w-full rounded-xl p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    isLight ? "hover:bg-slate-100" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${
                      isLight
                        ? "border-blue-300 bg-blue-50 text-blue-600"
                        : "border-blue-400/30 bg-blue-500/10 text-blue-300"
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </div>
                  <div>
                    <p
                      className={`text-xs font-semibold leading-tight ${
                        isLight ? "text-blue-700" : "text-blue-300"
                      }`}
                    >
                      Add Another Student
                    </p>
                    <p
                      className={`text-[10px] leading-tight pt-0.5 ${
                        isLight ? "text-slate-500" : "text-blue-200/50"
                      }`}
                    >
                      Add a new student profile
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Machined Admiralty Header Actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {/* Upload Docs Button with 2 Choices Popover */}
          <div className="relative" ref={uploadMenuRef}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setUploadMenuOpen((prev) => !prev);
              }}
              className={
                isLight
                  ? "flex items-center gap-2 h-[38px] px-4 rounded-[9px] font-semibold text-[13px] transition-all cursor-pointer border bg-white hover:bg-slate-100 text-slate-800 border-slate-300 hover:border-slate-400 shadow-sm"
                  : "adm-header-btn flex items-center gap-2 font-medium text-[13px] tracking-[0.01em] cursor-pointer"
              }
              title="Add Documents to Secure Vault"
            >
              <UploadCloud
                className={`h-[17px] w-[17px] shrink-0 stroke-[1.85] ${
                  isLight ? "text-amber-600" : "text-[#E6C57A]"
                }`}
              />
              <span>Upload Docs</span>
              <ChevronDown
                className={`h-[14px] w-[14px] shrink-0 stroke-[2] transition-transform duration-200 ${
                  isLight ? "text-slate-500" : "text-[#DEC07A]"
                } ${uploadMenuOpen ? "rotate-180" : ""}`}
              />
            </button>

            {/* Popup Menu: 2 Simple Choices */}
            {uploadMenuOpen && (
              <div
                className={`absolute right-0 top-full mt-2.5 z-[999] w-72 rounded-2xl border shadow-2xl p-2 space-y-1 backdrop-blur-xl animate-in fade-in-50 zoom-in-95 ${
                  isLight
                    ? "bg-white border-slate-200"
                    : "bg-[#07152B]/98 border-[#C5A059]/35 shadow-[0_18px_40px_rgba(0,0,0,0.78)]"
                }`}
              >
                <p
                  className={`text-[10px] font-extrabold tracking-widest uppercase px-3 py-1.5 ${
                    isLight ? "text-slate-400" : "text-[#DFC482]/70"
                  }`}
                >
                  ADD DOCUMENTS
                </p>

                {/* Choice 1: Scan with Camera */}
                <button
                  type="button"
                  onClick={() => {
                    setUploadMenuOpen(false);
                    onScanWithCamera?.();
                  }}
                  className={`w-full rounded-xl p-2.5 flex items-center gap-3 text-left transition-all border border-transparent cursor-pointer group ${
                    isLight
                      ? "hover:bg-slate-100 hover:border-amber-500/30"
                      : "hover:bg-white/[0.06] hover:border-[#DFC078]/40"
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-inner">
                    <Camera className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-bold transition-colors ${
                        isLight
                          ? "text-slate-800 group-hover:text-amber-600"
                          : "text-white group-hover:text-[#F2D58E]"
                      }`}
                    >
                      Scan with Camera
                    </p>
                    <p
                      className={`text-[10px] leading-tight pt-0.5 ${
                        isLight ? "text-slate-500" : "text-blue-200/60"
                      }`}
                    >
                      Snap live photos of paper IEP pages
                    </p>
                  </div>
                </button>

                {/* Choice 2: Upload from Device */}
                <button
                  type="button"
                  onClick={() => {
                    setUploadMenuOpen(false);
                    if (onUploadFromDevice) {
                      onUploadFromDevice();
                    } else if (onUploadDocs) {
                      onUploadDocs();
                    }
                  }}
                  className={`w-full rounded-xl p-2.5 flex items-center gap-3 text-left transition-all border border-transparent cursor-pointer group ${
                    isLight
                      ? "hover:bg-slate-100 hover:border-blue-500/30"
                      : "hover:bg-white/[0.06] hover:border-blue-400/40"
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-400/30 text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-inner">
                    <HardDrive className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-bold transition-colors ${
                        isLight
                          ? "text-slate-800 group-hover:text-blue-600"
                          : "text-white group-hover:text-blue-300"
                      }`}
                    >
                      Upload from Device
                    </p>
                    <p
                      className={`text-[10px] leading-tight pt-0.5 ${
                        isLight ? "text-slate-500" : "text-blue-200/60"
                      }`}
                    >
                      Choose PDF, Word, or image files
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Schedule Meeting Button */}
          <button
            type="button"
            onClick={onOpenScheduler}
            className={
              isLight
                ? "flex items-center gap-2 h-[38px] px-4 rounded-[9px] font-semibold text-[13px] shadow-md transition-all cursor-pointer bg-amber-500 hover:bg-amber-600 text-white"
                : "adm-header-btn-primary flex items-center gap-2.5 font-semibold text-[13px] tracking-[0.01em] cursor-pointer"
            }
          >
            <Calendar
              className={`h-[16px] w-[16px] shrink-0 stroke-[1.9] ${
                isLight ? "text-white" : "text-[#F5CC6E]"
              }`}
            />
            <span>Schedule Meeting</span>
          </button>

          {/* User Avatar Circle */}
          <div className="relative group" ref={avatarMenuRef}>
            <button
              type="button"
              onClick={() => setAvatarMenuOpen((prev) => !prev)}
              aria-expanded={avatarMenuOpen}
              className={
                isLight
                  ? "w-[38px] h-[38px] rounded-full border flex items-center justify-center font-semibold text-[13px] transition-all shadow-sm cursor-pointer bg-amber-500/10 border-amber-500 text-amber-700 hover:bg-amber-500/20"
                  : "adm-header-avatar flex items-center justify-center font-semibold text-[13px] tracking-[0.03em] cursor-pointer"
              }
              title={displayName}
            >
              {initials}
            </button>

            {/* Dropdown Menu (opens on hover or click) */}
            <div
              className={`absolute right-0 top-full mt-2 w-44 border rounded-xl shadow-2xl transition-all z-50 p-1 backdrop-blur-xl ${
                avatarMenuOpen
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
              } ${
                isLight
                  ? "bg-white border-slate-200"
                  : "bg-[#07152B]/98 border-[#C5A059]/35 shadow-[0_18px_40px_rgba(0,0,0,0.78)]"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setAvatarMenuOpen(false);
                  onLogout();
                }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  isLight
                    ? "text-slate-700 hover:text-slate-900 hover:bg-slate-50"
                    : "text-white/75 hover:text-white hover:bg-white/10"
                }`}
              >
                <LogOut className="h-3.5 w-3.5 text-red-500" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
