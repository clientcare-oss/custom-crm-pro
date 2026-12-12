export interface PageIdInfo {
  id: string;
  name: string;
  category?: string;
  description?: string;
}

// ─── Static Exact Route Mappings ─────────────────────────────────────────────
export const PAGE_IDS: Record<string, PageIdInfo> = {
  // Core Admin & Advocacy Suite
  "/login": { id: "PG-051", name: "Waypoint CRM Login", category: "Core", description: "Photorealistic study & aged parchment authentication portal for Waypoint Advocates staff" },
  "/sign-in": { id: "PG-051", name: "Waypoint CRM Login", category: "Core", description: "Photorealistic study & aged parchment authentication portal for Waypoint Advocates staff" },
  "/sso-callback": { id: "PG-051", name: "Waypoint CRM SSO Callback", category: "Core", description: "OAuth and Enterprise SSO callback completion route" },
  "/start": { id: "PG-000", name: "Waypoint Start Screen & Privacy Lock", category: "Core", description: "Private launch screen, customizable quick navigation, and 4-digit PIN privacy lock" },
  "/": { id: "PG-038", name: "Dashboard (Crew Quarters)", category: "Core", description: "Personal employee dashboard and operational command center" },
  "/my-workstation": { id: "PG-052", name: "My Workstation", category: "Core", description: "Photorealistic Observatory Focus Radio, ambient soundscape mixer, shift Time Clock, and advocate arrival workstation" },
  "/workstation": { id: "PG-052", name: "My Workstation", category: "Core", description: "Photorealistic Observatory Focus Radio, ambient soundscape mixer, shift Time Clock, and advocate arrival workstation" },
  "/my-workstation/zone": { id: "PG-053", name: "Employee Workstation Zone", category: "Core", description: "Photorealistic Lighthouse Lantern Room command bridge with live Today's Watch, animated Harbor Radar, and 5-station advocate work deck" },
  "/workstation/zone": { id: "PG-053", name: "Employee Workstation Zone", category: "Core", description: "Photorealistic Lighthouse Lantern Room command bridge with live Today's Watch, animated Harbor Radar, and 5-station advocate work deck" },
  "/my-workstation/radar": { id: "PG-054", name: "Harbor Radar · Task Operations", category: "Productivity", description: "Interactive concentric time-ring task radar helping employees prioritize which task to tackle first by duration, priority, student, and due date" },
  "/workstation/radar": { id: "PG-054", name: "Harbor Radar · Task Operations", category: "Productivity", description: "Interactive concentric time-ring task radar helping employees prioritize which task to tackle first by duration, priority, student, and due date" },
  "/my-workstation/time-clock": { id: "PG-055", name: "Employee Time Clock", category: "Core", description: "Vintage maritime mechanical employee time recorder with live split-flap clock, Punch In/Out, Break/Lunch timers, animated lighthouse time card, and shift summary clipboards" },
  "/workstation/time-clock": { id: "PG-055", name: "Employee Time Clock", category: "Core", description: "Vintage maritime mechanical employee time recorder with live split-flap clock, Punch In/Out, Break/Lunch timers, animated lighthouse time card, and shift summary clipboards" },
  "/crew-quarters": { id: "PG-038", name: "Dashboard (Crew Quarters)", category: "Core", description: "Personal employee dashboard and operational command center" },
  "/crew-quarters/messages": { id: "PG-038-MSG", name: "Crew Messages Workspace", category: "Communications", description: "Internal team communication, direct messaging, and case collaboration" },
  "/crew-messages": { id: "PG-038-MSG", name: "Crew Messages Workspace", category: "Communications", description: "Internal team communication, direct messaging, and case collaboration" },
  "/crew-quarters/tasks": { id: "PG-038-TSK", name: "Crew Task Queue", category: "Productivity", description: "Personal advocate action items, IEP reviews, and milestones" },
  "/crew-quarters/schedule": { id: "PG-038-SCH", name: "Team Schedule & Time Off", category: "Schedule", description: "Staff calendar, leave requests, and coverage scheduling" },
  "/crew-quarters/resources": { id: "PG-038-RES", name: "Employee Resources", category: "Content", description: "Staff directory, handbook, policy templates, and guidance" },
  "/company/dashboard": { id: "PG-001", name: "Company Dashboard", category: "Company", description: "Waypoint Advocates operational overview & practice metrics" },
  "/company-dashboard": { id: "PG-001", name: "Company Dashboard", category: "Company", description: "Waypoint Advocates operational overview & practice metrics" },
  "/dashboard": { id: "PG-001", name: "Company Dashboard", category: "Company", description: "Waypoint Advocates operational overview & practice metrics" },
  "/metrics": { id: "PG-042", name: "Waypoint Metrics", category: "Company", description: "Company practice metrics, lead journey funnel, revenue, team time, outcomes, and client retention" },
  "/company/metrics": { id: "PG-042", name: "Waypoint Metrics", category: "Company", description: "Company practice metrics, lead journey funnel, revenue, team time, outcomes, and client retention" },
  "/contacts": { id: "PG-002", name: "Contacts", category: "CRM" },
  "/leads": { id: "PG-003", name: "Lead Center", category: "CRM", description: "Scheduled discovery calls, prospective family intake, and discovery pipeline" },
  "/students": { id: "PG-004", name: "Students", category: "Advocacy", description: "Student case files and IEP advocacy roster" },
  "/projects": { id: "PG-004", name: "Students", category: "Advocacy", description: "Student case files and IEP advocacy roster" },
  "/invoices": { id: "PG-005", name: "Invoices & Billing", category: "Billing" },
  "/payment-station": { id: "PG-050", name: "Register", category: "Billing", description: "Point-of-sale register for authorized advocates and staff to collect client payments and donations" },
  "/payments": { id: "PG-050", name: "Register", category: "Billing", description: "Point-of-sale register for authorized advocates and staff to collect client payments and donations" },
  "/pos": { id: "PG-050", name: "Register", category: "Billing", description: "Point-of-sale register for authorized advocates and staff to collect client payments and donations" },
  "/contracts": { id: "PG-006", name: "Contracts (Redirects to /agreements)", category: "Business" },
  "/agreements": { id: "PG-046", name: "Agreements Engine", category: "Business", description: "Canonical legal document, e-signature, and document integrity engine" },
  "/appointments": { id: "PG-007", name: "Appointments & Calendar", category: "Schedule" },
  "/calendar": { id: "PG-007", name: "Appointments & Calendar", category: "Schedule" },
  "/calendar/dispatch": { id: "PG-007-DSP", name: "Schedule Dispatch Sub-Page", category: "Schedule", description: "Expansive purpose-driven calendar dispatch command desk" },
  "/national-coverage": { id: "PG-041", name: "National Coverage", category: "Schedule", description: "Meetings and client time zones at a glance, nationwide map & calling guidance" },
  "/scheduler": { id: "PG-008", name: "Session Types (Redirects to Calendar)", category: "Schedule" },
  "/session-types": { id: "PG-008", name: "Session Types", category: "Schedule", description: "Create and manage the types of appointments people can book" },
  "/tasks": { id: "PG-009", name: "Tasks & Case To-Dos", category: "Productivity" },

  // Tools & Workspaces
  "/tools": { id: "PG-010", name: "Tools Hub", category: "Tools" },
  "/studio": { id: "PG-049", name: "The Studio", category: "Tools", description: "Collaborative board for notes, tasks, brainstorming, and live teaching" },
  "/tools/studio": { id: "PG-049", name: "The Studio", category: "Tools", description: "Collaborative board for notes, tasks, brainstorming, and live teaching" },
  "/tools/waypoint-places": { id: "PG-010-PLC", name: "Waypoint Places", category: "Tools", description: "Family relocation intelligence platform, Georgia MapLibre/PMTiles explorer, and Places Studio" },
  "/waypoint-places": { id: "PG-010-PLC", name: "Waypoint Places Explorer", category: "Tools", description: "Independently deployable public Waypoint Places family relocation intelligence explorer" },
  "/tools/voyage-recorder": { id: "PG-010-REC", name: "Voyage Meeting Recorder", category: "Tools" },
  "/tools/media-library": { id: "PG-010-MED", name: "Company Media Library", category: "Tools", description: "Company-specific media gallery with folders, subfolders, multi-file upload, and shared picker for emails and agreements" },
  "/media-library": { id: "PG-010-MED", name: "Company Media Library", category: "Tools", description: "Company-specific media gallery with folders, subfolders, multi-file upload, and shared picker for emails and agreements" },
  "/tools/worksheet-builder": { id: "PG-010-WS", name: "Worksheet Studio", category: "Tools" },
  "/tools/iep-comparator": { id: "PG-010-IEP", name: "IEP Comparator", category: "Tools" },
  "/tools/pwn-decoder": { id: "PG-010-PWN", name: "🧭 PWN Decoder", category: "Tools", description: "Decode what the district proposed, refused, explained, and may have missed" },
  "/pwn-decoder": { id: "PG-010-PWN", name: "🧭 PWN Decoder", category: "Tools", description: "Decode what the district proposed, refused, explained, and may have missed" },
  "/tools/records-review-engine": { id: "PG-056", name: "Records Review Engine", category: "Advocacy", description: "Advocate-only multi-screen student records review workspace with resumable cross-advocate handoff" },
  "/records-review": { id: "PG-056", name: "Records Review Engine", category: "Advocacy", description: "Advocate-only multi-screen student records review workspace with resumable cross-advocate handoff" },
  "/records-review-engine": { id: "PG-056", name: "Records Review Engine", category: "Advocacy", description: "Advocate-only multi-screen student records review workspace with resumable cross-advocate handoff" },
  "/meeting-workspace": { id: "PG-043", name: "⚡ Meeting Workspace", category: "Advocacy", description: "Dedicated live meeting workspace for advocate IEP sessions" },
  "/tools/lawyer-prep": { id: "PG-030-LP", name: "AI Lawyer Prep Workspace", category: "Advocacy", description: "Case-level attorney preparation, evidence indexing, and legal compliance summary" },

  // Templates & Marketing
  "/templates": { id: "PG-011", name: "Document & Email Templates", category: "Content" },
  "/lead-forms": { id: "PG-012", name: "Lead Forms Builder", category: "Marketing" },
  "/leads/forms": { id: "PG-012", name: "Lead Forms Builder", category: "Marketing", description: "Lead Center Form Studio" },
  "/automations": { id: "PG-013", name: "Automations Engine", category: "Automation" },
  "/automations/new": { id: "PG-013-WS", name: "Assembly Workshop (New Automation)", category: "Automation", description: "Interactive visual workflow editor, Mini Map, Full Map, and Crofty Explain workspace" },
  "/automations/ai-vault": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
  "/automations/ai": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
  "/automations/prompts": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
  "/integrations": { id: "PG-014", name: "Integrations & API", category: "Settings" },
  "/integrations/myco": { id: "PG-014-MYC", name: "Myco Collective Memory & CRM Bridge", category: "Integrations", description: "Persistent AI coding agent MCP memory (.myco/spores.json) and live CRM webhook/spore sync" },
  "/integrations/quo": { id: "PG-014-QUO", name: "Quo Integration Settings", category: "Integrations" },
  "/settings/integrations/quo": { id: "PG-014-QUO", name: "Quo Integration Settings", category: "Integrations" },
  "/workflows": { id: "PG-015", name: "Workflow Designer", category: "Automation", description: "Interactive Workflow Designer with Traditional and Monorail map views" },
  "/knowledge-base": { id: "PG-016", name: "Knowledge Base", category: "Advocacy" },
  "/knowledge-base/state-law": { id: "PG-016-LAW", name: "State Education Law Library", category: "Advocacy", description: "Searchable education law and parent rights library across all 50 states, DC, and federal law" },
  "/walkthroughs": { id: "PG-017", name: "System Walkthroughs", category: "Help" },
  "/call-center": { id: "PG-018", name: "Call Center", category: "Communications" },
  "/call-logs": { id: "PG-018", name: "Call Center (Redirects to /call-center)", category: "Communications" },
  "/team": { id: "PG-019", name: "Team & Staff Management", category: "Admin" },
  "/team/emp-1": { id: "PG-019-E01", name: "Byron Honea · Employee Management", category: "Admin" },
  "/team/emp-2": { id: "PG-019-E02", name: "Sarah Jenkins · Employee Management", category: "Admin" },
  "/team/emp-3": { id: "PG-019-E03", name: "Marcus Robin · Employee Management", category: "Admin" },
  "/team/emp-4": { id: "PG-019-E04", name: "Elena Rostova · Employee Management", category: "Admin" },
  "/team/emp-5": { id: "PG-019-E05", name: "David Chen · Employee Management", category: "Admin" },
  "/team/emp-6": { id: "PG-019-E06", name: "Abby Miller · Employee Management", category: "Admin" },

  // Special Advocacy Engines
  "/state-complaint-builder": { id: "PG-020", name: "State Complaint Builder", category: "Advocacy" },
  "/tools/state-complaint-builder": { id: "PG-020", name: "State Complaint Builder", category: "Advocacy" },
  "/tools/state-complaint-builder?tab=forms": { id: "PG-020-FRM", name: "State Complaint Forms", category: "Advocacy", description: "50-state official complaint forms reference desk, source verification, and version comparison" },
  "/brain-dump": { id: "PG-021", name: "My Notes & Company Notes", category: "Productivity", description: "Business thinking space, Wall & List views, and company notes" },
  "/notes": { id: "PG-021", name: "My Notes", category: "Productivity" },
  "/bill-guardian": { id: "PG-022", name: "Bill Guardian", category: "Billing" },
  "/first-mate": { id: "PG-037", name: "First Mate Live Advocacy Copilot", category: "Advocacy", description: "Live Advocacy Copilot and real-time meeting assistant" },
  "/ai-connections": { id: "PG-032", name: "AI Connections", category: "AI" },
  "/services": { id: "PG-035", name: "Advocacy Services Catalog", category: "Catalog" },
  "/sponsors": { id: "PG-040-SUP", name: "Supporters & Sponsors", category: "Giving & Impact" },
  "/giving": { id: "PG-040", name: "Giving & Impact Overview", category: "Giving & Impact", description: "Charitable giving, donations, and 501(c)(3) operations" },
  "/giving/overview": { id: "PG-040", name: "Giving & Impact Overview", category: "Giving & Impact" },
  "/giving/supporters": { id: "PG-040-SUP", name: "Supporters & Donors", category: "Giving & Impact", description: "Sponsors, donors, and philanthropic contributors" },
  "/giving/donations": { id: "PG-040-DON", name: "Donations & Contributions", category: "Giving & Impact", description: "Charitable contribution ledger and fund allocations" },
  "/giving/scholarships": { id: "PG-040-SCH", name: "Scholarships & Grants", category: "Giving & Impact", description: "IEP advocacy family scholarships and grant awards" },
  "/giving/funds": { id: "PG-040-FND", name: "Charitable Funds & Endowments", category: "Giving & Impact", description: "Restricted and unrestricted charitable funds" },
  "/giving/receipts": { id: "PG-040-REC", name: "Receipts & Statements", category: "Giving & Impact", description: "Official 501(c)(3) tax receipts and year-end statements" },
  "/giving/reports": { id: "PG-040-REP", name: "Giving Reports & Analytics", category: "Giving & Impact", description: "Form 990 readiness and charitable giving metrics" },
  "/giving/website-tools": { id: "PG-040-WEB", name: "Website Tools", category: "Giving & Impact", description: "Donation forms, buttons, progress bars, and campaign builders for public website" },
  "/giving/501c3": { id: "PG-040-SET", name: "Manage 501(c)(3)", category: "Giving & Impact" },
  "/tech-tasks": { id: "PG-034", name: "Technical Tasks (Retired - Redirects to Tasks)", category: "Productivity" },

  // Case & Client Portals
  "/client-portal": { id: "PG-023", name: "Client Portal", category: "Portal" },
  "/portal": { id: "PG-023", name: "Client Portal", category: "Portal" },
  "/portal-management": { id: "PG-027", name: "Portal Experience Management", category: "Portal Admin" },
  "/manage-experiences": { id: "PG-027", name: "Manage Experiences Workspace", category: "Portal Admin" },
  "/workspace": { id: "PG-031", name: "Advocate Case Workspace", category: "Advocacy" },
  "/case-compass": { id: "PG-025", name: "Case Compass Console", category: "Advocacy" },
  "/tools/case-compass": { id: "PG-025", name: "Case Compass Console", category: "Advocacy" },
  "/first-mate/popout": { id: "PG-037-POP", name: "First Mate Floating Copilot", category: "Advocacy" },
  "/advocacy-pipeline": { id: "PG-039", name: "Advocacy Pipeline", category: "CRM", description: "Interactive Kanban-style case management pipeline" },
  "/pipeline": { id: "PG-039", name: "Advocacy Pipeline", category: "CRM", description: "Interactive Kanban-style case management pipeline" },
  "/post-meeting-review": { id: "PG-044", name: "Post-Meeting Review", category: "Advocacy", description: "Portmaster post-meeting review and IEP amendment verification" },

  // Smart Files Suite (Consolidated into Agreements Engine PG-046)
  "/smart-files": { id: "PG-033", name: "Smart Files (Redirects to /agreements)", category: "Business" },
  "/guidance": { id: "PG-030-GCL", name: "Guide Client Live", category: "Advocacy", description: "Real-time Point Only co-browsing console" },
  "/portal/guidance": { id: "PG-030-GCL", name: "Client Portal Guidance Session", category: "Portal", description: "Active Waypoint guidance co-browsing session" },
  "/students/more": { id: "PG-030-MORE", name: "Student Workspace → More Hub", category: "Advocacy", description: "Extended advocacy tools, review management, and case extensions" },
  "/students/reviews": { id: "PG-030-REV", name: "Student Dossier → Reviews", category: "Advocacy", description: "Review request tracking, verification, and thank-you workflow" },

  // Settings & System
  "/settings": { id: "PG-024", name: "Settings & Practice Profile", category: "Settings" },
  "/settings/business": { id: "PG-024-BIZ", name: "Company Settings → Business Profile", category: "Settings", description: "Consolidated business address, email, phone, and practice identity" },
  "/settings/receipts": { id: "PG-024-REC", name: "Company Settings → Receipts", category: "Settings", description: "Administrative control center for Waypoint payment receipt experience" },
  "/settings/import": { id: "PG-024-IMP", name: "Settings → Client CRM Import", category: "Settings", description: "Import existing client rosters and case records from external CRMs or CSV spreadsheets" },
  "/settings/ai-privacy": { id: "PG-024-AIP", name: "Settings → AI & Data Privacy", category: "Settings", description: "Multi-tenant AI & Data Privacy Routing Room, local worker controls, and compliance diagnostics" },
  "/settings/ai-data-privacy": { id: "PG-024-AIP", name: "Settings → AI & Data Privacy", category: "Settings", description: "Multi-tenant AI & Data Privacy Routing Room, local worker controls, and compliance diagnostics" },
  "/receipt": { id: "PG-047", name: "Waypoint Payment Receipt", category: "Billing", description: "Official branded Waypoint payment confirmation terminal and receipt" },
  "/archive": { id: "PG-048", name: "Archive", category: "CRM", description: "Staff-only archived records and Do Not Serve restriction register" },
  "/do-not-serve": { id: "PG-048-DNS", name: "Archive → Do Not Serve", category: "CRM", description: "Internal staff-only restriction register, matching alerts, and audit trail" },
  "/page-id-showcase": { id: "PG-026", name: "Page ID Showcase", category: "System" },
  "/archived/pg-030": { id: "PG-030-ARC", name: "Legacy Student Workspace", category: "Archived", description: "Preserved original PG-030 for feature parity and reference" },

  // Public & Client-Facing Touchpoints
  "/book": { id: "PG-029", name: "Discovery Booking Page", category: "Public" },
  "/portal/book": { id: "PG-029", name: "Portal Discovery Booking", category: "Portal" },
  "/intake": { id: "PG-028", name: "Student Intake Form", category: "Public" },
  "/get-started": { id: "PG-028-REF", name: "Get Started Referral Intake", category: "Public", description: "Public student intake form with referral attribution" },

  // Portal Journey Stages (Standard 14-Step Blueprint)
  "/portal/discovery": { id: "PG-027-S01", name: "Portal: Discovery Inquiry", category: "Portal Stage" },
  "/portal/discovery-call": { id: "PG-027-S02", name: "Portal: Discovery Call Scheduled", category: "Portal Stage" },
  "/portal/discovery-summary": { id: "PG-027-S03", name: "Portal: Discovery Call Summary", category: "Portal Stage" },
  "/portal/support-selection": { id: "PG-027-S04", name: "Portal: Support Tier Selection", category: "Portal Stage" },
  "/portal/student-selection": { id: "PG-027-S04", name: "Portal: Support Tier Selection", category: "Portal Stage" },
  "/portal/checkout": { id: "PG-027-S05", name: "Portal: Payment & Retainer", category: "Portal Stage" },
  "/portal/welcome": { id: "PG-027-S06", name: "Portal: Welcome to Waypoint", category: "Portal Stage" },
  "/portal/agreements": { id: "PG-027-S07", name: "Portal: Advocacy Agreements", category: "Portal Stage" },
  "/portal/student-setup": { id: "PG-027-S08", name: "Portal: Student Setup Profile", category: "Portal Stage" },
  "/portal/document-upload": { id: "PG-027-S09", name: "Portal: Document Upload", category: "Portal Stage" },
  "/portal/advocacy-intake": { id: "PG-027-S10", name: "Portal: Advocacy Detailed Intake", category: "Portal Stage" },
  "/portal/onboarding-complete": { id: "PG-027-S11", name: "Portal: Onboarding Complete", category: "Portal Stage" },
  "/portal/dashboard": { id: "PG-027-S12", name: "Portal: Active Client Dashboard", category: "Portal Stage" },
  "/portal/closing": { id: "PG-027-S13", name: "Portal: Case Closing & Archive", category: "Portal Stage" },
  "/portal/renewal": { id: "PG-027-S14", name: "Portal: Annual Advocacy Renewal", category: "Portal Stage" },
  "/portal/renewals": { id: "PG-027-S14", name: "Portal: Annual Advocacy Renewal", category: "Portal Stage" },
  "/portal/getting-started": { id: "PG-027-S14-GS", name: "Portal: Getting Started Guide", category: "Portal Stage" },

  // 404
  "/404": { id: "PG-404", name: "Page Not Found", category: "System" },
};

