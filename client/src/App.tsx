import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { useEffect, useRef } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation, Redirect } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthenticateWithRedirectCallback } from "@clerk/react";
import DashboardLayout from "./components/DashboardLayout";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import CompanyDashboard from "./pages/CompanyDashboard";
import Contacts from "./pages/Contacts";
import Leads from "./pages/Leads";
import Projects from "./pages/Projects";
import Invoices from "./pages/Invoices";
import ClientPortal from "./pages/ClientPortal";
import Appointments from "./pages/Appointments";
import Scheduler from "./pages/Scheduler";
import Contracts from "./pages/Contracts";
import BookingPage from "./pages/BookingPage";
import { useAuth } from "./_core/hooks/useAuth";
import { Loader2 } from "lucide-react";
import Settings from "./pages/Settings";
import Messages from "./pages/Messages";
import PortalManagement from "./pages/PortalManagement";
import CaseCompassAdmin from "./pages/CaseCompassAdmin";
import ContactDetail from "./pages/ContactDetail";
import StudentWorkspace from "./pages/StudentWorkspace";
import Students from "./pages/Students";
import Tasks from "./pages/Tasks";
import Tools from "./pages/Tools";
import MediaLibrary from "./pages/MediaLibrary";
import VoyageRecorder from "./pages/VoyageRecorder";
import Templates from "./pages/Templates";
import LeadForms from "./pages/LeadForms";
import Automations from "./pages/Automations";
import Integrations from "./pages/Integrations";
import QuoSettings from "./pages/QuoSettings";
import Workflows from "./pages/Workflows";
import KnowledgeBase from "./pages/KnowledgeBase";
import Walkthroughs from "./pages/Walkthroughs";
import UnassignedCallLogs from "./pages/UnassignedCallLogs";
import Team from "./pages/Team";
import ComplaintCases from "./pages/complaint/ComplaintCases";
import ComplaintWorkspace from "./pages/complaint/ComplaintWorkspace";
import BrainDump from "./pages/BrainDump";
import IntakeForm from "./pages/IntakeForm";
import DynamicForm from "./pages/DynamicForm";
import AiConnections from "./pages/AiConnections";
import AiPrivacyRoutingRoom from "./pages/AiPrivacyRoutingRoom";
import BillGuardian from "./pages/BillGuardian";
import Sponsors from "./pages/Sponsors";
import GivingOverview from "./pages/giving/GivingOverview";
import SupportersPage from "./pages/giving/SupportersPage";
import DonationsPage from "./pages/giving/DonationsPage";
import ScholarshipsPage from "./pages/giving/ScholarshipsPage";
import FundsPage from "./pages/giving/FundsPage";
import ReceiptsPage from "./pages/giving/ReceiptsPage";
import GivingReportsPage from "./pages/giving/GivingReportsPage";
import WebsiteToolsPage from "./pages/giving/WebsiteToolsPage";
import PublicGivingPage from "./pages/giving/PublicGivingPage";
import Services from "./pages/Services";
import NationalCoverage from "./pages/NationalCoverage";
import PageIdShowcase from "./pages/PageIdShowcase";
import ClientCrmImportPage from "./pages/ClientCrmImportPage";
import PortalBook from "./pages/PortalBook";
import Agreements from "./pages/Agreements";
import SmartFiles from "./pages/SmartFiles";
import SmartFileEditor from "./pages/SmartFileEditor";
import SmartFileAssignments from "./pages/SmartFileAssignments";
import SmartFilePortalViewer from "./pages/SmartFilePortalViewer";
import DiscoveryCallPage from "./pages/DiscoveryCallPage";
import Workspace from "./pages/Workspace";
import IepComparator from "./pages/IepComparator";
import DiscoveryWorksheetBuilder from "./pages/DiscoveryWorksheetBuilder";
import FirstMate from "./pages/FirstMate";
import FirstMatePopout from "./pages/FirstMatePopout";
import { ActiveCallProvider } from "./contexts/ActiveCallContext";
import { ObservatoryRadioProvider } from "./contexts/ObservatoryRadioContext";
import CrewQuarters from "./pages/CrewQuarters";
import MyWorkstation from "./pages/MyWorkstation";
import EmployeeWorkstationZone from "./pages/EmployeeWorkstationZone";
import HarborRadarPage from "./pages/HarborRadarPage";
import EmployeeTimeClockPage from "./pages/EmployeeTimeClockPage";
import Metrics from "./pages/Metrics";
import AdvocacyPipeline from "./pages/AdvocacyPipeline";
import MeetingWorkspace from "./pages/MeetingWorkspace";
import PostMeetingReview from "./pages/PostMeetingReview";
import RecordsReviewEngine from "./pages/RecordsReviewEngine";
import PwnDecoder from "./pages/PwnDecoder";
import ReceiptView from "./pages/ReceiptView";
import LegacyStudentWorkspace from "./pages/archived/LegacyStudentWorkspace";
import DoNotServe from "./pages/DoNotServe";
import WaypointPlaces from "./pages/WaypointPlaces";
import Studio from "./pages/Studio";
import StudioAudienceView from "./pages/StudioAudienceView";
import PaymentStation from "./pages/PaymentStation";
// Students page replaces Projects page
import { TerminologyProvider } from "./contexts/TerminologyContext";
import { FirstMateProvider } from "./contexts/FirstMateContext";
import { CroftyProvider } from "./contexts/CroftyContext";
import { WorkspaceLockProvider, useWorkspaceLock } from "./contexts/WorkspaceLockContext";
import WaypointStartScreen from "./components/start/WaypointStartScreen";
import PageIdBadge from "./components/PageIdBadge";
import { WaypointScanGlobalModal } from "./components/portal/WaypointScanGlobalModal";
import { AutoTruncateTooltip } from "./components/AutoTruncateTooltip";

