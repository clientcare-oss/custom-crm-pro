import { router } from "./_core/trpc";
import { portalAuthRouter } from "./routers/portalAuth";
import { smartFilesRouter } from "./routers/smartFiles";
import { systemRouter } from "./_core/systemRouter";
import { voiceRouter } from "./routers/voice";
import { authRouter } from "./routers/auth";
import { contactsRouter } from "./routers/contacts";
import { leadsRouter } from "./routers/leads";
import { projectsRouter } from "./routers/projects";
import { tasksRouter } from "./routers/tasks";
import { invoicesRouter } from "./routers/invoices";
import { contractsRouter } from "./routers/contracts";
import { appointmentsRouter } from "./routers/appointments";
import { proposedMeetingsRouter } from "./routers/proposedMeetings";
import { operationalBlocksRouter } from "./routers/operationalBlocks";
import { messagesRouter } from "./routers/messages";
import { availabilityRouter } from "./routers/availability";
import { clientFilesRouter } from "./routers/clientFiles";
import { vaultRouter } from "./routers/vault";
import { portalRouter } from "./routers/portal";
import { caseCompassRouter } from "./routers/caseCompass";
import { iepRouter } from "./routers/iep";
import { sessionTypesRouter } from "./routers/sessionTypes";
import { webhooksRouter } from "./routers/webhooks";
import { workflowsRouter } from "./routers/workflows";
import { internalTasksRouter } from "./routers/internalTasks";
import { knowledgeBaseRouter } from "./routers/knowledgeBase";
import { timeTrackerRouter } from "./routers/timeTracker";
import { walkthroughsRouter } from "./routers/walkthroughs";
import { aiRouter } from "./routers/ai";
import { callLogsRouter } from "./routers/callLogs";
import { teamRouter } from "./routers/team";
import { stateComplaintRouter } from "./routers/stateComplaint";
import { brainDumpRouter } from "./routers/brainDump";
import { billGuardianRouter } from "./routers/billGuardian";
import { notesRouter } from "./routers/notes";
import { aiConnectionsRouter } from "./routers/aiConnections";
import { quickSetupRouter } from "./routers/quickSetup";
import { leadFormsRouter } from "./routers/leadForms";
import { intakeRouter } from "./routers/intake";
import { brainDumpImagesRouter } from "./routers/brainDumpImages";
import { discoveryRouter } from "./routers/discovery";
import { resourcesRouter } from "./routers/resources";
import { emailTemplatesRouter } from "./routers/emailTemplates";
import { sponsorsRouter } from "./routers/sponsors";
import { givingRouter } from "./routers/giving";
import { servicesRouter } from "./routers/services";
import { complaintEngineRouter } from "./routers/complaintEngine";
import { portalProvisioningRouter } from "./routers/portalProvisioning";
import { voyageLogRouter } from "./routers/voyageLog";
import { automationsRouter } from "./routers/automations";
import { feedbackRouter } from "./routers/feedback";
import { firstMateRouter } from "./routers/firstMate";
import { quoRouter } from "./routers/quo";
import { pipelineRouter } from "./routers/pipeline";
import { caseActivityRouter } from "./routers/caseActivity";
import { guidanceRouter } from "./routers/guidance";
import { supportOffersRouter } from "./routers/supportOffers";
import { nationalCoverageRouter } from "./routers/nationalCoverage";
import { crewMessagesRouter } from "./routers/crewMessages";
import { metricsRouter } from "./routers/metrics";
import { timeTrackingRouter } from "./routers/timeTracking";
import { meetingWorkspaceRouter } from "./routers/meetingWorkspace";
import { pwnDecoderRouter } from "./routers/pwnDecoder";
import { serviceAllowancesRouter } from "./routers/serviceAllowances";
import { referralsRouter } from "./routers/referrals";
import { lawyerPrepRouter } from "./routers/lawyerPrep";
import { agreementsRouter } from "./routers/agreements";
import { receiptsRouter } from "./routers/receipts";
import { familyEnrollmentRouter } from "./routers/familyEnrollment";
import { stateLawLibraryRouter } from "./routers/stateLawLibrary";
import { reviewTrackerRouter } from "./routers/reviewTracker";
import { parentProfileRouter } from "./routers/parentProfile";
import { federalLawRouter } from "./routers/federalLaw";
import { workspaceLockRouter } from "./routers/workspaceLock";
import { doNotServeRouter } from "./routers/doNotServe";
import { mycoRouter } from "./routers/myco";
import { waypointPlacesRouter } from "./routers/waypointPlaces";
import { studioRouter } from "./routers/studio";
import { paymentStationRouter } from "./routers/paymentStation";
import { waypointRadioRouter } from "./routers/waypointRadio";
import { recordsReviewEngineRouter } from "./routers/recordsReviewEngine";
import { studentPhotosRouter } from "./routers/studentPhotos";
import { croftyVoiceMetricsRouter } from "./routers/croftyVoiceMetrics";
import { mediaLibraryRouter } from "./routers/mediaLibrary";
import { stateComplaintFormsRouter } from "./routers/stateComplaintForms";
import { aiPrivacyRouter } from "./routers/aiPrivacy";
import { companyHqRouter } from "./routers/companyHq";