// ─── Dynamic Route Patterns ──────────────────────────────────────────────────
export interface DynamicRoutePattern {
  matcher: (path: string) => boolean;
  id: string;
  name: string;
  category: string;
}

export const DYNAMIC_ROUTES: DynamicRoutePattern[] = [
  // Public Giving & Website Tools
  {
    matcher: (path) => /^\/give\/[^/]+/.test(path),
    id: "PG-040-PUB",
    name: "Public Giving Tool",
    category: "Public",
  },

  // Lead Center Stage & Discovery Subpages
  {
    matcher: (path) => /^\/leads\/[^/]+\/inquiry/.test(path),
    id: "PG-003-INQ",
    name: "Lead Center → Inquiry",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/[^/]+\/follow-up/.test(path),
    id: "PG-003-FUP",
    name: "Lead Center → Follow-Up Desk",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/[^/]+\/discovery-process/.test(path) || /^\/discovery-process/.test(path),
    id: "PG-003-DC",
    name: "Lead Center → Discovery Call Process",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/[^/]+\/discovery\/session/.test(path),
    id: "PG-003-SES",
    name: "Lead Center → Discovery Session",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/[^/]+\/discovery/.test(path),
    id: "PG-003-DSC",
    name: "Lead Center → Discovery",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/[^/]+\/decision/.test(path),
    id: "PG-003-DEC",
    name: "Lead Center → Decision",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/[^/]+\/onboarding/.test(path),
    id: "PG-003-ONB",
    name: "Lead Center → Onboarding",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/leads\/\d+$/.test(path),
    id: "PG-003-INQ",
    name: "Lead Center → Family Workspace",
    category: "CRM",
  },

  // Assembly Workshop Dynamic Edit Route
  {
    matcher: (path) => /^\/automations\/[^/]+\/edit/.test(path),
    id: "PG-013-WS",
    name: "Assembly Workshop",
    category: "Automation",
  },
  // State Complaint Workspace
  {
    matcher: (path) => /^\/tools\/state-complaint-builder\/[^/]+/.test(path) || /^\/state-complaint-builder\/[^/]+/.test(path),
    id: "PG-020-WS",
    name: "State Complaint Workspace",
    category: "Advocacy",
  },

  // Smart Files Sub-pages
  {
    matcher: (path) => /^\/smart-files\/[^/]+\/assignments/.test(path),
    id: "PG-033-ASN",
    name: "Smart File Assignments",
    category: "Smart Files",
  },
  {
    matcher: (path) => /^\/smart-files\/response\/[^/]+/.test(path),
    id: "PG-033-VWR",
    name: "Smart File Portal Viewer",
    category: "Smart Files",
  },
  {
    matcher: (path) => /^\/smart-files\/[^/]+/.test(path),
    id: "PG-033-EDT",
    name: "Smart File Editor",
    category: "Smart Files",
  },

  // Meeting Workspace
  {
    matcher: (path) => /^\/meeting-workspace(\/.*)?$/.test(path),
    id: "PG-043",
    name: "⚡ Meeting Workspace",
    category: "Advocacy",
  },

  // Post-Meeting Review
  {
    matcher: (path) => /^\/post-meeting-review(\/.*)?$/.test(path),
    id: "PG-044",
    name: "Post-Meeting Review",
    category: "Advocacy",
  },

  // AI Lawyer Prep Workspace
  {
    matcher: (path) => /^\/(?:contacts|students)\/[^/]+\/lawyer-prep/.test(path),
    id: "PG-030-LP",
    name: "AI Lawyer Prep Workspace",
    category: "Advocacy",
  },

  // Contact / Student Detail Pages
  {
    matcher: (path) => /^\/(?:students|contacts)\/[^/]+\/records-review(?:\/|$)/.test(path) || /^\/records-review\/[^/]+/.test(path),
    id: "PG-056",
    name: "Records Review Engine",
    category: "Advocacy",
  },
  {
    matcher: (path) => /^\/archived\/[^/]+/.test(path),
    id: "PG-030-ARC",
    name: "Legacy Student Workspace",
    category: "Archived",
  },
  {
    matcher: (path) => /^\/contacts\/[^/]+/.test(path),
    id: "PG-030",
    name: "Student Workspace",
    category: "CRM",
  },
  {
    matcher: (path) => /^\/students\/[^/]+/.test(path),
    id: "PG-030",
    name: "Student Workspace",
    category: "CRM",
  },

  // Waypoint Payment Receipt
  {
    matcher: (path) => /^\/receipt\/[^/]+/.test(path),
    id: "PG-047",
    name: "Waypoint Payment Receipt",
    category: "Billing",
  },
  {
    matcher: (path) => /^\/portal\/receipt\/[^/]+/.test(path),
    id: "PG-047",
    name: "Portal Payment Receipt",
    category: "Portal",
  },

  // Dynamic Forms
  {
    matcher: (path) => /^\/form\/[^/]+/.test(path),
    id: "PG-028",
    name: "Dynamic Intake Form",
    category: "Public",
  },

  // Client Portal Dynamic Routes
  {
    matcher: (path) => /^\/project-workspace\/[^/]+/.test(path),
    id: "PG-023",
    name: "Client Portal Workspace",
    category: "Portal",
  },
  {
    matcher: (path) => /^\/portal\//.test(path),
    id: "PG-027",
    name: "Portal Experience",
    category: "Portal",
  },
  {
    matcher: (path) => /^\/studio\/audience\/[^/]+/.test(path),
    id: "PG-049-AUD",
    name: "The Studio — Audience View",
    category: "Tools",
  },
  {
    matcher: (path) => /^\/(?:tools\/)?pwn-decoder(?:\/|$)/.test(path),
    id: "PG-010-PWN",
    name: "🧭 PWN Decoder",
    category: "Tools",
  },
  // Team / Employee Detail Dynamic Routes
  {
    matcher: (path) => /^\/team\/emp-/.test(path),
    id: "PG-019-EMP",
    name: "Employee Management",
    category: "Admin",
  },
];

