import { describe, it, expect, vi } from "vitest";
import { appRouter } from "./routers";
import {
  auditBlueprintParentScript,
  buildConcreteTeamRequest,
  detectBlueprintItemType,
  extractOpeningStem,
  isVagueTitleOnlyRequest,
} from "../shared/blueprintParentVoice";
import { generateBlueprintParentScriptsWithGate } from "./services/blueprintParentScriptService";
import * as db from "./db";

const TESSA_ADVOCATE_READY_DOC = `
⚡ MEETING QUICK LIST

## I. INDIVIDUALIZED EDUCATION PROGRAM (IEP)
LABEL: Updated Psychoeducational Evaluation
ASK: Please incorporate Tessa's October 2026 psychoeducational evaluation results into her Present Levels and update the eligibility date on page 1.
EXPAND: TARGET-001

## II. PRESENT LEVELS OF ACADEMIC ACHIEVEMENT AND FUNCTIONAL PERFORMANCE
LABEL: Foundational Reading Baseline
ASK: Please establish a current decoding and fluency baseline in Tessa's reading Present Levels using her October STAR Reading and classroom phonics probes.
EXPAND: TARGET-002

## III. MEASURABLE ANNUAL GOALS
LABEL: Multisyllabic Decoding Goal
ASK: Please add a measurable annual reading goal for decoding two- and three-syllable words with 85% accuracy across four consecutive biweekly probes.
EXPAND: TARGET-003

## IV. RELATED SERVICES
LABEL: Speech-Language Direct Therapy
ASK: Please increase Tessa's speech-language services from 30 minutes monthly consult to 60 minutes weekly of direct therapy targeting expressive language and multi-step directions.
EXPAND: TARGET-004

==================================================
DETAILED TARGETS
==================================================

TARGET ID: TARGET-001
TARGET LABEL: Updated Psychoeducational Evaluation
IEP SECTION: Individualized Education Program (IEP)
ADVOCATE SAY THIS: Please incorporate Tessa's October 2026 psychoeducational evaluation results into her Present Levels and update the eligibility date on page 1.
PUT IT HERE: IEP Page 1 & Present Levels
POSSIBLE IEP WORDING: Present Levels updated with October 2026 Woodcock-Johnson IV and cognitive findings.
WHY: Tessa completed a full psychoeducational reevaluation in October 2026, yet her draft IEP still carries forward 2023 scores and lists a 2023 eligibility date.
EVIDENCE:
• Psychoeducational Evaluation (October 14, 2026), pages 2–9.
• Draft IEP page 1 still lists October 2023 eligibility date and omits October 2026 scores.
IF TEAM DISAGREES: Please share why the October 2026 evaluation findings were left out of Present Levels and document any refusal in PWN.
SOURCE: October 2026 Psychoeducational Evaluation; Draft IEP p. 1

TARGET ID: TARGET-002
TARGET LABEL: Foundational Reading Baseline
IEP SECTION: Present Levels / Academics
ADVOCATE SAY THIS: Please establish a current decoding and fluency baseline in Tessa's reading Present Levels using her October STAR Reading and classroom phonics probes.
PUT IT HERE: Present Levels - Reading
POSSIBLE IEP WORDING: On STAR Reading (October 2026), Tessa scored at the 12th percentile; phonics probes show mastery of CVC words and 42% accuracy on multisyllabic words.
WHY: Her STAR Reading score came back at the 12th percentile, and without a breakdown of decoding versus comprehension we cannot tell which reading skills she already has.
EVIDENCE:
• On STAR Reading (October 2026), Tessa's reading placement came back at the 12th percentile.
• Current IEP reading present levels give no decoding or phonics probe accuracy data.
IF TEAM DISAGREES: How will the team select reading instruction without current decoding baseline data?
SOURCE: STAR Reading Fall 2026 Report; Current IEP p. 4

TARGET ID: TARGET-003
TARGET LABEL: Multisyllabic Decoding Goal
IEP SECTION: Annual Goals
ADVOCATE SAY THIS: Please add a measurable annual reading goal for decoding two- and three-syllable words with 85% accuracy across four consecutive biweekly probes.
PUT IT HERE: Measurable Annual Goals - Reading
POSSIBLE IEP WORDING: Given a list of 20 grade-level two- and three-syllable words, Tessa will decode words with 85% accuracy across four consecutive biweekly probes.
WHY: Tessa's October Woodcock-Johnson IV Word Attack score came back at the 9th percentile, but her current IEP only includes a passage comprehension goal and does not include a decoding goal.
EVIDENCE:
• October 2026 Woodcock-Johnson IV Word Attack standard score 80 (9th percentile).
• Current IEP pages 6–7 include one comprehension goal and no decoding goal.
IF TEAM DISAGREES: What data shows Tessa can close a 9th-percentile Word Attack gap without a dedicated decoding goal?
SOURCE: Woodcock-Johnson IV (Oct 2026) p. 5; Current IEP pp. 6–7

TARGET ID: TARGET-004
TARGET LABEL: Speech-Language Direct Therapy
IEP SECTION: Related Services / AAC
ADVOCATE SAY THIS: Please increase Tessa's speech-language services from 30 minutes monthly consult to 60 minutes weekly of direct therapy targeting expressive language and multi-step directions.
PUT IT HERE: Related Services Schedule, Page 14
POSSIBLE IEP WORDING: Speech-Language Therapy (Direct): 60 minutes per week in small-group or individual setting targeting expressive syntax and multi-step oral directions.
WHY: Tessa's September CELF-5 Recalling Sentences score fell at the 11th percentile, and 30 minutes monthly indirect consult does not provide direct therapy practice with an SLP.
EVIDENCE:
• CELF-5 (September 2026): Recalling Sentences scaled score 6 (11th percentile).
• Current IEP page 14 lists 30 minutes monthly indirect consult only.
IF TEAM DISAGREES: Please explain in PWN how 30 minutes a month of indirect consult addresses an 11th-percentile expressive language deficit.
SOURCE: Speech-Language Evaluation (Sept 2026) p. 3; Current IEP p. 14
`;

