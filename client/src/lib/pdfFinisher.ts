/**
 * Waypoint Scan PDF Finisher & Searchable PDF Builder
 * Uses `pdf-lib` to compile single high-resolution PDFs incrementally from streamed page sources:
 *  - `compileSearchableScanPdf`: Streams pages one-by-one (zero 80-page RAM bloat), keeps corrected
 *    page images as the visible document, flattens optional Fill & Sign annotations, and optionally
 *    embeds an ISO 32000 invisible aligned OCR text layer (`TextRenderingMode.Invisible`, PDF `3 Tr`)
 *    so advocates and parents can search, select, and copy printed text cleanly!
 *  - Preserves backward-compatible `compileWaypointPdfs` for existing unit tests & callers.
 */

import {
  PDFDocument,
  PDFFont,
  PDFPage,
  rgb,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  setTextRenderingMode,
  TextRenderingMode,
} from "pdf-lib";
import { DocumentAnnotation, WaypointScanPageDraft } from "./waypointScanStorage";

export interface OcrTextLineBox {
  text: string;
  /** Left offset as percentage of page width (0..100) */
  xPct: number;
  /** Top offset as percentage of page height (0..100) */
  yPct: number;
  /** Width as percentage of page width (0..100) */
  wPct: number;
  /** Height as percentage of page height (0..100) */
  hPct: number;
}

export interface StreamableScanPageSource {
  id: string;
  imageBytes: Uint8Array;
  mimeType: "image/jpeg" | "image/png";
  annotations?: DocumentAnnotation[];
  ocrLines?: OcrTextLineBox[];
}

export interface CompileSearchablePdfOptions {
  pageCount: number;
  baseTitle: string;
  getPageSource: (index: number) => Promise<StreamableScanPageSource>;
  onPageCompiled?: (pageNumber: number, totalPages: number) => void;
}

export interface CompileSearchablePdfResult {
  pdfBytes: Uint8Array;
  fileName: string;
  pageCount: number;
  hasEmbeddedOcrText: boolean;
}

export interface GeneratePdfResult {
  originalBytes: Uint8Array;
  completedBytes: Uint8Array;
  originalFileName: string;
  completedFileName: string;
}

export function cleanWinAnsiText(str: string): string {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2026]/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Draws an ISO 32000 invisible aligned OCR text layer (`3 Tr` / TextRenderingMode.Invisible)
 * over an existing PDF page so the visible corrected scan image is 100% untouched while
 * Ctrl+F search, text selection, copy/paste, and `pdfjs-dist` extraction match exact coordinates.
 */