// ─── Portal Tab & Workflow Sub-ID Mappings ──────────────────────────────────
export const PORTAL_TAB_IDS: Record<string, PageIdInfo> = {
  // Main Navigation Tabs
  "dashboard": { id: "PG-023-DSH", name: "Portal Dashboard", category: "Portal" },
  "appointments": { id: "PG-023-APT", name: "Portal Appointments", category: "Portal" },
  "compass": { id: "PG-023-CMP", name: "Portal Case Compass", category: "Portal" },
  "communication": { id: "PG-023-COM", name: "Portal Communication", category: "Portal" },
  "tasks": { id: "PG-023-TSK", name: "Portal Tasks", category: "Portal" },
  "smart-docs": { id: "PG-023-VAULT", name: "Document Vault", category: "Portal" },
  "vault-locked": { id: "PG-023-VAULT-LCK", name: "Document Vault — Lock Screen", category: "Portal", description: "PIN-protected bank vault keypad gateway guarding student IEP and family records" },
  "upload-docs": { id: "PG-023-UPL", name: "Upload Documents", category: "Portal" },
  "scan-camera": { id: "PG-023-CAM", name: "Scan with Camera", category: "Portal" },
  "waypoint-scan": { id: "PG-023-SCAN", name: "Waypoint Scan", category: "Portal" },
  "files": { id: "PG-023-ACT", name: "Action Center", category: "Portal" },
  "financials": { id: "PG-023-MBR", name: "Billing & Payments", category: "Portal" },
  "billing": { id: "PG-023-MBR", name: "Billing & Payments", category: "Portal" },
  "billing-payments": { id: "PG-023-MBR", name: "Billing & Payments", category: "Portal" },
  "referrals": { id: "PG-023-REF", name: "Portal Referrals (Give $25. Get $25.)", category: "Portal", description: "Client referral link, conversion history, and Waypoint Credit balance" },
  "referral": { id: "PG-023-REF", name: "Portal Referrals (Give $25. Get $25.)", category: "Portal", description: "Client referral link, conversion history, and Waypoint Credit balance" },
  "voyage-log": { id: "PG-023-VOY", name: "Voyage Meeting Logs", category: "Portal" },
  "notes": { id: "PG-023-NTE", name: "Case Notes", category: "Portal" },
  "details": { id: "PG-023-STU", name: "My Students", category: "Portal" },
  "tools": { id: "PG-023-TLS", name: "Advocacy Tools", category: "Portal" },
  "cases": { id: "PG-023-CAS", name: "Case Management", category: "Portal" },
  "attorney": { id: "PG-023-ATTY", name: "Legal Counsel Info", category: "Portal" },
  "renewal": { id: "PG-023-RNW", name: "Plan Renewal", category: "Portal" },
  "renewals": { id: "PG-023-RNW", name: "Plan Renewal", category: "Portal" },
  "iep-comparator": { id: "PG-023-IEP", name: "IEP Comparator", category: "Portal" },
  "meeting-prep": { id: "PG-023-PREP", name: "Meeting Prep Center", category: "Portal" },
  "plan-transition": { id: "PG-023-TRN", name: "Plan Transition", category: "Portal" },
  "transition": { id: "PG-023-TRN", name: "Plan Transition", category: "Portal" },

  // Onboarding Stage Modules
  "discovery-call": { id: "PG-027-S02", name: "Discovery Call Scheduled", category: "Portal Stage" },
  "your-journey": { id: "PG-027-S03", name: "Your Waypoint Journey", category: "Portal Stage", description: "The 5-step Waypoint representation roadmap" },
  "journey": { id: "PG-027-S03", name: "Your Waypoint Journey", category: "Portal Stage" },
  "choose-support": { id: "PG-027-S04", name: "Support Tier Selection", category: "Portal Stage" },
  "agreements": { id: "PG-023-AGR", name: "Advocacy Agreements", category: "Portal" },
  "student-setup": { id: "PG-027-S08", name: "Student Setup Profile", category: "Portal Stage" },
  "upload-records": { id: "PG-027-S09", name: "Document Upload", category: "Portal Stage" },
  "advocacy-intake": { id: "PG-027-S10", name: "Advocacy Detailed Intake", category: "Portal Stage" },
  "explore-portal": { id: "PG-027-S12", name: "Explore Portal Tour", category: "Portal Stage" },
  "guidance": { id: "PG-030-GCL", name: "Guide Client Live", category: "Advocacy" },
  "vault": { id: "PG-023-VAULT", name: "Document Vault", category: "Portal" },
  "students": { id: "PG-023-STU", name: "My Students", category: "Portal" },
  "messages": { id: "PG-023-COM", name: "Portal Communication", category: "Portal" },
  "action-center": { id: "PG-023-ACT", name: "Action Center", category: "Portal" },
};

