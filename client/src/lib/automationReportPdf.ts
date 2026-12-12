/**
 * client/src/lib/automationReportPdf.ts
 *
 * Phase 4 — Section 23: Downloadable PDF Execution Report Generator.
 * Reuses the repository's installed `pdf-lib` library (`PDFDocument`, `StandardFonts`)
 * to generate a clean, multi-page, watermarked Waypoint execution report PDF
 * directly from authorized execution history without deleting or modifying any record.
 */

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { DiagnosticsExecutionRecord } from "@shared/automationDiagnosticsTypes";

function sanitizePdfText(input: string): string {
  // pdf-lib StandardFonts use WinAnsi encoding — replace non-WinAnsi glyphs cleanly
  return String(input || "")
    .replace(/→/g, "->")
    .replace(/—/g, "--")
    .replace(/–/g, "-")
    .replace(/•/g, "*")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateExecutionReportPdfBytes(options: {
  companyName: string;
  execution: DiagnosticsExecutionRecord;
}): Promise<Uint8Array> {
  const { companyName, execution } = options;
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

  const navy = rgb(0.05, 0.13, 0.26);
  const brass = rgb(0.72, 0.56, 0.25);
  const ivory = rgb(0.97, 0.95, 0.9);
  const ink = rgb(0.09, 0.12, 0.2);
  const muted = rgb(0.36, 0.42, 0.52);
  const danger = rgb(0.72, 0.14, 0.14);
  const emerald = rgb(0.09, 0.46, 0.24);

  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN = 44;

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - 44;

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - 48;
    }
  };

  // Top Navy Header Band
  page.drawRectangle({
    x: 0,
    y: PAGE_H - 96,
    width: PAGE_W,
    height: 96,
    color: navy,
  });
  page.drawRectangle({
    x: 0,
    y: PAGE_H - 99,
    width: PAGE_W,
    height: 3,
    color: brass,
  });

  page.drawText(sanitizePdfText(companyName.toUpperCase()), {
    x: MARGIN,
    y: PAGE_H - 34,
    size: 9,
    font: fontBold,
    color: brass,
  });

  page.drawText(sanitizePdfText(execution.automationName), {
    x: MARGIN,
    y: PAGE_H - 58,
    size: 20,
    font: fontSerifBold,
    color: ivory,
  });

  page.drawText(
    sanitizePdfText(
      `Execution Report  |  Run ${execution.displayNumber}  |  ${execution.startedReadableLabel}`
    ),
    {
      x: MARGIN,
      y: PAGE_H - 78,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.82, 0.87, 0.94),
    }
  );

  // LIVE RUN / SIMULATION Stamp Box on top-right
  const stampText = execution.stampLabel;
  page.drawRectangle({
    x: PAGE_W - MARGIN - 112,
    y: PAGE_H - 64,
    width: 112,
    height: 26,
    borderColor: brass,
    borderWidth: 1.5,
    color: rgb(0.08, 0.19, 0.35),
  });
  page.drawText(sanitizePdfText(stampText), {
    x: PAGE_W - MARGIN - 100,
    y: PAGE_H - 55,
    size: 10.5,
    font: fontBold,
    color: rgb(0.96, 0.88, 0.65),
  });

  y = PAGE_H - 122;

  // Metadata Summary Grid
  const metaRows: Array<[string, string, string, string]> = [
    ["Execution ID", execution.displayNumber, "Record Type", execution.stampLabel],
    ["Workflow Version", execution.workflowVersionLabel, "Status", execution.statusLabel],
    ["Started", execution.startedReadableLabel, "Duration", execution.durationLabel],
    ["Trigger", execution.triggerLabel, "Affected Record", execution.contactName],
    ["Assigned Staff", execution.assignedEmployee, "Report Generated", new Date().toLocaleString()],
  ];

  page.drawRectangle({
    x: MARGIN,
    y: y - metaRows.length * 20 - 10,
    width: PAGE_W - MARGIN * 2,
    height: metaRows.length * 20 + 14,
    color: ivory,
    borderColor: brass,
    borderWidth: 0.9,
  });

  y -= 14;
  for (const [k1, v1, k2, v2] of metaRows) {
    page.drawText(sanitizePdfText(`${k1}:`), {
      x: MARGIN + 10,
      y,
      size: 8.5,
      font: fontBold,
      color: muted,
    });
    page.drawText(sanitizePdfText(v1).slice(0, 32), {
      x: MARGIN + 92,
      y,
      size: 9,
      font: fontRegular,
      color: ink,
    });
    page.drawText(sanitizePdfText(`${k2}:`), {
      x: PAGE_W / 2 + 6,
      y,
      size: 8.5,
      font: fontBold,
      color: muted,
    });
    page.drawText(sanitizePdfText(v2).slice(0, 32), {
      x: PAGE_W / 2 + 94,
      y,
      size: 9,
      font: fontRegular,
      color: ink,
    });
    y -= 20;
  }

  y -= 18;

  // Primary Diagnosis Banner if present
  if (execution.primaryDiagnosis) {
    const diagLines = wrapText(execution.primaryDiagnosis.explanation, 82);
    const boxH = 38 + diagLines.length * 13;
    ensureSpace(boxH + 16);
    page.drawRectangle({
      x: MARGIN,
      y: y - boxH,
      width: PAGE_W - MARGIN * 2,
      height: boxH,
      color: rgb(0.99, 0.94, 0.94),
      borderColor: danger,
      borderWidth: 1,
    });
    page.drawText(sanitizePdfText(`DIAGNOSED ISSUE: ${execution.primaryDiagnosis.title}`), {
      x: MARGIN + 12,
      y: y - 18,
      size: 10,
      font: fontBold,
      color: danger,
    });
    let dy = y - 34;
    for (const line of diagLines) {
      page.drawText(line, { x: MARGIN + 12, y: dy, size: 9, font: fontRegular, color: ink });
      dy -= 13;
    }
    y -= boxH + 18;
  }

  // Chronological Operation Log
  ensureSpace(40);
  page.drawText("CHRONOLOGICAL OPERATION HISTORY", {
    x: MARGIN,
    y,
    size: 11,
    font: fontBold,
    color: navy,
  });
  y -= 8;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_W - MARGIN, y },
    thickness: 1.2,
    color: brass,
  });
  y -= 18;

  for (const op of execution.operations) {
    const detailText =
      op.issueExplanation ||
      op.evidence.plainExplanation ||
      op.evidence.unavailableNote ||
      "";
    const wrapped = detailText ? wrapText(detailText, 78) : [];
    const blockH = 22 + wrapped.length * 12;
    ensureSpace(blockH + 8);

    const statusColor =
      op.status === "failed" || op.status === "blocked"
        ? danger
        : op.status === "completed"
          ? emerald
          : muted;

    page.drawText(sanitizePdfText(op.timeLabel), {
      x: MARGIN,
      y,
      size: 9,
      font: fontBold,
      color: muted,
    });
    page.drawText(sanitizePdfText(op.operationName), {
      x: MARGIN + 58,
      y,
      size: 9.5,
      font: fontBold,
      color: ink,
    });
    page.drawText(sanitizePdfText(op.outcomeLabel), {
      x: PAGE_W - MARGIN - 115,
      y,
      size: 9,
      font: fontBold,
      color: statusColor,
    });
    y -= 13;

    for (const line of wrapped) {
      page.drawText(line, {
        x: MARGIN + 58,
        y,
        size: 8.5,
        font: fontRegular,
        color: muted,
      });
      y -= 12;
    }

    y -= 6;
  }

  // Authorized Correction & Recovery Audit History
  if (execution.recoveryAuditLog.length > 0) {
    y -= 8;
    ensureSpace(46);
    page.drawText("AUTHORIZED RECOVERY & RETRY AUDIT LOG", {
      x: MARGIN,
      y,
      size: 11,
      font: fontBold,
      color: navy,
    });
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 1.2,
      color: brass,
    });
    y -= 16;

    for (const entry of execution.recoveryAuditLog) {
      const lines = wrapText(
        `${new Date(entry.timestampIso).toLocaleString()} | ${entry.actorName} | Step: ${entry.stepTitle} | Reason: ${entry.reason} | Outcome: ${entry.outcome}`,
        84
      );
      ensureSpace(lines.length * 13 + 8);
      for (const l of lines) {
        page.drawText(l, { x: MARGIN, y, size: 8.5, font: fontRegular, color: ink });
        y -= 13;
      }
      y -= 4;
    }
  }

  // Footer Confidentiality & Notice on last page
  page.drawLine({
    start: { x: MARGIN, y: 38 },
    end: { x: PAGE_W - MARGIN, y: 38 },
    thickness: 0.7,
    color: brass,
  });
  page.drawText(
    sanitizePdfText(
      execution.recordKind === "simulation"
        ? "SIMULATION REPORT (TEST MODE ONLY) -- No live messages or production changes were performed."
        : `${companyName} -- Authorized Execution Audit Report -- Protected CRM Operational Record.`
    ),
    {
      x: MARGIN,
      y: 24,
      size: 8,
      font: fontRegular,
      color: muted,
    }
  );

  return await pdfDoc.save();
}

export async function downloadExecutionReportPdf(options: {
  companyName: string;
  execution: DiagnosticsExecutionRecord;
}): Promise<string> {
  const bytes = await generateExecutionReportPdfBytes(options);
  const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const safeSlug = options.execution.automationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const kindPrefix = options.execution.recordKind === "simulation" ? "simulation" : "live-run";
  const filename = `waypoint-${kindPrefix}-${options.execution.displayNumber.replace("#", "")}-${safeSlug || "report"}.pdf`;

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
