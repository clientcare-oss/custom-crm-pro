/**
 * Workers-resilient PDF Text & Scanned-PDF Vision OCR Fallback Helpers
 *
 * Tier 2: Cloudflare Workers AI `toMarkdown()` (recovers text if `pdfjs-dist` fails or struggles in Worker runtime).
 * Tier 3: Embedded JPEG XObject Vision OCR for scanned image-only PDFs (copier/phone scans with 0 native text).
 */

import { PDFDocument, PDFName, PDFDict, PDFRawStream, PDFRef } from "pdf-lib";
import { invokeLLM } from "../_core/llm";
import { assertCloudCallPermitted } from "./aiGateway/policyStore";
import { AiGatewayError } from "./aiGateway/types";

const MAX_OCR_PAGES = 12;
const MIN_IMAGE_BYTES = 80;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const VISION_OCR_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";

export type OcrImageExtractorFn = (
  imageBytes: Uint8Array,
  pageNum: number
) => Promise<string>;

export interface MarkdownConversionOptions {
  toMarkdownOverride?: (
    pdfBuffer: Buffer | Uint8Array,
    fileName: string
  ) => Promise<string | null>;
}

/** Returns true only if buffer starts with a valid PDF header within the first 1024 bytes. */
export function isValidPdfBuffer(pdfBuffer: Buffer | Uint8Array): boolean {
  if (!pdfBuffer || pdfBuffer.length < 8) return false;
  const headerSlice = Buffer.from(
    pdfBuffer.subarray(0, Math.min(1024, pdfBuffer.length))
  ).toString("latin1");
  return headerSlice.includes("%PDF-");
}

/** Parses `### Page N` sections returned by Workers AI `toMarkdown` into a page-number map. */
export function parseMarkdownByPage(markdownText: string): Map<number, string> {
  const result = new Map<number, string>();
  const trimmed = markdownText.trim();
  if (!trimmed) return result;

  // Strip leading Metadata block if present
  const contentsIdx = trimmed.indexOf("## Contents");
  const body = contentsIdx >= 0 ? trimmed.slice(contentsIdx + "## Contents".length).trim() : trimmed;

  const pageHeadingRegex = /^###\s+Page\s+(\d+)\s*$/gim;
  const matches: Array<{ pageNum: number; start: number; contentStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = pageHeadingRegex.exec(body)) !== null) {
    matches.push({
      pageNum: Number(m[1]),
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  if (matches.length === 0) {
    result.set(1, body);
    return result;
  }

  for (let i = 0; i < matches.length; i++) {
    const curr = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].start : body.length;
    const text = body.slice(curr.contentStart, nextStart).trim();
    if (text) {
      const existing = result.get(curr.pageNum);
      result.set(curr.pageNum, existing ? `${existing}\n${text}` : text);
    }
  }

  return result;
}

/** Tier 2: Attempts text extraction via Cloudflare Workers AI `toMarkdown`. */
export async function tryWorkersAiToMarkdown(
  pdfBuffer: Buffer | Uint8Array,
  fileName: string,
  options?: MarkdownConversionOptions
): Promise<Map<number, string>> {
  // Enforce fail-closed Local-Only AI policy BEFORE any cloud toMarkdown call
  await assertCloudCallPermitted("ocr");

  const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

  if (options?.toMarkdownOverride) {
    try {
      const md = await options.toMarkdownOverride(pdfBuffer, fileName);
      return md ? parseMarkdownByPage(md) : new Map();
    } catch {
      return new Map();
    }
  }

  if (isVitest) {
    return new Map();
  }

  // 1. Native Cloudflare Worker AI binding (`env.AI.toMarkdown`)
  try {
    const cfAi = (globalThis as Record<string, any>).__CF_ENV_AI__;
    if (cfAi && typeof cfAi.toMarkdown === "function") {
      const blob = new Blob([new Uint8Array(pdfBuffer)], { type: "application/pdf" });
      const results = await cfAi.toMarkdown(
        [{ name: fileName || "document.pdf", blob }],
        { conversionOptions: { pdf: { metadata: false }, output: { format: "markdown" } } }
      );
      const first = Array.isArray(results) ? results[0] : results;
      if (first && first.format !== "error" && typeof first.data === "string" && first.data.trim()) {
        return parseMarkdownByPage(first.data);
      }
    }
  } catch (err) {
    console.warn("[PdfOcrFallback] Worker AI toMarkdown warning:", err);
  }

  // 2. REST API fallback when CLOUDFLARE_API_TOKEN is configured in Node
  const cfToken = process.env.CLOUDFLARE_API_TOKEN || "";
  if (cfToken && !cfToken.startsWith("cfat_")) {
    try {
      const accountId =
        process.env.CLOUDFLARE_ACCOUNT_ID || "fa65a33e99b08d8202d3afa0b305a1c4";
      const form = new FormData();
      form.append(
        "files",
        new Blob([new Uint8Array(pdfBuffer)], { type: "application/pdf" }),
        fileName || "document.pdf"
      );
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/tomarkdown`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${cfToken}` },
          body: form,
        }
      );
      if (res.ok) {
        const json = (await res.json()) as { result?: Array<{ data?: string; format?: string }> };
        const data = json?.result?.[0]?.data;
        if (typeof data === "string" && data.trim()) {
          return parseMarkdownByPage(data);
        }
      }
    } catch {}
  }

  return new Map();
}

