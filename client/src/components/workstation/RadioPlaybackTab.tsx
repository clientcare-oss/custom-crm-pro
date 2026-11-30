import React, { useState, useEffect } from "react";
import { Repeat, Volume2, Sliders, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  DEFAULT_WAYPOINT_RADIO_SETTINGS,
  type WaypointRadioSettings,
} from "@shared/waypointRadio";
import { useObservatoryRadio } from "@/contexts/ObservatoryRadioContext";

interface PlaybackTabProps {
  settings: WaypointRadioSettings;
  onLibraryChanged: () => void;
}

export function RadioPlaybackTab({ settings, onLibraryChanged }: PlaybackTabProps) {
  const { setAmbianceVolume } = useObservatoryRadio();
  const [draft, setDraft] = useState<WaypointRadioSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  const updateSettingsMutation = trpc.waypointRadio.updateSettings.useMutation();

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async () => {
    setSavedNotice(false);
    try {
      await updateSettingsMutation.mutateAsync({
        fadeInSec: draft.fadeInSec,
        fadeOutSec: draft.fadeOutSec,
        crossfadeSec: draft.crossfadeSec,
        musicVolume: draft.musicVolume,
        announcementVolume: draft.announcementVolume,
        ambianceVolume: draft.ambianceVolume ?? DEFAULT_WAYPOINT_RADIO_SETTINGS.ambianceVolume,
        defaultRepeat: draft.defaultRepeat,
        announcementEveryNSongs: draft.announcementEveryNSongs,
        commercialEveryNSongs: draft.commercialEveryNSongs,
      });
      onLibraryChanged();
      setSavedNotice(true);
      toast.success("Waypoint Radio playback settings saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save playback settings.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 1: Fade & Crossfade Durations */}
        <div className="rounded-lg bg-[#05102E] border border-[#C5A059]/25 p-4 space-y-4">
          <div className="flex items-center gap-2 text-[#FFF4D4] font-serif text-sm font-semibold">
            <Sliders className="w-4 h-4 text-[#C5A059]" />
            Fade &amp; Crossfade Transitions
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#C9BA9B]">Music Fade-In Duration</span>
              <span className="font-mono text-[#DFBE77]">{draft.fadeInSec.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={draft.fadeInSec}
              onChange={(e) => setDraft((d) => ({ ...d, fadeInSec: Number(e.target.value) }))}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#C9BA9B]">Music Fade-Out Duration</span>
              <span className="font-mono text-[#DFBE77]">{draft.fadeOutSec.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={draft.fadeOutSec}
              onChange={(e) => setDraft((d) => ({ ...d, fadeOutSec: Number(e.target.value) }))}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#C9BA9B]">Song-to-Song Crossfade</span>
              <span className="font-mono text-[#DFBE77]">{draft.crossfadeSec.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={draft.crossfadeSec}
              onChange={(e) => setDraft((d) => ({ ...d, crossfadeSec: Number(e.target.value) }))}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>
        </div>

        {/* Card 2: Independent Volume Controls */}
        <div className="rounded-lg bg-[#05102E] border border-[#C5A059]/25 p-4 space-y-4">
          <div className="flex items-center gap-2 text-[#FFF4D4] font-serif text-sm font-semibold">
            <Volume2 className="w-4 h-4 text-[#C5A059]" />
            Independent Volume Levels
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#C9BA9B]">Music Volume</span>
              <span className="font-mono text-[#DFBE77]">{Math.round(draft.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(draft.musicVolume * 100)}
              onChange={(e) => setDraft((d) => ({ ...d, musicVolume: Number(e.target.value) / 100 }))}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#C9BA9B]">Announcements &amp; Voiceovers Volume</span>
              <span className="font-mono text-[#DFBE77]">{Math.round(draft.announcementVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(draft.announcementVolume * 100)}
              onChange={(e) =>
                setDraft((d) => ({ ...d, announcementVolume: Number(e.target.value) / 100 }))
              }
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#C9BA9B]">Ambiance Volume (Up to 250% Boost)</span>
              <span className="font-mono text-[#DFBE77]">
                {Math.round(
                  (draft.ambianceVolume ?? DEFAULT_WAYPOINT_RADIO_SETTINGS.ambianceVolume) * 100
                )}
                %
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={250}
              step={5}
              aria-label="Ambiance Volume"
              value={Math.round(
                (draft.ambianceVolume ?? DEFAULT_WAYPOINT_RADIO_SETTINGS.ambianceVolume) * 100
              )}
              onChange={(e) => {
                const next = Number(e.target.value) / 100;
                setDraft((d) => ({ ...d, ambianceVolume: next }));
                setAmbianceVolume(next);
              }}
              className="w-full accent-[#C5A059] cursor-pointer"
            />
          </div>

          <p className="text-[11px] text-[#8B9BB8] pt-1">
            Built-in loudness leveling keeps music steady, while a soft-limiter lets Ambiance Volume boost cleanly up to 250%. Fades and crossfades apply to music only.
          </p>
        </div>
      </div>

      {/* Card 3: Sequential Repeat & Commercial / Announcement Scheduling */}
      <div className="rounded-lg bg-[#05102E] border border-[#C5A059]/25 p-4 space-y-4">
        <div className="flex items-center gap-2 text-[#FFF4D4] font-serif text-sm font-semibold">
          <Repeat className="w-4 h-4 text-[#C5A059]" />
          Sequential Repeat &amp; Break Frequency
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#030A22] border border-[#C5A059]/20">
            <div>
              <div className="text-xs font-semibold text-[#FFF4D4]">Playlist Repeat Default</div>
              <div className="text-[11px] text-[#8B9BB8]">Loop back to song #1 after last song</div>
            </div>
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, defaultRepeat: !d.defaultRepeat }))}
              className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${draft.defaultRepeat
                ? "bg-[#C5A059] border-[#FFE394] text-[#050D24]"
                : "bg-[#000820] border-[#C5A059]/30 text-[#9AA9C5]"
                }`}
            >
              {draft.defaultRepeat ? "ON" : "OFF"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#030A22] border border-[#C5A059]/20">
            <div>
              <div className="text-xs font-semibold text-[#FFF4D4]">Commercial Frequency</div>
              <div className="text-[11px] text-[#8B9BB8]">Every N songs (0 = Off)</div>
            </div>
            <input
              type="number"
              min={0}
              max={50}
              value={draft.commercialEveryNSongs}
              onChange={(e) =>
                setDraft((d) => ({ ...d, commercialEveryNSongs: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-16 px-2 py-1 rounded bg-[#000820] border border-[#C5A059]/40 text-xs text-center font-mono text-[#FFF4D4]"
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#030A22] border border-[#C5A059]/20">
            <div>
              <div className="text-xs font-semibold text-[#FFF4D4]">Announcement Frequency</div>
              <div className="text-[11px] text-[#8B9BB8]">Every N songs (0 = Off)</div>
            </div>
            <input
              type="number"
              min={0}
              max={50}
              value={draft.announcementEveryNSongs}
              onChange={(e) =>
                setDraft((d) => ({ ...d, announcementEveryNSongs: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-16 px-2 py-1 rounded bg-[#000820] border border-[#C5A059]/40 text-xs text-center font-mono text-[#FFF4D4]"
            />
          </div>
        </div>
      </div>

      {/* Footer Save Bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Settings saved and applied live without interrupting playback.
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={updateSettingsMutation.isPending}
          onClick={() => void handleSave()}
          className="px-5 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#A6833E] text-[#050D24] hover:brightness-110 transition-all cursor-pointer shadow-sm"
        >
          {updateSettingsMutation.isPending ? "Saving..." : "Save Playback Settings"}
        </button>
      </div>
    </div>
  );
}