const CALEB_ADVOCATE_READY_DOC = `
⚡ MEETING QUICK LIST

## I. ACCOMMODATIONS / SUPPORTS
LABEL: Extended Time and Chunked Math Tests
ASK: Please add 50% extended time and chunked single-page sections on timed math tests and state assessments.
EXPAND: TARGET-001

## II. MEASURABLE ANNUAL GOALS
LABEL: Multi-Step Math Word Problem Goal
ASK: Please rewrite Caleb's math goal so the mastery criterion is consistent and measures solving two-step word problems with 80% accuracy across 4 of 5 trials.
EXPAND: TARGET-002

## III. RELATED SERVICES
LABEL: Occupational Therapy Direct Frequency
ASK: Please increase Caleb's occupational therapy from one 15-minute consult per quarter to 45 minutes weekly of direct OT targeting written endurance and keyboarding fluency.
EXPAND: TARGET-003

## IV. PRESENT LEVELS OF ACADEMIC ACHIEVEMENT AND FUNCTIONAL PERFORMANCE
LABEL: Written Expression Baseline
ASK: Please document Caleb's current independent paragraph length and typing words-per-minute baseline in his written expression Present Levels.
EXPAND: TARGET-004

==================================================
DETAILED TARGETS
==================================================

TARGET ID: TARGET-001
TARGET LABEL: Extended Time and Chunked Math Tests
IEP SECTION: Accommodations / Supports
ADVOCATE SAY THIS: Please add 50% extended time and chunked single-page sections on timed math tests and state assessments.
PUT IT HERE: Classroom & State Testing Accommodations, Page 11
POSSIBLE IEP WORDING: Caleb will receive 50% extended time and single-page chunked test sections on all timed classroom math tests and state math assessments.
WHY: Caleb's November WISC-V Processing Speed Index scored 79 (8th percentile), and classroom math records show he leaves the back half of timed quizzes blank even when he gets 90% right untimed.
EVIDENCE:
• WISC-V (November 2026): Processing Speed Index = 79 (8th percentile).
• Quarter 1 math work samples show 90% accuracy untimed vs. 45% completion on timed quizzes.
IF TEAM DISAGREES: Please document in PWN how timed math tests measure math mastery rather than processing speed when PSI is at the 8th percentile.
SOURCE: WISC-V Psychoeducational Report (Nov 2026) p. 4; Q1 Math Samples

TARGET ID: TARGET-002
TARGET LABEL: Multi-Step Math Word Problem Goal
IEP SECTION: Annual Goals
ADVOCATE SAY THIS: Please rewrite Caleb's math goal so the mastery criterion is consistent and measures solving two-step word problems with 80% accuracy across 4 of 5 trials.
PUT IT HERE: Measurable Annual Goals - Mathematics, Page 8
POSSIBLE IEP WORDING: Given 5 grade-level two-step math word problems with a visual checklist, Caleb will identify the operation and solve accurately with 80% accuracy across 4 of 5 consecutive probes.
WHY: Caleb's current math goal states 3 of 5 trials (80%), which is mathematically inconsistent (3 of 5 is 60%), and only measures single-step computation rather than word problems.
EVIDENCE:
• Current IEP page 8 lists mastery criterion as "3 of 5 trials (80% accuracy)".
• Teacher notes state Caleb computes single-step equations accurately but stalls when deciding what a two-step word problem is asking.
IF TEAM DISAGREES: How can the team track progress accurately when the written count and percentage disagree?
SOURCE: Current IEP p. 8; Teacher Math Observation Log

TARGET ID: TARGET-003
TARGET LABEL: Occupational Therapy Direct Frequency
IEP SECTION: Related Services / AAC
ADVOCATE SAY THIS: Please increase Caleb's occupational therapy from one 15-minute consult per quarter to 45 minutes weekly of direct OT targeting written endurance and keyboarding fluency.
PUT IT HERE: Related Services Schedule, Page 13
POSSIBLE IEP WORDING: Occupational Therapy (Direct): 45 minutes per week focusing on fine-motor writing stamina and functional keyboarding fluency.
WHY: The October OT evaluation documented hand cramping within 4 minutes of writing, and one 15-minute consult per quarter leaves Caleb without direct therapist instruction.
EVIDENCE:
• OT Evaluation (October 2026): hand fatigue and cramping observed after 4 minutes of continuous handwriting; BOT-2 Fine Motor Precision at 10th percentile.
• Current IEP page 13 lists one 15-minute OT consult per quarter.
IF TEAM DISAGREES: What data shows one 15-minute quarterly consult builds fine-motor endurance when cramping occurs within 4 minutes?
SOURCE: OT Evaluation (Oct 2026) p. 2; Current IEP p. 13

TARGET ID: TARGET-004
TARGET LABEL: Written Expression Baseline
IEP SECTION: Present Levels / Academics
ADVOCATE SAY THIS: Please document Caleb's current independent paragraph length and typing words-per-minute baseline in his written expression Present Levels.
PUT IT HERE: Present Levels - Written Expression, Page 5
POSSIBLE IEP WORDING: On MAP Language Usage (Fall 2026), Caleb scored at the 19th percentile; current classroom baseline is 3 sentences handwritten before fatigue and 14 WPM typed.
WHY: On MAP Language Usage, Caleb scored at the 19th percentile, but the IEP does not record how much he can write independently or how fast he types right now.
EVIDENCE:
• MAP Language Usage (Fall 2026) score at the 19th percentile.
• Current IEP page 5 includes no sentence-length or typing words-per-minute baseline.
IF TEAM DISAGREES: How will we measure whether writing supports are helping without knowing his current baseline?
SOURCE: Fall 2026 MAP Growth Report; Current IEP p. 5
`;

