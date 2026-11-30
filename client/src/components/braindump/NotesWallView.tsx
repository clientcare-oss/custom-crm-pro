import React, { useState, useRef, useCallback } from "react";
import { BrainItem } from "./types";
import StickyNote from "./StickyNote";
import type { TakeActionType } from "./TakeActionMenu";
import {
  Zap,
  Image as ImageIcon,
  Mic,
  MicOff,
  Loader2,
  Send,
  Users,
  Clock,
  Archive,
  CheckCircle2,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { uploadImageFile } from "./uploadImage";

interface NotesWallViewProps {
  notes: BrainItem[];
  selectedNote: BrainItem | null;
  summaryCounts: {
    total: number;
    pinned: number;
    inProgress: number;
    done: number;
    notStarted: number;
  };
  onNoteClick: (note: BrainItem) => void;
  onSelectNote: (note: BrainItem) => void;
  onTogglePin: (note: BrainItem) => void;
  onQuickAdd: (title: string, category?: string) => Promise<{ id: number } | undefined>;
  onTakeActionClick: (action: Exclude<TakeActionType, "choose">) => void;
  isQuickAdding?: boolean;
}

export default function NotesWallView({
  notes,
  selectedNote,
  summaryCounts,
  onNoteClick,
  onSelectNote,
  onTogglePin,
  onQuickAdd,
  onTakeActionClick,
  isQuickAdding = false,
}: NotesWallViewProps) {
  const [quickText, setQuickText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const attachImageMutation = trpc.brainDumpImages.upload.useMutation({
    onError: (err) => toast.error(err.message || "Could not attach image to idea"),
  });

  const transcribeMutation = trpc.voice.transcribe.useMutation({
    onSuccess: (data) => {
      if (data.text) {
        setQuickText((prev) => (prev ? `${prev} ${data.text}` : data.text));
      }
      setIsUploading(false);
      setIsRecording(false);
    },
    onError: (err) => {
      toast.error(`Transcription failed: ${err.message}`);
      setIsUploading(false);
      setIsRecording(false);
    },
  });

  const startVoiceRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (blob.size === 0) return;
        setIsUploading(true);
        const arrayBuffer = await blob.arrayBuffer();
        const base64 = btoa(
          new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
        );
        await transcribeMutation.mutateAsync({
          audioBase64: base64,
          mimeType: "audio/webm",
        });
      };
      recorder.start(250);
      setIsRecording(true);
    } catch {
      toast.error("Microphone access denied or unavailable.");
      setIsRecording(false);
    }
  }, [transcribeMutation]);

  const stopVoiceRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const handleQuickSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = quickText.trim();
    if (!text) return;
    try {
      await onQuickAdd(text);
      setQuickText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add idea");
    }
  };

  const handleCaptureImageFile = async (file: File) => {
    const toastId = toast.loading("Capturing image idea...");
    try {
      const url = await uploadImageFile(file);
      const title =
        quickText.trim() ||
        `Image Idea — ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
      const created = await onQuickAdd(title, "Resources");
      if (created?.id) {
        await attachImageMutation.mutateAsync({
          brainDumpItemId: created.id,
          imageUrl: url,
        });
      }
      setQuickText("");
      toast.success("Image idea pinned to board!", { id: toastId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload image", { id: toastId });
    }
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await handleCaptureImageFile(files[0]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await handleCaptureImageFile(file);
          return;
        }
      }
    }
  };

  return (
    <div className="w-full flex flex-col">
      {/* ── Photorealistic Dark Walnut-Framed Corkboard Stage ─────────────── */}
      <div className="wp-ideas-cork-stage">
        <div className="wp-ideas-cork-scroll">
          {notes.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[380px] text-center p-6">
              <div
                style={{ transform: "rotate(-1.2deg)" }}
                className="wp-sticky-paper max-w-xs w-full !min-h-[168px] text-left"
              >
                <p className="wp-sticky-handwriting text-lg">
                  Your corkboard is ready for fresh ideas.
                </p>
                <p className="wp-sticky-body-hand mt-2">
                  Click <strong>+ Add Idea</strong> above or type in <strong>Quick Capture</strong> below to pin your first sticky note!
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-5 gap-y-7 items-start">
              {notes.map((note, index) => (
                <StickyNote
                  key={note.id}
                  note={note}
                  index={index}
                  isSelected={selectedNote?.id === note.id}
                  onClick={onNoteClick}
                  onSelectForAction={onSelectNote}
                  onTogglePin={onTogglePin}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Bottom Operational Studio Dock (Quick Capture · Take Action · Summary) ── */}
      <div className="wp-ideas-dock">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Panel 1: ⚡ Quick Capture (Cols 1-5) */}
          <div className="wp-ideas-dock-card lg:col-span-5 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#e9edf5]">
                <Zap className="w-3.5 h-3.5 text-[#f3c155] fill-[#f3c155]" />
                <span>Quick Capture</span>
              </span>
              <span className="text-[10.5px] text-[#788ca8] hidden sm:inline">
                Enter to pin · Ctrl+V pastes screenshot
              </span>
            </div>

            <form onSubmit={handleQuickSubmit} className="flex items-center gap-2 w-full">
              <div className="relative flex-1 flex items-center bg-[#080e19] border border-[#2a3852] rounded-xl px-3 h-10 focus-within:border-[#f3c155]/75 transition-colors">
                <input
                  type="text"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  onPaste={handlePaste}
                  placeholder="Type an idea, record audio, or paste an image..."
                  className="w-full bg-transparent text-[12.5px] text-[#eef3fa] placeholder:text-[#6f83a0] outline-none pr-16"
                />

                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e.target.files)}
                  className="hidden"
                />

                <div className="absolute right-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-1.5 rounded-lg text-[#94a8c5] hover:text-[#f5c75d] hover:bg-white/5 cursor-pointer transition-colors"
                    title="Attach screenshot or image"
                    aria-label="Attach image"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                    disabled={isUploading}
                    className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                      isRecording
                        ? "text-rose-400 bg-rose-500/15 animate-pulse"
                        : "text-[#94a8c5] hover:text-[#f5c75d] hover:bg-white/5"
                    }`}
                    title={isRecording ? "Stop voice recording" : "Record voice idea"}
                    aria-label={isRecording ? "Stop recording" : "Record voice idea"}
                  >
                    {isUploading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#f5c75d]" />
                    ) : isRecording ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={!quickText.trim() || isQuickAdding}
                className="wp-ideas-add-btn !h-10 !px-5 !rounded-xl !text-[12.5px] shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isQuickAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add"}
              </button>
            </form>
          </div>

          {/* Panel 2: ⚡ Take Action (Cols 6-10) */}
          <div className="wp-ideas-dock-card lg:col-span-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#e9edf5]">
                <Zap className="w-3.5 h-3.5 text-[#f3c155] fill-[#f3c155]" />
                <span>Take Action</span>
              </span>
              {selectedNote && (
                <span className="text-[10.5px] text-[#9eb2ce] truncate max-w-[210px]" title={selectedNote.title}>
                  Active: <strong className="text-[#f3c65f] font-semibold">{selectedNote.title}</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => onTakeActionClick("my_tasks")}
                className="wp-ideas-action-tile"
                title="Convert active idea into a task in My Tasks"
              >
                <CheckCircle2 className="w-4 h-4 text-[#a8bad4]" />
                <span>Add to<br />My Tasks</span>
              </button>

              <button
                type="button"
                onClick={() => onTakeActionClick("recommend")}
                className="wp-ideas-action-tile"
                title="Recommend task to a teammate via Crew Messages"
              >
                <Send className="w-4 h-4 text-[#a8bad4]" />
                <span>Recommend<br />Task</span>
              </button>

              <button
                type="button"
                onClick={() => onTakeActionClick("assign")}
                className="wp-ideas-action-tile"
                title="Directly assign task to a team member"
              >
                <Users className="w-4 h-4 text-[#a8bad4]" />
                <span>Assign<br />Task</span>
              </button>

              <button
                type="button"
                onClick={() => onTakeActionClick("bring_up")}
                className="wp-ideas-action-tile"
                title="Set a Bring Up Later reminder date"
              >
                <Clock className="w-4 h-4 text-[#a8bad4]" />
                <span>Bring Up<br />Later</span>
              </button>

              <button
                type="button"
                onClick={() => onTakeActionClick("archive")}
                className="wp-ideas-action-tile hover:!border-rose-400/50"
                title="Archive active idea"
              >
                <Archive className="w-4 h-4 text-[#a8bad4]" />
                <span>Archive</span>
              </button>
            </div>
          </div>

          {/* Panel 3: Summary (Cols 11-12) */}
          <div className="wp-ideas-dock-card lg:col-span-2 flex flex-col justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#e9edf5]">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#8ea5c6]" />
              <span>Summary</span>
            </div>

            <div className="space-y-1 text-[11.5px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#a7b8d0]">
                  <span className="w-2 h-2 rounded-full bg-[#e67e22]" />
                  Total
                </span>
                <span className="font-mono font-bold text-[#f2f6fc] tabular-nums">
                  {summaryCounts.total}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#a7b8d0]">
                  <span className="w-2 h-2 rounded-full bg-[#f0b429]" />
                  Pinned
                </span>
                <span className="font-mono font-bold text-[#f2f6fc] tabular-nums">
                  {summaryCounts.pinned}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#a7b8d0]">
                  <span className="w-2 h-2 rounded-full bg-[#3b82f6]" />
                  In Progress
                </span>
                <span className="font-mono font-bold text-[#f2f6fc] tabular-nums">
                  {summaryCounts.inProgress}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#a7b8d0]">
                  <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                  Done
                </span>
                <span className="font-mono font-bold text-[#f2f6fc] tabular-nums">
                  {summaryCounts.done}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
