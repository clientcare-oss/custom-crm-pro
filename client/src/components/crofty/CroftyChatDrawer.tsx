import React, { useEffect, useRef, useState } from "react";
import {
  Loader2,
  PanelRightClose,
  RotateCcw,
  Send,
  ShieldCheck,
  User,
  Volume2,
  X,
} from "lucide-react";
import { Streamdown } from "streamdown";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useCrofty } from "@/contexts/CroftyContext";
import { cn } from "@/lib/utils";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const FALLBACK_PROMPTS = [
  "What should I work on first?",
  "What meetings do I have today?",
  "What tasks are overdue?",
  "Summarize my open tasks",
];

/**
 * Upgraded "Ask Crofty" Docked Conversation Panel.
 * Preserves the full live CRM-backed `trpc.ai.chat` engine while upgrading it with
 * Waypoint Admiralty Realism styling, docked side-panel workspace ergonomics,
 * sanitized live screen/workflow context, AI policy awareness, and optional voice playback.
 */
export function CroftyChatDrawer() {
  const {
    activePage,
    directive,
    prefs,
    chatSeedPrompt,
    clearChatSeedPrompt,
    setChatOpen,
    buildSanitizedAiContext,
    voiceSupported,
    repeatSpeech,
  } = useCrofty();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activePolicyBadge, setActivePolicyBadge] = useState<string | null>(
    directive.aiPolicyMode ?? null
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const chatMutation = trpc.ai.chat.useMutation();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Welcome message scoped to the current page & workflow (concise, warm, non-overwhelming)
  useEffect(() => {
    if (prefs.chatOpen && messages.length === 0) {
      const studentSuffix = directive.student?.displayName
        ? ` for **${directive.student.displayName.split(" ")[0]}**`
        : "";
      setMessages([
        {
          role: "assistant",
          content: `Hi! I'm **Crofty the Compass**. You're on **${activePage.name}** (\`${activePage.id}\`)${studentSuffix}. Ask me about your next step, live tasks, today's schedule, or anything holding up this workflow.`,
        },
      ]);
    }
  }, [prefs.chatOpen, messages.length, activePage.id, activePage.name, directive.student?.displayName]);

  const sendMessage = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isLoading) return;
    setInput("");
    const nextHistory: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(nextHistory);
    setIsLoading(true);
    try {
      const result = await chatMutation.mutateAsync({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        croftyContext: buildSanitizedAiContext("ask"),
      });
      if (result.aiPolicyMode) {
        setActivePolicyBadge(result.aiPolicyMode);
      }
      setMessages((prev) => [...prev, { role: "assistant", content: result.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "I hit a snag reaching the assistant right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-send seeded prompt when triggered from "I'm Stuck" -> "Ask Crofty"
  useEffect(() => {
    if (prefs.chatOpen && chatSeedPrompt && !isLoading) {
      const prompt = chatSeedPrompt;
      clearChatSeedPrompt();
      void sendMessage(prompt);
    }
  }, [prefs.chatOpen, chatSeedPrompt, isLoading, clearChatSeedPrompt]);

  if (!prefs.chatOpen) return null;

  const quickPrompts =
    directive.suggestedQuestions && directive.suggestedQuestions.length > 0
      ? directive.suggestedQuestions
      : FALLBACK_PROMPTS;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleReadAloud = (text: string) => {
    if (!voiceSupported || typeof window === "undefined" || !("speechSynthesis" in window)) {
      repeatSpeech();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*_`#>-]/g, " ").replace(/\s+/g, " ").trim();
      const utt = new SpeechSynthesisUtterance(plain);
      utt.rate = 1.02;
      window.speechSynthesis.speak(utt);
    } catch {
      // ignore
    }
  };

  return (
    <aside
      aria-label="Ask Crofty Conversation Panel"
      className={cn(
        "wp-crofty-brass-frame fixed right-3 top-14 bottom-[106px] z-50",
        "w-[392px] max-w-[calc(100vw-1.5rem)] rounded-2xl flex flex-col overflow-hidden",
        "animate-in fade-in slide-in-from-right-4 duration-200"
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-[#5A4320]/75 bg-gradient-to-r from-[#0C213E] via-[#07162B] to-[#051022] px-3.5 py-2.5">
        <img
          src="/assets/crofty/crofty-badge.png"
          alt="Crofty"
          draggable={false}
          className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3
              className="truncate text-[14.5px] font-bold text-[#FFF4D4]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Ask Crofty
            </h3>
            <span className="rounded border border-[#8C6D3B]/70 bg-[#020A17] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#FFE394]">
              {activePage.id}
            </span>
          </div>
          <p className="truncate text-[11px] text-[#C6B697]">
            {directive.pageName}
            {directive.operatingMode ? ` · ${directive.operatingMode.replace(/_/g, " ")}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 1 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Start a fresh conversation"
              aria-label="Clear conversation"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#4E3B1D] bg-[#040E1D] text-[#C6B697] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            title="Collapse Ask Crofty and continue working"
            aria-label="Collapse Ask Crofty"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#4E3B1D] bg-[#040E1D] text-[#C6B697] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            title="Close Ask Crofty"
            aria-label="Close Ask Crofty"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#4E3B1D] bg-[#040E1D] text-[#C6B697] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Context & Policy Strip */}
      {(activePolicyBadge === "local_only_ai" || directive.student?.caseId) && (
        <div className="flex items-center justify-between gap-2 border-b border-[#3A2C18]/75 bg-[#030C1A] px-3.5 py-1.5 text-[10.5px] text-[#C6B697]">
          <span className="truncate">
            {directive.student?.caseId ? `Case ${directive.student.caseId}` : directive.workflowId}
          </span>
          {activePolicyBadge === "local_only_ai" && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/60 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-emerald-300 shrink-0">
              <ShieldCheck className="h-3 w-3" />
              LOCAL-ONLY AI
            </span>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#040E1E]/85">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={cn("flex gap-2", msg.role === "user" ? "justify-end" : "justify-start")}
          >
            {msg.role === "assistant" && (
              <img
                src="/assets/crofty/crofty-badge.png"
                alt=""
                draggable={false}
                className="mt-0.5 h-7 w-7 shrink-0 object-contain"
              />
            )}
            <div
              className={cn(
                "max-w-[84%] rounded-xl px-3 py-2 text-xs leading-relaxed",
                msg.role === "user"
                  ? "bg-gradient-to-b from-[#134E8E] to-[#0B325E] border border-[#56C8FF]/45 text-white rounded-br-sm shadow-sm"
                  : "bg-[#091A33] border border-[#5B4521]/75 text-[#F6ECDA] rounded-bl-sm shadow-sm"
              )}
            >
              {msg.role === "assistant" ? (
                <div>
                  <div className="prose prose-sm prose-invert max-w-none text-xs [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                    <Streamdown>{msg.content}</Streamdown>
                  </div>
                  {voiceSupported && (
                    <div className="mt-1.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleReadAloud(msg.content)}
                        title="Read response aloud"
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#C6B697] hover:bg-white/10 hover:text-[#FFE394] cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>Listen</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              )}
            </div>
            {msg.role === "user" && (
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#56C8FF]/45 bg-[#0D3B6E] text-white">
                <User className="h-3.5 w-3.5" />
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex gap-2 justify-start">
            <img
              src="/assets/crofty/crofty-badge.png"
              alt=""
              draggable={false}
              className="h-7 w-7 shrink-0 object-contain"
            />
            <div className="rounded-xl rounded-bl-sm border border-[#5B4521]/75 bg-[#091A33] px-3 py-2">
              <div className="flex h-4 items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-300/80 animate-bounce [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-sky-300/80 animate-bounce [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-sky-300/80 animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Contextual Quick Prompts */}
      {messages.length <= 1 && (
        <div className="flex flex-wrap gap-1.5 border-t border-[#3A2C18]/60 bg-[#051123] px-3 py-2">
          {quickPrompts.slice(0, 4).map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => void sendMessage(p)}
              className="rounded-full border border-[#6E5327]/80 bg-[#0A1C36] hover:border-[#C5A059] hover:text-[#FFF4D4] px-2.5 py-1 text-[11px] text-[#DECBA4] transition-colors cursor-pointer"
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-[#5A4320]/75 bg-[#040D1B] px-3 pb-2.5 pt-2">
        <div className="flex items-end gap-2">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Crofty about your next step, cases, IEP meetings, or tasks..."
            className="min-h-[40px] max-h-[112px] resize-none rounded-xl border-[#5B4521] bg-[#020A17] text-xs text-[#FFF4D4] placeholder:text-[#A69371]/70 focus-visible:ring-sky-400/70"
            rows={1}
            disabled={isLoading}
          />
          <Button
            size="icon"
            className="h-9 w-9 shrink-0 rounded-xl border border-[#FFE394]/50 bg-gradient-to-b from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] hover:brightness-110 cursor-pointer shadow-md"
            onClick={() => void sendMessage()}
            disabled={!input.trim() || isLoading}
            aria-label="Send message to Crofty"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-[#A69371]">
          Crofty reads your authorized live tasks, calendar &amp; current workflow state
        </p>
      </div>
    </aside>
  );
}
