import { describe, expect, it, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { buildDefaultCrmDirective } from "@/components/crofty/croftyDefaultDirectives";
import {
  resolveGuideMeBubble,
  resolveImStuckBubble,
  resolveWhatsNextBubble,
} from "@/components/crofty/croftyGuidanceResolvers";
import {
  getCroftyVoiceAdapter,
  selectPreferredScottishBrowserVoice,
} from "@/components/crofty/croftyVoice";
import {
  CROFTY_SCOTTISH_VOICE_INSTRUCTIONS,
  prepareCroftySpeechText,
} from "./services/croftyVoiceService";
import { buildRreCroftyDirective } from "@/components/records-review/rreCroftyDirectives";
import type { TrpcContext } from "./_core/context";

const mockInvokeLLM = vi.fn();
const mockGetRreAiPolicyConfig = vi.fn();

vi.mock("./_core/llm", () => ({
  invokeLLM: (...args: unknown[]) => mockInvokeLLM(...args),
}));

vi.mock("./services/aiGateway/policyStore", () => ({
  getRreAiPolicyConfig: (...args: unknown[]) => mockGetRreAiPolicyConfig(...args),
}));

import { appRouter } from "./routers";

type AuthUser = NonNullable<TrpcContext["user"]>;

function makeContext(role: "admin" | "user" | "client"): TrpcContext {
  const user: AuthUser = {
    id: role === "client" ? 9992 : 9991,
    openId: `crofty-test-${role}`,
    email: `crofty-${role}@example.com`,
    name: role === "client" ? "Parent Viewer" : "Byron Honea",
    loginMethod: "clerk",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("Crofty the Compass — Asset, Toolbar Integration & Guardrails", () => {
  const repoRoot = path.resolve(import.meta.dirname, "..");

  it("ships the extracted transparent 4K Crofty character badge PNG", () => {
    const badgePath = path.join(repoRoot, "client/public/assets/crofty/crofty-badge.png");
    expect(fs.existsSync(badgePath)).toBe(true);
    const buf = fs.readFileSync(badgePath);
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    // PNG IHDR width/height bytes 16..24 (big endian)
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    expect(width).toBeGreaterThanOrEqual(800);
    expect(height).toBeGreaterThanOrEqual(800);
  });

  it("upgrades FloatingUtilityDock into unified Crofty hub while preserving existing utilities and Rule F", () => {
    const dockSource = fs.readFileSync(
      path.join(repoRoot, "client/src/components/FloatingUtilityDock.tsx"),
      "utf8"
    );
    const quickPanelSource = fs.readFileSync(
      path.join(repoRoot, "client/src/components/crofty/CroftyQuickActionsPanel.tsx"),
      "utf8"
    );
    const appSource = fs.readFileSync(
      path.join(repoRoot, "client/src/App.tsx"),
      "utf8"
    );

    // Unified app-level provider
    expect(appSource).toContain("<CroftyProvider>");
    // Upgraded dock renders standby badge, expanded quick actions, speech bubble, and chat drawer
    expect(dockSource).toContain("CroftyStandbyBadge");
    expect(dockSource).toContain("CroftyQuickActionsPanel");
    expect(dockSource).toContain("CroftySpeechBubble");
    expect(dockSource).toContain("CroftyChatDrawer");
    // Preserved utilities: Page ID copy, History back, Time Tracker, First Mate
    expect(quickPanelSource).toContain("What's Next?");
    expect(quickPanelSource).toContain("Guide Me");
    expect(quickPanelSource).toContain("I'm Stuck");
    expect(quickPanelSource).toContain("Ask Crofty");
    expect(quickPanelSource).toContain('data-crofty-utility="page-id-copy"');
    expect(quickPanelSource).toContain("Navigate Back");
    expect(quickPanelSource).toContain("Advocate Time Tracker");
    expect(quickPanelSource).toContain("First Mate");

    // Rule F: strict prohibition of "Master Coach" across all Crofty files
    const croftyDir = path.join(repoRoot, "client/src/components/crofty");
    for (const file of fs.readdirSync(croftyDir)) {
      const content = fs.readFileSync(path.join(croftyDir, file), "utf8");
      expect(content.toLowerCase()).not.toContain("master coach");
    }
  });

  it("exposes realistic neural Scottish, ElevenLabs, and browser fallback voice adapters cleanly", () => {
    const neuralAdapter = getCroftyVoiceAdapter("neural_scottish");
    const browserAdapter = getCroftyVoiceAdapter("browser_tts");
    const elevenAdapter = getCroftyVoiceAdapter("elevenlabs");
    expect(neuralAdapter.id).toBe("neural_scottish");
    expect(browserAdapter.id).toBe("browser_tts");
    expect(elevenAdapter.id).toBe("elevenlabs");
    expect(() => neuralAdapter.speak("Crofty here! Ready when you are.")).not.toThrow();
    expect(() => neuralAdapter.stop()).not.toThrow();
    expect(() => browserAdapter.speak("Hello from Crofty")).not.toThrow();
    expect(() => browserAdapter.stop()).not.toThrow();
    expect(() => elevenAdapter.speak("Hello from ElevenLabs")).not.toThrow();

    // Seasoned 50-ish Scottish/UK male browser fallback ranks mature UK male voices above US default
    const mockVoices = [
      { name: "Microsoft David - English (United States)", lang: "en-US" },
      { name: "Microsoft George - English (United Kingdom)", lang: "en-GB" },
      { name: "Fiona (Scottish English)", lang: "en-GB" },
    ] as SpeechSynthesisVoice[];
    expect(selectPreferredScottishBrowserVoice(mockVoices)?.name).toContain("George");

    // Speech text sanitizer strips markdown & Page ID codes cleanly
    const cleaned = prepareCroftySpeechText(
      "**Crofty Here!** Let's inspect `PG-056-S01` and confirm the *Current IEP*."
    );
    expect(cleaned).not.toContain("**");
    expect(cleaned).not.toContain("PG-056-S01");
    expect(cleaned).toContain("Current IEP");
    expect(CROFTY_SCOTTISH_VOICE_INSTRUCTIONS.toLowerCase()).toContain("scottish");
  });
});

describe("Crofty the Compass — CRM-Wide Contextual Directives", () => {
  it("prioritizes real overdue tasks and today's meetings on Dashboard (PG-001)", () => {
    const dir = buildDefaultCrmDirective({
      pageId: "PG-001",
      pageName: "Dashboard",
      location: "/",
      briefing: {
        todayAppointmentsCount: 2,
        nextAppointmentTitle: "Owen Mercer Blueprint Call",
        overdueTaskCount: 3,
        firstOverdueTaskTitle: "Request speech reevaluation records",
        dueTodayTaskCount: 1,
        openTaskCount: 6,
      },
      isClientPortal: false,
    });

    expect(dir.workflowId).toBe("dashboard_command");
    expect(dir.steps[0]?.title).toContain("3 Overdue Tasks");
    expect(dir.steps[0]?.instruction).toContain("Request speech reevaluation records");
    expect(dir.steps[1]?.instruction).toContain("Owen Mercer Blueprint Call");
    expect(dir.exceptions?.length).toBe(1);
  });

  it("isolates Client Portal viewers from internal staff task counts", () => {
    const dir = buildDefaultCrmDirective({
      pageId: "PG-023",
      pageName: "Client Portal",
      location: "/portal",
      briefing: {
        todayAppointmentsCount: 4,
        overdueTaskCount: 5,
        firstOverdueTaskTitle: "Internal staff escalation",
        dueTodayTaskCount: 2,
        openTaskCount: 9,
      },
      isClientPortal: true,
    });

    expect(dir.workflowId).toBe("client_portal");
    expect(JSON.stringify(dir)).not.toContain("Internal staff escalation");
    expect(dir.exceptions ?? []).toHaveLength(0);
  });

  it("connects Student Workspace (PG-030) directly to Records Review Engine", () => {
    const dir = buildDefaultCrmDirective({
      pageId: "PG-030",
      pageName: "Student Workspace",
      location: "/students/950002",
      isClientPortal: false,
    });

    expect(dir.workflowId).toBe("student_case");
    expect(dir.nextWorkflowDestination?.path).toBe("/students/950002/records-review");
  });
});

describe("Crofty the Compass — Records Review Engine 9-Station Guidance", () => {
  const repoRoot = path.resolve(import.meta.dirname, "..");

  it("guides missing Current IEP on Station 01 and marks complete ONLY when actual IEP exists", () => {
    const missingDir = buildRreCroftyDirective({
      activeStep: 1,
      pageId: "PG-056-S01",
      pageName: "Records Intake",
      studentContactId: 950002,
      studentDisplayName: "Owen Mercer",
      caseId: "WP-SYN-2026-0501",
      operatingMode: "guided",
      bundle: { documents: [], indexedDocuments: [] },
      stepData: {},
    });

    const uploadStep = missingDir.steps.find((s) => s.id === "rre-s01-current-iep");
    expect(uploadStep).toBeDefined();
    expect(uploadStep?.completed).toBe(false);
    expect(uploadStep?.targetControlId).toBe("rre-upload-records");
    expect(uploadStep?.instruction).toBe(
      "The current IEP is missing. Click Upload Records to get started."
    );
    expect(missingDir.missingInformation?.length).toBeGreaterThan(0);

    // Once an actual Current IEP is indexed, the step flips to completed: true
    const readyDir = buildRreCroftyDirective({
      activeStep: 1,
      pageId: "PG-056-S01",
      pageName: "Records Intake",
      studentContactId: 950002,
      studentDisplayName: "Owen Mercer",
      caseId: "WP-SYN-2026-0501",
      operatingMode: "fully_automated",
      bundle: {
        documents: [
          {
            fileId: 101,
            fileName: "Owen_Mercer_2026_IEP.pdf",
            documentType: "Current IEP",
            recordGroup: "current_iep",
          },
        ],
        indexedDocuments: [{ fileId: 101, status: "ready", unreadablePageCount: 0 }],
      },
      latestJob: {
        id: 55,
        status: "running",
        progressPercent: 45,
        progressLabel: "Analyzing IEP SMART goals...",
      },
      stepData: {},
    });

    expect(readyDir.steps.find((s) => s.id === "rre-s01-current-iep")?.completed).toBe(true);
    expect(readyDir.operatingMode).toBe("fully_automated");
    expect(readyDir.activeBackgroundProcesses?.[0]).toMatchObject({
      status: "running",
      progressPercent: 45,
    });
  });

  it("produces valid directives with mounted DOM target IDs across all 9 RRE stations", () => {
    const rreDir = path.join(repoRoot, "client/src/components/records-review");
    const allStationMarkup = [
      "RecordsIntakeScreen.tsx",
      "RreMasterAutomationConsole.tsx",
      "StudentProfileScreen.tsx",
      "ParentConcernsScreen.tsx",
      "EvaluationsScreen.tsx",
      "IepAnalysisScreen.tsx",
      "AlignmentScreen.tsx",
      "FindingsScreen.tsx",
      "AdvocateVerifyScreen.tsx",
      "FinalizeScreen.tsx",
    ]
      .map((f) => fs.readFileSync(path.join(rreDir, f), "utf8"))
      .join("\n");

    for (let step = 1; step <= 9; step += 1) {
      const dir = buildRreCroftyDirective({
        activeStep: step,
        pageId: `PG-056-S0${step}`,
        pageName: `Station 0${step}`,
        studentContactId: 950002,
        studentDisplayName: "Owen Mercer",
        caseId: "WP-SYN-2026-0501",
        operatingMode: step % 2 === 0 ? "assisted" : "guided",
        bundle: { documents: [], indexedDocuments: [] },
        stepData: {},
      });

      expect(dir.stationNumber).toBe(step);
      expect(dir.steps.length).toBeGreaterThan(0);
      for (const s of dir.steps) {
        if (s.targetControlId) {
          expect(allStationMarkup).toContain(`data-crofty-target="${s.targetControlId}"`);
        }
      }
    }
  });

  it("enforces human verification checklist & exceptions on Station 08 and gates Station 09 Finalize", () => {
    const s8Blocked = buildRreCroftyDirective({
      activeStep: 8,
      pageId: "PG-056-S08",
      pageName: "Advocate Verify",
      studentContactId: 950002,
      studentDisplayName: "Owen Mercer",
      operatingMode: "assisted",
      openExceptions: [
        {
          id: 7,
          stageNumber: 5,
          severity: "blocker",
          title: "Missing baseline data on Reading Goal 1",
          status: "open",
        },
      ],
      stepData: {
        step_8_verify: {
          reviewId: "RRE-2026-01",
          inspections: [],
          exceptions: [
            {
              id: "ex-1",
              code: "EX-01",
              title: "Missing baseline",
              note: "Needs verification",
              severity: "unsupported",
            },
          ],
          checklist: [
            { id: "c1", label: "Checked IEP", checked: true },
            { id: "c2", label: "Checked Goals", checked: false },
          ],
          newRecordsResolution: "pending",
          approved: false,
          approvedByName: "",
          approvedAt: null,
        },
      },
    });

    expect(s8Blocked.steps[0]?.completed).toBe(false);
    expect(s8Blocked.steps[1]?.completed).toBe(false);
    expect(s8Blocked.steps[2]?.completed).toBe(false);
    expect(s8Blocked.exceptions?.[0]?.severity).toBe("blocker");

    const s9Unapproved = buildRreCroftyDirective({
      activeStep: 9,
      pageId: "PG-056-S09",
      pageName: "Finalize & Dispatch",
      studentContactId: 950002,
      studentDisplayName: "Owen Mercer",
      operatingMode: "guided",
      reviewApprovalStatus: "pending",
      stepData: {},
    });

    expect(s9Unapproved.steps[0]?.id).toBe("rre-s09-approval-gate");
    expect(s9Unapproved.steps[0]?.completed).toBe(false);
    expect(s9Unapproved.steps[0]?.targetControlId).toBe("rre-s09-open-blueprint");
  });

  it("resolves What's Next, Guide Me, and I'm Stuck speech bubbles accurately from real directive state", () => {
    const missingDir = buildRreCroftyDirective({
      activeStep: 1,
      pageId: "PG-056-S01",
      pageName: "Records Intake",
      studentContactId: 950002,
      studentDisplayName: "Owen Mercer",
      operatingMode: "guided",
      bundle: { documents: [], indexedDocuments: [] },
      stepData: {},
    });
    const navSpy = vi.fn();
    const chatSpy = vi.fn();
    const args = {
      directive: missingDir,
      activeStep: missingDir.steps[0] ?? null,
      activeStepIndex: 0,
      totalStepCount: missingDir.steps.length,
      onNavigate: navSpy,
      onOpenChat: chatSpy,
    };

    const whatsNext = resolveWhatsNextBubble(args);
    expect(whatsNext.message).toBe("The current IEP is missing. Click Upload Records to get started.");
    expect(whatsNext.targetControlId).toBe("rre-upload-records");

    const guideMe = resolveGuideMeBubble(args);
    expect(guideMe.heading).toContain("Step 1 of 3");
    expect(guideMe.targetControlId).toBe("rre-upload-records");

    const imStuck = resolveImStuckBubble(args);
    expect(imStuck.heading).toBe("Missing Information Detected");
    expect(imStuck.secondaryActionLabel).toBe("Ask Crofty");
    imStuck.onSecondaryAction?.();
    expect(chatSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Crofty the Compass — Backend AI Chat, Permissions & Local-Only AI Enforcement", () => {
  beforeEach(() => {
    mockInvokeLLM.mockReset();
    mockGetRreAiPolicyConfig.mockReset();
  });

  it("blocks external cloud LLM calls (fail-closed) when local_only_ai policy is active", async () => {
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "local_only_ai",
      allowExternalCloudAi: false,
    });

    const caller = appRouter.createCaller(makeContext("admin"));
    const res = await caller.ai.chat({
      messages: [{ role: "user", content: "What should I do next?" }],
      croftyContext: {
        pageId: "PG-056-S01",
        pageName: "Records Intake",
        workflowId: "records_review_engine",
        stationNumber: 1,
        operatingMode: "guided",
        nextStepTitle: "Upload Current IEP",
        openExceptions: ["Current IEP missing"],
      },
    });

    expect(mockInvokeLLM).not.toHaveBeenCalled();
    expect(res.aiPolicyMode).toBe("local_only_ai");
    expect(res.reply).toContain("Local-Only AI Policy Active");
    expect(res.reply).toContain("Upload Current IEP");
    expect(res.reply).toContain("Current IEP missing");
  });

  it("sends Crofty persona and sanitized screen context when cloud_approved is active", async () => {
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "cloud_approved",
      allowExternalCloudAi: true,
    });
    mockInvokeLLM.mockResolvedValue({
      choices: [{ message: { content: "Start by uploading the Current IEP on Station 01." } }],
    });

    const caller = appRouter.createCaller(makeContext("admin"));
    const res = await caller.ai.chat({
      messages: [{ role: "user", content: "What's next on this review?" }],
      croftyContext: {
        pageId: "PG-056-S01",
        pageName: "Records Intake",
        workflowId: "records_review_engine",
        stationNumber: 1,
        operatingMode: "guided",
        studentLabel: "Owen",
        caseId: "WP-SYN-2026-0501",
        completedStepCount: 0,
        totalStepCount: 3,
        nextStepTitle: "Upload Current IEP",
      },
    });

    expect(mockInvokeLLM).toHaveBeenCalledTimes(1);
    const llmArg = mockInvokeLLM.mock.calls[0]?.[0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const systemPrompt = llmArg.messages[0]?.content ?? "";
    expect(systemPrompt).toContain("Crofty the Compass");
    expect(systemPrompt).toContain("PG-056-S01");
    expect(systemPrompt).toContain("WP-SYN-2026-0501");
    expect(systemPrompt).toContain("Upload Current IEP");
    expect(res.reply).toContain("Station 01");
  });

  it("prevents client/parent portal users from receiving internal staff tasks in dailyBriefing and ai.chat", async () => {
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "cloud_approved",
      allowExternalCloudAi: true,
    });
    mockInvokeLLM.mockResolvedValue({
      choices: [{ message: { content: "Here is how to navigate your parent portal." } }],
    });

    const clientCaller = appRouter.createCaller(makeContext("client"));
    const briefing = await clientCaller.ai.dailyBriefing();
    expect(briefing.todayAppointments).toEqual([]);
    expect(briefing.overdueTasks).toEqual([]);
    expect(briefing.openTaskCount).toBe(0);

    await clientCaller.ai.chat({
      messages: [{ role: "user", content: "What internal tasks are overdue?" }],
      croftyContext: {
        pageId: "PG-023",
        pageName: "Client Portal",
        workflowId: "client_portal",
      },
    });

    expect(mockInvokeLLM).toHaveBeenCalledTimes(1);
    const llmArg = mockInvokeLLM.mock.calls[0]?.[0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const systemPrompt = llmArg.messages[0]?.content ?? "";
    expect(systemPrompt).toContain("Parent/Client Portal viewer (internal staff caseload hidden)");
    expect(systemPrompt).not.toContain("ACTIVE CASE ROSTER");
  });

  it("blocks external neural voice TTS (fail-closed) when local_only_ai policy is active", async () => {
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "local_only_ai",
      allowExternalCloudAi: false,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      const caller = appRouter.createCaller(makeContext("admin"));
      const res = await caller.ai.croftySpeak({
        text: "The current IEP is missing. Click Upload Records to get started.",
      });
      expect(res.provider).toBe("local_only_blocked");
      expect(res.audioBase64).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("synthesizes Crofty's subtle Scottish neural voice via OpenAI gpt-4o-mini-tts when permitted", async () => {
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "cloud_approved",
      allowExternalCloudAi: true,
    });
    const prevOpenAiKey = process.env.OPENAI_API_KEY;
    const prevElevenKey = process.env.ELEVENLABS_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test-crofty-tts";
    delete process.env.ELEVENLABS_API_KEY;

    const fakeMp3 = new Uint8Array(512).fill(0x49);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(fakeMp3, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      })
    );

    try {
      const caller = appRouter.createCaller(makeContext("admin"));
      const res = await caller.ai.croftySpeak({
        text: "Crofty here! Let's get started.",
      });
      expect(res.provider).toBe("openai_gpt4o_mini_tts");
      expect(res.mimeType).toBe("audio/mpeg");
      expect(typeof res.audioBase64).toBe("string");
      expect(res.audioBase64!.length).toBeGreaterThan(100);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0] ?? [];
      expect(String(url)).toContain("/v1/audio/speech");
      const body = JSON.parse(String((init as RequestInit)?.body ?? "{}"));
      expect(body.model).toBe("gpt-4o-mini-tts");
      expect(body.voice).toBe("onyx");
      expect(String(body.instructions).toLowerCase()).toContain("scottish");
    } finally {
      fetchSpy.mockRestore();
      if (prevOpenAiKey !== undefined) process.env.OPENAI_API_KEY = prevOpenAiKey;
      else delete process.env.OPENAI_API_KEY;
      if (prevElevenKey !== undefined) process.env.ELEVENLABS_API_KEY = prevElevenKey;
    }
  });
});