// ─── Crew Quarters Sub-ID Mappings ───────────────────────────────────────────
export const CREW_QUARTERS_TAB_IDS: Record<string, PageIdInfo> = {
  "overview": { id: "PG-038-OVR", name: "Crew Quarters Overview", category: "Core", description: "Personal employee home base and operational station overview" },
  "messages": { id: "PG-038-MSG", name: "Crew Messages Workspace", category: "Communications", description: "Internal team communication, direct messaging, and case collaboration" },
  "tasks": { id: "PG-038-TSK", name: "Crew Task Queue", category: "Productivity", description: "Personal advocate action items, IEP reviews, and milestones" },
  "schedule": { id: "PG-038-SCH", name: "Team Schedule & Time Off", category: "Schedule", description: "Staff calendar, leave requests, and coverage scheduling" },
  "resources": { id: "PG-038-RES", name: "Employee Resources", category: "Content", description: "Staff directory, handbook, policy templates, and guidance" },
  "availability": { id: "PG-038-AVL", name: "My Availability", category: "Employee", description: "Personal working hours, capacity targets, and schedule availability" },
  "time-off": { id: "PG-038-PTO", name: "Time Off & PTO", category: "Employee", description: "Paid leave tracking, time off requests, and holiday schedule" },
  "timesheet": { id: "PG-038-TIM", name: "My Timesheet & Hours", category: "Employee", description: "Weekly hours tracking, billable case hours, and activity logs" },
  "profile": { id: "PG-038-CRD", name: "Employee Profile & Credentials", category: "Employee", description: "Advocate credentials, certifications, licenses, and bio" },
  "payroll": { id: "PG-038-PAY", name: "Payroll & Compensation", category: "Employee", description: "Pay schedule, direct deposit status, and compensation overview" },
  "equipment": { id: "PG-038-EQP", name: "Equipment & Tech Assets", category: "Employee", description: "Company hardware, assigned devices, software logins, and IT assets" },
  "notes": { id: "PG-038-NOT", name: "My Notes", category: "Employee", description: "Individual employee business thinking space, sticky notes, and idea capture" },
};

