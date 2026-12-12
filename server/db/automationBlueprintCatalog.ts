/**
 * server/db/automationBlueprintCatalog.ts
 *
 * Phase 5 — Automation Factory: Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 *
 * Authoritative starter catalog of 24 executable Blueprint Templates built directly on
 * Phase 2's `WorkshopWorkflowGraph`.
 *  - Preserves ALL 11 existing prebuilt/suggested templates (with exact `legacyTemplateId`)
 *  - Adds the 13 missing foundational templates specified in Section 21 (zero duplicates)
 *  - Zero real student/family PII; every workflow uses dynamic merge fields
 *  - Includes deterministic $0-credit 8-question plain-language explanation generator
 */

import type {
  AutomationBlueprintTemplate,
  BlueprintPlainExplanation,
} from "../../shared/automationBlueprintTemplatesTypes";
import {
  flattenAllStations,
  type WorkshopStation,
  type WorkshopWorkflowGraph,
} from "../../shared/automationWorkshopGraph";

const NOW_ISO = "2026-12-01T12:00:00.000Z";

interface StarterBlueprintSeed {
  id: string;
  legacyTemplateId?: string | null;
  name: string;
  tubeLabel: string;
  category: string;
  description: string;
  intendedPurpose: string;
  instructions: string;
  tags: string[];
  requiredIntegrations: string[];
  isGettingStarted?: boolean;
  involvesCrofty?: boolean;
  recommendedPriority?: number;
  requiredSubscriptionFeatures?: string[];
  availableCapabilities?: string[];
  graph: WorkshopWorkflowGraph;
}

function makeStarter(seed: StarterBlueprintSeed): AutomationBlueprintTemplate {
  return {
    id: seed.id,
    legacyTemplateId: seed.legacyTemplateId ?? null,
    name: seed.name,
    tubeLabel: seed.tubeLabel,
    category: seed.category,
    description: seed.description,
    intendedPurpose: seed.intendedPurpose,
    instructions: seed.instructions,
    tags: seed.tags,
    requiredIntegrations: seed.requiredIntegrations,
    ownerType: "platform",
    ownerCompanyId: null,
    ownerLabel: "Platform Library",
    sourceLabel: "Platform Blueprint Archive",
    visibility: "platform_all",
    requiredSubscriptionFeatures: seed.requiredSubscriptionFeatures ?? ["automations"],
    availableCapabilities: seed.availableCapabilities ?? ["drafting", "simulation", "customization"],
    isGettingStarted: Boolean(seed.isGettingStarted),
    involvesCrofty: Boolean(seed.involvesCrofty),
    recommendedPriority: seed.recommendedPriority ?? 50,
    version: 1,
    versionHistory: [
      {
        version: 1,
        authorName: "Platform Engineering",
        updatedAtIso: NOW_ISO,
        changeSummary: "Initial verified release in the Blueprint Archive.",
      },
    ],
    createdByName: "Platform Library",
    createdAtIso: NOW_ISO,
    updatedAtIso: NOW_ISO,
    graph: {
      ...seed.graph,
      name: seed.name,
      description: seed.description,
    },
  };
}

