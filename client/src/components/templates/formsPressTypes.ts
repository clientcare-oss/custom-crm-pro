/**
 * Shared types, local worksheet loader, multi-page splitter, and text helpers
 * for the Waypoint Document & Email Templates Forms Press (PG-011).
 */

export type PressTabId =
  | "email-templates"
  | "saved-worksheets"
  | "purchasables"
  | "agreement-templates";

export interface WorksheetMetaField {
  label: string;
  valueKey: string;
}

export interface WorksheetCheckboxCategory {
  id: string;
  title: string;
  icon?: string;
  items: string[];
}

export interface WorksheetSection {
  id: string;
  type: string;
  title?: string;
  subtitle?: string;
  prompts?: string[];
  categories?: WorksheetCheckboxCategory[];
  headers?: string[];
  rows?: string[][];
  items?: string[];
  bubbleText?: string;
  content?: string;
}

export interface WorksheetDocumentData {
  docMainTitle: string;
  docTagline?: string;
  quote?: string;
  metaFields?: WorksheetMetaField[];
  dontNeedTo?: {
    title: string;
    items: string[];
    script?: string;
  } | null;
  introText?: string;
  sections?: WorksheetSection[];
  pages?: WorksheetSection[][];
}

export interface SavedWorksheet {
  id: string;
  name: string;
  templateName: string;
  theme?: string;
  updatedAt: string;
  brand?: Record<string, any>;
  worksheet: WorksheetDocumentData;
  fill?: Record<string, any>;
}

export interface PurchasableItem {
  id: number;
  name: string;
  price: string;
  description: string;
  badge?: string;
  includedItems: string[];
}

export const WORKSHEET_STORAGE_KEY = "waypoint_saved_worksheets";

export const DEFAULT_PURCHASABLES: PurchasableItem[] = [
  {
    id: 1,
    name: "IEP Starter Pack",
    price: "$49",
    badge: "Popular",
    description:
      "Complete set of IEP forms, templates, and guides for families preparing for their first annual or initial IEP team meeting.",
    includedItems: [
      "Parent Concerns Statement worksheet",
      "IEP Meeting Preparation Checklist",
      "Post-Meeting Prior Written Notice Follow-Up templates",
      "Baseline & Goal Tracking quick guide",
    ],
  },
  {
    id: 2,
    name: "Evaluation Bundle",
    price: "$79",
    badge: "New",
    description:
      "Comprehensive evaluation request templates, checklists, and structured review formats for initial evaluations and IEEs.",
    includedItems: [
      "Written Comprehensive Evaluation Request letter",
      "Independent Educational Evaluation (IEE) request pack",
      "Psychoeducational Score Summary table",
      "Timeline & Consent Compliance tracker",
    ],
  },
  {
    id: 3,
    name: "Parent Communication Kit",
    price: "$29",
    description:
      "Polished email templates, formal letter formats, and parent-school communication logs to keep every agreement in writing.",
    includedItems: [
      "12 school-team communication email starters",
      "Meeting recap & confirmation letter templates",
      "Daily home-to-school communication log",
    ],
  },
];

export function loadSavedWorksheets(): SavedWorksheet[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WORKSHEET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((w) => w && typeof w === "object" && w.id && w.worksheet);
  } catch {
    return [];
  }
}

/**
 * Splits a worksheet into discrete printable pages using explicit `pages` arrays
 * or `type === "page_break"` section markers (matching DiscoveryWorksheetBuilder).
 */
export function splitWorksheetIntoPages(
  worksheet?: WorksheetDocumentData | null
): WorksheetSection[][] {
  if (!worksheet) return [[]];
  if (Array.isArray(worksheet.pages) && worksheet.pages.length > 0) {
    return worksheet.pages.map((p) => (Array.isArray(p) ? p : []));
  }
  const sections = Array.isArray(worksheet.sections) ? worksheet.sections : [];
  if (sections.length === 0) return [[]];

  const pages: WorksheetSection[][] = [];
  let current: WorksheetSection[] = [];
  for (const sec of sections) {
    if (sec?.type === "page_break") {
      pages.push(current);
      current = [];
    } else if (sec) {
      current.push(sec);
    }
  }
  if (current.length > 0 || pages.length === 0) {
    pages.push(current);
  }
  return pages;
}

/**
 * Converts rich HTML email template body into clean, editable plain text while
 * preserving paragraphs and bullet structure for the email draft composer.
 */
export function htmlToEditablePlainText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
