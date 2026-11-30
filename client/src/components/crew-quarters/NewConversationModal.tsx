import React, { useState } from "react";
import { GraduationCap, Loader2, MessageSquarePlus, User, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface EmployeeOption {
  id: number;
  name: string;
  role: string;
  jobTitle?: string;
  isCurrentUser?: boolean;
}

interface StudentOption {
  id: number;
  firstName?: string | null;
  lastName?: string | null;
}

interface NewConversationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: EmployeeOption[];
  students: StudentOption[];
  currentUserId: number;
  onConversationOpened: (conversationId: number) => void;
}

export function NewConversationModal({
  open,
  onOpenChange,
  employees,
  students,
  currentUserId,
  onConversationOpened,
}: NewConversationModalProps) {
  const [mode, setMode] = useState<"dm" | "group" | "case">("dm");
  const [targetUserId, setTargetUserId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [studentId, setStudentId] = useState("");

  const utils = trpc.useUtils();
  const peers = employees.filter((e) => !e.isCurrentUser && Number(e.id) !== currentUserId);

  const directMutation = trpc.crewMessages.getOrCreateDirect.useMutation({
    onSuccess: (conv) => {
      utils.crewMessages.listConversations.invalidate();
      onOpenChange(false);
      if (conv?.conversationId) onConversationOpened(Number(conv.conversationId));
    },
    onError: (err) => toast.error(err.message || "Could not open direct message"),
  });

  const groupMutation = trpc.crewMessages.createGroup.useMutation({
    onSuccess: (conv) => {
      utils.crewMessages.listConversations.invalidate();
      setGroupName("");
      setSelectedGroupIds([]);
      onOpenChange(false);
      if (conv?.conversationId) onConversationOpened(Number(conv.conversationId));
      toast.success("Team group created");
    },
    onError: (err) => toast.error(err.message || "Could not create group conversation"),
  });

  const caseMutation = trpc.crewMessages.getOrCreateCaseThread.useMutation({
    onSuccess: (conv) => {
      utils.crewMessages.listConversations.invalidate();
      onOpenChange(false);
      if (conv?.conversationId) onConversationOpened(Number(conv.conversationId));
    },
    onError: (err) => toast.error(err.message || "Could not open student case thread"),
  });

  const isBusy = directMutation.isPending || groupMutation.isPending || caseMutation.isPending;

  const toggleGroupMember = (id: number) => {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "dm") {
      const uid = Number(targetUserId || peers[0]?.id || 0);
      if (!uid) {
        toast.error("Select an active employee to message.");
        return;
      }
      directMutation.mutate({ targetUserId: uid });
      return;
    }

    if (mode === "group") {
      const trimmed = groupName.trim();
      if (!trimmed) {
        toast.error("Enter a name for the team group.");
        return;
      }
      groupMutation.mutate({
        name: trimmed,
        memberUserIds: selectedGroupIds.length > 0 ? selectedGroupIds : peers.slice(0, 2).map((p) => p.id),
      });
      return;
    }

    const sid = Number(studentId || students[0]?.id || 0);
    if (!sid) {
      toast.error("Select a student record.");
      return;
    }
    caseMutation.mutate({ studentContactId: sid });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gradient-to-b from-[#091533] via-[#050e24] to-[#020818] border border-[#4e6aa8]/55 text-[#f2efe4] rounded-xl max-w-md w-[94vw] sm:w-full max-h-[85vh] flex flex-col p-5 shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        <DialogHeader className="shrink-0 pb-3 border-b border-[#384d80]/45">
          <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-[#93c5fd]" />
            New Message
          </DialogTitle>
          <DialogDescription className="text-xs text-[#9cb0d4]">
            Start a direct message, team group, or internal student case thread.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto space-y-3.5 py-3 pr-1 text-xs">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["dm", "Direct", User],
                  ["group", "Team Group", Users],
                  ["case", "Case Thread", GraduationCap],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-all ${
                    mode === id
                      ? "bg-[#2563eb] border-[#93c5fd]/75 text-white shadow"
                      : "bg-[#040a1c] border-[#384d80]/45 text-[#9eb1d4] hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {mode === "dm" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#cbd8f2]">Select Teammate</Label>
                {peers.length === 0 ? (
                  <p className="text-[#8ea2c8] text-xs py-2">
                    No additional active staff accounts are available yet.
                  </p>
                ) : (
                  <Select
                    value={targetUserId || String(peers[0].id)}
                    onValueChange={setTargetUserId}
                  >
                    <SelectTrigger className="bg-[#03091a] border-[#455f99]/55 text-white text-xs rounded-lg">
                      <SelectValue placeholder="Choose active employee" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#07132f] border-[#455f99]/55 text-white">
                      {peers.map((emp) => (
                        <SelectItem key={emp.id} value={String(emp.id)} className="text-xs">
                          {emp.name} ({emp.jobTitle || emp.role})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {mode === "group" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[#cbd8f2]">Group Name</Label>
                  <Input
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="e.g. Cobb IEP Prep, Intake Ops..."
                    className="bg-[#03091a] border-[#455f99]/55 text-white text-xs rounded-lg"
                  />
                </div>
                {peers.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#cbd8f2]">Add Teammates</Label>
                    <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg bg-[#03091a] border border-[#384d80]/50 p-2">
                      {peers.map((emp) => {
                        const checked = selectedGroupIds.includes(emp.id);
                        return (
                          <label
                            key={emp.id}
                            className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-white/5 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleGroupMember(emp.id)}
                              className="rounded border-[#4a639c]"
                            />
                            <span className="text-[#eef2fa] truncate">{emp.name}</span>
                            <span className="text-[10.5px] text-[#7f93ba] truncate ml-auto">
                              {emp.role}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {mode === "case" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#cbd8f2]">Select Student Record</Label>
                {students.length === 0 ? (
                  <p className="text-[#8ea2c8] text-xs py-2">No student records found.</p>
                ) : (
                  <Select
                    value={studentId || String(students[0].id)}
                    onValueChange={setStudentId}
                  >
                    <SelectTrigger className="bg-[#03091a] border-[#455f99]/55 text-white text-xs rounded-lg">
                      <SelectValue placeholder="Choose student record" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#07132f] border-[#455f99]/55 text-white max-h-56">
                      {students.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)} className="text-xs">
                          {[s.firstName, s.lastName].filter(Boolean).join(" ") || `Student #${s.id}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 pt-3 border-t border-[#384d80]/45 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs text-[#9cb0d4] hover:text-white h-8"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isBusy}
              className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold rounded-lg px-4 h-8 text-xs cursor-pointer"
            >
              {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Open Conversation
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