function CaseCompassRedirect() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    toast.info("Case Compass is now located inside each individual student case.");
    setLocation("/projects");
  }, [setLocation]);
  return null;
}

function SsoCallbackPage() {
  return (
    <div className="flex h-screen items-center justify-center bg-[#06101e] text-[#F5E0AC]">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-[#D6AE5E]" />
        <p className="font-serif text-sm tracking-wide">Completing sign-in…</p>
      </div>
      <AuthenticateWithRedirectCallback signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/" />
    </div>
  );
}

function Router() {
  // First Mate standalone pop-out window & The Studio Audience window: mount immediately without CRM shell
  if (
    typeof window !== "undefined" &&
    (window.location.pathname === "/first-mate/popout" ||
      window.location.pathname.startsWith("/first-mate/popout") ||
      window.location.pathname.startsWith("/studio/audience/"))
  ) {
    return (
      <Switch>
        <Route path="/first-mate/popout" component={FirstMatePopout} />
        <Route path="/studio/audience/:boardId" component={StudioAudienceView} />
      </Switch>
    );
  }

  // Standalone Website / Wix Embed Mode for Waypoint Places (`?embed=1` or `/waypoint-places/embed`)
  const normalizedPathname =
    typeof window !== "undefined"
      ? window.location.pathname.replace(/\/+$/, "") || "/"
      : "/";
  const isPlacesRoute =
    normalizedPathname === "/waypoint-places" ||
    normalizedPathname === "/waypoint-places/public" ||
    normalizedPathname === "/waypoint-places/embed" ||
    normalizedPathname === "/tools/waypoint-places" ||
    normalizedPathname === "/places" ||
    normalizedPathname === "/places-explorer";

  if (
    typeof window !== "undefined" &&
    (normalizedPathname === "/waypoint-places/public" ||
      normalizedPathname === "/waypoint-places/embed" ||
      (isPlacesRoute &&
        new URLSearchParams(window.location.search).get("embed") === "1"))
  ) {
    return <WaypointPlaces />;
  }

  const { user, loading } = useAuth();
  const [location] = useLocation();
  const { isLocked, isStartScreenOpen } = useWorkspaceLock();

  const isAuthScreenRoute =
    location === "/login" ||
    location === "/sign-in" ||
    location.startsWith("/sso-callback");

  const isPublicRoute =
    isAuthScreenRoute ||
    normalizedPathname === "/" ||
    isPlacesRoute ||
    normalizedPathname === "/portal" ||
    normalizedPathname === "/client-portal" ||
    normalizedPathname === "/portal/book" ||
    normalizedPathname === "/book" ||
    normalizedPathname === "/intake" ||
    normalizedPathname === "/get-started" ||
    window.location.pathname.startsWith("/form/") ||
    window.location.pathname.startsWith("/receipt/") ||
    window.location.pathname.startsWith("/portal/receipt/") ||
    window.location.pathname.startsWith("/smart-files/response/");

  // Ensure full-screen loading spinner is ONLY shown on initial app startup,
  // never during background session checks or token refreshes which would unmount the CRM shell.
  const initialLoadCompleted = useRef(false);
  if (!loading && user) {
    initialLoadCompleted.current = true;
  }

  // Always allow direct viewing & authentication on /login, /sign-in, and /sso-callback without CRM shell
  if (isAuthScreenRoute) {
    return (
      <Switch>
        <Route path="/login" component={Login} />
        <Route path="/sign-in" component={Login} />
        <Route path="/sso-callback" component={SsoCallbackPage} />
      </Switch>
    );
  }

  if (loading && !initialLoadCompleted.current && !isPublicRoute) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </div>
    );
  }

  // Authenticated routes
  if (user || initialLoadCompleted.current) {

    if (
      window.location.pathname === '/portal/book' ||
      window.location.pathname === '/portal' ||
      window.location.pathname.startsWith('/portal?') ||
      window.location.pathname === '/client-portal' ||
      window.location.pathname.startsWith('/smart-files/response/')
    ) {
      return (
        <Switch>
          <Route path="/portal/book" component={PortalBook} />
          <Route path="/portal" component={ClientPortal} />
          <Route path="/client-portal" component={ClientPortal} />
          <Route path="/smart-files/response/:id" component={SmartFilePortalViewer} />
        </Switch>
      );
    }

    if (window.location.pathname === '/intake' || window.location.pathname === '/get-started' || window.location.pathname.startsWith('/form/')) {
      // Redirect /intake or /get-started to /form/public-intake preserving ?ref=WP-XXXXX query params
      if (window.location.pathname === '/intake' || window.location.pathname === '/get-started') {
        const search = window.location.search;
        window.location.replace('/form/public-intake' + search);
        return null;
      }
      return (
        <Switch>
          <Route path="/form/:slug" component={DynamicForm} />
        </Switch>
      );
    }

    if (window.location.pathname.startsWith('/give/') || window.location.pathname === '/give') {
      return (
        <Switch>
          <Route path="/give/:slug" component={PublicGivingPage} />
          <Route path="/give/embed/:id" component={PublicGivingPage} />
        </Switch>
      );
    }

    // Waypoint Start Screen & Privacy Lock:
    // Keep DashboardLayout mounted inside a display:none container while the Start Screen
    // or Privacy Lock is active so in-progress work (e.g. State Complaint Builder, IEP Comparator,
    // unsaved drafts, and open tabs) is 100% preserved when locking and unlocking.
    const showStartScreen = isLocked || isStartScreenOpen || location === "/start";
    const isMediaLibraryFullViewport =
      location === "/tools/media-library" || location === "/media-library";
    const isAiPrivacyFullViewport =
      location === "/settings/ai-privacy" || location === "/settings/ai-data-privacy";

    if (isMediaLibraryFullViewport || isAiPrivacyFullViewport) {
      return (
        <>
          {showStartScreen && <WaypointStartScreen />}
          <div
            className={showStartScreen ? "hidden" : "contents"}
            aria-hidden={showStartScreen ? "true" : undefined}
          >
            {isAiPrivacyFullViewport ? (
              <AiPrivacyRoutingRoom />
            ) : (
              <MediaLibrary />
            )}
          </div>
        </>
      );
    }

    return (
      <>
        {showStartScreen && <WaypointStartScreen />}
        <div
          className={showStartScreen ? "hidden" : "contents"}
          aria-hidden={showStartScreen ? "true" : undefined}
        >
          <DashboardLayout>
            <Switch>
              <Route path="/start" component={CrewQuarters} />
              <Route path="/" component={CrewQuarters} />
              <Route path="/my-workstation/time-clock" component={EmployeeTimeClockPage} />
              <Route path="/workstation/time-clock" component={EmployeeTimeClockPage} />
              <Route path="/my-workstation/radar" component={HarborRadarPage} />
              <Route path="/workstation/radar" component={HarborRadarPage} />
              <Route path="/my-workstation/zone" component={EmployeeWorkstationZone} />
              <Route path="/workstation/zone" component={EmployeeWorkstationZone} />
              <Route path="/my-workstation" component={MyWorkstation} />
              <Route path="/workstation" component={MyWorkstation} />
          <Route path="/crew-quarters" component={CrewQuarters} />
          <Route path="/crew-messages" component={CrewQuarters} />
          <Route path="/crew-quarters/messages" component={CrewQuarters} />
          <Route path="/company/dashboard" component={CompanyDashboard} />
          <Route path="/company-dashboard" component={CompanyDashboard} />
          <Route path="/dashboard" component={CompanyDashboard} />
          {/* Archived Workspaces (PG-030-ARC) */}
          <Route path="/archived/pg-030" component={LegacyStudentWorkspace} />
          <Route path="/archived/students/:id" component={LegacyStudentWorkspace} />
          <Route path="/archived/student-workspace/:id" component={LegacyStudentWorkspace} />
          <Route path="/archived/contacts/:id" component={LegacyStudentWorkspace} />
          <Route path="/students/:studentId/records-review/step/:step" component={RecordsReviewEngine} />
          <Route path="/students/:studentId/records-review" component={RecordsReviewEngine} />
          <Route path="/contacts/:studentId/records-review/step/:step" component={RecordsReviewEngine} />
          <Route path="/contacts/:studentId/records-review" component={RecordsReviewEngine} />
          <Route path="/records-review/:studentId/step/:step" component={RecordsReviewEngine} />
          <Route path="/records-review/:studentId" component={RecordsReviewEngine} />
          <Route path="/tools/records-review-engine" component={RecordsReviewEngine} />
          <Route path="/records-review-engine" component={RecordsReviewEngine} />
          <Route path="/records-review" component={RecordsReviewEngine} />
          <Route path="/contacts/:id" component={StudentWorkspace} />
          <Route path="/students/:id" component={StudentWorkspace} />
          <Route path="/project-workspace/:id" component={StudentWorkspace} />
          <Route path="/contacts" component={Contacts} />
          <Route path="/archive" component={DoNotServe} />
          <Route path="/do-not-serve" component={DoNotServe} />
          <Route path="/students" component={Students} />
          <Route path="/leads/forms" component={LeadForms} />
          <Route path="/lead-forms" component={LeadForms} />
          <Route path="/discovery-process">{() => <Redirect to="/leads/0/discovery-process" />}</Route>
          <Route path="/leads/:leadId/discovery-process" component={DiscoveryCallPage} />
          <Route path="/leads/:leadId/discovery/session" component={Leads} />
          <Route path="/leads/:leadId/:stage" component={Leads} />
          <Route path="/leads/:leadId" component={Leads} />
          <Route path="/leads" component={Leads} />
          <Route path="/first-mate" component={FirstMate} />
          <Route path="/advocacy-pipeline">{() => <Redirect to="/students" />}</Route>
          <Route path="/pipeline">{() => <Redirect to="/students" />}</Route>
          <Route path="/projects" component={Students} />
          <Route path="/invoices" component={Invoices} />
          <Route path="/payment-station" component={PaymentStation} />
          <Route path="/payments" component={PaymentStation} />
          <Route path="/pos" component={PaymentStation} />
          <Route path="/agreements" component={Agreements} />
          <Route path="/contracts">{() => <Redirect to="/agreements" />}</Route>
          <Route path="/smart-files">{() => <Redirect to="/agreements" />}</Route>
          <Route path="/smart-files/:id/assignments" component={SmartFileAssignments} />
          <Route path="/smart-files/:id" component={SmartFileEditor} />
          <Route path="/appointments" component={Appointments} />
          <Route path="/calendar" component={Appointments} />
          <Route path="/national-coverage" component={NationalCoverage} />
          <Route path="/scheduler">{() => <Redirect to="/calendar?tab=session-types" />}</Route>
          <Route path="/session-types">{() => <Redirect to="/calendar?tab=session-types" />}</Route>
          <Route path="/tasks" component={Tasks} />
          <Route path="/tech-tasks">{() => <Redirect to="/tasks" />}</Route>
          <Route path="/studio/audience/:boardId" component={StudioAudienceView} />
          <Route path="/studio" component={Studio} />
          <Route path="/tools/studio" component={Studio} />
          <Route path="/tools" component={Tools} />
          <Route path="/tools/waypoint-places" component={WaypointPlaces} />
          <Route path="/waypoint-places/public" component={WaypointPlaces} />
          <Route path="/waypoint-places/embed" component={WaypointPlaces} />
          <Route path="/waypoint-places" component={WaypointPlaces} />
          <Route path="/places-explorer" component={WaypointPlaces} />
          <Route path="/places" component={WaypointPlaces} />
          <Route path="/tools/pwn-decoder/:reviewId" component={PwnDecoder} />
          <Route path="/tools/pwn-decoder" component={PwnDecoder} />
          <Route path="/pwn-decoder/:reviewId" component={PwnDecoder} />
          <Route path="/pwn-decoder" component={PwnDecoder} />
          <Route path="/tools/worksheet-builder" component={DiscoveryWorksheetBuilder} />
          <Route path="/tools/iep-comparator" component={IepComparator} />
          <Route path="/tools/voyage-recorder" component={VoyageRecorder} />
          <Route path="/tools/media-library" component={MediaLibrary} />
          <Route path="/media-library" component={MediaLibrary} />
          <Route path="/templates" component={Templates} />
          <Route path="/leads/forms" component={LeadForms} />
          <Route path="/automations/new" component={Automations} />
          <Route path="/automations/:workflowId/edit" component={Automations} />
          <Route path="/automations" component={Automations} />
          <Route path="/waypoint-ai">{() => <Redirect to="/automations?tab=ai-vault" />}</Route>
          <Route path="/automations/ai-vault">{() => <Redirect to="/automations?tab=ai-vault" />}</Route>
          <Route path="/integrations" component={Integrations} />
          <Route path="/settings/integrations/quo" component={QuoSettings} />
          <Route path="/integrations/quo" component={QuoSettings} />
          <Route path="/workflows" component={Workflows} />
          <Route path="/knowledge-base" component={KnowledgeBase} />
          <Route path="/walkthroughs" component={Walkthroughs} />
          <Route path="/call-center" component={UnassignedCallLogs} />
          <Route path="/call-logs">{() => <Redirect to="/call-center" />}</Route>
          <Route path="/messages" component={Messages} />
          <Route path="/team" component={Team} />
          <Route path="/tools/state-complaint-builder/:id/:section?" component={ComplaintWorkspace} />
          <Route path="/tools/state-complaint-builder" component={ComplaintWorkspace} />
          <Route path="/state-complaint-builder" component={ComplaintWorkspace} />
          <Route path="/brain-dump" component={BrainDump} />
          <Route path="/ai-connections" component={AiConnections} />
          <Route path="/metrics" component={Metrics} />
          <Route path="/company/metrics" component={Metrics} />
              <Route path="/services" component={Services} />
              <Route path="/giving" component={GivingOverview} />
              <Route path="/giving/overview" component={GivingOverview} />
              <Route path="/giving/supporters" component={SupportersPage} />
              <Route path="/sponsors" component={SupportersPage} />
              <Route path="/giving/donations" component={DonationsPage} />
              <Route path="/giving/scholarships" component={ScholarshipsPage} />
              <Route path="/giving/funds" component={FundsPage} />
              <Route path="/giving/receipts" component={ReceiptsPage} />
              <Route path="/giving/reports" component={GivingReportsPage} />
              <Route path="/giving/website-tools" component={WebsiteToolsPage} />
              <Route path="/bill-guardian" component={BillGuardian} />
          <Route path="/page-id-showcase" component={PageIdShowcase} />
          <Route path="/portal/book" component={PortalBook} />
          <Route path="/settings/business" component={Settings} />
          <Route path="/settings/receipts" component={Settings} />
          <Route path="/settings/portal" component={Settings} />
          <Route path="/settings/admin" component={Settings} />
          <Route path="/settings/operations" component={Settings} />
          <Route path="/settings/integrations" component={Settings} />
          <Route path="/settings/ai" component={Settings} />
          <Route path="/settings/colors" component={Settings} />
          <Route path="/settings/archived" component={Settings} />
          <Route path="/settings/import" component={ClientCrmImportPage} />
          <Route path="/settings/clients-import" component={ClientCrmImportPage} />
          <Route path="/settings/:section?" component={Settings} />
          <Route path="/settings" component={Settings} />
          <Route path="/portal-management" component={PortalManagement} />
          <Route path="/manage-experiences" component={PortalManagement} />
          <Route path="/workspace" component={Workspace} />
          <Route path="/meeting-workspace/:studentId" component={MeetingWorkspace} />
          <Route path="/meeting-workspace" component={MeetingWorkspace} />
          <Route path="/post-meeting-review/:studentId" component={PostMeetingReview} />
          <Route path="/post-meeting-review" component={PostMeetingReview} />
          <Route path="/tools/case-compass" component={CaseCompassRedirect} />
          <Route path="/case-compass" component={CaseCompassRedirect} />
          <Route path="/book" component={BookingPage} />
          <Route path="/receipt/:id" component={ReceiptView} />
          <Route path="/portal/receipt/:id" component={ReceiptView} />
          <Route path="/404" component={NotFound} />
          <Route component={NotFound} />
        </Switch>
      </DashboardLayout>
        </div>
      </>
    );
  }

  // Public routes (unauthenticated CRM visitors see the photorealistic Waypoint Login screen)
  return (
    <Switch>
      <Route path="/" component={Login} />
      <Route path="/login" component={Login} />
      <Route path="/sign-in" component={Login} />
      <Route path="/sso-callback" component={SsoCallbackPage} />
      <Route path="/welcome" component={Home} />
      <Route path="/get-started">{() => { window.location.replace('/form/public-intake' + window.location.search); return null; }}</Route>
      <Route path="/intake">{() => { window.location.replace('/form/public-intake' + window.location.search); return null; }}</Route>
      <Route path="/form/:slug" component={DynamicForm} />
      <Route path="/book" component={BookingPage} />
      <Route path="/portal/book" component={PortalBook} />
      <Route path="/receipt/:id" component={ReceiptView} />
      <Route path="/portal/receipt/:id" component={ReceiptView} />
      {/* Portal is public so email links work for unauthenticated clients */}
      <Route path="/portal" component={ClientPortal} />
      <Route path="/client-portal" component={ClientPortal} />
      <Route path="/project-workspace/:studentId" component={ClientPortal} />
      <Route path="/smart-files/response/:id" component={SmartFilePortalViewer} />
      <Route path="/tools/waypoint-places" component={WaypointPlaces} />
      <Route path="/waypoint-places/public" component={WaypointPlaces} />
      <Route path="/waypoint-places/embed" component={WaypointPlaces} />
      <Route path="/waypoint-places" component={WaypointPlaces} />
      <Route path="/places-explorer" component={WaypointPlaces} />
      <Route path="/places" component={WaypointPlaces} />
      <Route path="/first-mate/popout" component={FirstMatePopout} />
      <Route path="/404" component={NotFound} />
      {/* Any protected CRM path while signed out renders the Waypoint Login screen */}
      <Route component={Login} />
    </Switch>
  );
}

function GlobalOverlaysWhenUnlocked() {
  const [location] = useLocation();
  const { isLocked, isStartScreenOpen } = useWorkspaceLock();
  const isEmbedMode =
    typeof window !== "undefined" &&
    (window.location.pathname === "/waypoint-places/public" ||
      window.location.pathname === "/waypoint-places/embed" ||
      new URLSearchParams(window.location.search).get("embed") === "1");
  if (isLocked || isStartScreenOpen || location === "/start" || isEmbedMode) {
    return null;
  }
  return (
    <>
      <PageIdBadge />
      <WaypointScanGlobalModal />
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="navy" switchable={true}>
        <TerminologyProvider>
          <FirstMateProvider>
            <CroftyProvider>
              <ActiveCallProvider>
                <ObservatoryRadioProvider>
                  <WorkspaceLockProvider>
                    <TooltipProvider>
                      <AutoTruncateTooltip />
                      <Toaster />
                      <Router />
                      <GlobalOverlaysWhenUnlocked />
                    </TooltipProvider>
                  </WorkspaceLockProvider>
                </ObservatoryRadioProvider>
              </ActiveCallProvider>
            </CroftyProvider>
          </FirstMateProvider>
        </TerminologyProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
