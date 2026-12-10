/**
 * advocateReadyParser.ts
 * High-precision deterministic parser for Waypoint Advocate Ready documents (PG-043).
 *
 * Rules:
 * 1. Read input from pasted text or dropped file content (same parser).
 * 2. Parse `⚡ MEETING QUICK LIST` sections, LABEL, ASK, and EXPAND IDs.
 * 3. Parse detailed `TARGET ID:` blocks with multiline fields.
 * 4. Cross-validate 1-to-1 matching between EXPAND IDs and detailed TARGET IDs.
 * 5. Extract "Additional Things to Discuss" as meeting notes/items, not targets.
 * 6. Initialize all 6 meeting tracking controls as unchecked.
 */

import {
  type ParentScriptStyleType,
  buildConcreteTeamRequest,
  buildPlainWhatWeFound,
  buildPlainWhyItMatters,
  detectBlueprintItemType,
} from "../../shared/blueprintParentVoice";
import { enrichTargetsSequentiallyWithWaypointVoice } from "../../shared/blueprintParentVoiceComposer";

export interface ParsedAdvocateTarget {
  id: string;
  externalTargetId: string; // e.g. "TARGET-001"
  targetName: string;
  iepSection: string;
  sectionOrder: number;
  targetOrder: number;
  quickAdvocateSayThis: string;
  fullAdvocateScript: string;
  putItHereLocation: string;
  possibleIepWording: string;
  whyWeWantIt: string;
  supportingEvidence: string;
  sources: string[];
  ifTeamDisagrees: string;
  parentWhatWeFound?: string;
  parentWhatWeWant: string;
  parentWhyWeWantIt: string;
  parentSupportingEvidence: string;
  whatToSayToParent?: string;
  whatToSayToParentEdited?: boolean;
  whatToSayToParentStyle?: ParentScriptStyleType;
  meetingStatus: "NOT_DISCUSSED" | "DISCUSSED" | "APPROVED" | "AGREED" | "DENIED" | "DEFERRED" | "FOLLOW_UP";
  requestRaised: boolean;
  pwnNeeded: boolean;
  addedToIep: boolean;
  followUpNeeded: boolean;
  followUpOwnerDate?: string;
  notes?: string;
  included: boolean;
  needsReview?: boolean;
  reviewReason?: string;
  validationErrors?: string[];
}

export interface ParseAdvocateReadyResult {
  success: boolean;
  detectedOrder: string[];
  targets: ParsedAdvocateTarget[];
  additionalItems: string[];
  totalTargetsCount: number;
  validationErrors: string[];
  batchId: string;
  rawSummary?: string;
}

interface QuickListItem {
  section: string;
  label: string;
  ask: string;
  expandId: string;
  order: number;
}

interface DetailedBlock {
  targetId: string;
  label: string;
  iepSection: string;
  advocateSayThis: string;
  putItHere: string;
  possibleIepWording: string;
  why: string;
  evidence: string;
  ifTeamDisagrees: string;
  source: string;
  notes?: string;
  tracking: {
    discussed: boolean;
    agreed: boolean;
    addedToIep: boolean;
    denied: boolean;
    pwnNeeded: boolean;
    followUp: boolean;
  };
}

