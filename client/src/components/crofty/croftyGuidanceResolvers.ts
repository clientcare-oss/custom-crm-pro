/**
 * Crofty the Compass — Pure Contextual Guidance Resolvers
 *
 * Translates live `CroftyPageDirective` state into deterministic speech bubble
 * payloads for "What's Next?", "Guide Me", and "I'm Stuck".
 * Extracted so `CroftyContext.tsx` stays concise and every resolution rule can
 * be deterministically verified in automated tests.
 */

import type {
  CroftyPageDirective,
  CroftySpeechBubbleState,
  CroftyStepDirective,
} from "./croftyTypes";

export type CroftyBubbleDraft = Omit<CroftySpeechBubbleState, "createdAt">;

export interface CroftyResolverArgs {
  directive: CroftyPageDirective;
  activeStep: CroftyStepDirective | null;
  activeStepIndex: number;
  totalStepCount: number;
  onNavigate: (path: string) => void;
  onOpenChat: (seedPrompt: string) => void;
}

export function resolveWhatsNextBubble({
  directive,
  activeStep,
  activeStepIndex,
  totalStepCount,
  onNavigate,
}: CroftyResolverArgs): CroftyBubbleDraft {
  const runningBg = (directive.activeBackgroundProcesses || []).find(
    (p) => p.status === "running" || p.status === "queued"
  );
  const blockerEx = (directive.exceptions || []).find((e) => e.severity === "blocker");

  if (blockerEx) {
    return {
      id: `whats-next-blocker-${blockerEx.id}`,
      heading: "Attention Needed First",
      message: `${blockerEx.title}. ${blockerEx.detail}`,
      intent: "whats_next",
      severity: "blocker",
      targetControlId: blockerEx.targetControlId,
      actionLabel: blockerEx.actionLabel,
      onAction: blockerEx.onAction,
    };
  }

  if (activeStep) {
    const nextDest = activeStep.nextDestination;
    return {
      id: `whats-next-${directive.pageId}-${activeStep.id}`,
      heading: "What's Next",
      message: activeStep.instruction,
      intent: "whats_next",
      severity: activeStep.severity ?? "normal",
      stepIndex: activeStepIndex + 1,
      totalSteps: totalStepCount,
      targetControlId: activeStep.targetControlId,
      actionLabel: activeStep.actionLabel || nextDest?.label,
      onAction:
        activeStep.onAction ||
        (nextDest ? () => onNavigate(nextDest.path) : undefined),
    };
  }

  if (runningBg) {
    return {
      id: `whats-next-bg-${runningBg.id}`,
      heading: "Processing In Progress",
      message: `${runningBg.label} (${runningBg.progressPercent ?? 0}%). You can keep working elsewhere—I'll alert you as soon as it finishes.`,
      intent: "whats_next",
      severity: "normal",
    };
  }

  const dest = directive.nextWorkflowDestination;
  return {
    id: `whats-next-done-${directive.pageId}`,
    heading: "All Set Here!",
    message: dest
      ? `Everything required on ${directive.pageName} is complete. Ready to head to ${dest.label}?`
      : `All required actions on ${directive.pageName} are complete.`,
    intent: "whats_next",
    severity: "success",
    actionLabel: dest?.label,
    onAction: dest ? () => onNavigate(dest.path) : undefined,
  };
}