// ─── Automations Tab & Sub-ID Mappings ───────────────────────────────────────
export const AUTOMATIONS_TAB_IDS: Record<string, PageIdInfo> = {
  "workflows": { id: "PG-013", name: "Automations Engine", category: "Automation", description: "Trigger-based action sequences, smart file routing, and workflows" },
  "workshop": { id: "PG-013-WS", name: "Assembly Workshop", category: "Automation", description: "Dedicated Waypoint Realism automation builder with Mini Map, Full Map, and Crofty Explain" },
  "full-map": { id: "PG-013-MAP", name: "Assembly Workshop → Grid View", category: "Automation", description: "Interactive engineering blueprint editor of the complete automation workflow" },
  "test-mode": { id: "PG-013-TST", name: "Assembly Workshop → Interactive Test Mode", category: "Automation", description: "Isolated Traveling Test Package & Grid Execution Pathway simulator with Virtual Clock, Time Dial, and Mechanical Receipt Printer" },
  "activity": { id: "PG-013-ACT", name: "Automation Factory → Activity & Diagnostics", category: "Automation", description: "Operational control room for live runs, isolated simulations, automatic problem location, safe step recovery, historical replay, and connection health" },
  "templates": { id: "PG-013-TPL", name: "Automation Factory → Automation Templates", category: "Automation", description: "Blueprint Archive cabinet, live mechanical drafting table, dynamic requirements sheet, safe Preview Test, and company blueprint versioning" },
  "ai-vault": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
  "ai-vault-locked": { id: "PG-013-AI-LCK", name: "AI Prompt Vault — Lock Screen", category: "Automation", description: "Executive PIN lock screen guarding confidential AI prompt library" },
  "ai": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
  "prompts": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
  "vault": { id: "PG-013-AI", name: "Locked AI Prompt Vault", category: "Automation", description: "Secure executive library prompts and AI model configuration" },
};

/**
 * Resolves an Automations tab identifier (e.g. 'workflows', 'ai-vault', 'prompts') to its specific Sub-Page ID.
 */
export function resolveAutomationsTabId(tabId: string): PageIdInfo | null {
  return AUTOMATIONS_TAB_IDS[tabId] || null;
}

// ─── Student Workspace Sub-ID Mappings ────────────────────────────────────────
export const STUDENT_WORKSPACE_TAB_IDS: Record<string, PageIdInfo> = {
  "overview": { id: "PG-030", name: "Student Workspace", category: "CRM", description: "Student case files and IEP advocacy roster" },
  "more": { id: "PG-030-MORE", name: "Student Workspace → More Hub", category: "Advocacy", description: "Extended advocacy tools, review management, and case extensions" },
  "reviews": { id: "PG-030-REV", name: "Student Dossier → Reviews", category: "Advocacy", description: "Review request tracking, verification, and thank-you workflow" },
  "communication": { id: "PG-030-COM", name: "Student Workspace → Communication", category: "Communications", description: "Quo telephony, client message threads, and email exchange" },
  "tasks": { id: "PG-030-TSK", name: "Student Workspace → Tasks", category: "Productivity", description: "Case action items, IEP review milestones, and to-dos" },
  "notes": { id: "PG-030-NTE", name: "Student Workspace → Notes", category: "Productivity", description: "Tactile sticky notes, clinical observations, and case notes" },
  "documents": { id: "PG-030-DOC", name: "Student Workspace → Documents", category: "Vault", description: "Case document vault and student files mirror" },
};

// ─── Lead Center (PG-003) Stage & Subpage ID Mappings ────────────────────────
export const LEAD_CENTER_STAGE_IDS: Record<string, PageIdInfo> = {
  "overview": { id: "PG-003", name: "Lead Center Overview", category: "CRM", description: "Family inquiry queue, stage filters, and follow-up radar" },
  "inquiry": { id: "PG-003-INQ", name: "Lead Center → New Leads", category: "CRM", description: "Prepare family inquiry, students, concerns, and desired outcome for discovery" },
  "discovery": { id: "PG-003-DSC", name: "Lead Center → Discovery", category: "CRM", description: "Discovery scheduling, appointment status, and call outcomes" },
  "discovery-session": { id: "PG-003-SES", name: "Lead Center → Discovery Session", category: "CRM", description: "Live discovery workspace with prompts, notes, and outcome completion" },
  "session": { id: "PG-003-SES", name: "Lead Center → Discovery Session", category: "CRM", description: "Live discovery workspace with prompts, notes, and outcome completion" },
  "dc": { id: "PG-003-DC", name: "Lead Center → Discovery Call Process", category: "CRM", description: "Discovery call workspace" },
  "follow-up": { id: "PG-003-FUP", name: "Lead Center → Follow-Up Desk", category: "CRM", description: "On-hold follow-up automation progress and next scheduled automation action" },
  "decision": { id: "PG-003-DEC", name: "Lead Center → Decision", category: "CRM", description: "Manage family decision: Considering, Needs time, Ready to proceed, Declined" },
  "onboarding": { id: "PG-003-ONB", name: "Lead Center → Onboarding", category: "CRM", description: "Connected agreement, payment, intake, and portal activation tracker" },
  "active": { id: "PG-003-ONB", name: "Lead Center → Active Client Transition", category: "CRM", description: "Activated family client transition view" },
};