export function normalizeSectionTitle(sec: string): string {
  const s = sec.trim().replace(/^[#*=\-_~`\s]+/, "").replace(/[#*=\-_~`\s]+$/, "");
  const lower = s.toLowerCase();
  if (lower.includes("parent concern")) return "Parent Concerns";
  if (lower.includes("present level") || lower.includes("academic achievement")) return "Present Levels / Academics";
  if (lower.includes("special factor")) return "Special Factors";
  if (lower.includes("annual goal") || lower.includes("objective/benchmark") || lower === "goals") return "Annual Goals";
  if (lower.includes("impairment") || lower.includes("limitation")) return "Impairments & Limitations";
  if (lower.includes("state assessment") || lower.includes("testing accommodation")) return "State Testing Accommodations";
  if (lower.includes("student support") || lower.includes("accommodation") || lower.includes("support")) return "Accommodations / Supports";
  if (lower.includes("related service") || lower.includes("aac") || lower.includes("speech") || lower.includes("ot")) return "Related Services / AAC";
  if (lower.includes("placement") || lower.includes("lre")) return "Placement / LRE";
  if (lower.includes("extended school year") || lower.includes("esy") || lower.includes("transportation")) return "ESY & Transportation";
  if (lower.includes("transition")) return "Transition Service Plan";
  if (lower.includes("gaa")) return "GAA Participation";
  if (lower.includes("special education service")) return "Special Education Services";
  if (lower.includes("meeting outcome") || lower.includes("outcome")) return "Meeting Outcomes";
  if (lower.includes("individualized education program") || lower.includes("iep")) return "Individualized Education Program (IEP)";

  return s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.substr(1).toLowerCase());
}

export function parseAdvocateReadyDocument(
  rawText: string,
  fileName?: string
): ParseAdvocateReadyResult {
  if (!rawText || typeof rawText !== "string" || rawText.trim().length === 0) {
    return {
      success: false,
      detectedOrder: [],
      targets: [],
      additionalItems: [],
      totalTargetsCount: 0,
      validationErrors: ["No document content provided. The file is empty or could not be read."],
      batchId: `batch-${Date.now()}`,
    };
  }

  const batchId = `draft-${Date.now()}`;
  const lines = rawText.split(/\r?\n/);
  const detectedSections: string[] = [];
  const quickListItems: QuickListItem[] = [];
  const detailedBlocks: Map<string, DetailedBlock> = new Map();
  const additionalItems: string[] = [];
  const validationErrors: string[] = [];

  // Determine split point between Quick List and Detailed Blocks
  // Usually starts with "TARGET ID:" or "# TARGET ID:" or similar.
  let isParsingQuickList = true;
  let currentSection = "Accommodations / Supports";
  let currentQuickLabel = "";
  let currentQuickAsk = "";
  let currentQuickExpand = "";

  // For detailed block state machine
  let currentDetail: DetailedBlock | null = null;
  let currentDetailField: keyof DetailedBlock | null = null;
  let isInsideAdditionalNotes = false;

  const flushQuickItem = () => {
    if (currentQuickExpand || currentQuickLabel) {
      const expandKey = (currentQuickExpand || `AUTO-${quickListItems.length + 1}`).trim().toUpperCase();
      quickListItems.push({
        section: currentSection,
        label: currentQuickLabel.trim(),
        ask: currentQuickAsk.trim(),
        expandId: expandKey,
        order: quickListItems.length + 1,
      });
      currentQuickLabel = "";
      currentQuickAsk = "";
      currentQuickExpand = "";
    }
  };

  const flushDetailedBlock = () => {
    if (currentDetail && currentDetail.targetId) {
      const key = currentDetail.targetId.trim().toUpperCase();
      // Clean up all string fields
      currentDetail.targetId = currentDetail.targetId.trim();
      currentDetail.label = currentDetail.label.trim();
      currentDetail.iepSection = currentDetail.iepSection.trim();
      currentDetail.advocateSayThis = currentDetail.advocateSayThis.trim();
      currentDetail.putItHere = currentDetail.putItHere.trim();
      currentDetail.possibleIepWording = currentDetail.possibleIepWording.trim();
      currentDetail.why = currentDetail.why.trim();
      currentDetail.evidence = currentDetail.evidence.trim();
      currentDetail.ifTeamDisagrees = currentDetail.ifTeamDisagrees.trim();
      currentDetail.source = currentDetail.source.trim();
      if (currentDetail.notes) currentDetail.notes = currentDetail.notes.trim();

      if (detailedBlocks.has(key)) {
        validationErrors.push(`Duplicate Detailed Target ID found: "${key}". Each Target ID must be unique.`);
      } else {
        detailedBlocks.set(key, currentDetail);
      }
      currentDetail = null;
      currentDetailField = null;
    }
  };

  const cleanHeader = (line: string) => {
    const raw = line
      .replace(/^[#*=\-_~`\s]+/, "")
      .replace(/[#*=\-_~`\s]+$/, "")
      .replace(/^([IVXLCDM]+\.|\d+\.)\s*/i, "")
      .replace(/^[^\w\s/&-]+\s*/, "")
      .trim();
    return normalizeSectionTitle(raw);
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      // Empty line - if in detailed multiline, only append if field has content
      if (currentDetail && currentDetailField && ["advocateSayThis", "possibleIepWording", "why", "evidence", "ifTeamDisagrees"].includes(currentDetailField)) {
        const cur = (currentDetail[currentDetailField] as string);
        if (cur && !cur.endsWith("\n")) {
          (currentDetail[currentDetailField] as string) = `${cur}\n`;
        }
      }
      continue;
    }

    // Normalized line for robust key detection (removes leading bullets, dashes, markdown asterisks/underscores)
    const norm = trimmed
      .replace(/^[\s*\-_#•]+/, "")
      .replace(/\*\*/g, "")
      .replace(/__/g, "")
      .trim();

    // 1. Check if we hit the detailed targets section: "TARGET ID:"
    if (/^TARGET ID\s*[:=]/i.test(norm) || /^TARGET\s*#?\d+\s*[:=]/i.test(norm)) {
      if (isParsingQuickList) {
        flushQuickItem();
        isParsingQuickList = false;
      }
      isInsideAdditionalNotes = false;
      flushDetailedBlock();

      const idVal = norm.replace(/^(TARGET ID|TARGET\s*#?\d+)\s*[:=]\s*/i, "").trim() || norm;
      currentDetail = {
        targetId: idVal,
        label: "",
        iepSection: currentSection,
        advocateSayThis: "",
        putItHere: "",
        possibleIepWording: "",
        why: "",
        evidence: "",
        ifTeamDisagrees: "",
        source: fileName || "Imported Advocate Ready",
        tracking: {
          discussed: false,
          agreed: false,
          addedToIep: false,
          denied: false,
          pwnNeeded: false,
          followUp: false,
        },
      };
      currentDetailField = "targetId";
      continue;
    }

    // 2. Check for Additional Things to Discuss / Before We Close section
    if (
      /(ADDITIONAL THINGS TO DISCUSS|BEFORE WE CLOSE|PARKING LOT ITEMS|CLOSING NOTES)/i.test(norm)
    ) {
      if (isParsingQuickList) {
        flushQuickItem();
      }
      flushDetailedBlock();
      isInsideAdditionalNotes = true;
      continue;
    }

    if (isInsideAdditionalNotes) {
      // Look for lines like "1. ____________" or "☐ ____________" or notes
      const noteMatch = trimmed.match(/^(\d+\.|\*|-|•|\[[ xX]?\]|[☐☑])\s*(.*)$/);
      if (noteMatch) {
        const text = noteMatch[2].replace(/^[_\s]+|[_\s]+$/g, "").trim();
        if (text) {
          additionalItems.push(text);
        }
      } else if (!trimmed.startsWith("===") && !trimmed.startsWith("---") && !trimmed.includes("_____")) {
        const text = trimmed.replace(/^[_\s]+|[_\s]+$/g, "").trim();
        if (text) {
          additionalItems.push(text);
        }
      }
      continue;
    }

    // --- PARSING QUICK LIST ---
    if (isParsingQuickList) {
      // Check for Quick List Header
      if (/MEETING QUICK LIST/i.test(norm)) {
        continue;
      }

      // Check for Section Header (markdown ##, Roman numerals, emoji headings, or capitalized section names)
      if (
        /^#{1,6}\s+/i.test(trimmed) ||
        /^([IVXLCDM]+\.|\d+\.)\s+[A-Z]/i.test(norm) ||
        /^(📋|📚|⚙|⚙️|🎯|👥|🏫|🚌|💡|⚡|🔍|\bSECTION\b|\bIEP SECTION\b)/i.test(norm) ||
        (/^[A-Z\s/&().,-]{4,}$/.test(norm) && !norm.startsWith("LABEL") && !norm.startsWith("ASK") && !norm.startsWith("EXPAND"))
      ) {
        flushQuickItem();
        const secName = cleanHeader(norm);
        if (secName && !["MEETING QUICK LIST", "QUICK LIST", "EXPAND", "LABEL", "ASK"].includes(secName.toUpperCase())) {
          currentSection = secName;
          if (!detectedSections.includes(secName)) {
            detectedSections.push(secName);
          }
        }
        continue;
      }

      // Check for LABEL:
      if (/^(?:TARGET\s+)?LABEL\s*[:=]/i.test(norm)) {
        if (currentQuickLabel && (currentQuickAsk || currentQuickExpand)) {
          flushQuickItem();
        }
        currentQuickLabel = norm.replace(/^(?:TARGET\s+)?LABEL\s*[:=]\s*/i, "").trim();
        continue;
      }

      // Check for ASK:
      if (/^(?:ADVOCATE\s+)?ASK\s*[:=]/i.test(norm)) {
        currentQuickAsk = norm.replace(/^(?:ADVOCATE\s+)?ASK\s*[:=]\s*/i, "").replace(/^["']|["']$/g, "").trim();
        continue;
      }

      // Check for EXPAND:
      if (/^(?:EXPAND|TARGET\s+ID)\s*[:=]/i.test(norm)) {
        currentQuickExpand = norm.replace(/^(?:EXPAND|TARGET\s+ID)\s*[:=]\s*/i, "").trim();
        flushQuickItem();
        continue;
      }

      // If line is an unlabelled target or ask
      if (trimmed.startsWith('"') && trimmed.endsWith('"') && !currentQuickAsk) {
        currentQuickAsk = trimmed.replace(/^["']|["']$/g, "");
      }
      continue;
    }

    // --- PARSING DETAILED BLOCKS ---
    if (currentDetail) {
      if (/^(TARGET LABEL|LABEL)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(TARGET LABEL|LABEL)\s*[:=]\s*/i, "").trim();
        if (val) {
          currentDetail.label = val;
          currentDetailField = null;
        } else {
          currentDetailField = "label";
        }
        continue;
      }

      if (/^(IEP SECTION|SECTION)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(IEP SECTION|SECTION)\s*[:=]\s*/i, "").trim();
        if (val) {
          currentDetail.iepSection = normalizeSectionTitle(val);
          currentDetailField = null;
        } else {
          currentDetailField = "iepSection";
        }
        continue;
      }

      if (/^(ADVOCATE SAY THIS|SAY THIS)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(ADVOCATE SAY THIS|SAY THIS)\s*[:=]\s*/i, "").replace(/^["']|["']$/g, "").trim();
        currentDetail.advocateSayThis = val;
        currentDetailField = "advocateSayThis";
        continue;
      }

      if (/^(PUT IT HERE|LOCATION)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(PUT IT HERE|LOCATION)\s*[:=]\s*/i, "").trim();
        currentDetail.putItHere = val;
        currentDetailField = "putItHere";
        continue;
      }

      if (/^(POSSIBLE IEP WORDING|IEP WORDING)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(POSSIBLE IEP WORDING|IEP WORDING)\s*[:=]\s*/i, "").replace(/^["']|["']$/g, "").trim();
        currentDetail.possibleIepWording = val;
        currentDetailField = "possibleIepWording";
        continue;
      }

      if (/^(WHY WE WANT IT|WHY)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(WHY WE WANT IT|WHY)\s*[:=]\s*/i, "").trim();
        currentDetail.why = val;
        currentDetailField = "why";
        continue;
      }

      if (/^(SUPPORTING EVIDENCE|EVIDENCE|DATA)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(SUPPORTING EVIDENCE|EVIDENCE|DATA)\s*[:=]\s*/i, "").trim();
        currentDetail.evidence = val;
        currentDetailField = "evidence";
        continue;
      }

      if (/^(IF TEAM DISAGREES|DISAGREES)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(IF TEAM DISAGREES|DISAGREES)\s*[:=]\s*/i, "").trim();
        currentDetail.ifTeamDisagrees = val;
        currentDetailField = "ifTeamDisagrees";
        continue;
      }

      if (/^(SOURCES|SOURCE)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(SOURCES|SOURCE)\s*[:=]\s*/i, "").trim();
        currentDetail.source = val;
        currentDetailField = "source";
        continue;
      }

      if (/^(ADVOCATE NOTES|MEETING NOTES|MY NOTES|NOTES)\s*[:=]/i.test(norm)) {
        const val = norm.replace(/^(ADVOCATE NOTES|MEETING NOTES|MY NOTES|NOTES)\s*[:=]\s*/i, "").trim();
        currentDetail.notes = val;
        currentDetailField = "notes";
        continue;
      }

      if (/^MEETING TRACKING\s*[:=]?/i.test(trimmed)) {
        currentDetailField = null;
        continue;
      }

      // Ignore horizontal separators
      if (/^[-=_*~]{3,}$/.test(trimmed)) {
        continue;
      }

      // Check tracking checkboxes (handles [ ], [x], [X], ☐, ☑)
      if (/^(\[([ xX])\]|[☐☑])\s*(Discussed|Agreed|Added to IEP|Denied|PWN Needed|Follow-Up)/i.test(trimmed)) {
        const checked = /\[[xX]\]|☑/.test(trimmed);
        if (/Discussed/i.test(trimmed)) currentDetail.tracking.discussed = checked;
        if (/Agreed/i.test(trimmed)) currentDetail.tracking.agreed = checked;
        if (/Added to IEP/i.test(trimmed)) currentDetail.tracking.addedToIep = checked;
        if (/Denied/i.test(trimmed)) currentDetail.tracking.denied = checked;
        if (/PWN Needed/i.test(trimmed)) currentDetail.tracking.pwnNeeded = checked;
        if (/Follow-Up/i.test(trimmed)) currentDetail.tracking.followUp = checked;
        continue;
      }

      // Continuation line for fields
      if (currentDetailField && typeof currentDetail[currentDetailField] === "string") {
        const existing = (currentDetail[currentDetailField] as string).trim();
        if (currentDetailField === "iepSection") {
          currentDetail.iepSection = normalizeSectionTitle(trimmed);
          currentDetailField = null;
        } else if (currentDetailField === "label") {
          currentDetail.label = trimmed;
          currentDetailField = null;
        } else {
          currentDetail[currentDetailField] = existing ? `${existing}\n${trimmed}` : trimmed;
        }
      }
    }
  }

  // Final flush
  flushQuickItem();
  flushDetailedBlock();

  // If no quick list was found, but detailed blocks exist, synthesize quick list
  if (quickListItems.length === 0 && detailedBlocks.size > 0) {
    let qIdx = 1;
    detailedBlocks.forEach((d) => {
      quickListItems.push({
        section: d.iepSection || "Accommodations / Supports",
        label: d.label || `Target ${qIdx}`,
        ask: d.advocateSayThis || "",
        expandId: d.targetId || `TARGET-${String(qIdx).padStart(3, "0")}`,
        order: qIdx++,
      });
    });
  }

  // Cross-validation and mapping
  const parsedTargets: ParsedAdvocateTarget[] = [];
  const matchedDetailIds = new Set<string>();

  quickListItems.forEach((q, idx) => {
    const detailKey = q.expandId.trim().toUpperCase();
    const detail = detailedBlocks.get(detailKey);
    const targetValidationErrors: string[] = [];

    if (!detail) {
      targetValidationErrors.push(`Missing matching detailed TARGET ID: "${q.expandId}" for Quick List item "${q.label}".`);
      validationErrors.push(`Quick List item #${idx + 1} (${q.label}) references "${q.expandId}", but no matching "TARGET ID: ${q.expandId}" block was found.`);
    } else {
      matchedDetailIds.add(detailKey);
    }

    const targetLabel = (detail?.label || q.label || `Target ${idx + 1}`).trim();
    const askSentence = (q.ask || detail?.advocateSayThis || "").replace(/^["']|["']$/g, "").trim();
    const sectionName = detail?.iepSection || q.section || "Accommodations / Supports";

    const baseTarget: ParsedAdvocateTarget = {
      id: `${batchId}-${q.expandId}`,
      externalTargetId: q.expandId,
      targetName: targetLabel,
      iepSection: sectionName,
      sectionOrder: detectedSections.indexOf(sectionName) + 1 || (idx + 1),
      targetOrder: idx + 1,
      quickAdvocateSayThis: askSentence,
      fullAdvocateScript: detail?.advocateSayThis || askSentence,
      putItHereLocation: detail?.putItHere || sectionName,
      possibleIepWording: detail?.possibleIepWording || "",
      whyWeWantIt: detail?.why || "",
      supportingEvidence: detail?.evidence || "",
      sources: detail?.source ? [detail.source] : [fileName || "Imported Advocate Ready"],
      ifTeamDisagrees: detail?.ifTeamDisagrees || "If refused, request Prior Written Notice documenting the refusal rationale.",
      parentWhatWeFound: "",
      parentWhatWeWant: "",
      parentWhyWeWantIt: "",
      parentSupportingEvidence: detail?.evidence || detail?.source || "",
      meetingStatus: "NOT_DISCUSSED",
      requestRaised: false,
      pwnNeeded: false,
      addedToIep: false,
      followUpNeeded: false,
      notes: detail?.notes || "",
      included: true,
      needsReview: targetValidationErrors.length > 0,
      reviewReason: targetValidationErrors.length > 0 ? targetValidationErrors.join(" ") : undefined,
      validationErrors: targetValidationErrors,
    };
    baseTarget.parentWhatWeWant = buildConcreteTeamRequest(baseTarget);
    baseTarget.parentWhatWeFound = buildPlainWhatWeFound(baseTarget);
    baseTarget.parentWhyWeWantIt = buildPlainWhyItMatters(baseTarget);
    baseTarget.whatToSayToParentStyle = detectBlueprintItemType(baseTarget);

    parsedTargets.push(baseTarget);
  });

  // Check for orphan detailed blocks not in Quick List
  detailedBlocks.forEach((d, key) => {
    if (!matchedDetailIds.has(key)) {
      validationErrors.push(`Detailed block "${key}" (${d.label}) has no corresponding EXPAND entry in the Quick List.`);
    }
  });

  // If no targets were found via strict Quick List / Detailed Blocks, run flexible document parser
  if (parsedTargets.length === 0 && rawText.trim().length > 0) {
    const flexibleResult = parseFlexibleAdvocateDocument(rawText, fileName, batchId);
    if (flexibleResult.targets.length > 0) {
      return flexibleResult;
    }
  }

  const finalDetectedOrder = detectedSections.length > 0
    ? detectedSections
    : [
        "Parent Concerns",
        "Present Levels / Academics",
        "Special Factors",
        "Annual Goals",
        "Accommodations / Supports",
        "Related Services / AAC",
        "Placement / LRE",
        "ESY & Transportation",
      ];

  const enriched = enrichTargetsSequentiallyWithWaypointVoice(parsedTargets);

  return {
    success: validationErrors.length === 0 && enriched.updatedTargets.length > 0,
    detectedOrder: finalDetectedOrder,
    targets: enriched.updatedTargets,
    additionalItems,
    totalTargetsCount: enriched.updatedTargets.length,
    validationErrors,
    batchId,
    rawSummary: `Parsed ${enriched.updatedTargets.length} targets across ${finalDetectedOrder.length} IEP sections.`,
  };
}

/**
 * Universal flexible parser for non-standard advocate documents, 504 Plans,
 * raw IEP text, bullet points, and AI-generated meeting outlines.
 */
export function parseFlexibleAdvocateDocument(
  rawText: string,
  fileName?: string,
  batchId = `draft-${Date.now()}`
): ParseAdvocateReadyResult {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const targets: ParsedAdvocateTarget[] = [];
  const detectedSections: string[] = [];
  const additionalItems: string[] = [];

  // 1. Detect if there is a "Key source sections: ..." line (e.g. from 504 Plan notes)
  const keySectionsMatch = rawText.match(/Key source sections?:\s*([^\n\r]+)/i);
  if (keySectionsMatch) {
    const rawSecs = keySectionsMatch[1].split(/,|;|\band\b/i);
    for (const s of rawSecs) {
      const clean = s
        .replace(/\(p\.\s*\d+\)/gi, "")
        .replace(/^[^\w]+|[^\w]+$/g, "")
        .trim();
      if (clean && clean.length > 2) {
        const norm = normalizeSectionTitle(clean);
        if (!detectedSections.includes(norm)) {
          detectedSections.push(norm);
        }
      }
    }
  }

  // 2. Iterate through lines to detect section headers and bullet targets
  let activeSection = detectedSections[0] || "Student Supports";
  let targetIndex = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if line is a section heading
    if (/^(#{1,6}\s+|[IVXLCDM]+\.|\d+\.\s+[A-Z]|Section\s+\d+:)/i.test(line)) {
      const clean = line
        .replace(/^[#*=\-_~`\s]+/, "")
        .replace(/[#*=\-_~`\s]+$/, "")
        .replace(/^([IVXLCDM]+\.|\d+\.)\s*/i, "")
        .replace(/^[^\w\s/&-]+\s*/, "")
        .trim();
      const headerTitle = normalizeSectionTitle(clean);
      if (
        headerTitle &&
        headerTitle.length > 2 &&
        !headerTitle.toLowerCase().includes("source note")
      ) {
        activeSection = headerTitle;
        if (!detectedSections.includes(activeSection)) {
          detectedSections.push(activeSection);
        }
        continue;
      }
    }

    // Check if line looks like a target, ask, accommodation, or bullet item
    const bulletMatch = line.match(/^(\*|-|•|–|—|\d+[\).]|\[[ xX]?\]|[☐☑])\s+(.+)$/);
    const hasTargetKeyword = /^(Target|Ask|Accommodation|Goal|Support|Service|Modification|Request)\s*[:=-]\s*(.+)$/i.test(
      line
    );

    if (bulletMatch || hasTargetKeyword) {
      const content = (
        bulletMatch
          ? bulletMatch[2]
          : line.replace(
              /^(Target|Ask|Accommodation|Goal|Support|Service|Modification|Request)\s*[:=-]\s*/i,
              ""
            )
      ).trim();

      // Skip meta lines like "Key source sections" or "Prepared from"
      if (
        content.toLowerCase().startsWith("key source section") ||
        content.toLowerCase().startsWith("prepared from")
      ) {
        continue;
      }

      if (content.length > 5) {
        // Extract label/target name
        const colonSplit = content.split(/[:–—]/);
        let targetLabel = "";

        if (
          colonSplit.length > 1 &&
          colonSplit[0].trim().length < 50 &&
          colonSplit[1].trim().length > 5
        ) {
          targetLabel = colonSplit[0].trim();
        } else {
          // First 6-8 words as target label
          const words = content.split(" ");
          targetLabel = words.slice(0, Math.min(6, words.length)).join(" ");
        }

        const extId = `TARGET-${String(targetIndex).padStart(3, "0")}`;
        const cleanContent = content.replace(/^["']|["']$/g, "").trim();
        const flexTarget: ParsedAdvocateTarget = {
          id: `${batchId}-${extId}`,
          externalTargetId: extId,
          targetName: targetLabel.replace(/^["']|["']$/g, "").trim(),
          iepSection: activeSection,
          sectionOrder: detectedSections.indexOf(activeSection) + 1 || targetIndex,
          targetOrder: targetIndex,
          quickAdvocateSayThis: `We request that the team document: "${cleanContent}"`,
          fullAdvocateScript: `We are requesting that ${cleanContent}.`,
          putItHereLocation: activeSection,
          possibleIepWording: cleanContent,
          whyWeWantIt: cleanContent,
          supportingEvidence: cleanContent,
          sources: [fileName || "Imported Advocate Document"],
          ifTeamDisagrees: "If refused, please provide Prior Written Notice under 34 CFR §300.503 explaining the refusal rationale.",
          parentWhatWeFound: cleanContent,
          parentWhatWeWant: cleanContent,
          parentWhyWeWantIt: "",
          parentSupportingEvidence: fileName || "Imported Advocate Document",
          meetingStatus: "NOT_DISCUSSED",
          requestRaised: false,
          pwnNeeded: false,
          addedToIep: false,
          followUpNeeded: false,
          included: true,
          validationErrors: [],
        };
        flexTarget.parentWhatWeWant = buildConcreteTeamRequest(flexTarget);
        flexTarget.whatToSayToParentStyle = detectBlueprintItemType(flexTarget);
        targets.push(flexTarget);
        targetIndex++;
      }
    }
  }

  // 3. If NO bullet targets were found, but we have detected sections (e.g. from "Key source sections: ..."):
  // Synthesize targets for each detected key section so the user has immediate actionable targets
  if (targets.length === 0 && detectedSections.length > 0) {
    detectedSections.forEach((sec, idx) => {
      const extId = `TARGET-${String(idx + 1).padStart(3, "0")}`;
      targets.push({
        id: `${batchId}-${extId}`,
        externalTargetId: extId,
        targetName: `${sec} Review & Plan Update`,
        iepSection: sec,
        sectionOrder: idx + 1,
        targetOrder: idx + 1,
        quickAdvocateSayThis: `Review the student's current needs under ${sec} and write clear, measurable wording into the plan.`,
        fullAdvocateScript: `We are reviewing ${sec} from the school district plan to confirm required supports and services are written clearly.`,
        putItHereLocation: sec,
        possibleIepWording: `The team reviewed ${sec} and documented specific, measurable supports across school settings.`,
        whyWeWantIt: `${sec} was flagged in the imported source notes for team review.`,
        supportingEvidence: fileName || "Imported Plan Source Notes",
        sources: [fileName || "Imported Plan Source Notes"],
        ifTeamDisagrees: `If the team proposes removing or altering supports under ${sec}, please provide Prior Written Notice with the objective data justifying the change.`,
        parentWhatWeFound: `${sec} was flagged in the imported notes for review with the team.`,
        parentWhatWeWant: `Review ${sec} with the team and write specific, measurable wording into the plan.`,
        parentWhyWeWantIt: "",
        parentSupportingEvidence: fileName || "Imported Plan Source Notes",
        meetingStatus: "NOT_DISCUSSED",
        requestRaised: false,
        pwnNeeded: false,
        addedToIep: false,
        followUpNeeded: false,
        included: true,
        validationErrors: [],
      });
    });
  }

  // 4. Fallback if still 0 targets: split rawText into sentences or meaningful chunks
  if (targets.length === 0) {
    const rawChunks = rawText
      .split(/(?<=[.?!])\s+(?=[A-Z])|\n\n+/)
      .map((c) => c.trim())
      .filter((c) => c.length > 15 && !c.toLowerCase().startsWith("source note"));

    rawChunks.slice(0, 10).forEach((chunk, idx) => {
      const extId = `TARGET-${String(idx + 1).padStart(3, "0")}`;
      const firstSentence = chunk.split(".")[0];
      const targetLabel = firstSentence.split(" ").slice(0, 7).join(" ");
      const chunkTarget: ParsedAdvocateTarget = {
        id: `${batchId}-${extId}`,
        externalTargetId: extId,
        targetName: targetLabel || `Target ${idx + 1}`,
        iepSection: "Present Levels / Academics",
        sectionOrder: idx + 1,
        targetOrder: idx + 1,
        quickAdvocateSayThis: chunk,
        fullAdvocateScript: chunk,
        putItHereLocation: "Relevant IEP Section",
        possibleIepWording: chunk,
        whyWeWantIt: chunk,
        supportingEvidence: chunk,
        sources: [fileName || "Imported Advocate Document"],
        ifTeamDisagrees: "If refused, please provide Prior Written Notice under 34 CFR §300.503.",
        parentWhatWeFound: chunk,
        parentWhatWeWant: chunk,
        parentWhyWeWantIt: "",
        parentSupportingEvidence: fileName || "Imported Advocate Document",
        meetingStatus: "NOT_DISCUSSED",
        requestRaised: false,
        pwnNeeded: false,
        addedToIep: false,
        followUpNeeded: false,
        included: true,
        validationErrors: [],
      };
      chunkTarget.parentWhatWeWant = buildConcreteTeamRequest(chunkTarget);
      chunkTarget.whatToSayToParentStyle = detectBlueprintItemType(chunkTarget);
      targets.push(chunkTarget);
    });
  }

  const finalDetectedOrder =
    detectedSections.length > 0
      ? detectedSections
      : [
          "Parent Concerns",
          "Present Levels / Academics",
          "Special Factors",
          "Annual Goals",
          "Accommodations / Supports",
          "Related Services / AAC",
          "Placement / LRE",
          "ESY & Transportation",
        ];

  const enrichedFlex = enrichTargetsSequentiallyWithWaypointVoice(targets);

  return {
    success: enrichedFlex.updatedTargets.length > 0,
    detectedOrder: finalDetectedOrder,
    targets: enrichedFlex.updatedTargets,
    additionalItems,
    totalTargetsCount: enrichedFlex.updatedTargets.length,
    validationErrors: [],
    batchId,
    rawSummary: `Parsed ${enrichedFlex.updatedTargets.length} targets across ${finalDetectedOrder.length} sections from document notes.`,
  };
}
