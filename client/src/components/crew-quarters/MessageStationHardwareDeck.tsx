import React from "react";
import { Loader2, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { useObservatoryRadio } from "@/contexts/ObservatoryRadioContext";

interface MessageStationHardwareDeckProps {
  mode: "chassis-overlay" | "mobile";
  hasUnread: boolean;
  canPrev: boolean;
  canNext: boolean;
  canSend: boolean;
  isSending: boolean;
  isRecordingVoice: boolean;
  isTranscribingVoice: boolean;
  onPrev: () => void;
  onNext: () => void;
  onReply: () => void;
  onEnterSend: () => void;
  onToggleVoiceMic: () => void;
}

export function MessageStationHardwareDeck({
  mode,
  hasUnread,
  canPrev,
  canNext,
  canSend,
  isSending,
  isRecordingVoice,
  isTranscribingVoice,
  onPrev,
  onNext,
  onReply,
  onEnterSend,
  onToggleVoiceMic,
}: MessageStationHardwareDeckProps) {
  let radio: ReturnType<typeof useObservatoryRadio> | null = null;
  try {
    radio = useObservatoryRadio();
  } catch {
    radio = null;
  }

  const radioActive = Boolean(radio && (radio.isPlaying || radio.hasActiveAmbiance));
  const radioMuted = Boolean(radio?.isMuted);

  const handleSpeakerClick = () => {
    if (!radio) return;
    if (radioActive) {
      radio.toggleMute();
      toast.info(radio.isMuted ? "Waypoint Radio audio unmuted" : "Waypoint Radio audio muted");
    } else {
      toast.info("Station speaker linked to Waypoint Focus Radio (currently standby)");
    }
  };

  if (mode === "chassis-overlay") {
    return (
      <>
        {/* Dual Indicator LEDs on Ribbed Strip */}
        <div className="vms-slot-rib-leds" aria-hidden="true">
          <span className="vms-led vms-led-blue" />
          <span
            className={`vms-led ${
              isRecordingVoice
                ? "vms-led-recording"
                : hasUnread
                ? "vms-led-violet"
                : "vms-led-off"
            }`}
          />
        </div>

        {/* Recessed Microphone — Wired to live Whisper voice dictation */}
        <button
          type="button"
          onClick={onToggleVoiceMic}
          disabled={isTranscribingVoice}
          className={`vms-slot-rib-mic ${
            isRecordingVoice ? "!bg-rose-500/25 !text-rose-300" : ""
          }`}
          title={
            isTranscribingVoice
              ? "Transcribing voice note..."
              : isRecordingVoice
              ? "Stop voice dictation"
              : "Dictate message via recessed microphone"
          }
          aria-label={isRecordingVoice ? "Stop voice dictation" : "Dictate message with microphone"}
          aria-pressed={isRecordingVoice}
        >
          {isTranscribingVoice ? (
            <Loader2 className="w-[1.35cqw] h-[1.35cqw] min-w-[14px] min-h-[14px] animate-spin text-[#93c5fd]" />
          ) : isRecordingVoice ? (
            <MicOff className="w-[1.35cqw] h-[1.35cqw] min-w-[14px] min-h-[14px]" />
          ) : (
            <Mic className="w-[1.35cqw] h-[1.35cqw] min-w-[14px] min-h-[14px]" />
          )}
        </button>

        {/* Perforated Speaker Grille Hotspot */}
        <button
          type="button"
          onClick={handleSpeakerClick}
          className="vms-slot-rib-speaker"
          title={
            radioActive
              ? radioMuted
                ? "Unmute Waypoint Radio speaker"
                : "Mute Waypoint Radio speaker"
              : "Station speaker grille (Waypoint Radio standby)"
          }
          aria-label={
            radioActive
              ? radioMuted
                ? "Unmute station audio"
                : "Mute station audio"
              : "Station speaker status"
          }
        >
          {radioActive && (
            <span className="sr-only">
              {radioMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </span>
          )}
        </button>

        {/* 4 Sloped Chamfered Tactile Hardware Keys over real physical keys */}
        <button
          type="button"
          onClick={onPrev}
          disabled={!canPrev}
          style={{ left: "11.7%", width: "17.8%" }}
          className="vms-slot-hw-key"
          title="Previous conversation in current inbox filter"
          aria-label="Previous conversation"
        >
          Prev
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          style={{ left: "31.6%", width: "17.4%" }}
          className="vms-slot-hw-key"
          title="Next conversation in current inbox filter"
          aria-label="Next conversation"
        >
          Next
        </button>

        <button
          type="button"
          onClick={onReply}
          style={{ left: "51.0%", width: "17.6%" }}
          className="vms-slot-hw-key"
          title="Focus message composer"
          aria-label="Reply and focus composer"
        >
          Reply
        </button>

        <button
          type="button"
          onClick={onEnterSend}
          disabled={!canSend || isSending}
          style={{ left: "70.6%", width: "17.8%" }}
          className="vms-slot-hw-key"
          title={canSend ? "Send message draft" : "Type a message to send"}
          aria-label="Enter to send message"
        >
          {isSending ? "Sending..." : "Enter"}
        </button>
      </>
    );
  }

  // Compact Mobile / Narrow Hardware Deck
  return (
    <div className="vms-mobile-deck">
      <div className="vms-mobile-rib">
        <div className="vms-ribbed-grooves" aria-hidden="true" />
        <span className="vms-led vms-led-blue" aria-hidden="true" />
        <span
          aria-hidden="true"
          className={`vms-led ${
            isRecordingVoice
              ? "vms-led-recording"
              : hasUnread
              ? "vms-led-violet"
              : "vms-led-off"
          }`}
        />
        <button
          type="button"
          onClick={onToggleVoiceMic}
          disabled={isTranscribingVoice}
          className={`p-0.5 rounded cursor-pointer ${
            isRecordingVoice ? "text-rose-400" : "text-[#c8d4ec] hover:text-white"
          }`}
          aria-label={isRecordingVoice ? "Stop voice dictation" : "Dictate message with microphone"}
        >
          {isTranscribingVoice ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isRecordingVoice ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={handleSpeakerClick}
          className="vms-speaker-grille"
          aria-label="Station speaker status"
        />
      </div>

      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Message Station hardware keys">
        <button type="button" onClick={onPrev} disabled={!canPrev} className="vms-tactile-key">
          Prev
        </button>
        <button type="button" onClick={onNext} disabled={!canNext} className="vms-tactile-key">
          Next
        </button>
        <button type="button" onClick={onReply} className="vms-tactile-key">
          Reply
        </button>
        <button
          type="button"
          onClick={onEnterSend}
          disabled={!canSend || isSending}
          className="vms-tactile-key"
        >
          {isSending ? "..." : "Enter"}
        </button>
      </div>
    </div>
  );
}