export function resolveLeadCenterStageId(stageKey: string, isSessionView = false): PageIdInfo {
  if (isSessionView || stageKey === "session" || stageKey === "discovery-session") {
    return LEAD_CENTER_STAGE_IDS["discovery-session"];
  }
  const normalized = (stageKey || "overview").toLowerCase().trim();
  return LEAD_CENTER_STAGE_IDS[normalized] || LEAD_CENTER_STAGE_IDS["overview"];
}

/**
 * Returns the registered hierarchy / subpages for a given Page ID prefix (e.g. PG-003, PG-043, PG-038, PG-030)
 * so the bottom-right Page ID utility pill can display them compactly when opened.
 */
export function getRegisteredSubpagesForPageId(pageId: string): PageIdInfo[] {
  const upper = (pageId || "").toUpperCase();
  if (upper === "PG-003" || upper.startsWith("PG-003-")) {
    return [
      LEAD_CENTER_STAGE_IDS["inquiry"],
      LEAD_CENTER_STAGE_IDS["discovery"],
      LEAD_CENTER_STAGE_IDS["discovery-session"],
      LEAD_CENTER_STAGE_IDS["decision"],
      LEAD_CENTER_STAGE_IDS["onboarding"],
    ];
  }
  if (upper === "PG-043" || upper.startsWith("PG-043-")) {
    return [
      MEETING_WORKSPACE_TAB_IDS["assemble"],
      MEETING_WORKSPACE_TAB_IDS["blueprint"],
      MEETING_WORKSPACE_TAB_IDS["meeting-space"],
    ];
  }
  if (upper === "PG-038" || upper.startsWith("PG-038-")) {
    return Object.values(CREW_QUARTERS_TAB_IDS);
  }
  if (upper === "PG-030" || upper.startsWith("PG-030-")) {
    return Object.values(STUDENT_WORKSPACE_TAB_IDS);
  }
  if (upper === "PG-013" || upper.startsWith("PG-013-")) {
    return [
      AUTOMATIONS_TAB_IDS["workflows"],
      AUTOMATIONS_TAB_IDS["ai-vault-locked"],
      AUTOMATIONS_TAB_IDS["ai-vault"],
    ];
  }
  if (upper === "PG-023-VAULT" || upper.startsWith("PG-023-VAULT-")) {
    return [
      PORTAL_TAB_IDS["vault-locked"],
      PORTAL_TAB_IDS["smart-docs"],
    ];
  }
  if (upper === "PG-056" || upper.startsWith("PG-056-")) {
    return Object.values(RECORDS_REVIEW_STEP_IDS);
  }
  return [];
}

// ─── Records Review Engine (PG-056) Sub-ID Mappings (Screens 1 to 10) ────────
export const RECORDS_REVIEW_STEP_IDS: Record<number, PageIdInfo> = {
  1: { id: "PG-056-S01", name: "Records Review Engine → 01 Records Intake", category: "Advocacy", description: "Step 1: Intake verification, pneumatic bucket telemetry, and records readiness" },
  2: { id: "PG-056-S02", name: "Records Review Engine → 02 Student Profile", category: "Advocacy", description: "Step 2: Student demographics, family photo, and educational snapshot" },
  3: { id: "PG-056-S03", name: "Records Review Engine → 03 Parent Concerns", category: "Advocacy", description: "Step 3: Parent priorities, concern statements, and home observations" },
  4: { id: "PG-056-S04", name: "Records Review Engine → 04 Evaluations", category: "Advocacy", description: "Step 4: School and outside evaluations analysis" },
  5: { id: "PG-056-S05", name: "Records Review Engine → 05 IEP Analysis", category: "Advocacy", description: "Step 5: Current IEP baseline, goals, accommodations, and services audit" },
  6: { id: "PG-056-S06", name: "Records Review Engine → 06 Alignment", category: "Advocacy", description: "Step 6: Evaluation-to-IEP alignment and gap detection" },
  7: { id: "PG-056-S07", name: "Records Review Engine → 07 Findings", category: "Advocacy", description: "Step 7: Documented findings and cited page evidence" },
  8: { id: "PG-056-S08", name: "Records Review Engine → 08 Advocate Verify", category: "Advocacy", description: "Step 8: Advocate review sign-off and strategy verification" },
  9: { id: "PG-056-S09", name: "Records Review Engine → 09 Finalize", category: "Advocacy", description: "Step 9: Final review summary and handoff completion" },
  10: { id: "PG-056-S10", name: "Records Review Engine → 10 Archive & Handoff", category: "Advocacy", description: "Step 10: Historical archive and team handoff log" },
};

/**
 * Resolves a Records Review Engine sub-page number (1..10) to its Sub-Page ID (PG-056-S01..PG-056-S10).
 */
export function resolveRecordsReviewStepId(step: number | string | null | undefined): PageIdInfo {
  const n = Number(step);
  const clamped = Number.isFinite(n) ? Math.max(1, Math.min(10, Math.trunc(n))) : 1;
  return RECORDS_REVIEW_STEP_IDS[clamped] || RECORDS_REVIEW_STEP_IDS[1];
}

// ─── Meeting Workspace (PG-043) Sub-ID Mappings ──────────────────────────────
export const MEETING_WORKSPACE_TAB_IDS: Record<string, PageIdInfo> = {
  "assemble": { id: "PG-043-ASM", name: "Meeting Workspace → 1. Assemble", category: "Advocacy", description: "Option 1: Assemble — Build the case (IEP Intel, Parent Intel, and Parent Concern Statement)" },
  "assembly": { id: "PG-043-ASM", name: "Meeting Workspace → 1. Assemble", category: "Advocacy", description: "Option 1: Assemble — Build the case (IEP Intel, Parent Intel, and Parent Concern Statement)" },
  "prep": { id: "PG-043-ASM", name: "Meeting Workspace → 1. Assemble", category: "Advocacy", description: "Option 1: Assemble — Build the case (IEP Intel, Parent Intel, and Parent Concern Statement)" },
  "1": { id: "PG-043-ASM", name: "Meeting Workspace → 1. Assemble", category: "Advocacy", description: "Option 1: Assemble — Build the case (IEP Intel, Parent Intel, and Parent Concern Statement)" },
  "blueprint": { id: "PG-043-BLP", name: "Meeting Workspace → 2. Blueprint", category: "Advocacy", description: "Option 2: Blueprint — Discuss with parents & edit meeting targets and strategy" },
  "parent_ready": { id: "PG-043-BLP", name: "Meeting Workspace → 2. Blueprint", category: "Advocacy", description: "Option 2: Blueprint — Discuss with parents & edit meeting targets and strategy" },
  "2": { id: "PG-043-BLP", name: "Meeting Workspace → 2. Blueprint", category: "Advocacy", description: "Option 2: Blueprint — Discuss with parents & edit meeting targets and strategy" },
  "meeting-space": { id: "PG-043-MTG", name: "Meeting Workspace → 3. Meeting Space", category: "Advocacy", description: "Option 3: Meeting Space — Run the live IEP meeting, track targets, parking lot, and closeout" },
  "meeting_mode": { id: "PG-043-MTG", name: "Meeting Workspace → 3. Meeting Space", category: "Advocacy", description: "Option 3: Meeting Space — Run the live IEP meeting, track targets, parking lot, and closeout" },
  "meeting-mode": { id: "PG-043-MTG", name: "Meeting Workspace → 3. Meeting Space", category: "Advocacy", description: "Option 3: Meeting Space — Run the live IEP meeting, track targets, parking lot, and closeout" },
  "advocate_ready": { id: "PG-043-MTG", name: "Meeting Workspace → 3. Meeting Space", category: "Advocacy", description: "Option 3: Meeting Space — Run the live IEP meeting, track targets, parking lot, and closeout" },
  "live": { id: "PG-043-MTG", name: "Meeting Workspace → 3. Meeting Space", category: "Advocacy", description: "Option 3: Meeting Space — Run the live IEP meeting, track targets, parking lot, and closeout" },
  "3": { id: "PG-043-MTG", name: "Meeting Workspace → 3. Meeting Space", category: "Advocacy", description: "Option 3: Meeting Space — Run the live IEP meeting, track targets, parking lot, and closeout" },
};