export const PLATFORM_BLUEPRINT_CATALOG: AutomationBlueprintTemplate[] = [
  // 1. New inquiry welcome (PRESERVED: tpl-discovery-intake)
  makeStarter({
    id: "tpl-discovery-intake",
    legacyTemplateId: "tpl-discovery-intake",
    name: "New inquiry welcome",
    tubeLabel: "New inquiry welcome",
    category: "Lead management",
    description: "Welcome inquiring families immediately, assign the intake packet, and alert the advocate.",
    intendedPurpose:
      "Responds to new family inquiries within minutes, shares the Student Intake Smart File in the Parent Portal, and creates a 24-hour triage task.",
    instructions:
      "Connect your company email account, confirm your Lead Inquiry Welcome email template, and choose the default advocate for triage tasks.",
    tags: ["intake", "leads", "welcome", "onboarding"],
    requiredIntegrations: ["email", "smart_files", "tasks"],
    isGettingStarted: true,
    recommendedPriority: 100,
    graph: {
      version: 2,
      name: "New inquiry welcome",
      description: "Welcome inquiring families immediately and assign intake packet.",
      trigger: {
        id: "t-niw",
        kind: "trigger",
        name: "New inquiry",
        icon: "inquiry",
        config: { triggerEvent: "inquiry_received", pastScheduledPolicy: "skip_past_steps" },
      },
      stations: [
        {
          id: "niw-email",
          kind: "action",
          name: "Send welcome email",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_intake_welcome",
            templateName: "Lead Inquiry Welcome & Discovery Guide",
            emailSubject: "We received your inquiry for {{studentName}} — Next steps",
            emailBody:
              "Hello {{parentFirstName}},\n\nThank you for reaching out about {{studentName}}. Here is what to expect next and how to share key IEP records ahead of your Discovery Call.",
          },
        },
        {
          id: "niw-file",
          kind: "action",
          name: "Assign intake form",
          icon: "file",
          config: {
            actionSubtype: "assign_smart_file",
            fileId: "1",
            fileName: "Intake Questionnaire & IEP Records Upload",
            notifyParentByEmail: true,
          },
        },
        {
          id: "niw-task",
          kind: "action",
          name: "Create triage task",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Triage family inquiry & verify upcoming IEP dates for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
            createImmediateTaskWithDueDate: true,
          },
        },
      ],
    },
  }),

  // 2. Discovery call follow-up (PRESERVED: tpl-discovery-prep)
  makeStarter({
    id: "tpl-discovery-prep",
    legacyTemplateId: "tpl-discovery-prep",
    name: "Discovery call follow-up",
    tubeLabel: "Discovery call follow-up",
    category: "Discovery calls",
    description: "Confirm booked discovery calls, prepare the family, and guide post-call next steps.",
    intendedPurpose:
      "Sends an instant discovery confirmation with a short document checklist, prepares the advocate 2 hours before the call, and follows up cleanly afterward.",
    instructions:
      "Connect Calendar and Email, then confirm the Discovery Confirmation email template and assigned advocate.",
    tags: ["discovery", "calendar", "consultation"],
    requiredIntegrations: ["calendar", "email", "tasks"],
    isGettingStarted: true,
    recommendedPriority: 96,
    graph: {
      version: 2,
      name: "Discovery call follow-up",
      description: "Prepare families and advocates before and after a Discovery Call.",
      trigger: {
        id: "t-dcf",
        kind: "trigger",
        name: "Discovery booked",
        icon: "calendar",
        config: {
          triggerEvent: "session_booked",
          meetingType: "Discovery Consultation",
          pastScheduledPolicy: "skip_past_steps",
        },
      },
      stations: [
        {
          id: "dcf-confirm",
          kind: "action",
          name: "Send call confirmation",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_intake_welcome",
            templateName: "Lead Inquiry Welcome & Discovery Guide",
            emailSubject: "Confirmed: Discovery Consultation for {{studentName}}",
            emailBody:
              "Hi {{parentFirstName}},\n\nYour Discovery Call is confirmed. Having your latest IEP and any recent evaluation reports handy helps us make the most of our time.",
          },
        },
        {
          id: "dcf-wait",
          kind: "wait",
          name: "Wait until 2 hrs before",
          icon: "clock",
          config: {
            waitMode: "before_event",
            delayValue: 2,
            delayUnit: "hours",
            delayAnchor: "before_event",
          },
        },
        {
          id: "dcf-task",
          kind: "action",
          name: "Review intake notes",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Review intake notes & district profile before Discovery Call for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
            createImmediateTaskWithDueDate: true,
          },
        },
      ],
    },
  }),

  // 3. Document reminder (NEW Section 21: Document upload reminder)
  makeStarter({
    id: "tpl-document-upload-reminder",
    name: "Document reminder",
    tubeLabel: "Document reminder",
    category: "Document collection",
    description: "Check whether requested school records were uploaded and gently remind the parent if missing.",
    intendedPurpose:
      "Waits 3 days after records are requested, checks if the parent uploaded files to the Document Vault, and sends a warm reminder only when documents are still missing.",
    instructions:
      "Connect Email so reminders can be sent automatically when documents remain outstanding.",
    tags: ["documents", "vault", "records", "reminder"],
    requiredIntegrations: ["email", "smart_files", "tasks"],
    isGettingStarted: true,
    recommendedPriority: 95,
    graph: {
      version: 2,
      name: "Document reminder",
      description: "Remind the parent if requested documents have not been uploaded yet.",
      trigger: {
        id: "t-docrem",
        kind: "trigger",
        name: "Records requested",
        icon: "file",
        config: { triggerEvent: "file_assigned", pastScheduledPolicy: "skip_past_steps" },
      },
      stations: [
        {
          id: "docrem-wait",
          kind: "wait",
          name: "Wait 3 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 3, delayUnit: "days", delayAnchor: "after_trigger" },
        },
        {
          id: "docrem-dec",
          kind: "decision",
          name: "Files uploaded?",
          icon: "file",
          config: {
            question: "Files uploaded?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "c-doc-1", field: "documents_uploaded", operator: "is_present", value: "" }],
            branches: [
              {
                id: "b-doc-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "docrem-end-yes",
                    kind: "end",
                    name: "Finish",
                    icon: "check",
                    config: { endOutcome: "complete_success", endSummaryNote: "Documents already in Vault." },
                  },
                ],
              },
              {
                id: "b-doc-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "docrem-email",
                    kind: "action",
                    name: "Send upload reminder",
                    icon: "mail",
                    config: {
                      actionSubtype: "send_email",
                      recipientScope: "parent",
                      templateId: "tpl_prep_checklist",
                      templateName: "IEP Meeting Prep Checklist",
                      emailSubject: "Quick reminder: Upload {{studentName}}'s records to your Vault",
                      emailBody:
                        "Hi {{parentFirstName}},\n\nWhenever you have a moment, you can upload or scan {{studentName}}'s latest IEP and evaluations directly into your Parent Portal Document Vault.",
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  }),

  // 4. Meeting link reminder (FLAGSHIP BLUEPRINT matching authoritative reference!)
  makeStarter({
    id: "tpl-meeting-link-reminder",
    name: "Meeting link reminder",
    tubeLabel: "Meeting link reminder",
    category: "Meeting reminders",
    description: "Remind the parent only when the meeting link is missing.",
    intendedPurpose:
      "Checks tomorrow's scheduled IEP or advocacy meeting to verify whether the virtual meeting link is on file. If present, finishes cleanly; if missing, emails the parent to forward it.",
    instructions:
      "Verify Calendar is connected and connect your company Email account before activating so missing-link reminders deliver automatically.",
    tags: ["meeting", "link", "reminder", "calendar"],
    requiredIntegrations: ["calendar", "email"],
    isGettingStarted: true,
    recommendedPriority: 99,
    graph: {
      version: 2,
      name: "Meeting link reminder",
      description: "Remind the parent only when the meeting link is missing.",
      trigger: {
        id: "t-mlr",
        kind: "trigger",
        name: "Meeting tomorrow",
        icon: "calendar",
        config: {
          triggerEvent: "before_meeting_starts",
          meetingType: "Any Meeting",
          pastScheduledPolicy: "skip_past_steps",
        },
      },
      stations: [
        {
          id: "mlr-dec",
          kind: "decision",
          name: "Link received?",
          icon: "link",
          config: {
            question: "Link received?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "c-mlr-1", field: "meeting_link", operator: "is_present", value: "" }],
            branches: [
              {
                id: "b-mlr-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "mlr-finish",
                    kind: "end",
                    name: "Finish",
                    icon: "check",
                    config: {
                      endOutcome: "complete_success",
                      endSummaryNote: "Meeting link is already confirmed on file.",
                    },
                  },
                ],
              },
              {
                id: "b-mlr-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "mlr-email",
                    kind: "action",
                    name: "Email parent",
                    icon: "mail",
                    config: {
                      actionSubtype: "send_email",
                      recipientScope: "parent",
                      templateId: "tpl_prep_checklist",
                      templateName: "Meeting Link Request",
                      emailSubject: "Quick check: Virtual link for tomorrow's meeting for {{studentName}}",
                      emailBody:
                        "Hi {{parentFirstName}},\n\nWe are looking forward to tomorrow's meeting for {{studentName}}. Could you forward the school's virtual meeting link when you receive it?",
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  }),

  // 5. After the IEP meeting (PRESERVED: tpl-post-iep-pwn-audit)
  makeStarter({
    id: "tpl-post-iep-pwn-audit",
    legacyTemplateId: "tpl-post-iep-pwn-audit",
    name: "After the IEP meeting",
    tubeLabel: "After the IEP meeting",
    category: "Meeting follow-up",
    description: "Send a warm post-meeting debrief, track Prior Written Notice (PWN), and schedule an audit task.",
    intendedPurpose:
      "Runs after an IEP meeting concludes to send the parent a clear PWN watch checklist, assign the final draft upload Smart File, and schedule a 7-day advocate compliance audit.",
    instructions:
      "Ensure Calendar and Email are connected and confirm the advocate responsible for reviewing Prior Written Notice documents.",
    tags: ["iep", "pwn", "post-meeting", "accountability"],
    requiredIntegrations: ["calendar", "email", "smart_files", "tasks"],
    isGettingStarted: true,
    recommendedPriority: 94,
    graph: {
      version: 2,
      name: "After the IEP meeting",
      description: "Send post-meeting debrief and track district Prior Written Notice (PWN).",
      trigger: {
        id: "t-pwn",
        kind: "trigger",
        name: "Meeting ended",
        icon: "calendar",
        config: {
          triggerEvent: "after_meeting_ends",
          meetingType: "Any Meeting",
          pastScheduledPolicy: "skip_past_steps",
        },
      },
      stations: [
        {
          id: "pwn-wait1",
          kind: "wait",
          name: "Wait 2 hours",
          icon: "clock",
          config: { waitMode: "after_event", delayValue: 2, delayUnit: "hours", delayAnchor: "after_event" },
        },
        {
          id: "pwn-email",
          kind: "action",
          name: "Send debrief email",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "pwn-review",
            templateName: "Post-IEP: PWN Document Review Checklist",
            emailSubject: "Post-IEP debrief for {{studentName}} & PWN watch checklist",
            emailBody:
              "Hi {{parentFirstName}},\n\nThank you for partnering today for {{studentName}}. Here is what to look for when the school sends the Prior Written Notice (PWN).",
          },
        },
        {
          id: "pwn-file",
          kind: "action",
          name: "Assign PWN upload",
          icon: "file",
          config: {
            actionSubtype: "assign_smart_file",
            fileId: "4",
            fileName: "Prior Written Notice (PWN) & Final Proposed IEP Upload",
            notifyParentByEmail: true,
          },
        },
        {
          id: "pwn-wait2",
          kind: "wait",
          name: "Wait 7 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 7, delayUnit: "days", delayAnchor: "after_prev" },
        },
        {
          id: "pwn-task",
          kind: "action",
          name: "Audit PWN against notes",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Audit District PWN against Meeting Blueprint for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
            createImmediateTaskWithDueDate: true,
          },
        },
      ],
    },
  }),

  // 6. Renewal check-in (NEW Section 21: Client renewal check-in)
  makeStarter({
    id: "tpl-client-renewal-checkin",
    name: "Renewal check-in",
    tubeLabel: "Renewal check-in",
    category: "Client retention",
    description: "Check in before a family's advocacy service period renews and offer a quick strategy call.",
    intendedPurpose:
      "Proactively reviews upcoming service renewals 30 days ahead, sends a warm progress check-in to the parent, and alerts the advocate to discuss next-semester goals.",
    instructions:
      "Connect Email and choose the advocate or client care coordinator responsible for renewal check-ins.",
    tags: ["renewal", "retention", "check-in"],
    requiredIntegrations: ["calendar", "email", "tasks"],
    isGettingStarted: false,
    recommendedPriority: 84,
    graph: {
      version: 2,
      name: "Renewal check-in",
      description: "Check in with active families 30 days before service renewal.",
      trigger: {
        id: "t-ren",
        kind: "trigger",
        name: "30 days before renewal",
        icon: "calendar",
        config: {
          triggerEvent: "project_date",
          projectDateSource: "next_iep_date",
          pastScheduledPolicy: "skip_past_steps",
        },
      },
      stations: [
        {
          id: "ren-task",
          kind: "action",
          name: "Review case wins",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Summarize progress & upcoming school milestones for {{studentName}} renewal check-in",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
        {
          id: "ren-email",
          kind: "action",
          name: "Email check-in invite",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "welcome-email",
            templateName: "Advocacy Progress & Renewal Check-In",
            emailSubject: "Checking in on {{studentName}}'s progress & upcoming school term",
            emailBody:
              "Hi {{parentFirstName}},\n\nAs we approach the next term for {{studentName}}, let's schedule a brief check-in to review what is working well and what we want to plan next.",
          },
        },
      ],
    },
  }),

  // 7. Signed agreement → Full onboarding (PRESERVED: tpl-contract-onboarding)
  makeStarter({
    id: "tpl-contract-onboarding",
    legacyTemplateId: "tpl-contract-onboarding",
    name: "Signed agreement onboarding",
    tubeLabel: "Signed agreement onboarding",
    category: "Client onboarding",
    description: "Welcome newly enrolled families, assign the FERPA release, and launch the baseline review.",
    intendedPurpose:
      "Fires immediately when a service agreement is signed to welcome the family, deliver the FERPA consent checklist, and schedule the initial records audit.",
    instructions:
      "Connect Email and verify your FERPA Release Smart File before activating.",
    tags: ["agreement", "onboarding", "ferpa", "retainer"],
    requiredIntegrations: ["email", "smart_files", "tasks"],
    isGettingStarted: true,
    recommendedPriority: 97,
    graph: {
      version: 2,
      name: "Signed agreement onboarding",
      description: "Launch full family onboarding the moment a service agreement is signed.",
      trigger: {
        id: "t-onb",
        kind: "trigger",
        name: "Agreement signed",
        icon: "file",
        config: { triggerEvent: "contract_completed", pastScheduledPolicy: "run_immediately" },
      },
      stations: [
        {
          id: "onb-email",
          kind: "action",
          name: "Send welcome & portal guide",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_contract_thanks",
            templateName: "Signed Contract Confirmation",
            emailSubject: "Welcome! Your signed agreement for {{studentName}} is confirmed",
            emailBody:
              "Hello {{parentFirstName}},\n\nWe are honored to support {{studentName}}. Your Parent Portal is ready for uploading school records.",
          },
        },
        {
          id: "onb-file",
          kind: "action",
          name: "Assign FERPA release",
          icon: "file",
          config: {
            actionSubtype: "assign_smart_file",
            fileId: "2",
            fileName: "FERPA Release & Comprehensive Records Checklist",
            notifyParentByEmail: true,
          },
        },
        {
          id: "onb-task",
          kind: "action",
          name: "Start baseline audit",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Complete Baseline IEP & Evaluation Audit for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
            createImmediateTaskWithDueDate: true,
          },
        },
      ],
    },
  }),

  // 8. Agreement signature reminder (NEW Section 21)
  makeStarter({
    id: "tpl-agreement-signature-reminder",
    name: "Agreement signature reminder",
    tubeLabel: "Agreement signature reminder",
    category: "Agreements",
    description: "Check whether a sent service agreement is signed after 48 hours and send a gentle reminder.",
    intendedPurpose:
      "Prevents unsigned agreements from stalling enrollment by checking signature status at 48 hours and sending a single polite reminder only if still unsigned.",
    instructions:
      "Connect Email and verify your Agreements Signing Desk link settings.",
    tags: ["agreements", "signature", "enrollment"],
    requiredIntegrations: ["email", "tasks"],
    isGettingStarted: true,
    recommendedPriority: 92,
    graph: {
      version: 2,
      name: "Agreement signature reminder",
      description: "Remind the parent if a service agreement remains unsigned after 48 hours.",
      trigger: {
        id: "t-agsig",
        kind: "trigger",
        name: "Agreement sent",
        icon: "file",
        config: { triggerEvent: "contract_sent", pastScheduledPolicy: "skip_past_steps" },
      },
      stations: [
        {
          id: "agsig-wait",
          kind: "wait",
          name: "Wait 48 hours",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 48, delayUnit: "hours", delayAnchor: "after_trigger" },
        },
        {
          id: "agsig-dec",
          kind: "decision",
          name: "Agreement signed?",
          icon: "file",
          config: {
            question: "Agreement signed?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "c-agsig-1", field: "agreement_signed", operator: "is_present", value: "" }],
            branches: [
              {
                id: "b-agsig-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "agsig-end",
                    kind: "end",
                    name: "Finish",
                    icon: "check",
                    config: { endOutcome: "complete_success" },
                  },
                ],
              },
              {
                id: "b-agsig-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "agsig-email",
                    kind: "action",
                    name: "Send signing reminder",
                    icon: "mail",
                    config: {
                      actionSubtype: "send_email",
                      recipientScope: "parent",
                      templateId: "welcome-email",
                      templateName: "Service Agreement Reminder",
                      emailSubject: "Your service agreement for {{studentName}} is ready to review",
                      emailBody:
                        "Hi {{parentFirstName}},\n\nJust checking in to make sure you received the service agreement for {{studentName}}. Please let us know if you have any questions.",
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  }),

  // 9. Missed discovery call follow-up (NEW Section 21)
  makeStarter({
    id: "tpl-missed-discovery-followup",
    name: "Missed discovery call follow-up",
    tubeLabel: "Missed discovery follow-up",
    category: "Discovery calls",
    description: "Reach out warmly when a family misses a discovery call and make rescheduling effortless.",
    intendedPurpose:
      "Supports busy parents who miss a scheduled call by immediately sending a no-pressure rescheduling email and logging a 2-day advocate follow-up task.",
    instructions:
      "Connect Calendar and Email, then confirm your booking link in the rescheduling email.",
    tags: ["discovery", "reschedule", "leads"],
    requiredIntegrations: ["calendar", "email", "tasks"],
    recommendedPriority: 88,
    graph: {
      version: 2,
      name: "Missed discovery call follow-up",
      description: "Send a warm rescheduling note if a family misses a discovery consultation.",
      trigger: {
        id: "t-mdc",
        kind: "trigger",
        name: "Call marked missed",
        icon: "calendar",
        config: { triggerEvent: "session_no_show", meetingType: "Discovery Consultation" },
      },
      stations: [
        {
          id: "mdc-email",
          kind: "action",
          name: "Send reschedule link",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "welcome-email",
            templateName: "Warm Reschedule Note",
            emailSubject: "We missed you today — easy link to reschedule for {{studentName}}",
            emailBody:
              "Hi {{parentFirstName}},\n\nWe know school and family schedules can shift unexpectedly. Whenever you are ready, pick a new time that works best for you.",
          },
        },
        {
          id: "mdc-wait",
          kind: "wait",
          name: "Wait 2 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 2, delayUnit: "days", delayAnchor: "after_prev" },
        },
        {
          id: "mdc-task",
          kind: "action",
          name: "Create check-in call task",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Follow up by phone with {{parentName}} to reschedule Discovery Call",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
      ],
    },
  }),

  // 10. Not yet · Stay in touch (NEW Section 21)
  makeStarter({
    id: "tpl-not-yet-lead-followup",
    name: "Not yet · Stay in touch",
    tubeLabel: "Not yet · Stay in touch",
    category: "Lead management",
    description: "Wait until a family's chosen follow-up date and remind the advocate to reconnect.",
    intendedPurpose:
      "Keeps families who are not ready to enroll today from slipping through the cracks by waiting respectfully and creating a timely follow-up call task.",
    instructions:
      "Confirm the lead stage name and default advocate assignment before activation.",
    tags: ["leads", "nurture", "follow-up"],
    requiredIntegrations: ["tasks"],
    isGettingStarted: true,
    recommendedPriority: 90,
    graph: {
      version: 2,
      name: "Not yet · Stay in touch",
      description: "Reconnect gently when a family asks to check back later.",
      trigger: {
        id: "t-ny",
        kind: "trigger",
        name: "Lead marked Not yet",
        icon: "inquiry",
        config: { triggerEvent: "stage_changed", stageTo: "Not Yet" },
      },
      stations: [
        {
          id: "ny-wait",
          kind: "wait",
          name: "Wait 30 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 30, delayUnit: "days", delayAnchor: "after_trigger" },
        },
        {
          id: "ny-task",
          kind: "action",
          name: "Create follow-up task",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Reconnect with {{parentName}} regarding {{studentName}}'s school year",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "low",
          },
        },
      ],
    },
  }),

  // 11. Enrollment & proposal reminder (PRESERVED: tpl-proposal-followup)
  makeStarter({
    id: "tpl-proposal-followup",
    legacyTemplateId: "tpl-proposal-followup",
    name: "Enrollment reminder",
    tubeLabel: "Enrollment reminder",
    category: "Enrollment",
    description: "Follow up warmly at Day 2 and Day 5 after an advocacy proposal is shared with a family.",
    intendedPurpose:
      "Answers parent questions promptly after a proposal is delivered and nudges the advocate for a personal touchpoint if enrollment is still open on Day 5.",
    instructions:
      "Connect Email and verify your follow-up wording before activating.",
    tags: ["proposal", "enrollment", "follow-up"],
    requiredIntegrations: ["email", "tasks"],
    recommendedPriority: 87,
    graph: {
      version: 2,
      name: "Enrollment reminder",
      description: "Check in after sharing an advocacy plan proposal.",
      trigger: {
        id: "t-prop",
        kind: "trigger",
        name: "Proposal sent",
        icon: "file",
        config: { triggerEvent: "proposal_submitted", pastScheduledPolicy: "skip_past_steps" },
      },
      stations: [
        {
          id: "prop-wait1",
          kind: "wait",
          name: "Wait 2 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 2, delayUnit: "days", delayAnchor: "after_trigger" },
        },
        {
          id: "prop-email",
          kind: "action",
          name: "Send Q&A check-in",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "welcome-email",
            templateName: "Advocacy Plan Proposal Follow-Up",
            emailSubject: "Checking in on {{studentName}}'s Advocacy Plan — any questions?",
            emailBody:
              "Hi {{parentFirstName}},\n\nI wanted to check in on the plan we shared for {{studentName}}. Reply anytime if you have questions about scope or upcoming school deadlines.",
          },
        },
        {
          id: "prop-wait2",
          kind: "wait",
          name: "Wait 3 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 3, delayUnit: "days", delayAnchor: "after_prev" },
        },
        {
          id: "prop-task",
          kind: "action",
          name: "Personal advocate check-in",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Call or message {{parentName}} regarding open Advocacy Plan for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
      ],
    },
  }),

  // 12. Missing IEP document reminder (NEW Section 21)
  makeStarter({
    id: "tpl-missing-iep-reminder",
    name: "Missing IEP document reminder",
    tubeLabel: "Missing IEP reminder",
    category: "Records Review",
    description: "Alert the parent and advocate if the current IEP is still missing ahead of Records Review.",
    intendedPurpose:
      "Checks before Records Review begins whether the student's current IEP PDF is in the Document Vault, emailing clear phone-scanning instructions if missing.",
    instructions:
      "Connect Email and confirm your Parent Portal scanner guidance template.",
    tags: ["records-review", "iep", "documents", "vault"],
    requiredIntegrations: ["email", "tasks"],
    recommendedPriority: 91,
    graph: {
      version: 2,
      name: "Missing IEP document reminder",
      description: "Ensure the student's current IEP is on file before Records Review begins.",
      trigger: {
        id: "t-miep",
        kind: "trigger",
        name: "Records review opened",
        icon: "file",
        config: { triggerEvent: "records_review_started" },
      },
      stations: [
        {
          id: "miep-dec",
          kind: "decision",
          name: "Current IEP on file?",
          icon: "file",
          config: {
            question: "Current IEP on file?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "c-miep-1", field: "current_iep_present", operator: "is_present", value: "" }],
            branches: [
              {
                id: "b-miep-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "miep-end",
                    kind: "end",
                    name: "Ready for review",
                    icon: "check",
                    config: { endOutcome: "complete_success" },
                  },
                ],
              },
              {
                id: "b-miep-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "miep-email",
                    kind: "action",
                    name: "Request IEP scan",
                    icon: "mail",
                    config: {
                      actionSubtype: "send_email",
                      recipientScope: "parent",
                      templateId: "tpl_prep_checklist",
                      templateName: "Current IEP Upload Request",
                      emailSubject: "Please upload or scan {{studentName}}'s current IEP",
                      emailBody:
                        "Hi {{parentFirstName}},\n\nTo start our Records Review for {{studentName}}, please upload or use your Parent Portal phone scanner to share the current IEP.",
                    },
                  },
                  {
                    id: "miep-task",
                    kind: "action",
                    name: "Flag missing IEP",
                    icon: "check",
                    config: {
                      actionSubtype: "create_task",
                      taskTitle: "Follow up on missing current IEP for {{studentName}} Records Review",
                      assigneeName: "Assigned Lead Advocate",
                      taskPriority: "high",
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  }),

  // 13. 10-Day FERPA records follow-up (PRESERVED: tpl-ferpa-followup)
  makeStarter({
    id: "tpl-ferpa-followup",
    legacyTemplateId: "tpl-ferpa-followup",
    name: "10-day FERPA records follow-up",
    tubeLabel: "FERPA records follow-up",
    category: "School communication",
    description: "Track school district FERPA record requests at Day 3 and escalate cleanly at Day 10.",
    intendedPurpose:
      "Prevents school districts from delaying cumulative files and evaluation protocols by logging a Day-3 receipt check and a Day-10 compliance follow-up + parent update.",
    instructions:
      "Connect Email and verify the staff members responsible for FERPA receipt verification and escalation.",
    tags: ["ferpa", "school", "records", "compliance"],
    requiredIntegrations: ["email", "tasks"],
    recommendedPriority: 89,
    graph: {
      version: 2,
      name: "10-day FERPA records follow-up",
      description: "Track school district educational record requests and escalate at Day 10.",
      trigger: {
        id: "t-ferpa",
        kind: "trigger",
        name: "FERPA form completed",
        icon: "file",
        config: { triggerEvent: "form_completed" },
      },
      stations: [
        {
          id: "ferpa-wait1",
          kind: "wait",
          name: "Wait 3 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 3, delayUnit: "days", delayAnchor: "after_trigger" },
        },
        {
          id: "ferpa-task1",
          kind: "action",
          name: "Verify district receipt",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Confirm school special ed office logged FERPA request for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
        {
          id: "ferpa-wait2",
          kind: "wait",
          name: "Wait 7 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 7, delayUnit: "days", delayAnchor: "after_prev" },
        },
        {
          id: "ferpa-task2",
          kind: "action",
          name: "Send 10-day follow-up",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Send 10-Day FERPA Compliance Follow-Up to Special Education Director for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
          },
        },
        {
          id: "ferpa-email",
          kind: "action",
          name: "Update parent",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_prep_checklist",
            templateName: "FERPA Records Status Update",
            emailSubject: "Update on {{studentName}}'s school records request",
            emailBody:
              "Hi {{parentFirstName}},\n\nWe are following up with the school district on {{studentName}}'s educational records request and will notify you as soon as files arrive.",
          },
        },
      ],
    },
  }),

  // 14. Parent concerns intake & check-in (NEW Category: Parent concerns)
  makeStarter({
    id: "tpl-parent-concerns-capture",
    name: "Parent concerns check-in",
    tubeLabel: "Parent concerns check-in",
    category: "Parent concerns",
    description: "Invite the parent to share concerns in their own words before Records Review or Blueprint.",
    intendedPurpose:
      "Captures parent priorities directly into Living Parent Concerns 10 days before an IEP meeting so every concern guides what the advocate checks in the records.",
    instructions:
      "Connect Calendar and Email, then confirm the Parent Vision & Concerns Smart File.",
    tags: ["parent-concerns", "blueprint", "records-review"],
    requiredIntegrations: ["calendar", "email", "smart_files"],
    recommendedPriority: 86,
    graph: {
      version: 2,
      name: "Parent concerns check-in",
      description: "Gather parent concerns in their own words ahead of Blueprint preparation.",
      trigger: {
        id: "t-pcc",
        kind: "trigger",
        name: "10 days before meeting",
        icon: "calendar",
        config: { triggerEvent: "before_meeting_starts", meetingType: "IEP Meeting" },
      },
      stations: [
        {
          id: "pcc-file",
          kind: "action",
          name: "Send concerns worksheet",
          icon: "file",
          config: {
            actionSubtype: "assign_smart_file",
            fileId: "3",
            fileName: "Parent Input & IEP Agenda Priority Worksheet",
            notifyParentByEmail: true,
          },
        },
        {
          id: "pcc-task",
          kind: "action",
          name: "Verify concerns registry",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Review parent concerns in {{studentName}}'s Living Parent Concerns registry",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
      ],
    },
  }),

  // 15. Blueprint call preparation brief (NEW Category: Blueprint preparation)
  makeStarter({
    id: "tpl-blueprint-call-prep",
    name: "Blueprint call preparation",
    tubeLabel: "Blueprint call prep",
    category: "Blueprint preparation",
    description: "Verify Records Review completion 48 hours before a Blueprint Call and prepare parent talking points.",
    intendedPurpose:
      "Ensures every scheduled Blueprint Call has a complete Records Review draft, verified findings, and parent-ready discussion topics 48 hours before the family joins.",
    instructions:
      "Ensure Calendar is connected and select the advocate who prepares Blueprint talking points.",
    tags: ["blueprint", "records-review", "meeting-prep"],
    requiredIntegrations: ["calendar", "tasks"],
    recommendedPriority: 93,
    graph: {
      version: 2,
      name: "Blueprint call preparation",
      description: "Ensure Records Review and talking points are ready 48 hours before Blueprint Call.",
      trigger: {
        id: "t-bcp",
        kind: "trigger",
        name: "Blueprint call in 48 hrs",
        icon: "calendar",
        config: { triggerEvent: "before_meeting_starts", meetingType: "Blueprint Call" },
      },
      stations: [
        {
          id: "bcp-dec",
          kind: "decision",
          name: "Records review ready?",
          icon: "file",
          config: {
            question: "Records review ready?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "c-bcp-1", field: "records_review_ready", operator: "is_present", value: "" }],
            branches: [
              {
                id: "b-bcp-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "bcp-task-ok",
                    kind: "action",
                    name: "Final talking points check",
                    icon: "check",
                    config: {
                      actionSubtype: "create_task",
                      taskTitle: "Review Blueprint talking points for {{studentName}}",
                      assigneeName: "Assigned Lead Advocate",
                      taskPriority: "medium",
                    },
                  },
                ],
              },
              {
                id: "b-bcp-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "bcp-task-urgent",
                    kind: "action",
                    name: "Complete records review",
                    icon: "check",
                    config: {
                      actionSubtype: "create_task",
                      taskTitle: "URGENT: Run Records Review before Blueprint Call for {{studentName}}",
                      assigneeName: "Assigned Lead Advocate",
                      taskPriority: "high",
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  }),

  // 16. Upcoming IEP meeting preparation (PRESERVED: tpl-pre-iep-countdown)
  makeStarter({
    id: "tpl-pre-iep-countdown",
    legacyTemplateId: "tpl-pre-iep-countdown",
    name: "Upcoming IEP meeting prep",
    tubeLabel: "Upcoming IEP prep",
    category: "IEP and 504 meetings",
    description: "Guide the parent 7 days before an IEP meeting and lock in the advocate's final Blueprint 48 hours prior.",
    intendedPurpose:
      "Anchors to the scheduled IEP meeting date to send the parent goal-formulation guide, assign the agenda priority worksheet, and schedule final Blueprint review.",
    instructions:
      "Connect Calendar and Email and confirm the Parent Goal Formulation email template.",
    tags: ["iep", "504", "countdown", "meeting-prep"],
    requiredIntegrations: ["calendar", "email", "smart_files", "tasks"],
    recommendedPriority: 92,
    graph: {
      version: 2,
      name: "Upcoming IEP meeting prep",
      description: "7-day and 48-hour countdown preparing both parent and advocate for an IEP meeting.",
      trigger: {
        id: "t-preiep",
        kind: "trigger",
        name: "7 days before IEP",
        icon: "calendar",
        config: {
          triggerEvent: "before_meeting_starts",
          meetingType: "IEP Meeting",
          pastScheduledPolicy: "skip_past_steps",
        },
      },
      stations: [
        {
          id: "preiep-email",
          kind: "action",
          name: "Send parent prep guide",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "iep-parent-prep",
            templateName: "IEP Prep: Parent Goal Formulation Guide",
            emailSubject: "1 week until {{studentName}}'s IEP meeting — prep checklist",
            emailBody:
              "Hi {{parentFirstName}},\n\nWe are one week away from {{studentName}}'s IEP meeting. Here is a quick guide to organize your priorities.",
          },
        },
        {
          id: "preiep-file",
          kind: "action",
          name: "Assign priority worksheet",
          icon: "file",
          config: {
            actionSubtype: "assign_smart_file",
            fileId: "3",
            fileName: "Parent Input & IEP Agenda Priority Worksheet",
            notifyParentByEmail: true,
          },
        },
        {
          id: "preiep-wait",
          kind: "wait",
          name: "Wait until 48 hrs before",
          icon: "clock",
          config: { waitMode: "before_event", delayValue: 2, delayUnit: "days", delayAnchor: "before_event" },
        },
        {
          id: "preiep-task",
          kind: "action",
          name: "Finalize meeting blueprint",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Finalize IEP Comparator Delta Brief & Meeting Blueprint for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
          },
        },
      ],
    },
  }),

  // 17. Updated IEP copy request (NEW Section 21)
  makeStarter({
    id: "tpl-updated-iep-request",
    name: "Updated IEP request",
    tubeLabel: "Updated IEP request",
    category: "School communication",
    description: "Follow up 10 school days after an IEP meeting if the finalized IEP copy has not arrived.",
    intendedPurpose:
      "Checks whether the finalized IEP was uploaded 14 days after the meeting and prepares an advocate-approved school request draft if it is still outstanding.",
    instructions:
      "Connect Calendar and Email, and select the staff approver before enabling automatic school communications.",
    tags: ["iep", "school", "follow-up", "approval"],
    requiredIntegrations: ["calendar", "email", "approval"],
    recommendedPriority: 85,
    graph: {
      version: 2,
      name: "Updated IEP request",
      description: "Follow up if the finalized IEP has not been delivered 14 days post-meeting.",
      trigger: {
        id: "t-uiep",
        kind: "trigger",
        name: "IEP meeting ended",
        icon: "calendar",
        config: { triggerEvent: "after_meeting_ends", meetingType: "IEP Meeting" },
      },
      stations: [
        {
          id: "uiep-wait",
          kind: "wait",
          name: "Wait 14 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 14, delayUnit: "days", delayAnchor: "after_event" },
        },
        {
          id: "uiep-dec",
          kind: "decision",
          name: "Final IEP received?",
          icon: "file",
          config: {
            question: "Final IEP received?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "c-uiep-1", field: "final_iep_received", operator: "is_present", value: "" }],
            branches: [
              {
                id: "b-uiep-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "uiep-end",
                    kind: "end",
                    name: "Finish",
                    icon: "check",
                    config: { endOutcome: "complete_success" },
                  },
                ],
              },
              {
                id: "b-uiep-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "uiep-approve",
                    kind: "approval",
                    name: "Advocate approval",
                    icon: "approval",
                    config: {
                      approverRole: "advocate",
                      approverName: "Assigned Lead Advocate",
                      approvalInstructions: "Verify final IEP is still missing before sending request.",
                    },
                  },
                  {
                    id: "uiep-email",
                    kind: "action",
                    name: "Request finalized IEP",
                    icon: "mail",
                    config: {
                      actionSubtype: "send_email",
                      recipientScope: "parent",
                      templateId: "pwn-review",
                      templateName: "Finalized IEP Follow-Up",
                      emailSubject: "Checking on {{studentName}}'s finalized IEP copy",
                      emailBody:
                        "Hi {{parentFirstName}},\n\nHas the school delivered the finalized copy of {{studentName}}'s IEP yet? If not, we have a polite follow-up note ready to send.",
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  }),

  // 18. 30-day IEP implementation check (PRESERVED: tpl-30day-implementation)
  makeStarter({
    id: "tpl-30day-implementation",
    legacyTemplateId: "tpl-30day-implementation",
    name: "30-day implementation check",
    tubeLabel: "30-day implementation check",
    category: "Case monitoring",
    description: "Verify 30 days after an IEP meeting that classroom accommodations and services are being delivered.",
    intendedPurpose:
      "Catches service-delivery drift early by checking in with the parent 30 days post-meeting and assigning a quick classroom implementation review.",
    instructions:
      "Connect Calendar and Email before activating.",
    tags: ["monitoring", "accommodations", "iep", "post-meeting"],
    requiredIntegrations: ["calendar", "email", "tasks"],
    recommendedPriority: 83,
    graph: {
      version: 2,
      name: "30-day implementation check",
      description: "Verify accommodations and related services 30 days after an IEP meeting.",
      trigger: {
        id: "t-30d",
        kind: "trigger",
        name: "30 days after IEP",
        icon: "calendar",
        config: { triggerEvent: "after_meeting_ends", meetingType: "IEP Meeting" },
      },
      stations: [
        {
          id: "30d-wait",
          kind: "wait",
          name: "Wait 30 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 30, delayUnit: "days", delayAnchor: "after_event" },
        },
        {
          id: "30d-email",
          kind: "action",
          name: "Send 30-day check-in",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_post_session",
            templateName: "Post-Meeting Action Items",
            emailSubject: "30-day check-in: How is {{studentName}}'s IEP working in class?",
            emailBody:
              "Hi {{parentFirstName}},\n\nNow that {{studentName}}'s updated IEP has been active for a month, how are the accommodations and support minutes going in the classroom?",
          },
        },
        {
          id: "30d-task",
          kind: "action",
          name: "Log service verification",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Log 30-day IEP service delivery check for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "low",
          },
        },
      ],
    },
  }),

  // 19. 60-day annual IEP review alert (PRESERVED: tpl-annual-iep-60day)
  makeStarter({
    id: "tpl-annual-iep-60day",
    legacyTemplateId: "tpl-annual-iep-60day",
    name: "60-day annual IEP horizon",
    tubeLabel: "60-day annual IEP alert",
    category: "Case monitoring",
    description: "Alert family and advocate 60 days before the annual IEP date so evaluations can be requested on time.",
    intendedPurpose:
      "Tracks each student's Next IEP Date and fires 60 days ahead so progress monitoring and evaluation requests happen well before the annual table.",
    instructions:
      "Ensure Next IEP Dates are populated on student dossiers and Email is connected.",
    tags: ["annual-iep", "evaluations", "deadlines"],
    requiredIntegrations: ["calendar", "email", "tasks"],
    recommendedPriority: 88,
    graph: {
      version: 2,
      name: "60-day annual IEP horizon",
      description: "Give 60 days notice ahead of each student's Annual IEP Review.",
      trigger: {
        id: "t-60d",
        kind: "trigger",
        name: "60 days before annual IEP",
        icon: "calendar",
        config: {
          triggerEvent: "project_date",
          projectDateSource: "next_iep_date",
          pastScheduledPolicy: "skip_past_steps",
        },
      },
      stations: [
        {
          id: "60d-email",
          kind: "action",
          name: "Send horizon notice",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "iep-parent-prep",
            templateName: "IEP Prep: Parent Goal Formulation Guide",
            emailSubject: "60-day planning notice: {{studentName}}'s upcoming Annual IEP",
            emailBody:
              "Hi {{parentFirstName}},\n\n{{studentName}}'s Annual IEP is roughly 60 days away—the ideal window to review progress reports and request any updated evaluations.",
          },
        },
        {
          id: "60d-task",
          kind: "action",
          name: "Audit progress reports",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Review quarterly IEP progress reports & evaluation timelines for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
          },
        },
      ],
    },
  }),

  // 20. Advocate task assignment & handoff (NEW Section 21)
  makeStarter({
    id: "tpl-advocate-task-assignment",
    name: "Advocate task assignment",
    tubeLabel: "Advocate task handoff",
    category: "Staff assignments",
    description: "Assign a structured onboarding checklist to the lead advocate whenever a new case is assigned.",
    intendedPurpose:
      "Creates three clear internal handoff tasks (review dossier, verify next IEP deadline, confirm family timezone) whenever a student case is assigned to a staff member.",
    instructions:
      "Select the default supervisor or lead advocate for task routing.",
    tags: ["staff", "tasks", "handoff", "internal"],
    requiredIntegrations: ["tasks"],
    isGettingStarted: false,
    recommendedPriority: 82,
    graph: {
      version: 2,
      name: "Advocate task assignment",
      description: "Create a structured handoff checklist when a case is assigned to an advocate.",
      trigger: {
        id: "t-ata",
        kind: "trigger",
        name: "Case assigned to staff",
        icon: "inquiry",
        config: { triggerEvent: "case_assigned" },
      },
      stations: [
        {
          id: "ata-t1",
          kind: "action",
          name: "Review student dossier",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Review initial student dossier & prior notes for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
          },
        },
        {
          id: "ata-t2",
          kind: "action",
          name: "Verify annual IEP date",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Confirm upcoming IEP & triennial evaluation dates for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
      ],
    },
  }),

  // 21. First retainer payment kickoff (PRESERVED: tpl-first-payment-receipt)
  makeStarter({
    id: "tpl-first-payment-receipt",
    legacyTemplateId: "tpl-first-payment-receipt",
    name: "First retainer payment kickoff",
    tubeLabel: "Retainer payment kickoff",
    category: "Billing and payments",
    description: "Confirm receipt of a family's initial retainer payment and activate their workspace checklist.",
    intendedPurpose:
      "Sends immediate financial peace of mind after the first retainer clears and creates a 2-hour coordination task to unlock the Student Workspace.",
    instructions:
      "Connect Email and verify your billing confirmation email wording.",
    tags: ["billing", "payment", "retainer", "receipt"],
    requiredIntegrations: ["email", "tasks"],
    recommendedPriority: 86,
    graph: {
      version: 2,
      name: "First retainer payment kickoff",
      description: "Send receipt confirmation and activate the student workspace when retainer clears.",
      trigger: {
        id: "t-fpr",
        kind: "trigger",
        name: "First payment paid",
        icon: "check",
        config: { triggerEvent: "first_payment_paid", pastScheduledPolicy: "run_immediately" },
      },
      stations: [
        {
          id: "fpr-email",
          kind: "action",
          name: "Send payment confirmation",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_contract_thanks",
            templateName: "Signed Contract Confirmation",
            emailSubject: "Payment confirmed — {{studentName}}'s workspace is active",
            emailBody:
              "Hi {{parentFirstName}},\n\nThank you! Your initial retainer payment is confirmed and {{studentName}}'s advocacy workspace is now active.",
          },
        },
        {
          id: "fpr-task",
          kind: "action",
          name: "Activate full dossier",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Verify portal access & send Strategy Session booking link for {{studentName}}",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "high",
          },
        },
      ],
    },
  }),

  // 22. Failed payment follow-up (NEW Section 21)
  makeStarter({
    id: "tpl-failed-payment-followup",
    name: "Failed payment follow-up",
    tubeLabel: "Failed payment follow-up",
    category: "Billing and payments",
    description: "Politely notify a family if an invoice payment fails and create an internal billing check.",
    intendedPurpose:
      "Avoids awkward billing surprises by sending a clear, respectful payment-update notice and scheduling a 3-day internal follow-up if the balance remains unpaid.",
    instructions:
      "Connect Email and choose the administrator handling billing follow-ups.",
    tags: ["billing", "payments", "invoices"],
    requiredIntegrations: ["email", "tasks"],
    recommendedPriority: 81,
    graph: {
      version: 2,
      name: "Failed payment follow-up",
      description: "Send a respectful billing update notice when a scheduled payment fails.",
      trigger: {
        id: "t-fpf",
        kind: "trigger",
        name: "Payment failed",
        icon: "payment",
        config: { triggerEvent: "payment_failed" },
      },
      stations: [
        {
          id: "fpf-email",
          kind: "action",
          name: "Send payment notice",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "welcome-email",
            templateName: "Payment Method Update Notice",
            emailSubject: "Quick note about a recent invoice payment for {{studentName}}",
            emailBody:
              "Hi {{parentFirstName}},\n\nIt looks like the most recent payment method did not go through. You can update your card securely from your Parent Portal whenever convenient.",
          },
        },
        {
          id: "fpf-wait",
          kind: "wait",
          name: "Wait 3 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 3, delayUnit: "days", delayAnchor: "after_prev" },
        },
        {
          id: "fpf-task",
          kind: "action",
          name: "Verify balance resolved",
          icon: "check",
          config: {
            actionSubtype: "create_task",
            taskTitle: "Check whether failed invoice payment for {{parentName}} has cleared",
            assigneeName: "Assigned Lead Advocate",
            taskPriority: "medium",
          },
        },
      ],
    },
  }),

  // 23. Milestone win → Google review (PRESERVED: tpl-google-review-milestone)
  makeStarter({
    id: "tpl-google-review-milestone",
    legacyTemplateId: "tpl-google-review-milestone",
    name: "Milestone win review invite",
    tubeLabel: "Milestone review invite",
    category: "Client communication",
    description: "Celebrate a major advocacy milestone and invite the family to share a review or reflection.",
    intendedPurpose:
      "Reaches out warmly after a positive milestone with your company's review link and a brief 2-minute reflection Smart File.",
    instructions:
      "Connect Email and enter your company's public review link in the trigger settings.",
    tags: ["reviews", "retention", "testimonials"],
    requiredIntegrations: ["email", "smart_files"],
    recommendedPriority: 79,
    graph: {
      version: 2,
      name: "Milestone win review invite",
      description: "Send a warm thank-you and review invitation after a major advocacy milestone.",
      trigger: {
        id: "t-grm",
        kind: "trigger",
        name: "Review milestone reached",
        icon: "check",
        config: {
          triggerEvent: "review_request_point",
          pastScheduledPolicy: "run_immediately",
        },
      },
      stations: [
        {
          id: "grm-email",
          kind: "action",
          name: "Send thank-you & review link",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_review_request",
            templateName: "Google Review & Testimonial Request",
            emailSubject: "Honored to advocate for {{studentName}} — would you share a quick note?",
            emailBody:
              "Hi {{parentFirstName}},\n\nIt has been a privilege partnering with your family for {{studentName}}. If you have two minutes, sharing your experience helps other parents find support.",
          },
        },
        {
          id: "grm-wait",
          kind: "wait",
          name: "Wait 2 days",
          icon: "clock",
          config: { waitMode: "duration", delayValue: 2, delayUnit: "days", delayAnchor: "after_prev" },
        },
        {
          id: "grm-file",
          kind: "action",
          name: "Assign reflection survey",
          icon: "file",
          config: {
            actionSubtype: "assign_smart_file",
            fileId: "5",
            fileName: "Family Advocacy Experience & Testimonial Survey",
            notifyParentByEmail: false,
          },
        },
      ],
    },
  }),

  // 24. Crofty pre-meeting records readiness (NEW Category: Crofty assignments)
  makeStarter({
    id: "tpl-crofty-records-readiness",
    name: "Crofty records readiness brief",
    tubeLabel: "Crofty readiness brief",
    category: "Crofty assignments",
    description: "Have Crofty check for missing documents 5 days before a meeting and hold any draft for advocate approval.",
    intendedPurpose:
      "Demonstrates safe AI-assisted preparation: Crofty reviews vault completeness under company AI privacy rules and routes every suggested follow-up through a mandatory human approval gate.",
    instructions:
      "Verify AI processing is authorized in Settings → AI & Data Privacy (and that a Local AI Worker is online if Local-Only mode is active), plus choose an advocate approver.",
    tags: ["crofty", "ai", "approval", "records-review"],
    requiredIntegrations: ["calendar", "ai", "approval", "email"],
    involvesCrofty: true,
    recommendedPriority: 91,
    requiredSubscriptionFeatures: ["automations", "crofty_ai"],
    graph: {
      version: 2,
      name: "Crofty records readiness brief",
      description: "Prepare a pre-meeting records completeness brief with mandatory advocate approval.",
      trigger: {
        id: "t-crr",
        kind: "trigger",
        name: "Meeting in 5 days",
        icon: "calendar",
        config: { triggerEvent: "before_meeting_starts", meetingType: "IEP Meeting" },
      },
      stations: [
        {
          id: "crr-crofty",
          kind: "crofty",
          name: "Crofty check vault gaps",
          icon: "ai",
          config: {
            croftyGoal: "Summarize missing IEP, evaluation, or progress report documents for advocate review.",
            croftyAllowedInputs: ["Document list", "Parent concerns", "Upcoming meeting metadata"],
            croftyExecutionLevel: "request_approval",
            croftyReviewer: "Assigned Lead Advocate",
            croftyUncertainAction: "hold_for_human",
            croftyUnavailableAction: "route_to_advocate",
          },
        },
        {
          id: "crr-approve",
          kind: "approval",
          name: "Advocate reviews brief",
          icon: "approval",
          config: {
            approverRole: "advocate",
            approverName: "Assigned Lead Advocate",
            approvalInstructions: "Review Crofty's gap summary before sending any parent reminder.",
          },
        },
        {
          id: "crr-email",
          kind: "action",
          name: "Send approved reminder",
          icon: "mail",
          config: {
            actionSubtype: "send_email",
            recipientScope: "parent",
            templateId: "tpl_prep_checklist",
            templateName: "Pre-Meeting Records Checklist",
            emailSubject: "Quick records check ahead of {{studentName}}'s meeting",
            emailBody:
              "Hi {{parentFirstName}},\n\nBefore {{studentName}}'s meeting next week, could you share any recent progress reports or draft IEP pages you have received?",
          },
        },
      ],
    },
  }),
];

/**
 * Deterministic $0-AI-credit 8-question plain-language explainer (Section 14).
 * Accurately derives every answer from the blueprint's real executable `WorkshopWorkflowGraph`.
 */
export function buildDeterministicBlueprintExplanation(
  template: Pick<AutomationBlueprintTemplate, "name" | "description" | "graph">
): BlueprintPlainExplanation {
  const { graph } = template;
  const flat = flattenAllStations(graph);
  const stations: WorkshopStation[] = flat.map((f) => f.station);

  const decisions = stations.filter((s) => s.kind === "decision");
  const emails = stations.filter((s) => s.kind === "action" && s.config.actionSubtype === "send_email");
  const smsSteps = stations.filter((s) => s.kind === "action" && s.config.actionSubtype === "send_sms");
  const files = stations.filter((s) => s.kind === "action" && s.config.actionSubtype === "assign_smart_file");
  const tasks = stations.filter((s) => s.kind === "action" && s.config.actionSubtype === "create_task");
  const approvals = stations.filter((s) => s.kind === "approval");
  const croftySteps = stations.filter((s) => s.kind === "crofty");
  const waits = stations.filter((s) => s.kind === "wait");

  // 1. When does this start?
  const whenDoesItStart = `Starts automatically when "${graph.trigger.name}" occurs${
    graph.trigger.config.meetingType && graph.trigger.config.meetingType !== "Any Meeting"
      ? ` (filtered to ${graph.trigger.config.meetingType})`
      : ""
  }.`;

  // 2. What information does it check?
  const whatInfoDoesItCheck =
    decisions.length > 0
      ? decisions
          .map((d) => {
            const q = d.config.question || d.name;
            const field = d.config.criteria?.[0]?.field;
            return field ? `"${q}" (checking ${field.replace(/_/g, " ")})` : `"${q}"`;
          })
          .join("; ")
      : croftySteps.length > 0
        ? `Checks authorized case metadata (${(croftySteps[0].config.croftyAllowedInputs || ["student records list"]).join(", ")}) inside company AI privacy boundaries.`
        : "Uses the student, family, and event details attached to the triggering CRM record.";

  // 3. Who will be contacted?
  const contacts = new Set<string>();
  for (const s of [...emails, ...smsSteps]) {
    const scope = s.config.recipientScope || "parent";
    if (scope === "parent") contacts.add("Parent / Guardian");
    else if (scope === "assigned_advocate") contacts.add("Assigned Advocate");
    else if (scope === "team_admin") contacts.add("Company Administrator");
    else if (scope === "school_contact") contacts.add("School Contact");
  }
  if (files.length > 0) contacts.add("Parent Portal (assigned Smart File)");
  if (tasks.length > 0) contacts.add("Assigned Staff Member (internal task)");
  const whoWillBeContacted =
    contacts.size > 0
      ? Array.from(contacts).join(", ") + "."
      : "Internal staff only — no outside messages are sent.";

  // 4. What will be sent?
  const sentParts: string[] = [];
  for (const e of emails) {
    sentParts.push(`Email: "${e.config.templateName || e.name}"`);
  }
  for (const m of smsSteps) {
    sentParts.push(`Text message: "${m.name}"`);
  }
  for (const f of files) {
    sentParts.push(`Smart File: "${f.config.fileName || f.name}"`);
  }
  for (const t of tasks) {
    sentParts.push(`Internal task: "${t.name}"`);
  }
  const whatWillBeSent =
    sentParts.length > 0
      ? sentParts.join(" · ")
      : "No external messages; updates internal tracking only.";

  // 5 & 6. Condition met vs not met
  let ifConditionMet = "Proceeds sequentially through each step in the workflow.";
  let ifConditionNotMet = "No alternate branch is configured; all matching events follow the main track.";
  if (decisions.length > 0) {
    const firstDec = decisions[0];
    const yesBranch = firstDec.config.branches?.find((b) => b.tone === "yes" || b.label.toUpperCase() === "YES");
    const noBranch = firstDec.config.branches?.find((b) => b.tone === "no" || b.label.toUpperCase() === "NO");
    if (yesBranch) {
      const names = yesBranch.stations.map((s) => s.name);
      ifConditionMet =
        names.length > 0
          ? `Follows YES path: ${names.join(" → ")}.`
          : "Follows YES path and finishes immediately without extra notifications.";
    }
    if (noBranch) {
      const names = noBranch.stations.map((s) => s.name);
      ifConditionNotMet =
        names.length > 0
          ? `Follows NO path: ${names.join(" → ")}.`
          : "Follows NO path and stops.";
    }
  }

  // 7. Does someone need to approve anything?
  const requiresApproval =
    approvals.length > 0
      ? `Yes — pauses for human approval at ${approvals.map((a) => `"${a.name}" (${a.config.approverName || "Assigned Lead Advocate"})`).join(", ")} before continuing.`
      : croftySteps.length > 0
        ? "Yes — Crofty prepares drafts only and holds for human review."
        : "No manual approval gate is required once activated (nothing runs until you explicitly activate your draft).";

  // 8. When does the automation stop?
  const endNodes = stations.filter((s) => s.kind === "end");
  const waitNote =
    waits.length > 0
      ? ` after honoring ${waits.map((w) => `"${w.name}"`).join(" and ")}`
      : "";
  const whenDoesItStop =
    endNodes.length > 0
      ? `Stops automatically upon reaching ${endNodes.map((e) => `"${e.name}"`).join(" or ")}${waitNote}.`
      : `Stops automatically once the final step ("${stations[stations.length - 1]?.name || "last action"}") completes${waitNote}.`;

  return {
    oneLineSummary: template.description,
    whenDoesItStart,
    whatInfoDoesItCheck,
    whoWillBeContacted,
    whatWillBeSent,
    ifConditionMet,
    ifConditionNotMet,
    requiresApproval,
    whenDoesItStop,
    sourceMode: "deterministic",
  };
}