/** Extracts JPEG XObject image buffers per 1-based page number using `pdf-lib` with SOI/EOI fallback. */
export async function extractScannedPageJpegs(
  pdfBuffer: Buffer | Uint8Array,
  targetPageNums: number[]
): Promise<{ totalPages: number; jpegsByPage: Map<number, Uint8Array[]> }> {
  const jpegsByPage = new Map<number, Uint8Array[]>();
  const targetSet = new Set(targetPageNums);
  let totalPages = 0;

  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const pages = pdfDoc.getPages();
    totalPages = pages.length;

    for (let idx = 0; idx < pages.length; idx++) {
      const pageNum = idx + 1;
      if (targetSet.size > 0 && !targetSet.has(pageNum)) continue;

      const page = pages[idx];
      const resources = page.node.Resources();
      if (!resources) continue;
      const xObjectEntry = resources.lookup(PDFName.of("XObject"));
      if (!(xObjectEntry instanceof PDFDict)) continue;

      const pageImages: Uint8Array[] = [];
      for (const [, val] of xObjectEntry.entries()) {
        const resolved =
          val instanceof PDFRef ? pdfDoc.context.lookup(val) : val;
        if (!(resolved instanceof PDFRawStream)) continue;

        const subtype = resolved.dict.get(PDFName.of("Subtype"));
        const filter = resolved.dict.get(PDFName.of("Filter"));
        if (
          subtype === PDFName.of("Image") &&
          String(filter || "").includes("DCTDecode")
        ) {
          const bytes = resolved.contents;
          if (bytes.length >= MIN_IMAGE_BYTES && bytes.length <= MAX_IMAGE_BYTES) {
            pageImages.push(bytes);
          }
        }
      }

      if (pageImages.length > 0) {
        jpegsByPage.set(pageNum, pageImages);
      }
    }
  } catch {
    // Fall back to sequential JPEG stream scanning if pdf-lib lookup fails
  }

  if (jpegsByPage.size === 0 && targetPageNums.length > 0) {
    const buf = Buffer.from(pdfBuffer);
    let pos = 0;
    let streamIdx = 0;
    while (pos < buf.length - 4 && streamIdx < targetPageNums.length) {
      const soi = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]), pos);
      if (soi === -1) break;
      const eoi = buf.indexOf(Buffer.from([0xff, 0xd9]), soi + 3);
      if (eoi === -1) break;
      const slice = buf.subarray(soi, eoi + 2);
      if (slice.length >= MIN_IMAGE_BYTES && slice.length <= MAX_IMAGE_BYTES) {
        const pageNum = targetPageNums[streamIdx];
        jpegsByPage.set(pageNum, [new Uint8Array(slice)]);
        streamIdx++;
      }
      pos = eoi + 2;
    }
  }

  return { totalPages, jpegsByPage };
}

async function defaultVisionOcr(imageBytes: Uint8Array): Promise<string> {
  // Enforce fail-closed Local-Only AI policy BEFORE any cloud Vision OCR call
  await assertCloudCallPermitted("ocr");

  const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  if (isVitest) return "";

  const b64 = Buffer.from(imageBytes).toString("base64");
  const prompt =
    "Transcribe all readable text from this scanned special education document page verbatim. Preserve dates, scores, goals, and tables. If a section is illegible, omit it; never invent text.";

  const cfAi = (globalThis as Record<string, any>).__CF_ENV_AI__;
  if (cfAi && typeof cfAi.run === "function") {
    try {
      const res = await cfAi.run(VISION_OCR_MODEL, {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}` } },
            ],
          },
        ],
        max_tokens: 1500,
      });
      const txt =
        res?.response || res?.choices?.[0]?.message?.content || "";
      if (typeof txt === "string" && txt.trim()) {
        return txt.trim();
      }
    } catch (err) {
      console.warn("[PdfOcrFallback] Workers AI Vision OCR error:", err);
    }
  }

  try {
    const llmRes = await invokeLLM({
      model: VISION_OCR_MODEL,
      capability: "ocr",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: { url: `data:image/jpeg;base64,${b64}`, detail: "high" },
            },
          ],
        },
      ],
      max_tokens: 1500,
    });
    const content = llmRes?.choices?.[0]?.message?.content;
    if (typeof content === "string") return content.trim();
  } catch (err) {
    if (err instanceof AiGatewayError) throw err;
    console.warn("[PdfOcrFallback] Vision OCR invokeLLM warning:", err);
  }

  return "";
}

/** Tier 3: Runs Vision OCR across embedded JPEG scans for unreadable PDF pages (capped to MAX_OCR_PAGES). */
export async function tryScannedPdfImageOcr(
  pdfBuffer: Buffer | Uint8Array,
  unreadablePageNums: number[],
  ocrImageExtractor?: OcrImageExtractorFn
): Promise<Map<number, string>> {
  if (!ocrImageExtractor) {
    // Cloud Vision OCR requires active cloud OCR policy permission (fail-closed in local_only_ai)
    await assertCloudCallPermitted("ocr");
  }
  const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  if (isVitest && !ocrImageExtractor) {
    return new Map();
  }

  const cappedTargets = unreadablePageNums.slice(0, MAX_OCR_PAGES);
  if (cappedTargets.length === 0) return new Map();

  const { jpegsByPage } = await extractScannedPageJpegs(pdfBuffer, cappedTargets);
  const extractedByPage = new Map<number, string>();
  const runOcr = ocrImageExtractor ?? ((bytes: Uint8Array) => defaultVisionOcr(bytes));

  for (const pageNum of cappedTargets) {
    const imgs = jpegsByPage.get(pageNum);
    if (!imgs || imgs.length === 0) continue;

    const pageTexts: string[] = [];
    for (const imgBytes of imgs.slice(0, 2)) {
      try {
        const text = await runOcr(imgBytes, pageNum);
        if (text && text.trim()) {
          pageTexts.push(text.trim());
        }
      } catch (err) {
        if (err instanceof AiGatewayError) throw err;
      }
    }

    if (pageTexts.length > 0) {
      extractedByPage.set(pageNum, pageTexts.join("\n"));
    }
  }

  return extractedByPage;
}