/**
 * Resolves a Meeting Workspace tab identifier ('assemble', 'blueprint', 'meeting-space', or WorkspaceTab enum) to its Sub-Page ID.
 */
export function resolveMeetingWorkspaceTabId(tabId: string): PageIdInfo {
  const key = (tabId || "assemble").toLowerCase().trim();
  return MEETING_WORKSPACE_TAB_IDS[key] || MEETING_WORKSPACE_TAB_IDS["assemble"];
}

/**
 * Resolves a Student Workspace tab identifier (e.g. 'more', 'reviews', 'communication') to its specific Sub-Page ID.
 */
export function resolveStudentWorkspaceTabId(tabId: string): PageIdInfo | null {
  return STUDENT_WORKSPACE_TAB_IDS[tabId] || null;
}

/**
 * Resolves a Crew Quarters tab identifier (e.g. 'messages', 'tasks', 'schedule', 'resources') to its specific Sub-Page ID.
 */
export function resolveCrewQuartersTabId(tabId: string): PageIdInfo | null {
  return CREW_QUARTERS_TAB_IDS[tabId] || null;
}

/**
 * Resolves a portal tab identifier (e.g. 'files', 'smart-docs', 'compass') to its specific Sub-Page ID.
 */
export function resolvePortalTabId(tabId: string): PageIdInfo | null {
  return PORTAL_TAB_IDS[tabId] || null;
}

/**
 * Broadcasts a custom page ID update so that the global corner PageIdBadge reflects sub-views immediately.
 */
export function broadcastPageId(idInfo: PageIdInfo | string) {
  if (typeof window !== "undefined") {
    const resolved: PageIdInfo =
      typeof idInfo === "string"
        ? Object.values(LEAD_CENTER_STAGE_IDS).find((p) => p.id === idInfo) ||
        Object.values(RECORDS_REVIEW_STEP_IDS).find((p) => p.id === idInfo) ||
        Object.values(PAGE_IDS).find((p) => p.id === idInfo) || {
          id: idInfo,
          name: "Lead Center",
          category: "CRM",
        }
        : idInfo;
    window.dispatchEvent(new CustomEvent("waypoint:page-id-change", { detail: resolved }));
  }
}

// ─── Settings Section Sub-ID Mappings ─────────────────────────────────────────
export const SETTINGS_SECTION_IDS: Record<string, PageIdInfo> = {
  "business": { id: "PG-024-BIZ", name: "Company Settings → Business Profile", category: "Settings", description: "Consolidated business address, email, phone, and practice identity" },
  "business-profile": { id: "PG-024-BIZ", name: "Company Settings → Business Profile", category: "Settings" },
  "business-settings": { id: "PG-024-BIZ", name: "Company Settings → Business Profile", category: "Settings" },
  "company": { id: "PG-024-BIZ", name: "Company Settings → Business Profile", category: "Settings" },
  "profile": { id: "PG-024-BIZ", name: "Company Settings → Business Profile", category: "Settings" },
  "receipts": { id: "PG-024-REC", name: "Company Settings → Receipts", category: "Settings", description: "Administrative control center for Waypoint payment receipt experience" },
  "receipt": { id: "PG-024-REC", name: "Company Settings → Receipts", category: "Settings" },
  "admin": { id: "PG-024", name: "Company Settings → Admin CRM", category: "Settings", description: "Administrative staff terminology, practice defaults, and CRM settings" },
  "crm": { id: "PG-024", name: "Company Settings → Admin CRM", category: "Settings" },
  "portal": { id: "PG-023", name: "Client Portal Experience Settings", category: "Portal Admin" },
  "client-portal": { id: "PG-023", name: "Client Portal Experience Settings", category: "Portal Admin" },
  "import": { id: "PG-024-IMP", name: "Settings → Client CRM Import", category: "Settings", description: "Import existing client rosters and case records from external CRMs or CSV spreadsheets" },
  "crm-import": { id: "PG-024-IMP", name: "Settings → Client CRM Import", category: "Settings" },
  "ai-privacy": { id: "PG-024-AIP", name: "Settings → AI & Data Privacy", category: "Settings", description: "Multi-tenant AI & Data Privacy Routing Room, local worker controls, and compliance diagnostics" },
  "ai-data-privacy": { id: "PG-024-AIP", name: "Settings → AI & Data Privacy", category: "Settings" },
  "operations": { id: "PG-015", name: "Workflow Pipelines & Operations", category: "Automation" },
  "workflows": { id: "PG-015", name: "Workflow Pipelines & Operations", category: "Automation" },
  "integrations": { id: "PG-014", name: "Integrations & API Settings", category: "Settings" },
  "quo": { id: "PG-014-QUO", name: "Quo Telephony Settings", category: "Integrations" },
  "ai": { id: "PG-032", name: "AI Connections & Directives", category: "AI" },
  "ai-connections": { id: "PG-032", name: "AI Connections & Directives", category: "AI" },
  "colors": { id: "PG-024-TOK", name: "Master Color Tokens & Palette", category: "Design Tokens" },
  "palette": { id: "PG-024-TOK", name: "Master Color Tokens & Palette", category: "Design Tokens" },
  "tokens": { id: "PG-024-TOK", name: "Master Color Tokens & Palette", category: "Design Tokens" },
  "archived": { id: "PG-030-ARC", name: "Archived Workspaces Reference", category: "Archived" },
  "legacy": { id: "PG-030-ARC", name: "Archived Workspaces Reference", category: "Archived" },
  "my-settings": { id: "PG-024-MY", name: "Company Headquarters → My Settings", category: "Settings", description: "Personal advocate profile, privacy lock, availability, Crofty, and notification preferences" },
  "platform-admin": { id: "PG-024-PLT", name: "Company Headquarters → Platform Admin", category: "Platform Admin", description: "Platform owner tenant directory, global AI safeguards, design tokens, and archived workspaces" },
  "branding": { id: "PG-024-BRD", name: "Company Headquarters → Branding", category: "Settings", description: "Client-facing portal, receipt, agreement, and email branding customizer" },
  "team": { id: "PG-024-TM", name: "Company Headquarters → Team & Access", category: "Settings", description: "Company staff seats, roles, and access governance" },
  "scheduling": { id: "PG-024-SCH", name: "Company Headquarters → Scheduling", category: "Settings", description: "Practice scheduling defaults, timezone, and session types" },
  "automations": { id: "PG-024-AUT", name: "Company Headquarters → Automations", category: "Settings", description: "Automation Factory safeguards, Locked AI Prompt Vault, and workflow orchestration" },
};

/**
 * Resolves a settings section identifier to its specific Sub-Page ID.
 */
export function resolveSettingsSectionId(section: string): PageIdInfo | null {
  return SETTINGS_SECTION_IDS[section] || null;
}

/**
 * Resolves any browser pathname to its corresponding Page ID and title.
 */
