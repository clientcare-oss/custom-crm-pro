import React, { useState } from "react";
import { Clock, Loader2, Play, Plus, Square } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WORK_TYPES } from "@/components/time-tracking/TimeTrackerFloatingWidget";
import { cn } from "@/lib/utils";

interface CroftyTimeTrackerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTimer: {
    workType: string;
    studentName?: string | null;
    startedAt?: string | Date | null;
  } | null | undefined;
  elapsedLabel: string;
  onStopTimer: () => void;
  isStoppingTimer: boolean;
}

/**
 * Preserved Advocate Time Tracker Dialog extracted cleanly for modular maintainability
 * inside the upgraded Crofty the Compass utility suite.
 */
export function CroftyTimeTrackerModal({
  open,
  onOpenChange,
  activeTimer,
  elapsedLabel,
  onStopTimer,
  isStoppingTimer,
}: CroftyTimeTrackerModalProps) {
  const [tab, setTab] = useState<"timer" | "manual">("timer");
  const [selectedWorkType, setSelectedWorkType] = useState<string>(WORK_TYPES[0]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [manualDuration, setManualDuration] = useState<string>("30");
  const [manualDate, setManualDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [notes, setNotes] = useState("");

  const utils = trpc.useUtils();
  const { data: contactsList = [] } = trpc.contacts.list.useQuery(undefined, {
    enabled: open,
  });

  const students = (contactsList as Array<{ id: number; firstName?: string | null; lastName?: string | null; jobTitle?: string | null; parentContactId?: number | null }>).filter(
    (c) => c.jobTitle === "Student" || !c.parentContactId
  );

  const startTimerMutation = trpc.timeTracking.startTimer.useMutation({
    onSuccess: () => {
      toast.success("Advocate timer started!");
      utils.timeTracking.getActiveTimer.invalidate();
      utils.metrics.getTimeWorkload.invalidate();
      onOpenChange(false);
      setNotes("");
    },
    onError: (err) => toast.error(err.message || "Failed to start timer"),
  });

  const logManualMutation = trpc.timeTracking.logManualTime.useMutation({
    onSuccess: () => {
      toast.success("Time entry logged successfully!");
      utils.timeTracking.getTimeEntries.invalidate();
      utils.metrics.getTimeWorkload.invalidate();
      utils.metrics.getSnapshot.invalidate();
      onOpenChange(false);
      setNotes("");
      setManualDuration("30");
    },
    onError: (err) => toast.error(err.message || "Failed to log time"),
  });

  const handleStartTimer = (e: React.FormEvent) => {
    e.preventDefault();
    startTimerMutation.mutate({
      workType: selectedWorkType,
      studentContactId:
        selectedStudentId && selectedStudentId !== "none" ? Number(selectedStudentId) : undefined,
      notes: notes.trim() || undefined,
    });
  };

  const handleLogManual = (e: React.FormEvent) => {
    e.preventDefault();
    const dur = parseInt(manualDuration, 10);
    if (isNaN(dur) || dur <= 0) {
      toast.error("Please enter a valid duration in minutes.");
      return;
    }
    logManualMutation.mutate({
      workType: selectedWorkType,
      studentContactId:
        selectedStudentId && selectedStudentId !== "none" ? Number(selectedStudentId) : undefined,
      durationMinutes: dur,
      entryDate: manualDate,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-[#05142B]/98 border border-[#C5A059]/65 text-[#FFF4D4] backdrop-blur-2xl shadow-2xl rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#FFE394] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#DFBE77]" />
            Advocate Time Tracking
          </DialogTitle>
          <DialogDescription className="text-xs text-[#C6B697]">
            Track live meeting hours or log past billable advocacy work.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 p-1 bg-[#020A17] border border-[#3A2C18] rounded-xl mt-1">
          <button
            type="button"
            onClick={() => setTab("timer")}
            className={cn(
              "flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5",
              tab === "timer"
                ? "bg-gradient-to-r from-[#DFBE77] to-[#B68C42] text-[#07162B] shadow-sm"
                : "text-[#C6B697] hover:text-white"
            )}
          >
            <Play className="w-3 h-3" />
            Live Stopwatch
          </button>
          <button
            type="button"
            onClick={() => setTab("manual")}
            className={cn(
              "flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5",
              tab === "manual"
                ? "bg-gradient-to-r from-[#DFBE77] to-[#B68C42] text-[#07162B] shadow-sm"
                : "text-[#C6B697] hover:text-white"
            )}
          >
            <Plus className="w-3 h-3" />
            Manual Log
          </button>
        </div>

        {tab === "timer" ? (
          <div className="space-y-4 pt-2">
            {activeTimer ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3 text-center">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  Timer in Progress
                </span>
                <div className="font-mono text-3xl font-extrabold text-emerald-300">
                  {elapsedLabel}
                </div>
                <div className="text-xs text-slate-300 space-y-0.5">
                  <p className="font-semibold text-white">{activeTimer.workType}</p>
                  {activeTimer.studentName && (
                    <p className="text-blue-200/70">Student: {activeTimer.studentName}</p>
                  )}
                </div>
                <Button
                  onClick={onStopTimer}
                  disabled={isStoppingTimer}
                  className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold h-9 rounded-xl shadow-md gap-1.5"
                >
                  {isStoppingTimer ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  )}
                  Stop &amp; Save Time Entry
                </Button>
              </div>
            ) : (
              <form onSubmit={handleStartTimer} className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-[#DFBE77]">Activity Type</Label>
                  <Select value={selectedWorkType} onValueChange={setSelectedWorkType}>
                    <SelectTrigger className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl">
                      <SelectValue placeholder="Select activity" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#06152B] border-[#5A4320] text-white max-h-56">
                      {WORK_TYPES.map((wt) => (
                        <SelectItem key={wt} value={wt} className="text-xs">
                          {wt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-[#DFBE77]">Student / Case</Label>
                  <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                    <SelectTrigger className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl">
                      <SelectValue placeholder="Optional: Select student case" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#06152B] border-[#5A4320] text-white max-h-56">
                      <SelectItem value="none" className="text-xs text-[#C6B697]">
                        (General / No specific student)
                      </SelectItem>
                      {students.map((st) => (
                        <SelectItem key={st.id} value={String(st.id)} className="text-xs">
                          {st.firstName} {st.lastName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-[#DFBE77]">Notes / Objective</Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Preparing for annual review IEP meeting"
                    rows={2}
                    className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl placeholder:text-[#A69371]/60"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onOpenChange(false)}
                    className="text-xs text-[#C6B697] hover:text-white"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={startTimerMutation.isPending}
                    className="h-8 px-4 text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl shadow-md gap-1.5"
                  >
                    {startTimerMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>Start Stopwatch</span>
                  </Button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={handleLogManual} className="space-y-3 pt-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#DFBE77]">Activity Type</Label>
              <Select value={selectedWorkType} onValueChange={setSelectedWorkType}>
                <SelectTrigger className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl">
                  <SelectValue placeholder="Select activity" />
                </SelectTrigger>
                <SelectContent className="bg-[#06152B] border-[#5A4320] text-white max-h-56">
                  {WORK_TYPES.map((wt) => (
                    <SelectItem key={wt} value={wt} className="text-xs">
                      {wt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-[#DFBE77]">Duration (Minutes)</Label>
                <Input
                  type="number"
                  value={manualDuration}
                  onChange={(e) => setManualDuration(e.target.value)}
                  min={1}
                  className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-[#DFBE77]">Date</Label>
                <Input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#DFBE77]">Student / Case</Label>
              <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                <SelectTrigger className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl">
                  <SelectValue placeholder="Optional: Select student case" />
                </SelectTrigger>
                <SelectContent className="bg-[#06152B] border-[#5A4320] text-white max-h-56">
                  <SelectItem value="none" className="text-xs text-[#C6B697]">
                    (General / No specific student)
                  </SelectItem>
                  {students.map((st) => (
                    <SelectItem key={st.id} value={String(st.id)} className="text-xs">
                      {st.firstName} {st.lastName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-[#DFBE77]">Notes / Details</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Conducted 45min IEP prep call with mother"
                rows={2}
                className="bg-[#020A17] border-[#4E3B1D] text-white text-xs rounded-xl placeholder:text-[#A69371]/60"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                className="text-xs text-[#C6B697] hover:text-white"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={logManualMutation.isPending}
                className="h-8 px-4 text-xs font-bold bg-gradient-to-r from-[#DFBE77] to-[#B68C42] text-[#07162B] rounded-xl shadow-md gap-1.5"
              >
                {logManualMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Save Time Entry</span>
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