export function resolveGuideMeBubble({
  directive,
  activeStep,
  activeStepIndex,
  totalStepCount,
  onNavigate,
}: CroftyResolverArgs): CroftyBubbleDraft {
  if (activeStep) {
    const nextDest = activeStep.nextDestination;
    return {
      id: `guide-${directive.pageId}-${activeStep.id}`,
      heading: `Guide Me · Step ${activeStepIndex + 1} of ${totalStepCount}`,
      message: activeStep.instruction,
      intent: "guide_me",
      severity: activeStep.severity ?? "normal",
      stepIndex: activeStepIndex + 1,
      totalSteps: totalStepCount,
      targetControlId: activeStep.targetControlId,
      actionLabel: activeStep.actionLabel || nextDest?.label,
      onAction:
        activeStep.onAction || (nextDest ? () => onNavigate(nextDest.path) : undefined),
    };
  }

  const dest = directive.nextWorkflowDestination;
  return {
    id: `guide-complete-${directive.pageId}`,
    heading: "Guide Me · Ready",
    message: dest
      ? `Every step on ${directive.pageName} is done. Continue to ${dest.label}.`
      : `Every required step on ${directive.pageName} is complete.`,
    intent: "guide_me",
    severity: "success",
    actionLabel: dest?.label,
    onAction: dest ? () => onNavigate(dest.path) : undefined,
  };
}

export function resolveImStuckBubble({
  directive,
  activeStep,
  activeStepIndex,
  totalStepCount,
  onNavigate,
  onOpenChat,
}: CroftyResolverArgs): CroftyBubbleDraft {
  const firstException = (directive.exceptions || []).find(
    (e) => e.severity === "blocker" || e.severity === "attention"
  );
  if (firstException) {
    return {
      id: `stuck-ex-${firstException.id}`,
      heading: "Here's What's Holding Things Up",
      message: `${firstException.title}: ${firstException.detail}`,
      intent: "im_stuck",
      severity: firstException.severity === "blocker" ? "blocker" : "attention",
      targetControlId: firstException.targetControlId,
      actionLabel: firstException.actionLabel,
      onAction: firstException.onAction,
      secondaryActionLabel: "Ask Crofty",
      onSecondaryAction: () =>
        onOpenChat(
          `I'm stuck on ${directive.pageName} (${directive.pageId}). Exception: ${firstException.title}. What are my best next options?`
        ),
    };
  }

  if ((directive.missingInformation || []).length > 0) {
    const missingList = directive.missingInformation!.slice(0, 2).join("; ");
    return {
      id: `stuck-missing-${directive.pageId}`,
      heading: "Missing Information Detected",
      message: `Progress is limited by missing details: ${missingList}. ${activeStep?.instruction ?? ""}`.trim(),
      intent: "im_stuck",
      severity: "attention",
      targetControlId: activeStep?.targetControlId,
      actionLabel: activeStep?.actionLabel,
      onAction: activeStep?.onAction,
      secondaryActionLabel: "Ask Crofty",
      onSecondaryAction: () =>
        onOpenChat(
          `I'm stuck on ${directive.pageName} (${directive.pageId}) because of missing information (${missingList}). How should I proceed?`
        ),
    };
  }

  if (activeStep) {
    return {
      id: `stuck-step-${activeStep.id}`,
      heading: "Let's Unblock This Step",
      message:
        activeStep.stuckReason ||
        `Current step: ${activeStep.title}. ${activeStep.instruction}`,
      intent: "im_stuck",
      severity: "attention",
      stepIndex: activeStepIndex + 1,
      totalSteps: totalStepCount,
      targetControlId: activeStep.targetControlId,
      actionLabel: activeStep.actionLabel || activeStep.nextDestination?.label,
      onAction:
        activeStep.onAction ||
        (activeStep.nextDestination
          ? () => onNavigate(activeStep.nextDestination!.path)
          : undefined),
      secondaryActionLabel: "Ask Crofty",
      onSecondaryAction: () =>
        onOpenChat(
          `I'm stuck on "${activeStep.title}" inside ${directive.pageName} (${directive.pageId}). Can you walk me through my options?`
        ),
    };
  }

  return {
    id: `stuck-general-${directive.pageId}`,
    heading: "No Blockers Found Here",
    message: `Everything required on ${directive.pageName} looks clear. Open Ask Crofty if you'd like help deciding the best strategy for this case.`,
    intent: "im_stuck",
    severity: "normal",
    actionLabel: "Ask Crofty",
    onAction: () =>
      onOpenChat(
        `I'm on ${directive.pageName} (${directive.pageId}) and could use help deciding what to do next.`
      ),
  };
}