export function resolvePageId(pathname: string, search = ""): PageIdInfo {
  const cleanPath = pathname.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";

  // Check Settings sections (either via path /settings/section or via search param ?section=...)
  if (cleanPath.startsWith("/settings")) {
    const subPath = cleanPath.replace(/^\/settings\/?/, "");
    if (subPath && SETTINGS_SECTION_IDS[subPath]) {
      return SETTINGS_SECTION_IDS[subPath];
    }
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const sectionParam = urlParams.get("section") || urlParams.get("tab");
    if (sectionParam && SETTINGS_SECTION_IDS[sectionParam]) {
      return SETTINGS_SECTION_IDS[sectionParam];
    }
    // Default settings view is Business Profile (PG-024-BIZ)
    return SETTINGS_SECTION_IDS["business"];
  }

  // Check Crew Quarters sub-tabs (/crew-quarters?tab=messages, /?tab=messages, etc.)
  if (cleanPath === "/" || cleanPath === "/crew-quarters" || cleanPath === "/crew-messages" || cleanPath === "/crew-quarters/messages") {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const tabParam = urlParams.get("tab") || (cleanPath === "/crew-messages" || cleanPath === "/crew-quarters/messages" ? "messages" : null);
    if (tabParam && CREW_QUARTERS_TAB_IDS[tabParam]) {
      return CREW_QUARTERS_TAB_IDS[tabParam];
    }
    if (cleanPath === "/crew-messages" || cleanPath === "/crew-quarters/messages") {
      return CREW_QUARTERS_TAB_IDS["messages"];
    }
  }

  // Check URL query search for calendar sub-tabs (/calendar?tab=dispatch, coverage, session-types)
  if (cleanPath === "/calendar" || cleanPath === "/appointments") {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const tabParam = urlParams.get("tab");
    if (tabParam === "dispatch") {
      return PAGE_IDS["/calendar/dispatch"] || {
        id: "PG-007-DSP",
        name: "Schedule Dispatch Sub-Page",
        category: "Schedule",
        description: "Expansive purpose-driven calendar dispatch command desk",
      };
    }
    if (tabParam === "coverage") {
      return PAGE_IDS["/national-coverage"];
    }
    if (tabParam === "session-types" || tabParam === "scheduler") {
      return PAGE_IDS["/session-types"];
    }
  }

  // Check Client Portal sub-tabs (/portal?tab=..., /client-portal?tab=..., /project-workspace?tab=...)
  if (cleanPath === "/portal" || cleanPath === "/client-portal" || cleanPath.startsWith("/project-workspace")) {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const tabParam = urlParams.get("tab");
    if (tabParam && PORTAL_TAB_IDS[tabParam]) {
      return PORTAL_TAB_IDS[tabParam];
    }
    // Default to Compass tab if no sub-tab specified
    return PORTAL_TAB_IDS["compass"] || { id: "PG-023-CMP", name: "Portal Case Compass", category: "Portal" };
  }

  // Check Knowledge Base sub-tabs (/knowledge-base?tab=law-library, walkthroughs)
  if (cleanPath === "/knowledge-base") {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const tabParam = urlParams.get("tab");
    if (tabParam === "law-library" || tabParam === "laws" || tabParam === "legal") {
      return PAGE_IDS["/knowledge-base/state-law"];
    }
    if (tabParam === "walkthroughs" || tabParam === "sop") {
      return PAGE_IDS["/walkthroughs"];
    }
  }

  // Check Records Review Engine sub-pages (/students/:id/records-review[/step/:n], /tools/records-review-engine, /records-review)
  if (
    /^\/(?:students|contacts)\/[^/]+\/records-review(?:\/|$)/.test(cleanPath) ||
    cleanPath === "/tools/records-review-engine" ||
    cleanPath === "/records-review-engine" ||
    cleanPath === "/records-review" ||
    /^\/records-review\/[^/]+(?:\/|$)/.test(cleanPath)
  ) {
    const stepPathMatch = cleanPath.match(/\/step\/(\d+)(?:\/|$)/);
    if (stepPathMatch) {
      return resolveRecordsReviewStepId(stepPathMatch[1]);
    }
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const stepParam = urlParams.get("step");
    if (stepParam) {
      return resolveRecordsReviewStepId(stepParam);
    }
    if (
      cleanPath === "/tools/records-review-engine" ||
      cleanPath === "/records-review-engine" ||
      cleanPath === "/records-review"
    ) {
      return PAGE_IDS["/tools/records-review-engine"];
    }
    return RECORDS_REVIEW_STEP_IDS[1];
  }

  // Check Student Workspace sub-tabs (/students/:id?tab=..., /contacts/:id?tab=...)
  if (/^\/(?:students|contacts)\/[^/]+/.test(cleanPath)) {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const tabParam = urlParams.get("tab");
    const subParam = urlParams.get("sub");
    if (tabParam === "more" && (subParam === "reviews" || subParam === "review")) {
      return STUDENT_WORKSPACE_TAB_IDS["reviews"];
    }
    if (tabParam && STUDENT_WORKSPACE_TAB_IDS[tabParam]) {
      return STUDENT_WORKSPACE_TAB_IDS[tabParam];
    }
    return STUDENT_WORKSPACE_TAB_IDS["overview"];
  }

  // Check Lead Center stages (/leads, /leads/:leadId, /leads/:leadId/:stage, or ?stage=...)
  if (cleanPath === "/leads" || cleanPath.startsWith("/leads/")) {
    if (cleanPath === "/leads/forms") {
      return PAGE_IDS["/leads/forms"];
    }
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const stageParam = (urlParams.get("stage") || urlParams.get("tab") || "").toLowerCase();
    const viewParam = (urlParams.get("view") || "").toLowerCase();

    if (viewParam === "session" || cleanPath.endsWith("/discovery/session")) {
      return LEAD_CENTER_STAGE_IDS["discovery-session"];
    }
    if (stageParam && LEAD_CENTER_STAGE_IDS[stageParam]) {
      return LEAD_CENTER_STAGE_IDS[stageParam];
    }
    if (cleanPath.endsWith("/inquiry")) return LEAD_CENTER_STAGE_IDS["inquiry"];
    if (cleanPath.endsWith("/discovery")) return LEAD_CENTER_STAGE_IDS["discovery"];
    if (cleanPath.endsWith("/decision")) return LEAD_CENTER_STAGE_IDS["decision"];
    if (cleanPath.endsWith("/onboarding")) return LEAD_CENTER_STAGE_IDS["onboarding"];
    if (/^\/leads\/\d+$/.test(cleanPath)) return LEAD_CENTER_STAGE_IDS["inquiry"];
    if (cleanPath === "/leads") {
      const leadIdParam = urlParams.get("leadId");
      if (leadIdParam) {
        return LEAD_CENTER_STAGE_IDS[stageParam || "inquiry"] || LEAD_CENTER_STAGE_IDS["inquiry"];
      }
      return PAGE_IDS["/leads"];
    }
  }

  // Check Meeting Workspace sub-options (/meeting-workspace?tab=assemble|blueprint|meeting-space, /meeting-workspace/:studentId?tab=...)
  if (cleanPath === "/meeting-workspace" || /^\/meeting-workspace\/[^/]+/.test(cleanPath)) {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const tabParam = (urlParams.get("tab") || urlParams.get("option") || "").toLowerCase();
    if (tabParam && MEETING_WORKSPACE_TAB_IDS[tabParam]) {
      return MEETING_WORKSPACE_TAB_IDS[tabParam];
    }
    return MEETING_WORKSPACE_TAB_IDS["assemble"];
  }

  // Check Archive local views (/archive?view=do-not-serve)
  if (cleanPath === "/archive") {
    const urlParams = new URLSearchParams(search || (typeof window !== "undefined" ? window.location.search : ""));
    const viewParam = (urlParams.get("view") || urlParams.get("tab") || "").toLowerCase();
    if (viewParam === "do-not-serve" || viewParam === "do_not_serve") {
      return PAGE_IDS["/do-not-serve"];
    }
    return PAGE_IDS["/archive"];
  }

  // 1. Direct exact match
  if (PAGE_IDS[cleanPath]) {
    return PAGE_IDS[cleanPath];
  }

  // 2. Dynamic pattern match
  for (const route of DYNAMIC_ROUTES) {
    if (route.matcher(cleanPath)) {
      return {
        id: route.id,
        name: route.name,
        category: route.category,
      };
    }
  }

  // 3. Fallback for unmapped route
  return {
    id: "PG-GEN",
    name: cleanPath === "/" ? "Dashboard" : "Waypoint Page",
    category: "General",
  };
}
