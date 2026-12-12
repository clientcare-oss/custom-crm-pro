/**
 * client/src/components/automations/factory-floor/SettingsSafeguardsPlaceholder.tsx
 *
 * Phase 1 navigation destination for "Settings & Safeguards" until Phase 6 redesign.
 * Surfaces real existing controls (Email delivery status, business timezone, queue drain,
 * AI & Data Privacy Routing Room link, and existing PG-013-AI Prompt Vault) with zero dead buttons.
 */

import React from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Mail,
  Play,
  Shield,
  AlertTriangle,
  Loader2,
} from "lucide-react";

interface SettingsSafeguardsBridgeProps {
  connections?: {
    emailConfigured: boolean;
    emailSender: string | null;
    emailProvider: string;
    smsConfigured: boolean;
    calendarStatus: string;
    localAiWorkersOnline: number;
  };
  businessTimeZone: string;
  canEdit: boolean;
  isProcessingJobs: boolean;
  onProcessDueJobs: () => void;
  onNavigate: (href: string) => void;
  onOpenPromptVault: () => void;
}

export function SettingsSafeguardsBridge({
  connections,
  businessTimeZone,
  canEdit,
  isProcessingJobs,
  onProcessDueJobs,
  onNavigate,
  onOpenPromptVault,
}: SettingsSafeguardsBridgeProps) {
  const emailConfigured = Boolean(connections?.emailConfigured);

  return (
    <div className="space-y-5 text-left py-2">
      <div className="af-metal-plate p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#e2c27c]">
            Settings &amp; Safeguards · Existing Controls
          </span>
          <h2 className="font-serif text-xl font-semibold text-[#f5efe0] mt-1">
            Delivery Connections, Queue &amp; Privacy Safeguards
          </h2>
          <p className="text-xs text-[#b8c6db] mt-1 max-w-2xl">
            Manage existing delivery connections, background queue execution, and AI privacy rules. Expanded company-level automation safeguards (quiet hours, send caps, and global pause) are planned for Phase 6.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Email Delivery Connection */}
        <div className="af-metal-plate p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5efe0] font-serif font-semibold">
                <Mail className="w-4 h-4 text-[#dfc078]" />
                <span>Outbound Email Delivery</span>
              </div>
              {emailConfigured ? (
                <span className="af-status-pill tone-green">Connected</span>
              ) : (
                <span className="af-status-pill tone-amber">Disconnected</span>
              )}
            </div>
            <p className="text-xs text-[#b8c6db] leading-relaxed">
              {emailConfigured
                ? `Active via ${connections?.emailProvider || "Gmail"} (${connections?.emailSender || "verified mailbox"}).`
                : "No outbound email credentials are currently configured. Automations with email steps will display a maintenance flag until reconnected."}
            </p>
          </div>
          <div className="pt-2 border-t border-[#1d3458]">
            <button
              type="button"
              onClick={() => onNavigate("/integrations?returnTo=/automations")}
              className="af-brass-btn text-xs px-4 py-2"
            >
              <span>{emailConfigured ? "Manage email in Integrations" : "Reconnect email"}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Business Timezone & Background Queue */}
        <div className="af-metal-plate p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5efe0] font-serif font-semibold">
                <Clock className="w-4 h-4 text-[#dfc078]" />
                <span>Schedule Timezone &amp; Durable Queue</span>
              </div>
              <span className="text-xs font-mono text-[#e2c27c]">{businessTimeZone}</span>
            </div>
            <p className="text-xs text-[#b8c6db] leading-relaxed">
              Delayed steps and Today&apos;s execution totals use <strong>{businessTimeZone}</strong>. Overdue paused messages are held for manual review rather than silently sent.
            </p>
          </div>
          <div className="pt-2 border-t border-[#1d3458] flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                disabled={isProcessingJobs}
                onClick={onProcessDueJobs}
                className="af-navy-btn text-xs"
              >
                {isProcessingJobs ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[#93c5fd]" />
                )}
                <span>Process due queue now</span>
              </button>
            )}
          </div>
        </div>

        {/* AI & Data Privacy Routing Room */}
        <div className="af-metal-plate p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5efe0] font-serif font-semibold">
                <Shield className="w-4 h-4 text-[#dfc078]" />
                <span>AI &amp; Data Privacy Routing Room</span>
              </div>
              <span className="text-xs text-[#c2cde0]">
                {connections?.localAiWorkersOnline || 0} local{" "}
                {(connections?.localAiWorkersOnline || 0) === 1 ? "worker" : "workers"} online
              </span>
            </div>
            <p className="text-xs text-[#b8c6db] leading-relaxed">
              Configure company-level AI feature routing, local-only fail-closed safeguards, authorized models, and spending limits in Settings → AI &amp; Data Privacy.
            </p>
          </div>
          <div className="pt-2 border-t border-[#1d3458]">
            <button
              type="button"
              onClick={() => onNavigate("/settings?section=ai-privacy&returnTo=/automations")}
              className="af-navy-btn text-xs"
            >
              <span>Open AI &amp; Data Privacy</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Existing Prompt Vault Reference (PG-013-AI) */}
        <div className="af-metal-plate p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5efe0] font-serif font-semibold">
                <Lock className="w-4 h-4 text-[#dfc078]" />
                <span>Legacy AI Prompt Vault (PG-013-AI)</span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#1d2d47] border border-[#c8a258]/40 text-[#e4c681]">
                <AlertTriangle className="w-3 h-3" /> Local Reference Only
              </span>
            </div>
            <p className="text-xs text-[#b8c6db] leading-relaxed">
              Preserved access to the existing browser-local prompt library (`PG-013-AI`). Prompts edited there remain local to this browser until server-backed governance is added in a future phase.
            </p>
          </div>
          <div className="pt-2 border-t border-[#1d3458]">
            <button
              type="button"
              onClick={onOpenPromptVault}
              className="af-navy-btn text-xs"
            >
              <Lock className="w-3.5 h-3.5 text-[#dfc078]" />
              <span>Open existing Prompt Vault</span>
            </button>
          </div>
        </div>
      </div>

      {/* Existing Do Not Serve Safeguard Notice */}
      <div className="af-metal-plate p-4 flex items-center gap-3 text-xs text-[#d6e0ee]">
        <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
        <span>
          <strong>Do Not Serve suppression active:</strong> Automated outbound emails and Smart File notifications automatically check the organization&apos;s Do Not Serve registry before sending.
        </span>
      </div>
    </div>
  );
}
