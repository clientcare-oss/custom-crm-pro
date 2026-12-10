/**
 * Waypoint Scan Engine — Document Edge Detection, Exact Projective Homography & Readability Enhancement
 *
 * Pure TypeScript (zero CDN / OpenCV dependencies) designed for mobile Safari, Android Chrome,
 * desktop browsers, and deterministic Node/Vitest verification:
 *  - Border-seeded chroma-penalized paper segmentation + largest connected component + convex hull 4-corner fit
 *  - Exact 3x3 projective homography (8-DOF DLT Gaussian elimination) with bilinear pixel resampling
 *  - Physical aspect-ratio estimation preserving portrait & landscape evaluation tables without clipping
 *  - Shadow-aware local illumination normalization + color-preserving ink clarity + subtle unsharp mask
 *    that preserves small print, checkboxes, pencil/pen handwriting, blue signatures, and table gridlines
 *  - Pixel-accurate `object-cover` viewfinder coordinate mapping for live 4-edge outlines
 */

export interface Point {
  x: number;
  y: number;
}

export interface CornerQuad {
  topLeft: Point;
  topRight: Point;
  bottomRight: Point;
  bottomLeft: Point;
}

export interface CornerDetectionResult {
  corners: CornerQuad;
  confidence: number; // 0..1
  isFallback: boolean;
  paperCoverageRatio: number;
}

export interface WarpOptions {
  targetWidth?: number;
  targetHeight?: number;
  enhanceContrast?: boolean;
  /** Maximum output dimension in pixels (default 1650 ≈ 150 DPI on US Letter; crisp 7pt tables & compact JPEG) */
  maxDimension?: number;
  /** Padding expansion around detected corners (ratio of quad size) to prevent clipping near margins */
  safetyMarginRatio?: number;
}

/**
 * Checks image sharpness using variance of Laplacian on a downscaled canvas.
 * Score < 28 typically indicates motion blur or out-of-focus capture.
 */
export function calculateSharpnessScore(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width < 8 || canvas.height < 8) return 100;

  const sampleW = 240;
  const sampleH = Math.max(16, Math.round((sampleW / canvas.width) * canvas.height));
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = sampleW;
  sampleCanvas.height = sampleH;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!sampleCtx) return 100;

  sampleCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const imgData = sampleCtx.getImageData(0, 0, sampleW, sampleH);
  const score = calculateSharpnessFromRgba(imgData.data, sampleW, sampleH);
  sampleCanvas.width = 0;
  sampleCanvas.height = 0;
  return score;
}

export function calculateSharpnessFromRgba(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): number {
  if (width < 4 || height < 4) return 100;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  let sum = 0;
  let count = 0;
  const laplacians = new Float32Array(Math.max(1, (width - 2) * (height - 2)));

  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOffset + x;
      const val =
        4 * gray[idx] -
        gray[idx + 1] -
        gray[idx - 1] -
        gray[idx + width] -
        gray[idx - width];
      laplacians[count++] = val;
      sum += val;
    }
  }

  if (count === 0) return 100;
  const mean = sum / count;
  let variance = 0;
  for (let i = 0; i < count; i++) {
    const diff = laplacians[i] - mean;
    variance += diff * diff;
  }
  return variance / count;
}

/**
 * Robustly orders 4 points clockwise starting at top-left: [topLeft, topRight, bottomRight, bottomLeft].
 */
export function orderCornerPoints(pts: Point[]): CornerQuad {
  if (pts.length !== 4) {
    throw new Error("Must provide exactly 4 points to order");
  }

  const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4;
  const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;

  // Sort clockwise around centroid (in screen coords where +Y is down, increasing atan2 is clockwise)
  const sorted = [...pts].sort((a, b) => {
    const angleA = Math.atan2(a.y - cy, a.x - cx);
    const angleB = Math.atan2(b.y - cy, b.x - cx);
    return angleA - angleB;
  });

  // Top-left is the vertex minimizing (x + y)
  let tlIndex = 0;
  let minSum = Infinity;
  for (let i = 0; i < 4; i++) {
    const s = sorted[i].x + sorted[i].y;
    if (s < minSum) {
      minSum = s;
      tlIndex = i;
    }
  }

  const ordered: Point[] = [
    sorted[tlIndex],
    sorted[(tlIndex + 1) % 4],
    sorted[(tlIndex + 2) % 4],
    sorted[(tlIndex + 3) % 4],
  ];

  // Ensure clockwise orientation (positive signed area in screen Y-down coordinates)
  const area = quadSignedArea(ordered);
  if (area < 0) {
    const tmp = ordered[1];
    ordered[1] = ordered[3];
    ordered[3] = tmp;
  }

  return {
    topLeft: ordered[0],
    topRight: ordered[1],
    bottomRight: ordered[2],
    bottomLeft: ordered[3],
  };
}