export function drawAlignedInvisibleOcrLayer(
  pdfPage: PDFPage,
  font: PDFFont,
  ocrLines: OcrTextLineBox[],
  bounds: { offsetX: number; offsetY: number; renderW: number; renderH: number }
): number {
  if (!ocrLines || ocrLines.length === 0) return 0;

  let linesDrawn = 0;
  pdfPage.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));

  for (const line of ocrLines) {
    const cleaned = cleanWinAnsiText(line.text || "");
    if (!cleaned) continue;

    const xPct = Math.max(0.5, Math.min(98, Number.isFinite(line.xPct) ? line.xPct : 4));
    const yPct = Math.max(0.5, Math.min(98, Number.isFinite(line.yPct) ? line.yPct : 4));
    const wPct = Math.max(2, Math.min(100 - xPct, Number.isFinite(line.wPct) ? line.wPct : 90));
    const hPct = Math.max(0.8, Math.min(25, Number.isFinite(line.hPct) ? line.hPct : 2.2));

    const boxX = bounds.offsetX + (xPct / 100) * bounds.renderW;
    const boxW = (wPct / 100) * bounds.renderW;
    const boxH = (hPct / 100) * bounds.renderH;
    // PDF origin is bottom-left; top-left yPct converts down from top edge of image
    const baselineY = Math.max(
      2,
      bounds.offsetY + bounds.renderH - ((yPct + hPct * 0.82) / 100) * bounds.renderH
    );

    // Choose font size scaled to fit both line height and horizontal width
    let fontSize = Math.max(5.5, Math.min(24, boxH * 0.82));
    try {
      const measuredW = font.widthOfTextAtSize(cleaned, fontSize);
      if (measuredW > boxW && measuredW > 0) {
        fontSize = Math.max(4.5, fontSize * (boxW / measuredW));
      }
      pdfPage.drawText(cleaned, {
        x: boxX,
        y: baselineY,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
      linesDrawn++;
    } catch {
      // Skip any unencodable line gracefully
    }
  }

  pdfPage.pushOperators(popGraphicsState());
  return linesDrawn;
}

/**
 * Incrementally compiles 1 to 80+ scanned pages into ONE clean, optionally OCR-searchable PDF.
 * Loads one page's image bytes at a time via `getPageSource` so mobile Safari/Chrome never holds
 * all 80 uncompressed page buffers simultaneously in memory.
 */
export async function compileSearchableScanPdf(
  options: CompileSearchablePdfOptions
): Promise<CompileSearchablePdfResult> {
  const safeTitle = options.baseTitle.trim().replace(/\.pdf$/i, "") || "Waypoint Scanned Document";
  const fileName = `${safeTitle}.pdf`;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(safeTitle);
  pdfDoc.setProducer("Waypoint Advocates Document Vault Scanner");
  pdfDoc.setCreator("Waypoint Scan");

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  let totalOcrLinesEmbedded = 0;

  for (let i = 0; i < options.pageCount; i++) {
    const src = await options.getPageSource(i);
    const embeddedImage =
      src.mimeType === "image/png"
        ? await pdfDoc.embedPng(src.imageBytes)
        : await pdfDoc.embedJpg(src.imageBytes);

    const imgWidth = embeddedImage.width;
    const imgHeight = embeddedImage.height;

    const letterPortrait = 612 / 792;
    const letterLandscape = 792 / 612;
    const imageAspect = imgWidth / Math.max(1, imgHeight);

    let pageWidth = 612;
    let pageHeight = Math.round(612 * (imgHeight / Math.max(1, imgWidth)));

    if (Math.abs(imageAspect - letterPortrait) < 0.04) {
      pageWidth = 612;
      pageHeight = 792;
    } else if (Math.abs(imageAspect - letterLandscape) < 0.04) {
      pageWidth = 792;
      pageHeight = 612;
    } else if (imageAspect > 1.05) {
      // Landscape evaluation table / wide sheet: base height 612pt so 7pt table rows stay crisp
      pageHeight = 612;
      pageWidth = Math.round(612 * imageAspect);
    }

    const scale = Math.min(pageWidth / Math.max(1, imgWidth), pageHeight / Math.max(1, imgHeight));
    const renderW = imgWidth * scale;
    const renderH = imgHeight * scale;
    const offsetX = (pageWidth - renderW) / 2;
    const offsetY = (pageHeight - renderH) / 2;

    const pdfPage = pdfDoc.addPage([pageWidth, pageHeight]);

    // 1. Draw the corrected scanned page image as the visible document
    pdfPage.drawImage(embeddedImage, {
      x: offsetX,
      y: offsetY,
      width: renderW,
      height: renderH,
    });

    // 2. Embed aligned invisible OCR text layer directly over printed lines (if available)
    if (src.ocrLines && src.ocrLines.length > 0) {
      totalOcrLinesEmbedded += drawAlignedInvisibleOcrLayer(pdfPage, font, src.ocrLines, {
        offsetX,
        offsetY,
        renderW,
        renderH,
      });
    }

    // 3. Flatten optional Fill & Sign annotations cleanly on top
    if (src.annotations && src.annotations.length > 0) {
      await renderAnnotationsOnPage(pdfDoc, pdfPage, src.annotations, font, fontBold, {
        offsetX,
        offsetY,
        renderW,
        renderH,
      });
    }

    options.onPageCompiled?.(i + 1, options.pageCount);
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  return {
    pdfBytes,
    fileName,
    pageCount: options.pageCount,
    hasEmbeddedOcrText: totalOcrLinesEmbedded > 0,
  };
}

/**
 * Backward-compatible compiler returning both original & annotated PDF bytes.
 */
export async function compileWaypointPdfs(
  pages: WaypointScanPageDraft[],
  annotations: Record<string, DocumentAnnotation[]>,
  baseTitle: string
): Promise<GeneratePdfResult> {
  const safeTitle = baseTitle.trim().replace(/\.pdf$/i, "") || "Waypoint Document";
  const originalFileName = `${safeTitle}.pdf`;
  const completedFileName = `${safeTitle} - Completed.pdf`;

  const hasAnyAnnotations = pages.some((p) => (annotations[p.id] || []).length > 0);

  const original = await compileSearchableScanPdf({
    pageCount: pages.length,
    baseTitle: safeTitle,
    getPageSource: async (idx) => {
      const page = pages[idx];
      return {
        id: page.id,
        imageBytes: dataUrlToUint8Array(page.dataUrl),
        mimeType: page.dataUrl.startsWith("data:image/png") ? "image/png" : "image/jpeg",
      };
    },
  });

  if (!hasAnyAnnotations) {
    return {
      originalBytes: original.pdfBytes,
      completedBytes: original.pdfBytes,
      originalFileName,
      completedFileName,
    };
  }

  const completed = await compileSearchableScanPdf({
    pageCount: pages.length,
    baseTitle: `${safeTitle} - Completed`,
    getPageSource: async (idx) => {
      const page = pages[idx];
      return {
        id: page.id,
        imageBytes: dataUrlToUint8Array(page.dataUrl),
        mimeType: page.dataUrl.startsWith("data:image/png") ? "image/png" : "image/jpeg",
        annotations: annotations[page.id] || [],
      };
    },
  });

  return {
    originalBytes: original.pdfBytes,
    completedBytes: completed.pdfBytes,
    originalFileName,
    completedFileName,
  };
}

async function renderAnnotationsOnPage(
  pdfDoc: PDFDocument,
  pdfPage: PDFPage,
  annotations: DocumentAnnotation[],
  font: PDFFont,
  fontBold: PDFFont,
  bounds: { offsetX: number; offsetY: number; renderW: number; renderH: number }
) {
  for (const annot of annotations) {
    const centerX = bounds.offsetX + (annot.x / 100) * bounds.renderW;
    const centerY = bounds.offsetY + bounds.renderH - (annot.y / 100) * bounds.renderH;

    switch (annot.type) {
      case "check": {
        const checkSize = Math.max(7, Math.min(40, annot.fontSize || 20));
        const w = checkSize * 0.85;
        const h = checkSize * 0.75;
        const leftX = centerX - w / 2;
        const leftY = centerY + h * 0.1;
        const midX = centerX - w * 0.12;
        const midY = centerY - h * 0.45;
        const rightX = centerX + w / 2;
        const rightY = centerY + h * 0.45;
        const strokeWidth = Math.max(1.3, checkSize * 0.14);
        const strokeColor = rgb(0.05, 0.15, 0.35);

        pdfPage.drawLine({
          start: { x: leftX, y: leftY },
          end: { x: midX, y: midY },
          thickness: strokeWidth,
          color: strokeColor,
          lineCap: 1 as any,
        });
        pdfPage.drawLine({
          start: { x: midX, y: midY },
          end: { x: rightX, y: rightY },
          thickness: strokeWidth,
          color: strokeColor,
          lineCap: 1 as any,
        });
        break;
      }

      case "text":
      case "date":
      case "initials": {
        const fontSize = Math.max(
          7,
          Math.min(32, annot.fontSize || (annot.type === "initials" ? 13 : 11))
        );
        const rawContent =
          annot.content || (annot.type === "date" ? new Date().toLocaleDateString("en-US") : "");
        const content = cleanWinAnsiText(rawContent);
        if (content) {
          try {
            const selectedFont = annot.type === "initials" ? fontBold : font;
            const textWidth = selectedFont.widthOfTextAtSize(content, fontSize);
            const textHeight = selectedFont.heightAtSize(fontSize);

            pdfPage.drawText(content, {
              x: centerX - textWidth / 2,
              y: centerY - textHeight * 0.32,
              size: fontSize,
              font: selectedFont,
              color: rgb(0.04, 0.12, 0.28),
            });
          } catch (textErr) {
            console.warn("[PdfFinisher] Text draw fallback:", textErr);
          }
        }
        break;
      }

      case "signature": {
        if (annot.content && annot.content.startsWith("data:image")) {
          try {
            const sigBytes = dataUrlToUint8Array(annot.content);
            const sigImg = await pdfDoc.embedPng(sigBytes);
            const clampedWidthPct = Math.max(7, Math.min(55, annot.width || 24));
            const sigW = (clampedWidthPct / 100) * bounds.renderW;
            const sigH = (sigW / Math.max(1, sigImg.width)) * sigImg.height;
            pdfPage.drawImage(sigImg, {
              x: centerX - sigW / 2,
              y: centerY - sigH / 2,
              width: sigW,
              height: sigH,
            });
          } catch (sigErr) {
            console.warn("[PdfFinisher] Failed to embed signature:", sigErr);
          }
        }
        break;
      }
    }
  }
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(",");
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function savePdfToDevice(pdfBytes: Uint8Array, fileName: string) {
  const blob = new Blob([pdfBytes as any], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

export async function sharePdfFile(
  pdfBytes: Uint8Array,
  fileName: string,
  title = "Waypoint Scanned Document"
): Promise<{ shared: boolean; fallbackNeeded: boolean; error?: string }> {
  if (typeof navigator === "undefined" || !navigator.share) {
    return { shared: false, fallbackNeeded: true };
  }

  try {
    const file = new File([pdfBytes as any], fileName, { type: "application/pdf" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title,
        text: `Here is your document: ${fileName}`,
        files: [file],
      });
      return { shared: true, fallbackNeeded: false };
    } else {
      return { shared: false, fallbackNeeded: true };
    }
  } catch (err: any) {
    if (err.name === "AbortError") {
      return { shared: false, fallbackNeeded: false };
    }
    console.warn("[PdfFinisher] Web Share failed:", err);
    return { shared: false, fallbackNeeded: true, error: err.message };
  }
}