export const appRouter = router({
  studentPhotos: studentPhotosRouter,
  recordsReviewEngine: recordsReviewEngineRouter,
  paymentStation: paymentStationRouter,
  studio: studioRouter,
  waypointPlaces: waypointPlacesRouter,
  myco: mycoRouter,
  doNotServe: doNotServeRouter,
  workspaceLock: workspaceLockRouter,
  parentProfile: parentProfileRouter,
  reviewTracker: reviewTrackerRouter,
  familyEnrollment: familyEnrollmentRouter,
  receipts: receiptsRouter,

  agreements: agreementsRouter,
  lawyerPrep: lawyerPrepRouter,
  referrals: referralsRouter,
  serviceAllowances: serviceAllowancesRouter,
  pwnDecoder: pwnDecoderRouter,
  meetingWorkspace: meetingWorkspaceRouter,
  metrics: metricsRouter,
  croftyVoiceMetrics: croftyVoiceMetricsRouter,
  mediaLibrary: mediaLibraryRouter,
  timeTracking: timeTrackingRouter,
  crewMessages: crewMessagesRouter,
  nationalCoverage: nationalCoverageRouter,
  supportOffers: supportOffersRouter,
  guidance: guidanceRouter,
  caseActivity: caseActivityRouter,
  pipeline: pipelineRouter,
  firstMate: firstMateRouter,
  feedback: feedbackRouter,
  voyageLog: voyageLogRouter,
  portalProvisioning: portalProvisioningRouter,
  portalAuth: portalAuthRouter,
  smartFiles: smartFilesRouter,
  system: systemRouter,
  voice: voiceRouter,
  auth: authRouter,
  contacts: contactsRouter,
  leads: leadsRouter,
  projects: projectsRouter,
  tasks: tasksRouter,
  invoices: invoicesRouter,
  contracts: contractsRouter,
  appointments: appointmentsRouter,
  proposedMeetings: proposedMeetingsRouter,
  operationalBlocks: operationalBlocksRouter,
  messages: messagesRouter,
  availability: availabilityRouter,
  clientFiles: clientFilesRouter,
  vault: vaultRouter,
  portal: portalRouter,
  caseCompass: caseCompassRouter,
  iep: iepRouter,
  sessionTypes: sessionTypesRouter,
  webhooks: webhooksRouter,
  workflows: workflowsRouter,
  internalTasks: internalTasksRouter,
  knowledgeBase: knowledgeBaseRouter,
  timeTracker: timeTrackerRouter,
  walkthroughs: walkthroughsRouter,
  ai: aiRouter,
  callLogs: callLogsRouter,
  team: teamRouter,
  stateComplaint: stateComplaintRouter,
  stateComplaintForms: stateComplaintFormsRouter,
  aiPrivacy: aiPrivacyRouter,
  companyHq: companyHqRouter,
  brainDump: brainDumpRouter,
  billGuardian: billGuardianRouter,
  notes: notesRouter,
  aiConnections: aiConnectionsRouter,
  quickSetup: quickSetupRouter,
  leadForms: leadFormsRouter,
  intake: intakeRouter,
  brainDumpImages: brainDumpImagesRouter,
  discovery: discoveryRouter,
  resources: resourcesRouter,
  emailTemplates: emailTemplatesRouter,
  sponsors: sponsorsRouter,
  services: servicesRouter,
  complaintEngine: complaintEngineRouter,
  automations: automationsRouter,
  quo: quoRouter,
  giving: givingRouter,
  stateLaw: stateLawLibraryRouter,
  federalLaw: federalLawRouter,
  waypointRadio: waypointRadioRouter,
});

export type AppRouter = typeof appRouter;