function quadSignedArea(pts: Point[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/**
 * Validates that a 4-point quadrilateral is strictly convex and non-degenerate.
 */
export function isConvexCornerQuad(quad: CornerQuad): boolean {
  const pts = [quad.topLeft, quad.topRight, quad.bottomRight, quad.bottomLeft];
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-2) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return Math.abs(quadSignedArea(pts)) > 100;
}

/**
 * Clamps and validates a manually adjusted CornerQuad within image dimensions.
 */
export function clampCornerQuad(quad: CornerQuad, width: number, height: number): CornerQuad {
  const clampPt = (p: Point): Point => ({
    x: Math.max(0, Math.min(width, Math.round(p.x))),
    y: Math.max(0, Math.min(height, Math.round(p.y))),
  });
  return {
    topLeft: clampPt(quad.topLeft),
    topRight: clampPt(quad.topRight),
    bottomRight: clampPt(quad.bottomRight),
    bottomLeft: clampPt(quad.bottomLeft),
  };
}

/**
 * Slightly expands corners outward by `marginRatio` so small print near page margins is never clipped.
 */
export function expandCornerQuad(
  quad: CornerQuad,
  width: number,
  height: number,
  marginRatio = 0.008
): CornerQuad {
  if (marginRatio <= 0) return clampCornerQuad(quad, width, height);
  const cx = (quad.topLeft.x + quad.topRight.x + quad.bottomRight.x + quad.bottomLeft.x) / 4;
  const cy = (quad.topLeft.y + quad.topRight.y + quad.bottomRight.y + quad.bottomLeft.y) / 4;
  const expandPt = (p: Point): Point => ({
    x: cx + (p.x - cx) * (1 + marginRatio),
    y: cy + (p.y - cy) * (1 + marginRatio),
  });
  return clampCornerQuad(
    {
      topLeft: expandPt(quad.topLeft),
      topRight: expandPt(quad.topRight),
      bottomRight: expandPt(quad.bottomRight),
      bottomLeft: expandPt(quad.bottomLeft),
    },
    width,
    height
  );
}

/**
 * Returns clean margins (5% default inwards, or 0% for full-frame) for fallback detection.
 */
export function getNativeFallbackCorners(
  width: number,
  height: number,
  marginRatio = 0.04
): CornerQuad {
  const mx = Math.round(width * marginRatio);
  const my = Math.round(height * marginRatio);

  return {
    topLeft: { x: mx, y: my },
    topRight: { x: width - mx, y: my },
    bottomRight: { x: width - mx, y: height - my },
    bottomLeft: { x: mx, y: height - my },
  };
}

/**
 * Exponential moving average smoothing for live viewfinder corners so the outline stays calm and steady.
 */
export function smoothCornerQuad(
  prev: CornerQuad | null,
  next: CornerQuad,
  alpha = 0.35
): CornerQuad {
  if (!prev) return next;
  const lerpPt = (a: Point, b: Point): Point => ({
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
  });
  return {
    topLeft: lerpPt(prev.topLeft, next.topLeft),
    topRight: lerpPt(prev.topRight, next.topRight),
    bottomRight: lerpPt(prev.bottomRight, next.bottomRight),
    bottomLeft: lerpPt(prev.bottomLeft, next.bottomLeft),
  };
}

/**
 * Maps a point in camera sensor coordinates (videoWidth x videoHeight) into percentage coordinates (0..100)
 * inside an `object-cover` rendered viewfinder container (viewWidth x viewHeight).
 * Ensures the live green 4-edge outline matches the visible paper pixels on every mobile/desktop screen!
 */
export function mapSensorPointToCoverPercent(
  pt: Point,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number
): Point {
  if (sensorW <= 0 || sensorH <= 0 || viewW <= 0 || viewH <= 0) {
    return { x: 0, y: 0 };
  }
  const scale = Math.max(viewW / sensorW, viewH / sensorH);
  const drawnW = sensorW * scale;
  const drawnH = sensorH * scale;
  const offsetX = (viewW - drawnW) / 2;
  const offsetY = (viewH - drawnH) / 2;

  const vx = pt.x * scale + offsetX;
  const vy = pt.y * scale + offsetY;
  return {
    x: Number(((vx / viewW) * 100).toFixed(2)),
    y: Number(((vy / viewH) * 100).toFixed(2)),
  };
}

export function mapSensorQuadToCoverPercent(
  quad: CornerQuad,
  sensorW: number,
  sensorH: number,
  viewW: number,
  viewH: number
): CornerQuad {
  return {
    topLeft: mapSensorPointToCoverPercent(quad.topLeft, sensorW, sensorH, viewW, viewH),
    topRight: mapSensorPointToCoverPercent(quad.topRight, sensorW, sensorH, viewW, viewH),
    bottomRight: mapSensorPointToCoverPercent(quad.bottomRight, sensorW, sensorH, viewW, viewH),
    bottomLeft: mapSensorPointToCoverPercent(quad.bottomLeft, sensorW, sensorH, viewW, viewH),
  };
}

// ── Convex Hull (Andrew's Monotone Chain) & 4-Corner Quad Simplifier ──────────

function cross2D(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function computeConvexHull(points: Point[]): Point[] {
  if (points.length <= 3) return points;
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Finds the maximum-area inscribed 4-vertex quadrilateral on a convex hull.
 * Handles rotated, angled, and trapezoidal paper sheets accurately even with slightly rounded corners.
 */
function findBestQuadFromConvexHull(hull: Point[]): Point[] | null {
  const n = hull.length;
  if (n < 4) return null;
  if (n === 4) return hull;

  // Reduce dense hulls to <= 36 vertices by iteratively dropping the shallowest/most-collinear vertex
  // so true sharp paper corners are NEVER skipped by uniform index sampling!
  let verts = [...hull];
  while (verts.length > 36) {
    let minAreaIdx = 0;
    let minArea = Infinity;
    const len = verts.length;
    for (let i = 0; i < len; i++) {
      const prev = verts[(i - 1 + len) % len];
      const curr = verts[i];
      const next = verts[(i + 1) % len];
      const triArea = Math.abs(cross2D(prev, curr, next));
      if (triArea < minArea) {
        minArea = triArea;
        minAreaIdx = i;
      }
    }
    verts.splice(minAreaIdx, 1);
  }
  const m = verts.length;

  // Exact O(m^3) rotating-calipers / two-pointer maximal-area quadrilateral on convex polygon
  let bestArea = 0;
  let bestQuad: Point[] | null = null;

  for (let a = 0; a < m; a++) {
    let b = (a + 1) % m;
    let d = (a + 3) % m;
    for (let c = (a + 2) % m; c !== (a - 1 + m) % m; c = (c + 1) % m) {
      // Advance b to maximize triangle (a, b, c)
      while (true) {
        const nextB = (b + 1) % m;
        if (nextB === c) break;
        const currA = Math.abs(cross2D(verts[a], verts[b], verts[c]));
        const nextA = Math.abs(cross2D(verts[a], verts[nextB], verts[c]));
        if (nextA >= currA) b = nextB;
        else break;
      }
      // Advance d to maximize triangle (c, d, a)
      if (d === c) d = (c + 1) % m;
      while (true) {
        const nextD = (d + 1) % m;
        if (nextD === a) break;
        const currA = Math.abs(cross2D(verts[c], verts[d], verts[a]));
        const nextA = Math.abs(cross2D(verts[c], verts[nextD], verts[a]));
        if (nextA >= currA) d = nextD;
        else break;
      }

      const area =
        (Math.abs(cross2D(verts[a], verts[b], verts[c])) +
          Math.abs(cross2D(verts[c], verts[d], verts[a]))) *
        0.5;
      if (area > bestArea) {
        bestArea = area;
        bestQuad = [verts[a], verts[b], verts[c], verts[d]];
      }
    }
  }

  return bestQuad;
}

/**
 * Pure TypeScript multi-stage paper edge & corner detector working directly on an RGBA buffer.
 *  1. Computes chroma-penalized paper score (high luminance + low saturation beats colored tables/desks).
 *  2. Estimates border background score & Otsu bimodal threshold to adapt to dark wood, light wood, or fabric.
 *  3. Cleans small noise/holes with 3x3 morphological close.
 *  4. Extracts the LARGEST contiguous connected component (eliminating isolated desk glare / lamp highlights!).
 *  5. Fits the maximal-area 4-corner quadrilateral to the component's convex hull.
 */
export function detectDocumentCornersFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  inputW: number,
  inputH: number,
  fullWidth: number,
  fullHeight: number,
  fallbackMarginRatio = 0.04
): CornerDetectionResult {
  if (inputW < 24 || inputH < 24 || rgba.length < inputW * inputH * 4) {
    return {
      corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: 0,
    };
  }

  // Scale-normalize to <= 260px working width for O(1) mobile speed & scale-invariant morphological closing
  let workRgba: Uint8ClampedArray | Uint8Array = rgba;
  let sampleW = inputW;
  let sampleH = inputH;
  if (inputW > 280) {
    sampleW = 240;
    sampleH = Math.max(24, Math.round((inputH / inputW) * sampleW));
    const down = new Uint8ClampedArray(sampleW * sampleH * 4);
    const sxStep = inputW / sampleW;
    const syStep = inputH / sampleH;
    for (let y = 0; y < sampleH; y++) {
      const sy = Math.min(inputH - 1, Math.floor((y + 0.5) * syStep));
      for (let x = 0; x < sampleW; x++) {
        const sx = Math.min(inputW - 1, Math.floor((x + 0.5) * sxStep));
        const di = (y * sampleW + x) * 4;
        const si = (sy * inputW + sx) * 4;
        down[di] = rgba[si];
        down[di + 1] = rgba[si + 1];
        down[di + 2] = rgba[si + 2];
        down[di + 3] = 255;
      }
    }
    workRgba = down;
  }

  const total = sampleW * sampleH;
  const score = new Uint8Array(total);
  const hist = new Int32Array(256);
  const borderSamples: number[] = [];
  const borderPadX = Math.max(2, Math.floor(sampleW * 0.04));
  const borderPadY = Math.max(2, Math.floor(sampleH * 0.04));

  for (let y = 0; y < sampleH; y++) {
    const isBorderY = y < borderPadY || y >= sampleH - borderPadY;
    const rowOff = y * sampleW;
    for (let x = 0; x < sampleW; x++) {
      const i = rowOff + x;
      const idx = i * 4;
      const r = workRgba[idx];
      const g = workRgba[idx + 1];
      const b = workRgba[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      // Paper is bright and near-neutral; wood/fabric desks have stronger chroma or lower luminance
      const s = Math.max(0, Math.min(255, Math.round(lum - 0.48 * chroma)));
      score[i] = s;
      hist[s]++;
      if (isBorderY || x < borderPadX || x >= sampleW - borderPadX) {
        borderSamples.push(s);
      }
    }
  }

  // Otsu threshold on paper score
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let otsuThreshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      otsuThreshold = t;
    }
  }

  // Border background median check to avoid clipping slightly shadowed edges
  borderSamples.sort((a, b) => a - b);
  const borderMedian = borderSamples[Math.floor(borderSamples.length * 0.5)] ?? 80;
  const threshold = Math.max(
    65,
    Math.min(220, Math.round(otsuThreshold * 0.7 + Math.max(borderMedian + 24, otsuThreshold) * 0.3))
  );

  // Build binary mask (1 = candidate paper)
  const rawMask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    rawMask[i] = score[i] >= threshold ? 1 : 0;
  }

  // Multi-pass morphological close (3 iterations of 3x3 dilate + 3 iterations of 3x3 erode at <=240px)
  // Bridges bold IEP dark header banners & evaluation table rules across the page without merging desk glare!
  let curMask = rawMask;
  const closePasses = 3;
  for (let pass = 0; pass < closePasses; pass++) {
    const nextMask = new Uint8Array(total);
    for (let y = 1; y < sampleH - 1; y++) {
      const row = y * sampleW;
      for (let x = 1; x < sampleW - 1; x++) {
        const i = row + x;
        if (
          curMask[i] ||
          curMask[i - 1] ||
          curMask[i + 1] ||
          curMask[i - sampleW] ||
          curMask[i + sampleW] ||
          curMask[i - sampleW - 1] ||
          curMask[i - sampleW + 1] ||
          curMask[i + sampleW - 1] ||
          curMask[i + sampleW + 1]
        ) {
          nextMask[i] = 1;
        }
      }
    }
    curMask = nextMask;
  }
  for (let pass = 0; pass < closePasses; pass++) {
    const nextMask = new Uint8Array(total);
    for (let y = 1; y < sampleH - 1; y++) {
      const row = y * sampleW;
      for (let x = 1; x < sampleW - 1; x++) {
        const i = row + x;
        if (
          curMask[i] &&
          curMask[i - 1] &&
          curMask[i + 1] &&
          curMask[i - sampleW] &&
          curMask[i + sampleW] &&
          curMask[i - sampleW - 1] &&
          curMask[i - sampleW + 1] &&
          curMask[i + sampleW - 1] &&
          curMask[i + sampleW + 1]
        ) {
          nextMask[i] = 1;
        }
      }
    }
    curMask = nextMask;
  }
  const mask = curMask;

  // Connected-component labeling (BFS) to isolate the single largest paper sheet (rejecting lamp glare!)
  const labels = new Int32Array(total);
  const queue = new Int32Array(total);
  let currentLabel = 0;
  let bestLabel = 0;
  let bestCount = 0;
  let bestCenterBonus = 0;

  for (let y = 2; y < sampleH - 2; y++) {
    for (let x = 2; x < sampleW - 2; x++) {
      const startIdx = y * sampleW + x;
      if (mask[startIdx] === 0 || labels[startIdx] !== 0) continue;

      currentLabel++;
      let qHead = 0;
      let qTail = 0;
      queue[qTail++] = startIdx;
      labels[startIdx] = currentLabel;
      let count = 0;
      let sumX = 0;
      let sumY = 0;

      while (qHead < qTail) {
        const cur = queue[qHead++];
        count++;
        const cx = cur % sampleW;
        const cy = (cur - cx) / sampleW;
        sumX += cx;
        sumY += cy;

        if (cx > 1) {
          const n = cur - 1;
          if (mask[n] && labels[n] === 0) {
            labels[n] = currentLabel;
            queue[qTail++] = n;
          }
        }
        if (cx < sampleW - 2) {
          const n = cur + 1;
          if (mask[n] && labels[n] === 0) {
            labels[n] = currentLabel;
            queue[qTail++] = n;
          }
        }
        if (cy > 1) {
          const n = cur - sampleW;
          if (mask[n] && labels[n] === 0) {
            labels[n] = currentLabel;
            queue[qTail++] = n;
          }
        }
        if (cy < sampleH - 2) {
          const n = cur + sampleW;
          if (mask[n] && labels[n] === 0) {
            labels[n] = currentLabel;
            queue[qTail++] = n;
          }
        }
      }

      if (count < total * 0.08) continue;
      // Favor large components centered in the frame over tiny edge glare
      const meanX = sumX / count / sampleW;
      const meanY = sumY / count / sampleH;
      const distFromCenter = Math.hypot(meanX - 0.5, meanY - 0.5);
      const weightedScore = count * (1.15 - 0.45 * distFromCenter);
      if (weightedScore > bestCenterBonus) {
        bestCenterBonus = weightedScore;
        bestCount = count;
        bestLabel = currentLabel;
      }
    }
  }

  const coverageRatio = bestCount / total;
  if (bestLabel === 0 || coverageRatio < 0.12 || coverageRatio > 0.96) {
    return {
      corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: coverageRatio,
    };
  }

  // Collect boundary pixels of the winning paper component
  const boundaryPts: Point[] = [];
  for (let y = 1; y < sampleH - 1; y++) {
    const row = y * sampleW;
    for (let x = 1; x < sampleW - 1; x++) {
      const i = row + x;
      if (labels[i] !== bestLabel) continue;
      if (
        labels[i - 1] !== bestLabel ||
        labels[i + 1] !== bestLabel ||
        labels[i - sampleW] !== bestLabel ||
        labels[i + sampleW] !== bestLabel
      ) {
        boundaryPts.push({ x, y });
      }
    }
  }

  if (boundaryPts.length < 12) {
    return {
      corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: coverageRatio,
    };
  }

  const hull = computeConvexHull(boundaryPts);
  const quadSamplePts = findBestQuadFromConvexHull(hull);
  if (!quadSamplePts) {
    return {
      corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: coverageRatio,
    };
  }

  const scaleX = fullWidth / sampleW;
  const scaleY = fullHeight / sampleH;
  const scaledPts = quadSamplePts.map((p) => ({
    x: Math.round(p.x * scaleX),
    y: Math.round(p.y * scaleY),
  }));

  try {
    const ordered = orderCornerPoints(scaledPts);
    if (!isConvexCornerQuad(ordered)) {
      return {
        corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
        confidence: 0,
        isFallback: true,
        paperCoverageRatio: coverageRatio,
      };
    }

    const topW = Math.hypot(ordered.topRight.x - ordered.topLeft.x, ordered.topRight.y - ordered.topLeft.y);
    const botW = Math.hypot(ordered.bottomRight.x - ordered.bottomLeft.x, ordered.bottomRight.y - ordered.bottomLeft.y);
    const leftH = Math.hypot(ordered.bottomLeft.x - ordered.topLeft.x, ordered.bottomLeft.y - ordered.topLeft.y);
    const rightH = Math.hypot(ordered.bottomRight.x - ordered.topRight.x, ordered.bottomRight.y - ordered.topRight.y);

    const maxW = Math.max(topW, botW);
    const maxH = Math.max(leftH, rightH);
    const minSide = Math.min(topW, botW, leftH, rightH);
    if (
      maxW < fullWidth * 0.24 ||
      maxH < fullHeight * 0.24 ||
      minSide < Math.min(fullWidth, fullHeight) * 0.16
    ) {
      return {
        corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
        confidence: 0,
        isFallback: true,
        paperCoverageRatio: coverageRatio,
      };
    }

    // Confidence combines hull-to-quad fit ratio and foreground/background separation
    const quadAreaSample = Math.abs(quadSignedArea(quadSamplePts));
    const fillTightness = Math.min(1, bestCount / Math.max(1, quadAreaSample));
    const contrastSep = Math.min(1, Math.max(0, (otsuThreshold - borderMedian) / 70));
    const confidence = Number(Math.max(0.25, Math.min(0.99, fillTightness * 0.65 + contrastSep * 0.35)).toFixed(2));

    // Apply subtle 0.6% safety expansion so tight margins & small print near page edges are never clipped
    const safeCorners = expandCornerQuad(ordered, fullWidth, fullHeight, 0.006);

    return {
      corners: safeCorners,
      confidence,
      isFallback: false,
      paperCoverageRatio: coverageRatio,
    };
  } catch {
    return {
      corners: getNativeFallbackCorners(fullWidth, fullHeight, fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: coverageRatio,
    };
  }
}

export function detectDocumentCornersWithConfidence(
  sourceCanvas: HTMLCanvasElement,
  fallbackMarginRatio = 0.04
): CornerDetectionResult {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  if (width < 16 || height < 16) {
    return {
      corners: getNativeFallbackCorners(Math.max(1, width), Math.max(1, height), fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: 0,
    };
  }

  const sampleW = 280;
  const sampleH = Math.max(160, Math.round((height / width) * sampleW));
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = sampleW;
  sampleCanvas.height = sampleH;
  const sCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!sCtx) {
    return {
      corners: getNativeFallbackCorners(width, height, fallbackMarginRatio),
      confidence: 0,
      isFallback: true,
      paperCoverageRatio: 0,
    };
  }

  sCtx.drawImage(sourceCanvas, 0, 0, sampleW, sampleH);
  const imgData = sCtx.getImageData(0, 0, sampleW, sampleH);
  const result = detectDocumentCornersFromRgba(
    imgData.data,
    sampleW,
    sampleH,
    width,
    height,
    fallbackMarginRatio
  );
  // Release GPU/canvas backing store immediately (important on mobile Safari!)
  sampleCanvas.width = 0;
  sampleCanvas.height = 0;
  return result;
}

export function detectDocumentCornersPureJS(
  sourceCanvas: HTMLCanvasElement,
  fallbackMarginRatio = 0.04
): CornerQuad {
  return detectDocumentCornersWithConfidence(sourceCanvas, fallbackMarginRatio).corners;
}

export function detectDocumentCorners(
  sourceCanvas: HTMLCanvasElement,
  fallbackMarginRatio = 0.04
): CornerQuad {
  return detectDocumentCornersWithConfidence(sourceCanvas, fallbackMarginRatio).corners;
}

// ── Exact 3x3 Projective Homography Solver (8-DOF DLT Gaussian Elimination) ───

/**
 * Solves for the 3x3 homography matrix H (9 floats, H[8] = 1) mapping 4 `fromPts` -> 4 `toPts`.
 * Used in inverse direction (dst rectangle -> src quadrilateral) for exact perspective rectification.
 */
export function computeHomographyMatrix(fromPts: Point[], toPts: Point[]): Float64Array | null {
  if (fromPts.length !== 4 || toPts.length !== 4) return null;

  // Build augmented 8x9 linear system A * h = b
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = fromPts[i].x;
    const y = fromPts[i].y;
    const u = toPts[i].x;
    const v = toPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < 8; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < 8; r++) {
      const v = Math.abs(A[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    for (let c = col; c < 9; c++) {
      A[col][c] /= pivot;
    }
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let c = col; c < 9; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  const H = new Float64Array(9);
  for (let i = 0; i < 8; i++) H[i] = A[i][8];
  H[8] = 1;
  return H;
}

export function applyHomography(H: Float64Array, x: number, y: number): Point {
  const denom = H[6] * x + H[7] * y + H[8];
  if (Math.abs(denom) < 1e-10) return { x: 0, y: 0 };
  return {
    x: (H[0] * x + H[1] * y + H[2]) / denom,
    y: (H[3] * x + H[4] * y + H[5]) / denom,
  };
}

/**
 * Estimates the true upright paper output dimensions for a photographed quadrilateral.
 * Uses the longer opposite edge pair to counteract perspective foreshortening and snaps
 * cleanly to US Letter (8.5:11 or 11:8.5) when within 7% tolerance so pages print & read straight.
 */
export function estimateOutputDimensions(
  corners: CornerQuad,
  maxDimension = 1650
): { width: number; height: number } {
  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = corners;
  const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
  const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

  // Max of opposite edges preserves unforeshortened physical side length
  const estW = Math.max(16, Math.max(topW, botW));
  const estH = Math.max(16, Math.max(leftH, rightH));
  let aspect = estW / estH;

  const letterPortrait = 8.5 / 11;
  const letterLandscape = 11 / 8.5;
  if (Math.abs(aspect - letterPortrait) / letterPortrait < 0.065) {
    aspect = letterPortrait;
  } else if (Math.abs(aspect - letterLandscape) / letterLandscape < 0.065) {
    aspect = letterLandscape;
  }

  const longEdge = Math.min(maxDimension, Math.max(900, Math.round(Math.max(estW, estH) * 1.1)));
  if (aspect >= 1) {
    return {
      width: longEdge,
      height: Math.max(16, Math.round(longEdge / aspect)),
    };
  }
  return {
    width: Math.max(16, Math.round(longEdge * aspect)),
    height: longEdge,
  };
}

/**
 * Exact pixel-level projective perspective warp on raw RGBA arrays with bilinear interpolation.
 * Maps every straight line (table gridlines, margins, paragraphs) strictly straight with zero mesh seams!
 */
export function warpRgbaProjective(
  srcData: Uint8ClampedArray | Uint8Array,
  srcW: number,
  srcH: number,
  corners: CornerQuad,
  destW: number,
  destH: number
): Uint8ClampedArray {
  const dstData = new Uint8ClampedArray(destW * destH * 4);
  const dstQuad: Point[] = [
    { x: 0, y: 0 },
    { x: destW - 1, y: 0 },
    { x: destW - 1, y: destH - 1 },
    { x: 0, y: destH - 1 },
  ];
  const srcQuad: Point[] = [
    corners.topLeft,
    corners.topRight,
    corners.bottomRight,
    corners.bottomLeft,
  ];

  const H = computeHomographyMatrix(dstQuad, srcQuad);
  if (!H) {
    // Degenerate fallback: direct nearest scaling
    for (let y = 0; y < destH; y++) {
      const sy = Math.min(srcH - 1, Math.floor((y / destH) * srcH));
      for (let x = 0; x < destW; x++) {
        const sx = Math.min(srcW - 1, Math.floor((x / destW) * srcW));
        const di = (y * destW + x) * 4;
        const si = (sy * srcW + sx) * 4;
        dstData[di] = srcData[si];
        dstData[di + 1] = srcData[si + 1];
        dstData[di + 2] = srcData[si + 2];
        dstData[di + 3] = 255;
      }
    }
    return dstData;
  }

  const h0 = H[0], h1 = H[1], h2 = H[2];
  const h3 = H[3], h4 = H[4], h5 = H[5];
  const h6 = H[6], h7 = H[7], h8 = H[8];
  const maxX = srcW - 1;
  const maxY = srcH - 1;

  for (let y = 0; y < destH; y++) {
    let numX = h1 * y + h2;
    let numY = h4 * y + h5;
    let den = h7 * y + h8;
    const dstRow = y * destW * 4;

    for (let x = 0; x < destW; x++) {
      const invDen = den !== 0 ? 1 / den : 0;
      const sx = numX * invDen;
      const sy = numY * invDen;

      numX += h0;
      numY += h3;
      den += h6;

      const di = dstRow + x * 4;
      if (sx < 0 || sy < 0 || sx > maxX || sy > maxY) {
        dstData[di] = 250;
        dstData[di + 1] = 250;
        dstData[di + 2] = 250;
        dstData[di + 3] = 255;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = x0 < maxX ? x0 + 1 : maxX;
      const y1 = y0 < maxY ? y0 + 1 : maxY;
      const fx = sx - x0;
      const fy = sy - y0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      dstData[di] = Math.round(
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11
      );
      dstData[di + 1] = Math.round(
        srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11
      );
      dstData[di + 2] = Math.round(
        srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11
      );
      dstData[di + 3] = 255;
    }
  }

  return dstData;
}

/**
 * Perspective Warping & Readability Enhancement on HTMLCanvasElement / HTMLImageElement.
 * Backward-compatible with both positional parameters and WarpOptions.
 */
export function warpAndEnhanceDocument(
  sourceImage: HTMLImageElement | HTMLCanvasElement,
  corners: CornerQuad,
  targetWidth?: number,
  targetHeight?: number,
  enhanceContrast = true,
  maxDimension = 1650
): HTMLCanvasElement {
  const sW = "naturalWidth" in sourceImage ? sourceImage.naturalWidth : sourceImage.width;
  const sH = "naturalHeight" in sourceImage ? sourceImage.naturalHeight : sourceImage.height;

  const est = estimateOutputDimensions(corners, maxDimension);
  const destW = Math.round(targetWidth || est.width);
  const destH = Math.round(targetHeight || est.height);

  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = destW;
  outputCanvas.height = destH;
  const outCtx = outputCanvas.getContext("2d", { willReadFrequently: true });
  if (!outCtx) return outputCanvas;

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";

  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = corners;
  const isFullImage =
    tl.x <= sW * 0.015 &&
    tl.y <= sH * 0.015 &&
    tr.x >= sW * 0.985 &&
    tr.y <= sH * 0.015 &&
    br.x >= sW * 0.985 &&
    br.y >= sH * 0.985 &&
    bl.x <= sW * 0.015 &&
    bl.y >= sH * 0.985;

  if (isFullImage) {
    outCtx.drawImage(sourceImage, 0, 0, destW, destH);
  } else {
    // Read source RGBA once (capping temp raster to 2600px long edge so mobile Safari never spikes RAM)
    const srcCap = 2600;
    const srcScale = Math.min(1, srcCap / Math.max(sW, sH));
    const rw = Math.max(16, Math.round(sW * srcScale));
    const rh = Math.max(16, Math.round(sH * srcScale));

    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = rw;
    srcCanvas.height = rh;
    const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
    if (srcCtx) {
      srcCtx.drawImage(sourceImage, 0, 0, rw, rh);
      const srcImgData = srcCtx.getImageData(0, 0, rw, rh);
      const scaledCorners: CornerQuad = {
        topLeft: { x: tl.x * srcScale, y: tl.y * srcScale },
        topRight: { x: tr.x * srcScale, y: tr.y * srcScale },
        bottomRight: { x: br.x * srcScale, y: br.y * srcScale },
        bottomLeft: { x: bl.x * srcScale, y: bl.y * srcScale },
      };
      const warpedRgba = warpRgbaProjective(srcImgData.data, rw, rh, scaledCorners, destW, destH);
      const outImgData = new ImageData(new Uint8ClampedArray(warpedRgba.buffer as ArrayBuffer), destW, destH);
      outCtx.putImageData(outImgData, 0, 0);
      srcCanvas.width = 0;
      srcCanvas.height = 0;
    } else {
      outCtx.drawImage(sourceImage, 0, 0, destW, destH);
    }
  }

  if (enhanceContrast) {
    applyReadabilityEnhancement(outputCanvas);
  }

  return outputCanvas;
}

/**
 * Shadow-Aware, Color-Preserving Document Readability Enhancement (Pure RGBA):
 *  - Estimates local low-frequency paper background illumination across a coarse grid (48px blocks)
 *    using the 88th-percentile luminance per tile + separable smoothing.
 *  - Smoothly lifts shaded paper to clean ivory-white while dividing channels proportionally
 *    so blue ink signatures, highlighter marks, stamps, faint pencil handwriting, checkboxes,
 *    and fine evaluation table lines remain 100% crisp and intact (NEVER harsh B&W binarization!).
 *  - Applies a restrained luminance unsharp mask (0.20) for razor-sharp 7pt printed tables & OCR accuracy.
 */
export function applyReadabilityEnhancementToRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number
): void {
  if (width < 8 || height < 8) return;

  // 1. Coarse background illumination grid (~48px tiles -> ~32x42 grid on Letter)
  const gridW = Math.max(4, Math.min(36, Math.round(width / 48)));
  const gridH = Math.max(4, Math.min(48, Math.round(height / 48)));
  const bgGrid = new Float32Array(gridW * gridH);
  const tileW = width / gridW;
  const tileH = height / gridH;

  for (let gy = 0; gy < gridH; gy++) {
    const y0 = Math.floor(gy * tileH);
    const y1 = Math.min(height, Math.ceil((gy + 1) * tileH));
    for (let gx = 0; gx < gridW; gx++) {
      const x0 = Math.floor(gx * tileW);
      const x1 = Math.min(width, Math.ceil((gx + 1) * tileW));
      // Sample every 3rd pixel in tile for sub-3ms speed and compute 88th percentile luminance
      const samples: number[] = [];
      for (let y = y0; y < y1; y += 3) {
        const rowOff = y * width;
        for (let x = x0; x < x1; x += 3) {
          const idx = (rowOff + x) * 4;
          samples.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
        }
      }
      if (samples.length === 0) {
        bgGrid[gy * gridW + gx] = 240;
      } else {
        samples.sort((a, b) => a - b);
        const p88 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.88))];
        // Never treat very dark solid graphics as white paper
        bgGrid[gy * gridW + gx] = Math.max(105, Math.min(255, p88));
      }
    }
  }

  // Smooth the illumination grid twice with a 3x3 box filter so there are zero tile seams
  const smoothGrid = new Float32Array(gridW * gridH);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? bgGrid : smoothGrid;
    const dst = pass === 0 ? smoothGrid : bgGrid;
    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= gridH) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= gridW) continue;
            sum += src[ny * gridW + nx];
            cnt++;
          }
        }
        dst[gy * gridW + gx] = sum / Math.max(1, cnt);
      }
    }
  }

  // 2. Apply shadow-aware paper normalization & gentle dark-ink contrast preservation
  const targetPaper = 249;
  const invTileW = gridW / width;
  const invTileH = gridH / height;

  for (let y = 0; y < height; y++) {
    const fy = Math.max(0, Math.min(gridH - 1.001, (y + 0.5) * invTileH - 0.5));
    const gy0 = Math.floor(fy);
    const gy1 = Math.min(gridH - 1, gy0 + 1);
    const ty = fy - gy0;
    const rowOff = y * width;

    for (let x = 0; x < width; x++) {
      const fx = Math.max(0, Math.min(gridW - 1.001, (x + 0.5) * invTileW - 0.5));
      const gx0 = Math.floor(fx);
      const gx1 = Math.min(gridW - 1, gx0 + 1);
      const tx = fx - gx0;

      const localBg =
        bgGrid[gy0 * gridW + gx0] * (1 - tx) * (1 - ty) +
        bgGrid[gy0 * gridW + gx1] * tx * (1 - ty) +
        bgGrid[gy1 * gridW + gx0] * (1 - tx) * ty +
        bgGrid[gy1 * gridW + gx1] * tx * ty;

      const idx = (rowOff + x) * 4;
      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      // Normalize illumination smoothly (clamped gain <= 1.55 so dark ink/pencil isn't blown out)
      const gain = Math.min(1.55, Math.max(1.0, targetPaper / Math.max(110, localBg)));
      r = Math.min(255, r * gain);
      g = Math.min(255, g * gain);
      b = Math.min(255, b * gain);

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      // Gentle clean-paper whitening ONLY for bright low-chroma background pixels (>226)
      // Preserves faint pencil marks (lum 140..220), light table shading, checkboxes & blue ink!
      if (lum > 226 && chroma < 22) {
        const lift = 1 + ((lum - 226) / 29) * 0.08;
        r = Math.min(255, r * lift);
        g = Math.min(255, g * lift);
        b = Math.min(255, b * lift);
      } else if (lum < 145) {
        // Subtle ink deepening while keeping chromatic hue ratios intact (blue signatures stay crisp blue!)
        const darken = 0.88 + (lum / 145) * 0.12;
        r *= darken;
        g *= darken;
        b *= darken;
      }

      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  // 3. Restrained 3x3 unsharp mask on luminance for crisp 7pt print & checkboxes
  const lumBuf = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    lumBuf[i] = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }

  const amount = 0.22;
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const blur =
        (lumBuf[i - width - 1] +
          lumBuf[i - width] * 2 +
          lumBuf[i - width + 1] +
          lumBuf[i - 1] * 2 +
          lumBuf[i] * 4 +
          lumBuf[i + 1] * 2 +
          lumBuf[i + width - 1] +
          lumBuf[i + width] * 2 +
          lumBuf[i + width + 1]) /
        16;
      const detail = lumBuf[i] - blur;
      if (Math.abs(detail) < 3) continue; // ignore smooth paper noise
      const delta = Math.round(detail * amount);
      const idx = i * 4;
      data[idx] = Math.max(0, Math.min(255, data[idx] + delta));
      data[idx + 1] = Math.max(0, Math.min(255, data[idx + 1] + delta));
      data[idx + 2] = Math.max(0, Math.min(255, data[idx + 2] + delta));
    }
  }
}

