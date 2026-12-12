import React, { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import {
  DATA_CATEGORY_DEFINITIONS,
  DATA_SHARING_RULE_LABELS,
  PRIMARY_ROUTING_FEATURES,
  getRegisteredAiFeature,
  type DataCategoryKey,
  type DataSharingRule,
} from "@shared/aiFeatureRegistry";
import {
  getEffectiveDataRule,
  resolveEffectiveFeatureRoute,
  type CompanyAiPolicy,
  type PlatformSafeguards,
} from "@shared/aiPrivacyPolicy";

interface InspectionDeskProps {
  policy: CompanyAiPolicy;
  safeguards: PlatformSafeguards;
  selectedFeatureId: string;
  onChangeDataRule: (
    featureId: string,
    category: DataCategoryKey,
    rule: DataSharingRule
  ) => void;
  onOpenPayloadPreview: () => void;
  disabled?: boolean;
}

interface MiniaturePreviewContent {
  heading: string;
  highlightText: string;
  sourceLeft: string;
  statusRight: string;
}

function getFeatureMiniaturePreview(
  featureId: string,
  policy: CompanyAiPolicy,
  safeguards: PlatformSafeguards
): MiniaturePreviewContent {
  const eff = resolveEffectiveFeatureRoute(featureId, policy, safeguards);
  const quotesRule = getEffectiveDataRule(featureId, "exact_quotes", policy);
  const extractedRule = getEffectiveDataRule(featureId, "extracted_text", policy);

  if (eff === "off") {
    return {
      heading: `${getRegisteredAiFeature(featureId)?.shortLabel || "Feature"} preview`,
      highlightText: "AI processing is turned off for this feature under company policy.",
      sourceLeft: "No external or local AI request",
      statusRight: "Manual CRM workflow only",
    };
  }

  switch (featureId) {
    case "records_review":
      return {
        heading: "Meeting Runner preview",
        highlightText: "Ask how reading progress will be measured.",
        sourceLeft: "Source · IEP page 8",
        statusRight:
          quotesRule === "share_manually" || quotesRule === "keep_on_device" || quotesRule === "block"
            ? "No passage shared"
            : "Approved passage reference",
      };
    case "meeting_transcription":
      return {
        heading: "Live Transcript preview",
        highlightText: "“We want to see weekly fluency data before changing placement.”",
        sourceLeft: "Speaker · Parent · 00:14:22",
        statusRight: eff === "on_device_only" ? "Audio kept on device" : "Approved STT provider",
      };
    case "iep_comparison":
      return {
        heading: "IEP Comparator preview",
        highlightText: "Reading resource minutes decreased from 150 to 90 min/week.",
        sourceLeft: "Compare · 2025 vs 2026 IEP p. 11",
        statusRight:
          extractedRule === "keep_on_device" ? "Source PDFs stay local" : "Approved diff review",
      };
    case "pwn_review":
      return {
        heading: "PWN Auditor preview",
        highlightText: "Notice omits data basis for refusing assistive technology request.",
        sourceLeft: "34 C.F.R. §300.503 · PWN p. 2",
        statusRight: eff === "on_device_only" ? "No PWN sent to cloud" : "Approved review route",
      };
    case "concern_extraction":
      return {
        heading: "Parent Concerns preview",
        highlightText: "Parent reports homework requires constant adult prompting to start.",
        sourceLeft: "Source · Discovery call note",
        statusRight: "Pending parent confirmation",
      };
    case "crofty_general_help":
      return {
        heading: "Crofty Assistant preview",
        highlightText: "Next step: confirm student baseline data in Station 02.",
        sourceLeft: "Context · Active page checklist",
        statusRight: "Student identifiers minimized",
      };
    case "general_email_drafts":
      return {
        heading: "Email Composer preview",
        highlightText: "Draft follow-up requesting three IEP meeting date options.",
        sourceLeft: "Template · Request Meeting Dates",
        statusRight: "Advocate edits before send",
      };
    case "worksheet_drafting":
      return {
        heading: "Worksheet Studio preview",
        highlightText: "Checklist: 5 parent questions to prepare before annual review.",
        sourceLeft: "Draft · Parent Prep Worksheet",
        statusRight:
          eff === "either"
            ? policy.eitherPreference === "prefer_cloud"
              ? "Cloud preferred"
              : "Local preferred"
            : eff === "on_device_only"
            ? "Drafted on device"
            : "Approved cloud draft",
      };
    case "meeting_recap":
      return {
        heading: "Case Compass Draft preview",
        highlightText: "Pending draft: Request written progress monitoring schedule.",
        sourceLeft: "Status · Awaiting advocate approval",
        statusRight: "Never auto-published",
      };
    case "voice_narration":
      return {
        heading: "Crofty Voice preview",
        highlightText: "“Click Review Changes to inspect your policy before saving.”",
        sourceLeft: "Prompt · Navigation instruction only",
        statusRight: "Zero student text spoken",
      };
    default:
      return {
        heading: `${getRegisteredAiFeature(featureId)?.shortLabel || "Feature"} preview`,
        highlightText: "Structured non-sensitive preview based on active company rules.",
        sourceLeft: "Synthetic case demonstration",
        statusRight: eff === "on_device_only" ? "Processed on device" : "Approved route",
      };
  }
}

const RULE_OPTIONS_LOCAL: DataSharingRule[] = [
  "keep_on_device",
  "sync_to_crm",
  "share_manually",
  "block",
];

const RULE_OPTIONS_CLOUD: DataSharingRule[] = [
  "keep_on_device",
  "sync_to_crm",
  "share_manually",
  "allow_approved_provider",
  "block",
];

export function InspectionDesk({
  policy,
  safeguards,
  selectedFeatureId,
  onChangeDataRule,
  onOpenPayloadPreview,
  disabled,
}: InspectionDeskProps) {
  const [showMoreCategories, setShowMoreCategories] = useState(false);

  const feature =
    getRegisteredAiFeature(selectedFeatureId) ?? PRIMARY_ROUTING_FEATURES[0];
  const effectiveRoute = resolveEffectiveFeatureRoute(
    feature.featureId,
    policy,
    safeguards
  );

  // Show the 5 primary categories on the desk cleanly; progressive disclosure reveals the rest
  const primaryCategories = feature.dataCategories.slice(0, 5);
  const extraCategories = feature.dataCategories.slice(5);
  const displayedCategories = showMoreCategories
    ? feature.dataCategories
    : primaryCategories;

  const preview = getFeatureMiniaturePreview(feature.featureId, policy, safeguards);
  const allowedOptions =
    effectiveRoute === "on_device_only" ? RULE_OPTIONS_LOCAL : RULE_OPTIONS_CLOUD;

  return (
    <div className="ai-inspection-desk-frame" data-testid="inspection-desk">
      {/* Centered Machined Brass Document Clip */}
      <div className="ai-inspection-desk-clip" aria-hidden="true" />

      <div className="ai-inspection-desk-paper">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-0 items-start">
          {/* Left Column: What can leave this device? */}
          <div className="lg:pr-7">
            <h3
              className="text-[1.22rem] font-bold text-[#142238] tracking-tight mb-2.5"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              What can leave this device?
            </h3>

            <div className="divide-y divide-[#C6B490]/55 border-t border-b border-[#C6B490]/55">
              {displayedCategories.map((catKey) => {
                const def = DATA_CATEGORY_DEFINITIONS[catKey];
                const currentRule = getEffectiveDataRule(
                  feature.featureId,
                  catKey,
                  policy
                );
                return (
                  <div
                    key={catKey}
                    className="flex items-center justify-between gap-3 py-1.5 text-[0.9rem]"
                    data-testid={`data-rule-row-${catKey}`}
                  >
                    <span className="font-semibold text-[#1A2940]">{def.label}</span>
                    <select
                      aria-label={`${def.label} sharing rule`}
                      value={currentRule}
                      disabled={disabled || effectiveRoute === "off"}
                      onChange={(e) =>
                        onChangeDataRule(
                          feature.featureId,
                          catKey,
                          e.target.value as DataSharingRule
                        )
                      }
                      className="bg-transparent text-right text-[#2C3A50] font-medium text-[0.87rem] pr-1 py-0.5 rounded hover:bg-[#EADEC2]/70 focus:outline-none focus:ring-1 focus:ring-[#9E7830] cursor-pointer"
                    >
                      {allowedOptions.map((opt) => (
                        <option key={opt} value={opt} className="bg-[#FAF5E8] text-[#142238]">
                          {DATA_SHARING_RULE_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            {extraCategories.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMoreCategories((v) => !v)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#5A4520] hover:text-[#142238] transition-colors"
                data-testid="toggle-more-data-categories"
              >
                {showMoreCategories ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Fewer data categories</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>More data categories ({extraCategories.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Right Column: Feature-Specific Miniature CRM Preview */}
          <div className="lg:pl-7 lg:border-l lg:border-[#C2AF88]/75 flex flex-col justify-between h-full">
            <div>
              <h3
                className="text-[1.22rem] font-bold text-[#142238] tracking-tight mb-2.5"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                data-testid="inspection-preview-heading"
              >
                {preview.heading}
              </h3>

              {/* Warm Gold-Ivory Highlight Strip matching reference */}
              <div
                className="rounded px-4 py-2.5 bg-[#F2DF9B] border border-[#D4B561]/70 text-[#122036] text-[1.02rem] italic leading-snug shadow-sm"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                data-testid="inspection-preview-callout"
              >
                {preview.highlightText}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 text-[0.86rem] italic text-[#38465C]">
                <span style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                  {preview.sourceLeft}
                </span>
                <span style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                  {preview.statusRight}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenPayloadPreview}
              data-testid="preview-what-gets-sent-btn"
              className="mt-4 w-full py-2.5 px-4 rounded-md bg-gradient-to-b from-[#173050] to-[#0B1C34] hover:from-[#1F3F68] hover:to-[#102542] text-[#F8F0DE] border border-[#C5A059]/65 shadow-md flex items-center justify-center gap-2 text-[0.95rem] font-medium transition-all cursor-pointer"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              <span>Preview what gets sent</span>
              <ArrowRight className="w-4 h-4 text-[#E6C77E]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