describe("Permanent Waypoint Blueprint Speaking Style (PG-043-BLP)", () => {
  const adminCaller = appRouter.createCaller({
    user: {
      id: 1,
      openId: "staff_byron",
      name: "Byron Honea",
      email: "byron@waypointadvocates.com",
      role: "admin",
    } as any,
    staffAccess: {
      isStaff: true,
      accountStatus: "active",
      hasAdminAccess: true,
      primaryRole: "owner",
      permissions: { files: "manage" },
    } as any,
  });

  it("1. Runs normal import -> save -> Blueprint flow for TWO fictional students (Tessa Morales & Caleb Brooks) covering eval, baseline, goal, service, and accommodation", async () => {
    // Seed/ensure two distinct fictional student IDs (fallback gracefully when DB mock returns null)
    const tessaId = 994101;
    const calebId = 994102;

    const contactMap = new Map<number, any>([
      [
        tessaId,
        {
          id: tessaId,
          firstName: "Tessa",
          lastName: "Morales",
          gradeLevel: "4th Grade",
          challenges: "Decoding multisyllabic words and expressive language",
          notes: "Completed October 2026 psychoeducational evaluation",
        },
      ],
      [
        calebId,
        {
          id: calebId,
          firstName: "Caleb",
          lastName: "Brooks",
          gradeLevel: "7th Grade",
          challenges: "Processing speed on timed math tests and handwriting fatigue",
          notes: "November 2026 WISC-V PSI 79",
        },
      ],
    ]);

    const contactSpy = vi.spyOn(db, "getContactById").mockImplementation(async (id: number) => {
      if (contactMap.has(id)) return contactMap.get(id);
      return null as any;
    });

    try {
      // ── Student 1: Tessa Morales ──
      const tessaParsed = await adminCaller.meetingWorkspace.parseAdvocateReadyImport({
        studentContactId: tessaId,
        rawContent: TESSA_ADVOCATE_READY_DOC,
        fileName: "Tessa_Morales_Advocate_Ready.txt",
      });
      expect(tessaParsed.success).toBe(true);
      expect(tessaParsed.targets.length).toBe(4);

      const tessaSaved = await adminCaller.meetingWorkspace.saveAdvocateReadyDraft({
        studentContactId: tessaId,
        meetingId: null,
        targets: tessaParsed.targets as any,
        detectedOrder: tessaParsed.detectedOrder,
        additionalItems: tessaParsed.additionalItems,
        mode: "replace",
      });
      expect(tessaSaved.success).toBe(true);
      expect(tessaSaved.targets.length).toBe(4);

      // Verify exact item-type accuracy (Rule 3: NEVER label eval/baseline/goal/service as accommodation!)
      expect(detectBlueprintItemType(tessaSaved.targets[0])).toBe("evaluation_update");
      expect(detectBlueprintItemType(tessaSaved.targets[1])).toBe("academic_baseline");
      expect(detectBlueprintItemType(tessaSaved.targets[2])).toBe("missing_goal");
      expect(detectBlueprintItemType(tessaSaved.targets[3])).toBe("service");

      // Verify EVERY Tessa item passes the pre-save read-aloud gate & has varied openings
      const tessaOpenings: string[] = [];
      for (const item of tessaSaved.targets) {
        const itemType = detectBlueprintItemType(item);
        expect(isVagueTitleOnlyRequest(item.parentWhatWeWant, item.targetName)).toBe(false);
        expect(item.whatToSayToParent).toBeTruthy();
        expect(item.whatToSayToParent).not.toMatch(/\bdeonte\b/i);
        expect(item.whatToSayToParent).not.toMatch(/\bi-?ready\b/i);
        expect(item.whatToSayToParent).not.toMatch(/\bpossible\s+accommodation\b/i);
        expect(item.whatToSayToParent).not.toMatch(/\bplease\s+(incorporate|establish|add|increase)\b/i);
        expect(item.whatToSayToParent).not.toMatch(/to ensure appropriate classroom support/i);

        const audit = auditBlueprintParentScript({
          script: item.whatToSayToParent!,
          whatWeWant: item.parentWhatWeWant!,
          targetName: item.targetName,
          studentFirstName: "Tessa",
          itemType,
          sourceContextText: `${item.supportingEvidence} ${item.whyWeWantIt} ${item.quickAdvocateSayThis}`,
          previousOpenings: tessaOpenings,
        });
        expect(audit.passed, `Tessa item "${item.targetName}" failed audit: ${JSON.stringify(audit.issues)}`).toBe(true);
        tessaOpenings.push(audit.openingStem);
      }

      // ── Student 2: Caleb Brooks ──
      const calebParsed = await adminCaller.meetingWorkspace.parseAdvocateReadyImport({
        studentContactId: calebId,
        rawContent: CALEB_ADVOCATE_READY_DOC,
        fileName: "Caleb_Brooks_Advocate_Ready.txt",
      });
      expect(calebParsed.success).toBe(true);
      expect(calebParsed.targets.length).toBe(4);

      const calebSaved = await adminCaller.meetingWorkspace.saveAdvocateReadyDraft({
        studentContactId: calebId,
        meetingId: null,
        targets: calebParsed.targets as any,
        detectedOrder: calebParsed.detectedOrder,
        additionalItems: calebParsed.additionalItems,
        mode: "replace",
      });
      expect(calebSaved.success).toBe(true);
      expect(calebSaved.targets.length).toBe(4);

      expect(detectBlueprintItemType(calebSaved.targets[0])).toBe("accommodation");
      expect(detectBlueprintItemType(calebSaved.targets[1])).toBe("goal");
      expect(detectBlueprintItemType(calebSaved.targets[2])).toBe("service");
      expect(detectBlueprintItemType(calebSaved.targets[3])).toBe("academic_baseline");

      const calebOpenings: string[] = [];
      for (const item of calebSaved.targets) {
        const itemType = detectBlueprintItemType(item);
        expect(isVagueTitleOnlyRequest(item.parentWhatWeWant, item.targetName)).toBe(false);
        expect(item.whatToSayToParent).toBeTruthy();
        expect(item.whatToSayToParent).not.toMatch(/\bdeonte\b/i);
        expect(item.whatToSayToParent).not.toMatch(/\btessa\b/i);
        expect(item.whatToSayToParent).not.toMatch(/\bplease\s+(add|rewrite|increase|document)\b/i);
        if (itemType !== "accommodation") {
          expect(item.whatToSayToParent).not.toMatch(/\bpossible\s+accommodation\b/i);
        }

        const audit = auditBlueprintParentScript({
          script: item.whatToSayToParent!,
          whatWeWant: item.parentWhatWeWant!,
          targetName: item.targetName,
          studentFirstName: "Caleb",
          itemType,
          sourceContextText: `${item.supportingEvidence} ${item.whyWeWantIt} ${item.quickAdvocateSayThis}`,
          previousOpenings: calebOpenings,
        });
        expect(audit.passed, `Caleb item "${item.targetName}" failed audit: ${JSON.stringify(audit.issues)}`).toBe(true);
        calebOpenings.push(audit.openingStem);
      }

      // Consecutive openings must vary across adjacent items
      expect(tessaOpenings[0]).not.toBe(tessaOpenings[1]);
      expect(tessaOpenings[1]).not.toBe(tessaOpenings[2]);
      expect(calebOpenings[0]).not.toBe(calebOpenings[1]);
      expect(calebOpenings[1]).not.toBe(calebOpenings[2]);
    } finally {
      contactSpy.mockRestore();
    }
  });

  it("2. Pre-save read-aloud gate catches bad drafts (parent doing school job, title repeated as request, generic filler, Deonte leakage) and automatically rewrites before saving", async () => {
    let callCount = 0;
    const mockLlmInvoker = async () => {
      callCount += 1;
      if (callCount === 1) {
        // Deliberately terrible first draft hitting every forbidden defect!
        return JSON.stringify({
          items: [
            {
              id: "t-bad-1",
              parentWhatWeWant: "Foundational Reading Baseline",
              whatToSayToParent:
                "Please establish a reading baseline for Deonte to ensure appropriate classroom support. Can you update the IEP with his kindergarten range i-Ready scores?",
            },
            {
              id: "t-bad-2",
              parentWhatWeWant: "Speech-Language Direct Therapy",
              whatToSayToParent:
                "We found a possible accommodation that may help with speech. We'd like to ask the IEP team to consider Speech-Language Direct Therapy so Tessa can have better support (to ensure appropriate classroom support). Does that sound helpful based on what you see?",
            },
          ],
        });
      }
      // Second call = automatic rewrite pass returning clean, read-aloud Waypoint voice!
      return JSON.stringify({
        items: [
          {
            id: "t-bad-1",
            parentWhatWeWant:
              "Add Tessa's October STAR Reading 12th-percentile score and current decoding probe data to her reading Present Levels.",
            whatToSayToParent:
              "On STAR Reading in October, Tessa's reading score came back at the 12th percentile, and her IEP still doesn't show how she's doing with decoding versus comprehension. I'd like the team to walk us through her recent phonics probes and put a clear starting point in the IEP. When Tessa hits an unfamiliar word while reading at home, what do you see her do?",
          },
          {
            id: "t-bad-2",
            parentWhatWeWant:
              "Increase Tessa's speech-language services from 30 minutes monthly consult to 60 minutes weekly of direct therapy.",
            whatToSayToParent:
              "Right now, Tessa's IEP only lists 30 minutes a month of indirect speech consult, even though her September CELF-5 came back at the 11th percentile. I'd ask the team to move that to 60 minutes a week of direct therapy so she gets regular practice with a speech therapist. When you give Tessa multi-step directions at home, how does she usually handle them?",
          },
        ],
      });
    };

    const result = await generateBlueprintParentScriptsWithGate(
      [
        {
          id: "t-bad-1",
          targetName: "Foundational Reading Baseline",
          iepSection: "Present Levels / Academics",
          quickAdvocateSayThis:
            "Please establish a current decoding baseline using Tessa's October STAR Reading 12th-percentile score and phonics probes.",
          whyWeWantIt:
            "On STAR Reading in October, Tessa scored at the 12th percentile and Present Levels contain no decoding probe data.",
          supportingEvidence: "STAR Reading Fall 2026 (12th percentile); Draft IEP p. 4.",
          parentWhatWeWant: "Foundational Reading Baseline",
        },
        {
          id: "t-bad-2",
          targetName: "Speech-Language Direct Therapy",
          iepSection: "Related Services / AAC",
          quickAdvocateSayThis:
            "Please increase Tessa's speech-language services from 30 minutes monthly consult to 60 minutes weekly direct therapy.",
          whyWeWantIt:
            "September CELF-5 Recalling Sentences score was at the 11th percentile and monthly consult gives no direct SLP time.",
          supportingEvidence: "CELF-5 (Sept 2026) 11th percentile; IEP p. 14 lists 30 min/month consult.",
          parentWhatWeWant: "Speech-Language Direct Therapy",
        },
      ],
      {
        studentName: "Tessa Morales",
        llmInvoker: mockLlmInvoker,
      }
    );

    expect(callCount).toBe(2); // Initial pass failed gate -> triggered automatic rewrite pass!
    expect(result.rewrittenByGateCount).toBe(2);
    expect(result.itemAudits[0].source).toBe("ai_rewritten_passed");
    expect(result.itemAudits[0].initialFailureCodes).toContain("asks_parent_to_do_school_job");
    expect(result.itemAudits[0].initialFailureCodes).toContain("cross_student_leakage");
    expect(result.itemAudits[0].initialFailureCodes).toContain("generic_reason_any_child");
    expect(result.itemAudits[1].initialFailureCodes).toContain("mislabeled_item_type");
    expect(result.itemAudits.every((a) => a.passed)).toBe(true);

    // Final saved scripts are completely clean & Deonte-free
    expect(result.targets[0].whatToSayToParent).not.toMatch(/\bdeonte\b/i);
    expect(result.targets[0].whatToSayToParent).toContain("STAR Reading");
    expect(result.targets[0].parentWhatWeWant).not.toBe("Foundational Reading Baseline");
    expect(result.targets[1].whatToSayToParent).not.toMatch(/\bpossible\s+accommodation\b/i);
    expect(result.targets[1].whatToSayToParent).toContain("CELF-5");
    expect(extractOpeningStem(result.targets[0].whatToSayToParent!)).not.toBe(
      extractOpeningStem(result.targets[1].whatToSayToParent!)
    );
  });

  it("3. Refreshes existing generated Blueprint scripts while strictly preserving advocate edits, source links, parent input, and plan decisions", async () => {
    const legacyTargets: any[] = [
      {
        id: "legacy-unedited",
        externalTargetId: "TARGET-001",
        targetName: "Extended Time and Chunked Math Tests",
        iepSection: "Accommodations / Supports",
        quickAdvocateSayThis:
          "Please add 50% extended time and chunked single-page sections on timed math tests.",
        whyWeWantIt:
          "Caleb's November WISC-V Processing Speed Index scored 79 (8th percentile) and he leaves half of timed math quizzes blank.",
        supportingEvidence: "WISC-V (Nov 2026) PSI = 79 (8th percentile); Q1 math quizzes.",
        sources: ["WISC-V Report p. 4", "Q1 Math Samples"],
        sourceRef: {
          documentId: 77,
          fileName: "Caleb_WISC_V_Nov2026.pdf",
          pdfPageNumber: 4,
          verificationStatus: "verified",
        },
        parentWhatWeWant: "Extended Time and Chunked Math Tests", // legacy vague title!
        parentWhyWeWantIt: "To ensure appropriate classroom support.", // legacy filler!
        parentInput: "Mom says Caleb freezes whenever a timer is sitting on his desk.",
        whatToSayToParent:
          "We found a possible accommodation that may help with please add 50% extended time so Caleb can have better support (to ensure appropriate classroom support). Does that sound helpful based on what you see?",
        whatToSayToParentEdited: false,
        parentReviewStatus: "parent_approved",
        blueprintDestination: "final_meeting_plan",
        priority: "high",
        notes: "Bring Q1 quiz comparison to table",
        tags: ["IMPORTANT"],
        meetingStatus: "NOT_DISCUSSED",
      },
      {
        id: "legacy-edited",
        externalTargetId: "TARGET-002",
        targetName: "Occupational Therapy Direct Frequency",
        iepSection: "Related Services / AAC",
        quickAdvocateSayThis:
          "Please increase Caleb's OT from one 15-minute quarterly consult to 45 minutes weekly direct OT.",
        whyWeWantIt: "OT evaluation showed hand cramping after 4 minutes of handwriting.",
        supportingEvidence: "OT Evaluation (Oct 2026) p. 2; IEP p. 13.",
        sources: ["OT Evaluation (Oct 2026) p. 2"],
        evalSourceRef: {
          documentId: 88,
          fileName: "Caleb_OT_Eval_Oct2026.pdf",
          pdfPageNumber: 2,
          verificationStatus: "verified",
        },
        parentWhatWeWant: "Occupational Therapy Direct Frequency", // legacy vague title!
        parentInput: "Dad noticed Caleb shakes his hand out after writing three sentences.",
        whatToSayToParent:
          "My hand-crafted custom script that Byron wrote specifically for Caleb's parents — keep this exact wording.",
        whatToSayToParentEdited: true,
        parentReviewStatus: "ready_for_meeting",
        blueprintDestination: "keep_in_blueprint",
        priority: "medium",
        notes: "Advocate confirmed with OT clinic",
        meetingStatus: "NOT_DISCUSSED",
      },
    ];

    const refreshed = await adminCaller.meetingWorkspace.refreshBlueprintParentScripts({
      studentContactId: 994102,
      forceOverwriteEdited: false,
      previewOnly: false,
      persist: false,
      targetsOverride: legacyTargets,
    });

    expect(refreshed.success).toBe(true);
    expect(refreshed.refreshedCount).toBe(1);
    expect(refreshed.preservedEditedCount).toBe(1);

    const item0 = refreshed.targets[0];
    const item1 = refreshed.targets[1];

    // Item 0 (unedited): refreshed script & repaired concrete request!
    expect(item0.whatToSayToParent).not.toContain("to ensure appropriate classroom support");
    expect(item0.whatToSayToParent).not.toContain("please add");
    expect(item0.whatToSayToParent).toContain("50% extended time");
    expect(item0.parentWhatWeWant).not.toBe("Extended Time and Chunked Math Tests");
    expect(buildConcreteTeamRequest(item0)).toContain("50% extended time");

    // Item 0: source links, parent input, and plan decisions 100% preserved!
    expect(item0.sources).toEqual(["WISC-V Report p. 4", "Q1 Math Samples"]);
    expect(item0.sourceRef?.documentId).toBe(77);
    expect(item0.parentInput).toBe("Mom says Caleb freezes whenever a timer is sitting on his desk.");
    expect(item0.parentReviewStatus).toBe("parent_approved");
    expect(item0.blueprintDestination).toBe("final_meeting_plan");
    expect(item0.priority).toBe("high");
    expect(item0.notes).toBe("Bring Q1 quiz comparison to table");
    expect(item0.tags).toEqual(["IMPORTANT"]);

    // Item 1 (advocate-edited): manual script, source links, parent input, and decisions 100% preserved!
    expect(item1.whatToSayToParent).toBe(
      "My hand-crafted custom script that Byron wrote specifically for Caleb's parents — keep this exact wording."
    );
    expect(item1.whatToSayToParentEdited).toBe(true);
    expect(item1.parentWhatWeWant).toContain("45 minutes weekly direct OT");
    expect(item1.evalSourceRef?.documentId).toBe(88);
    expect(item1.parentInput).toBe("Dad noticed Caleb shakes his hand out after writing three sentences.");
    expect(item1.parentReviewStatus).toBe("ready_for_meeting");
    expect(item1.blueprintDestination).toBe("keep_in_blueprint");

    // Previewing a fresh suggestion on the manually edited item NEVER overwrites it
    const previewRes = await adminCaller.meetingWorkspace.refreshBlueprintParentScripts({
      studentContactId: 994102,
      onlyTargetId: "legacy-edited",
      forceOverwriteEdited: false,
      previewOnly: true,
      persist: false,
      targetsOverride: refreshed.targets,
    });
    expect(previewRes.previewScript).toBeTruthy();
    expect(previewRes.previewScript).not.toBe(item1.whatToSayToParent);
    expect(previewRes.targets[1].whatToSayToParent).toBe(item1.whatToSayToParent);
    expect(previewRes.targets[1].whatToSayToParentEdited).toBe(true);
  });
});