export function applyReadabilityEnhancement(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyReadabilityEnhancementToRgba(imgData.data, canvas.width, canvas.height);
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Generates a compact thumbnail Blob (~180px wide, ~5-8 KB) for memory-safe 80-page organizer strips.
 */
export async function createThumbnailBlob(
  sourceCanvas: HTMLCanvasElement,
  thumbWidth = 180,
  quality = 0.72
): Promise<Blob> {
  const w = Math.max(40, Math.min(thumbWidth, sourceCanvas.width));
  const h = Math.max(40, Math.round((sourceCanvas.height / Math.max(1, sourceCanvas.width)) * w));
  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = w;
  thumbCanvas.height = h;
  const ctx = thumbCanvas.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
  }
  const blob = await canvasToJpegBlob(thumbCanvas, quality);
  thumbCanvas.width = 0;
  thumbCanvas.height = 0;
  return blob;
}

/**
 * Promise wrapper around `canvas.toBlob` with dataURL fallback for older WebViews.
 */
export function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            resolve(dataUrlToBlob(canvas.toDataURL("image/jpeg", quality)));
          }
        },
        "image/jpeg",
        quality
      );
    } else {
      resolve(dataUrlToBlob(canvas.toDataURL("image/jpeg", quality)));
    }
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const header = parts[0] || "";
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(parts.length > 1 ? parts[1] : parts[0]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Rotates a canvas clockwise by 90, 180, or 270 degrees.
 */
export function rotateCanvas(canvas: HTMLCanvasElement, angleDegrees = 90): HTMLCanvasElement {
  const normAngle = ((angleDegrees % 360) + 360) % 360;
  if (normAngle === 0) return canvas;

  const is90or270 = normAngle === 90 || normAngle === 270;
  const rotated = document.createElement("canvas");
  rotated.width = is90or270 ? canvas.height : canvas.width;
  rotated.height = is90or270 ? canvas.width : canvas.height;

  const ctx = rotated.getContext("2d");
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  ctx.translate(rotated.width / 2, rotated.height / 2);
  ctx.rotate((normAngle * Math.PI) / 180);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

  return rotated;
}

export function rotateCanvas90(canvas: HTMLCanvasElement): HTMLCanvasElement {
  return rotateCanvas(canvas, 90);
}

/**
 * Automatically orients an image so it is upright portrait (height >= width).
 */
export function autoOrientPortrait(canvas: HTMLCanvasElement): HTMLCanvasElement {
  if (canvas.width > canvas.height) {
    return rotateCanvas(canvas, 90);
  }
  return canvas;
}
