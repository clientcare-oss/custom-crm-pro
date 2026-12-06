import React from "react";
import { resolveStudentAgeLine } from "./familyHeaderHelpers";
import type { MechanicalStudentProfileRecord } from "./studentProfileMapper";

export interface StudentSelectorTrayProps {
  trayRef: React.RefObject<HTMLDivElement | null>;
  students: MechanicalStudentProfileRecord[];
  committedId: string;
  pressedBtnId: string | null;
  activeStudentAge: string;
  buttonRefs: React.MutableRefObject<Record<string, HTMLButtonElement | null>>;
  onPressStudent: (studentId: string) => void;
  onButtonKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => void;
  onOpenAddStudent: () => void;
}

/**
 * Connected top navy button tray housing the accessible student selector tablist.
 * Buttons remain stationary; pressing a different student gives shallow tactile
 * press/release feedback while the gold bezel transfers on the arrival frame.
 */
export function StudentSelectorTray({
  trayRef,
  students,
  committedId,
  pressedBtnId,
  activeStudentAge,
  buttonRefs,
  onPressStudent,
  onButtonKeyDown,
  onOpenAddStudent,
}: StudentSelectorTrayProps) {
  const isSingleStudent = students.length === 1;
  const gridColsStyle: React.CSSProperties = isSingleStudent
    ? { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.15fr)" }
    : { gridTemplateColumns: `repeat(${Math.min(5, students.length)}, minmax(0, 1fr))` };

  return (
    <div ref={trayRef} className="adm-mech-tray">
      <div
        role="tablist"
        aria-label="Choose a student to view their portal"
        data-testid="family-student-switcher-dock"
        className="adm-mech-tablist"
        style={gridColsStyle}
      >
        {students.map((student, idx) => {
          const id = String(student.id);
          const isSelected = id === committedId;
          const isPressed = id === pressedBtnId;
          const firstName = (student.firstName || "Student").trim();
          const fullName = `${firstName} ${student.lastName || ""}`.trim();
          const ageLine = resolveStudentAgeLine(
            student,
            isSelected ? activeStudentAge : undefined
          );

          return (
            <button
              key={id}
              ref={(el) => {
                buttonRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              data-testid={`family-student-tile-${id}`}
              data-active={isSelected ? "true" : "false"}
              onClick={() => onPressStudent(id)}
              onKeyDown={(e) => onButtonKeyDown(e, idx)}
              title={`View ${fullName}'s portal`}
              className={`adm-mech-btn ${isSelected ? "adm-mech-btn--active" : ""} ${
                isPressed ? "adm-mech-btn--pressed" : ""
              }`}
            >
              <span className="adm-mech-btn-name">{firstName}</span>
              {ageLine && <span className="adm-mech-btn-age">{ageLine}</span>}
            </button>
          );
        })}

        {isSingleStudent && (
          <button
            type="button"
            data-testid="family-add-student-tile"
            onClick={onOpenAddStudent}
            className="adm-mech-btn adm-mech-btn-add"
          >
            <img
              src="/assets/portal-students/family-brass-plus.png?v=1"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="w-5 h-5 object-contain shrink-0"
            />
            <span className="adm-mech-btn-name text-[17px]">Add student to your plan</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default StudentSelectorTray;
