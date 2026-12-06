import React, { useState } from "react";
import { Send, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface AddStudentPlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  familyTitle: string;
}

/**
 * Admiralty-themed dialog allowing single-student families to request
 * adding another student to their Waypoint Advocates family plan.
 */
export function AddStudentPlanDialog({
  open,
  onOpenChange,
  familyTitle,
}: AddStudentPlanDialogProps) {
  const [firstName, setFirstName] = useState("");
  const [ageOrGrade, setAgeOrGrade] = useState("");
  const [school, setSchool] = useState("");
  const [notes, setNotes] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = firstName.trim();
    if (!trimmed) {
      toast.error("Please enter your student's first name.");
      return;
    }
    toast.success(`Request received for ${trimmed}`, {
      description:
        "Your Lead Special Education Advocate has been notified to add this student to your family plan.",
    });
    setFirstName("");
    setAgeOrGrade("");
    setSchool("");
    setNotes("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gradient-to-b from-[#0b213d] via-[#07182f] to-[#041020] border border-[#C5A059]/45 text-white max-w-md shadow-[0_24px_60px_rgba(0,4,14,0.9)] rounded-2xl p-6">
        <DialogHeader className="border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0e2a4c] border border-[#C5A059]/50 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5 text-[#e6cd98]" />
            </div>
            <div>
              <DialogTitle
                className="text-xl font-medium text-[#e6cd98]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Add a Student to Your Plan
              </DialogTitle>
              <DialogDescription className="text-xs text-[#b4cee6] mt-0.5">
                Share a few details and your advocate will link their student dossier under{" "}
                {familyTitle}.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div>
            <label
              htmlFor="mech-add-student-first-name"
              className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
            >
              Student First Name
            </label>
            <input
              id="mech-add-student-first-name"
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="e.g., Nora"
              className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="mech-add-student-age"
                className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
              >
                Age or Grade
              </label>
              <input
                id="mech-add-student-age"
                type="text"
                value={ageOrGrade}
                onChange={(e) => setAgeOrGrade(e.target.value)}
                placeholder="e.g., Age 11 · 5th Grade"
                className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98]"
              />
            </div>
            <div>
              <label
                htmlFor="mech-add-student-school"
                className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
              >
                School (Optional)
              </label>
              <input
                id="mech-add-student-school"
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="Current school name"
                className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="mech-add-student-notes"
              className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
            >
              Plan Type or Notes (Optional)
            </label>
            <textarea
              id="mech-add-student-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="IEP, 504 Plan, or initial evaluation needs..."
              className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="text-[#b4cee6] hover:text-white hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border border-[#FFE394]/60 hover:brightness-110 cursor-pointer gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Request to Advocate</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default AddStudentPlanDialog;
