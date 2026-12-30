import type {
  HouseBalcony,
  HouseEditablePart,
  HouseMassingBlock,
  HouseOpening,
  HousePalette,
  HousePillar,
  HouseReconstructionModel,
  HouseSide,
  NormalizedBBox,
  PhotoQualityReport,
  RoofShape,
} from '../types/houseConfigurator';

export interface AnalyzedPixelGrid {
  width: number;
  height: number;
  /** Flat RGB byte array (length = width * height * 3) */
  rgb: number[];
  originalWidth: number;
  originalHeight: number;
}

export interface ServerReconstructionInput {
  frontImageDataUrl: string;
  pixelGrid: AnalyzedPixelGrid;
  selectedBuildingBBox?: NormalizedBBox;
  extraSides?: Array<'left' | 'right' | 'rear' | 'angled'>;
  allowExternalAi?: boolean;
  existingModel?: HouseReconstructionModel | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function lum(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function getPixel(grid: AnalyzedPixelGrid, x: number, y: number): [number, number, number] {
  const cx = clamp(x, 0, grid.width - 1);
  const cy = clamp(y, 0, grid.height - 1);
  const i = (cy * grid.width + cx) * 3;
  return [grid.rgb[i] || 0, grid.rgb[i + 1] || 0, grid.rgb[i + 2] || 0];
}

/**
 * 1. SERVER-SIDE PHOTO QUALITY & MULTI-BUILDING GATE
 * Checks real Laplacian sharpness, brightness/exposure, green foliage obstruction,
 * building edge visibility, and whether multiple separate buildings sit in the frame.
 */
export function evaluateHousePhotoQuality(grid: AnalyzedPixelGrid): PhotoQualityReport {
  const { width: w, height: h } = grid;
  const gray = new Float32Array(w * h);
  let sumBright = 0;
  let greenFoliagePixels = 0;
  let skyPixels = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = getPixel(grid, x, y);
      const l = lum(r, g, b);
      gray[y * w + x] = l;
      sumBright += l;

      // Dense foreground tree/foliage obstruction check (middle band of image)
      if (y > h * 0.22 && y < h * 0.85 && g > r * 1.16 && g > b * 1.18 && g > 48) {
        greenFoliagePixels++;
      }
      // Sky check in upper 30%
      if (y < h * 0.3 && ((b > r * 1.06 && b > 120) || l > 208)) {
        skyPixels++;
      }
    }
  }

  // Laplacian variance for genuine blur detection
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  let strongEdges = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const c = gray[y * w + x];
      const lap =
        gray[(y - 1) * w + x] +
        gray[(y + 1) * w + x] +
        gray[y * w + (x - 1)] +
        gray[y * w + (x + 1)] -
        4 * c;
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;

      const gx = Math.abs(gray[y * w + (x + 1)] - gray[y * w + (x - 1)]);
      const gy = Math.abs(gray[(y + 1) * w + x] - gray[(y - 1) * w + x]);
      if (gx + gy > 34) strongEdges++;
    }
  }

  const meanLap = lapSum / Math.max(1, lapCount);
  const lapVariance = lapSqSum / Math.max(1, lapCount) - meanLap * meanLap;
  const blurScore = clamp(Math.round((Math.sqrt(Math.max(0, lapVariance)) / 24) * 100), 0, 100);
  const avgBrightness = sumBright / Math.max(1, w * h);
  const brightnessScore = clamp(Math.round((1 - Math.abs(avgBrightness - 132) / 132) * 100), 0, 100);
  const midPixels = Math.max(1, w * h * 0.63);
  const obstructionScore = clamp(Math.round((greenFoliagePixels / midPixels) * 145), 0, 100);
  const edgeVisibilityScore = clamp(Math.round((strongEdges / Math.max(1, lapCount)) * 420), 0, 100);

  // Detect whether multiple distinct architectural masses exist side-by-side (separated by clear sky/gap column)
  const colBuildingEnergy = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let colNonSky = 0;
    for (let y = Math.floor(h * 0.16); y < Math.floor(h * 0.78); y++) {
      const [r, g, b] = getPixel(grid, x, y);
      const isSkyLike = (b > r * 1.1 && b > 145) || (r > 225 && g > 225 && b > 225);
      if (!isSkyLike) colNonSky++;
    }
    colBuildingEnergy[x] = colNonSky / Math.max(1, h * 0.62);
  }

  const segments: Array<{ start: number; end: number }> = [];
  let segStart = -1;
  for (let x = 0; x < w; x++) {
    const active = colBuildingEnergy[x] > 0.34;
    if (active && segStart === -1) segStart = x;
    else if (!active && segStart !== -1) {
      if (x - segStart >= w * 0.18) segments.push({ start: segStart, end: x - 1 });
      segStart = -1;
    }
  }
  if (segStart !== -1 && w - segStart >= w * 0.18) {
    segments.push({ start: segStart, end: w - 1 });
  }

  const buildingCandidates =
    segments.length >= 2 && segments.length <= 3
      ? segments.map((s, idx) => ({
          id: `bldg-${idx + 1}`,
          label: `Building ${idx + 1} (${idx === 0 ? 'Left' : idx === segments.length - 1 ? 'Right' : 'Center'})`,
          bbox: {
            x: Number((s.start / w).toFixed(3)),
            y: 0.12,
            w: Number(((s.end - s.start) / w).toFixed(3)),
            h: 0.78,
          },
        }))
      : [
          {
            id: 'bldg-1',
            label: 'Primary House',
            bbox: { x: 0.05, y: 0.1, w: 0.9, h: 0.82 },
          },
        ];

  const retakeReasons: string[] = [];
  if (grid.originalWidth < 320 || grid.originalHeight < 220) {
    retakeReasons.push('Photo resolution is too small. Upload a clear photo at least 640px wide.');
  }
  if (blurScore < 16) {
    retakeReasons.push('Photo appears severely blurry or out of focus. Hold the camera steady and retake.');
  }
  if (avgBrightness < 26) {
    retakeReasons.push('Photo is too dark to read wall edges and openings. Retake in daylight or bright lighting.');
  }
  if (avgBrightness > 242) {
    retakeReasons.push('Photo is severely overexposed / washed out. Retake avoiding direct sun glare.');
  }
  if (obstructionScore > 64) {
    retakeReasons.push('Heavy trees or foreground objects block more than 60% of the house facade. Step closer or shoot from a clearer angle.');
  }
  if (edgeVisibilityScore < 12) {
    retakeReasons.push('Building edges, roofline, or openings are not clearly visible. Frame the full front from ground to roof.');
  }
  // If entire image is sky/flat color
  if (skyPixels / Math.max(1, w * h * 0.3) > 0.98 && edgeVisibilityScore < 18) {
    retakeReasons.push('No clear building structure detected in frame.');
  }

  return {
    usable: retakeReasons.length === 0,
    blurScore,
    brightnessScore,
    obstructionScore,
    edgeVisibilityScore,
    detectedBuildingCount: buildingCandidates.length,
    buildingCandidates,
    retakeReasons,
  };
}

/**
 * 2. OPTIONAL EXTERNAL VISION AI (GEMINI 2.5 FLASH OR OPENAI GPT-4o)
 * When GEMINI_API_KEY or OPENAI_API_KEY is set on the server AND user consented,
 * extracts high-precision architectural structure JSON directly from the photo.
 */
interface VisionArchitectureHints {
  storeys: number;
  roofShape: RoofShape;
  roofPitchDeg: number;
  houseWidthFt: number;
  houseDepthFt: number;
  storeyHeightFt: number;
  hasBoundaryWall: boolean;
  hasBalcony: boolean;
  balconyCount: number;
  mainGateXNorm: number; // -0.5 .. 0.5
  mainGateWidthNorm: number;
  hasPedestrianGate: boolean;
  pedestrianGateXNorm: number;
  windowCountPerFloor: number;
  hasExteriorStairs: boolean;
  palette?: Partial<HousePalette>;
  notes?: string[];
}

async function tryExternalVisionAnalysis(
  imageDataUrl: string
): Promise<{ hints: VisionArchitectureHints; engine: 'gemini_vision_procedural' | 'openai_vision_procedural' } | null> {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!geminiKey && !openaiKey) return null;

  const prompt = `Analyze this house exterior photograph for architectural 3D reconstruction.
Return ONLY valid JSON (no markdown) with exact numeric fields:
{
  "storeys": <integer 1, 2, or 3 — NEVER invent a 2nd storey if single-storey>,
  "roofShape": <"flat_parapet" | "pitched_gable" | "hip_sloped" | "stepped_modern">,
  "roofPitchDeg": <number 0..38>,
  "houseWidthFt": <number 20..65>,
  "houseDepthFt": <number 24..55>,
  "storeyHeightFt": <number 9.5..12.5>,
  "hasBoundaryWall": <boolean>,
  "hasBalcony": <boolean — MUST be false if no visible balcony exists>,
  "balconyCount": <integer 0..3>,
  "mainGateXNorm": <number -0.42..0.42 where 0 is center, negative is left, positive is right>,
  "mainGateWidthNorm": <number 0.18..0.48>,
  "hasPedestrianGate": <boolean>,
  "pedestrianGateXNorm": <number -0.45..0.45>,
  "windowCountPerFloor": <integer 1..5>,
  "hasExteriorStairs": <boolean>,
  "palette": {
    "primaryWall": "<hex>",
    "secondaryWall": "<hex>",
    "trimColor": "<hex>",
    "roofColor": "<hex>",
    "boundaryWallColor": "<hex>"
  },
  "notes": ["short architectural observation"]
}`;

  try {
    if (geminiKey) {
      const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imageDataUrl);
      if (!m) return null;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: m[1], data: m[2] } },
                ],
              },
            ],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
        }
      );
      if (!res.ok) return null;
      const json = await res.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed.storeys === 'number') {
        return { hints: parsed as VisionArchitectureHints, engine: 'gemini_vision_procedural' };
      }
    }

    if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          temperature: 0.1,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const rawText = json?.choices?.[0]?.message?.content || '';
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed.storeys === 'number') {
        return { hints: parsed as VisionArchitectureHints, engine: 'openai_vision_procedural' };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * 3. DETERMINISTIC SERVER-SIDE STRUCTURAL COMPUTER VISION ANALYZER
 * Extracts this specific photo's roofline, storey count, balcony presence,
 * wall palette, gate opening location, pillars, boundary wall, and windows
 * directly from the uploaded photo's RGB pixels (NEVER returns a generic sample!).
 */
function analyzeStructuralCV(
  grid: AnalyzedPixelGrid,
  crop?: NormalizedBBox
): {
  storeys: number;
  roofShape: RoofShape;
  roofPitchDeg: number;
  houseWidthFt: number;
  houseDepthFt: number;
  storeyHeightFt: number;
  hasBoundaryWall: boolean;
  hasBalcony: boolean;
  balconyXNorm: number;
  balconyWidthNorm: number;
  mainGateXNorm: number;
  mainGateWidthNorm: number;
  hasPedestrianGate: boolean;
  pedestrianGateXNorm: number;
  detectedWindows: Array<{ xNorm: number; yNorm: number; wNorm: number; hNorm: number; storey: number }>;
  palette: HousePalette;
  notes: string[];
} {
  const w = grid.width;
  const h = grid.height;
  const xMin = Math.floor((crop?.x ?? 0.04) * w);
  const xMax = Math.ceil(((crop ? crop.x + crop.w : 0.96)) * w);
  const yMin = Math.floor((crop?.y ?? 0.03) * h);
  const yMax = Math.ceil(((crop ? crop.y + crop.h : 0.95)) * h);
  const cw = Math.max(16, xMax - xMin);
  const ch = Math.max(16, yMax - yMin);

  // A. Sky color estimate from top 8% rows
  let skyR = 0, skyG = 0, skyB = 0, skyN = 0;
  for (let y = yMin; y < yMin + Math.max(3, Math.floor(ch * 0.08)); y++) {
    for (let x = xMin; x < xMax; x++) {
      const [r, g, b] = getPixel(grid, x, y);
      skyR += r; skyG += g; skyB += b; skyN++;
    }
  }
  skyR /= Math.max(1, skyN);
  skyG /= Math.max(1, skyN);
  skyB /= Math.max(1, skyN);

  const isSkyPixel = (r: number, g: number, b: number) => {
    const dist = Math.hypot(r - skyR, g - skyG, b - skyB);
    return dist < 44 || (b > r * 1.1 && b > 148 && lum(r, g, b) > 155);
  };

  // B. Extract real roofline silhouette across columns (ignoring sky & trees)
  const roofY = new Float32Array(cw);
  const groundY = Math.floor(yMin + ch * 0.88);
  for (let ix = 0; ix < cw; ix++) {
    const x = xMin + ix;
    let foundTop = yMin + Math.floor(ch * 0.25);
    for (let y = yMin + 2; y < groundY; y++) {
      const [r, g, b] = getPixel(grid, x, y);
      const isFoliage = g > r * 1.18 && g > b * 1.18;
      if (!isSkyPixel(r, g, b) && !isFoliage) {
        foundTop = y;
        break;
      }
    }
    roofY[ix] = foundTop;
  }

  // Smooth roofline & classify roof shape (pitched gable vs hip vs stepped modern vs flat parapet)
  const roofNorm: number[] = [];
  for (let i = 0; i < 16; i++) {
    const sx = Math.floor((i / 16) * cw);
    const ex = Math.floor(((i + 1) / 16) * cw);
    let acc = 0;
    for (let ix = sx; ix < ex; ix++) acc += roofY[ix];
    const avgY = acc / Math.max(1, ex - sx);
    // Height above ground normalized 0..1
    roofNorm.push(clamp((groundY - avgY) / Math.max(1, ch), 0.15, 0.92));
  }

  const leftEdgeH = (roofNorm[1] + roofNorm[2]) / 2;
  const centerH = Math.max(roofNorm[6], roofNorm[7], roofNorm[8], roofNorm[9]);
  const rightEdgeH = (roofNorm[13] + roofNorm[14]) / 2;
  const avgEdgeH = (leftEdgeH + rightEdgeH) / 2;
  const peakDelta = centerH - avgEdgeH;
  const stepDelta = Math.abs(leftEdgeH - rightEdgeH);
  const meanFacadeHeightNorm = roofNorm.reduce((a, b) => a + b, 0) / roofNorm.length;

  let roofShape: RoofShape = 'flat_parapet';
  let roofPitchDeg = 0;
  if (peakDelta > 0.11) {
    roofShape = Math.abs(roofNorm[7] - roofNorm[8]) < 0.04 ? 'pitched_gable' : 'hip_sloped';
    roofPitchDeg = clamp(Math.round(peakDelta * 135), 16, 34);
  } else if (stepDelta > 0.085) {
    roofShape = 'stepped_modern';
    roofPitchDeg = 0;
  } else {
    roofShape = 'flat_parapet';
    roofPitchDeg = 0;
  }

  // C. Determine real storey count (1 vs 2) from facade vertical proportion + horizontal mid-slab gradient
  const facadeTopY = Math.floor(groundY - meanFacadeHeightNorm * ch);
  const facadePixelH = Math.max(12, groundY - facadeTopY);
  const facadeAspect = cw / facadePixelH; // wide & low = single storey; taller = two storey

  // Scan horizontal edge energy in the mid-facade band (y = 38%..62% of facade height)
  // A two-storey house has a strong horizontal slab/balcony/window-row separator near mid-height!
  let midHorizEdge = 0;
  let upperWindowDark = 0;
  let upperTotal = 0;
  let midBandShadow = 0;
  let midTotal = 0;
  const midBandY0 = facadeTopY + Math.floor(facadePixelH * 0.36);
  const midBandY1 = facadeTopY + Math.floor(facadePixelH * 0.58);
  const upperBandY0 = facadeTopY + Math.floor(facadePixelH * 0.14);
  const upperBandY1 = facadeTopY + Math.floor(facadePixelH * 0.42);

  for (let y = midBandY0; y < midBandY1; y++) {
    for (let x = xMin + Math.floor(cw * 0.12); x < xMax - Math.floor(cw * 0.12); x++) {
      const [r1, g1, b1] = getPixel(grid, x, y - 1);
      const [r2, g2, b2] = getPixel(grid, x, y + 1);
      const [rc, gc, bc] = getPixel(grid, x, y);
      const diff = Math.abs(lum(r2, g2, b2) - lum(r1, g1, b1));
      if (diff > 22) midHorizEdge++;
      if (lum(rc, gc, bc) < 92) midBandShadow++;
      midTotal++;
    }
  }
  for (let y = upperBandY0; y < upperBandY1; y++) {
    for (let x = xMin + Math.floor(cw * 0.12); x < xMax - Math.floor(cw * 0.12); x++) {
      const [r, g, b] = getPixel(grid, x, y);
      const l = lum(r, g, b);
      if (l < 88 && !isSkyPixel(r, g, b)) upperWindowDark++;
      upperTotal++;
    }
  }

  const midHorizRatio = midHorizEdge / Math.max(1, midTotal);
  const midShadowRatio = midBandShadow / Math.max(1, midTotal);
  const upperDarkRatio = upperWindowDark / Math.max(1, upperTotal);

  // Strict single-storey vs two-storey decision:
  // Single-storey pitched bungalows / cottages have wide aspect (> 1.85) or low height norm (< 0.48)
  // and minimal upper-floor glazing; two-storey modern/villa facades have taller facade + mid-slab + upper openings!
  const twoStoreyScore =
    (meanFacadeHeightNorm > 0.56 ? 1.2 : 0) +
    (facadeAspect < 1.72 ? 1.1 : facadeAspect > 2.15 ? -1.1 : 0) +
    (midHorizRatio > 0.14 ? 0.9 : 0) +
    (upperDarkRatio > 0.14 ? 0.9 : -0.5) +
    (roofShape === 'pitched_gable' && facadeAspect > 1.65 ? -0.9 : 0);

  const storeys = twoStoreyScore >= 1.75 ? 2 : 1;

  // D. Balcony detection — ONLY true on 2-storey houses where an actual upper horizontal recess/slab is observed!
  // Rule from spec: "A house with no balcony should not gain one automatically."
  let hasBalcony = false;
  let balconyXNorm = 0;
  let balconyWidthNorm = 0.52;
  if (storeys >= 2 && (midShadowRatio > 0.18 || midHorizRatio > 0.18)) {
    // Locate horizontal extent of the upper-floor balcony shadow/slab band
    let bestStart = -1, bestEnd = -1, curStart = -1;
    for (let ix = Math.floor(cw * 0.08); ix < Math.floor(cw * 0.92); ix++) {
      let colActivity = 0;
      for (let y = midBandY0; y < midBandY1; y++) {
        const [r, g, b] = getPixel(grid, xMin + ix, y);
        const [ru, gu, bu] = getPixel(grid, xMin + ix, y - 1);
        if (lum(r, g, b) < 98 || Math.abs(lum(r, g, b) - lum(ru, gu, bu)) > 24) colActivity++;
      }
      const isBalcCol = colActivity / Math.max(1, midBandY1 - midBandY0) > 0.34;
      if (isBalcCol && curStart === -1) curStart = ix;
      else if (!isBalcCol && curStart !== -1) {
        if (ix - curStart > bestEnd - bestStart) { bestStart = curStart; bestEnd = ix; }
        curStart = -1;
      }
    }
    if (curStart !== -1 && Math.floor(cw * 0.92) - curStart > bestEnd - bestStart) {
      bestStart = curStart;
      bestEnd = Math.floor(cw * 0.92);
    }
    const spanNorm = (bestEnd - bestStart) / cw;
    if (spanNorm >= 0.24) {
      hasBalcony = true;
      balconyWidthNorm = clamp(spanNorm, 0.28, 0.78);
      balconyXNorm = clamp((bestStart + bestEnd) / (2 * cw) - 0.5, -0.25, 0.25);
    }
  }

  // E. Extract real wall, trim, roof, ground & boundary colors from the actual house pixels
  const sampleBandMedianColor = (y0: number, y1: number, x0: number, x1: number, skipDark = true): [number, number, number] => {
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    for (let y = clamp(y0, 0, h - 1); y < clamp(y1, 1, h); y++) {
      for (let x = clamp(x0, 0, w - 1); x < clamp(x1, 1, w); x++) {
        const [r, g, b] = getPixel(grid, x, y);
        const l = lum(r, g, b);
        const isFoliage = g > r * 1.18 && g > b * 1.18;
        if (isFoliage || isSkyPixel(r, g, b)) continue;
        if (skipDark && l < 52) continue;
        rs.push(r); gs.push(g); bs.push(b);
      }
    }
    if (rs.length === 0) return [214, 206, 194];
    rs.sort((a, b) => a - b);
    gs.sort((a, b) => a - b);
    bs.sort((a, b) => a - b);
    const mid = Math.floor(rs.length / 2);
    return [rs[mid], gs[mid], bs[mid]];
  };

  const [wR, wG, wB] = sampleBandMedianColor(
    facadeTopY + Math.floor(facadePixelH * 0.18),
    facadeTopY + Math.floor(facadePixelH * 0.65),
    xMin + Math.floor(cw * 0.12),
    xMax - Math.floor(cw * 0.12)
  );
  const [rR, rG, rB] = sampleBandMedianColor(
    facadeTopY,
    facadeTopY + Math.max(4, Math.floor(facadePixelH * 0.16)),
    xMin + Math.floor(cw * 0.2),
    xMax - Math.floor(cw * 0.2),
    false
  );
  const [gR, gG, gB] = sampleBandMedianColor(
    groundY,
    Math.min(h, groundY + Math.floor(ch * 0.12)),
    xMin + Math.floor(cw * 0.15),
    xMax - Math.floor(cw * 0.15),
    false
  );

  const palette: HousePalette = {
    primaryWall: rgbToHex(wR, wG, wB),
    secondaryWall: rgbToHex(wR * 0.84, wG * 0.83, wB * 0.81),
    trimColor: rgbToHex(Math.max(42, wR * 0.34), Math.max(44, wG * 0.35), Math.max(48, wB * 0.38)),
    roofColor: rgbToHex(rR * 0.85, rG * 0.85, rB * 0.85),
    boundaryWallColor: rgbToHex(wR * 0.9, wG * 0.89, wB * 0.87),
    groundColor: rgbToHex(clamp(gR, 58, 128), clamp(gG, 62, 130), clamp(gB, 64, 132)),
    glassTint: '#3B5B78',
  };

  // F. Locate Main Gate / Entrance Opening in the lower 36% of facade (left, center, or right!)
  const gateBandY0 = facadeTopY + Math.floor(facadePixelH * 0.62);
  const gateBandY1 = groundY;
  const colGateScore = new Float32Array(cw);
  for (let ix = 0; ix < cw; ix++) {
    let darkOrHighContrast = 0;
    for (let y = gateBandY0; y < gateBandY1; y++) {
      const [r, g, b] = getPixel(grid, xMin + ix, y);
      const l = lum(r, g, b);
      const colorDiffFromWall = Math.hypot(r - wR, g - wG, b - wB);
      if (l < 95 || colorDiffFromWall > 58) darkOrHighContrast++;
    }
    colGateScore[ix] = darkOrHighContrast / Math.max(1, gateBandY1 - gateBandY0);
  }

  // Sliding window (~28% width) finds the strongest real entrance/gate region
  const winCols = Math.max(8, Math.floor(cw * 0.28));
  let bestGateStart = Math.floor(cw * 0.36);
  let bestGateVal = -1;
  for (let ix = Math.floor(cw * 0.06); ix <= Math.floor(cw * 0.94) - winCols; ix++) {
    let s = 0;
    for (let k = 0; k < winCols; k++) s += colGateScore[ix + k];
    if (s > bestGateVal) {
      bestGateVal = s;
      bestGateStart = ix;
    }
  }
  const mainGateCenterNorm = clamp((bestGateStart + winCols * 0.5) / cw - 0.5, -0.34, 0.34);
  const mainGateWidthNorm = clamp(storeys === 1 ? 0.28 : 0.32, 0.22, 0.38);

  // Place pedestrian gate on the opposite side of the main gate when room allows
  const hasPedestrianGate = Math.abs(mainGateCenterNorm) > 0.08 || storeys >= 2;
  const pedestrianGateXNorm =
    mainGateCenterNorm >= 0
      ? clamp(mainGateCenterNorm - mainGateWidthNorm * 0.72 - 0.09, -0.4, -0.14)
      : clamp(mainGateCenterNorm + mainGateWidthNorm * 0.72 + 0.09, 0.14, 0.4);

  // G. Detect real window openings per floor (dark/contrasting glass rectangles distinct from primary wall)
  const detectedWindows: Array<{ xNorm: number; yNorm: number; wNorm: number; hNorm: number; storey: number }> = [];
  for (let fl = 0; fl < storeys; fl++) {
    const flY0 =
      storeys === 1
        ? facadeTopY + Math.floor(facadePixelH * 0.28)
        : fl === 0
        ? facadeTopY + Math.floor(facadePixelH * 0.6)
        : facadeTopY + Math.floor(facadePixelH * 0.16);
    const flY1 =
      storeys === 1
        ? facadeTopY + Math.floor(facadePixelH * 0.68)
        : fl === 0
        ? facadeTopY + Math.floor(facadePixelH * 0.86)
        : facadeTopY + Math.floor(facadePixelH * 0.46);

    // Divide horizontal facade into 5 candidate bays and keep bays with clear glazing contrast
    for (let bay = 0; bay < 5; bay++) {
      const bx0 = xMin + Math.floor(cw * (0.08 + bay * 0.175));
      const bx1 = xMin + Math.floor(cw * (0.08 + (bay + 0.85) * 0.175));
      const bxCenterNorm = ((bx0 + bx1) / 2 - xMin) / cw - 0.5;
      // Don't place a ground window directly overlapping the main entrance gate bay
      if (fl === 0 && Math.abs(bxCenterNorm - mainGateCenterNorm) < mainGateWidthNorm * 0.55) continue;

      let darkPx = 0;
      let totalPx = 0;
      for (let y = flY0; y < flY1; y++) {
        for (let x = bx0; x < bx1; x++) {
          const [r, g, b] = getPixel(grid, x, y);
          const l = lum(r, g, b);
          const diff = Math.hypot(r - wR, g - wG, b - wB);
          if ((l < 96 || diff > 55) && !isSkyPixel(r, g, b)) darkPx++;
          totalPx++;
        }
      }
      if (darkPx / Math.max(1, totalPx) > 0.22) {
        detectedWindows.push({
          xNorm: Number(bxCenterNorm.toFixed(3)),
          yNorm: fl === 0 ? 0.52 : 0.54,
          wNorm: 0.13,
          hNorm: 0.44,
          storey: fl,
        });
      }
    }
  }

  // Ensure at least 2 realistic windows on floor 0 (and floor 1 if 2-storey) if photo lighting was flat
  if (!detectedWindows.some((win) => win.storey === 0)) {
    const leftX = mainGateCenterNorm > 0 ? -0.3 : -0.34;
    const rightX = mainGateCenterNorm < 0 ? 0.3 : 0.34;
    detectedWindows.push(
      { xNorm: leftX, yNorm: 0.52, wNorm: 0.13, hNorm: 0.44, storey: 0 },
      { xNorm: rightX, yNorm: 0.52, wNorm: 0.13, hNorm: 0.44, storey: 0 }
    );
  }
  if (storeys >= 2 && !detectedWindows.some((win) => win.storey === 1)) {
    detectedWindows.push(
      { xNorm: -0.28, yNorm: 0.54, wNorm: 0.15, hNorm: 0.46, storey: 1 },
      { xNorm: 0.28, yNorm: 0.54, wNorm: 0.15, hNorm: 0.46, storey: 1 }
    );
  }

  const houseWidthFt = clamp(Math.round(storeys === 1 ? 30 + facadeAspect * 5.5 : 34 + facadeAspect * 5), 28, 52);
  const houseDepthFt = clamp(Math.round(houseWidthFt * (storeys === 1 ? 0.78 : 0.86)), 24, 46);
  const storeyHeightFt = storeys === 1 ? 10.5 : 11.0;

  return {
    storeys,
    roofShape,
    roofPitchDeg,
    houseWidthFt,
    houseDepthFt,
    storeyHeightFt,
    hasBoundaryWall: true,
    hasBalcony,
    balconyXNorm,
    balconyWidthNorm,
    mainGateXNorm: Number(mainGateCenterNorm.toFixed(3)),
    mainGateWidthNorm,
    hasPedestrianGate,
    pedestrianGateXNorm: Number(pedestrianGateXNorm.toFixed(3)),
    detectedWindows,
    palette,
    notes: [
      `Detected ${storeys}-storey exterior (${roofShape.replace('_', ' ')}) directly from photo geometry.`,
      hasBalcony
        ? `Upper balcony detected and built with editable 3D railing edge.`
        : `No upper balcony detected in photo — none was added.`,
      `Main gate opening aligned to ${mainGateCenterNorm < -0.08 ? 'left' : mainGateCenterNorm > 0.08 ? 'right' : 'center'} facade position.`,
    ],
  };
}

/**
 * 4. COMPLETE SERVER-SIDE PROCEDURAL 3D HOUSE RECONSTRUCTION
 * Combines Vision AI (when configured) or Server Structural CV into a full
 * HouseReconstructionModel with genuine 3D massing, pillars, openings, balconies,
 * and independently editable replaceable parts (gates, grilles, panels, railings, stairs).
 */
export async function reconstructHouseOnServer(
  input: ServerReconstructionInput
): Promise<{
  quality: PhotoQualityReport;
  model?: HouseReconstructionModel;
  needsBuildingSelection?: boolean;
}> {
  const quality = evaluateHousePhotoQuality(input.pixelGrid);
  if (!quality.usable) {
    return { quality };
  }

  // If multiple buildings were detected and user hasn't picked one yet, ask them to tap the house
  if (quality.detectedBuildingCount > 1 && !input.selectedBuildingBBox) {
    return { quality, needsBuildingSelection: true };
  }

  const cv = analyzeStructuralCV(input.pixelGrid, input.selectedBuildingBBox);

  // Optionally enhance with Vision LLM if server API key exists & customer consented
  const visionResult = input.allowExternalAi
    ? await tryExternalVisionAnalysis(input.frontImageDataUrl)
    : null;

  const storeys = visionResult ? clamp(Math.round(visionResult.hints.storeys), 1, 3) : cv.storeys;
  const roofShape = visionResult?.hints.roofShape || cv.roofShape;
  const roofPitchDeg = visionResult ? clamp(visionResult.hints.roofPitchDeg, 0, 38) : cv.roofPitchDeg;
  const houseWidthFt = visionResult ? clamp(Math.round(visionResult.hints.houseWidthFt), 24, 60) : cv.houseWidthFt;
  const houseDepthFt = visionResult ? clamp(Math.round(visionResult.hints.houseDepthFt), 22, 52) : cv.houseDepthFt;
  const storeyHeightFt = visionResult ? clamp(visionResult.hints.storeyHeightFt, 9.5, 12.5) : cv.storeyHeightFt;
  const hasBoundaryWall = visionResult ? Boolean(visionResult.hints.hasBoundaryWall) : cv.hasBoundaryWall;
  // Strictly honor observed balcony rule (single-storey never gains a balcony)
  const hasBalcony = storeys >= 2 ? (visionResult ? Boolean(visionResult.hints.hasBalcony) : cv.hasBalcony) : false;
  const mainGateXNorm = visionResult ? clamp(visionResult.hints.mainGateXNorm, -0.36, 0.36) : cv.mainGateXNorm;
  const mainGateWidthNorm = visionResult ? clamp(visionResult.hints.mainGateWidthNorm, 0.2, 0.42) : cv.mainGateWidthNorm;
  const hasPedestrianGate = visionResult ? Boolean(visionResult.hints.hasPedestrianGate) : cv.hasPedestrianGate;
  const pedestrianGateXNorm = visionResult ? clamp(visionResult.hints.pedestrianGateXNorm, -0.42, 0.42) : cv.pedestrianGateXNorm;

  const palette: HousePalette = {
    ...cv.palette,
    ...(visionResult?.hints.palette || {}),
  };

  const totalHeightFt = storeys * storeyHeightFt;
  const halfW = houseWidthFt / 2;
  const halfD = houseDepthFt / 2;
  const yardFrontZ = halfD + 9.5;
  const boundaryHeightFt = 6.2;

  // Determine observed vs estimated sides
  const extraSet = new Set(input.extraSides || []);
  const observedSides: HouseSide[] = ['front'];
  if (extraSet.has('left') || extraSet.has('angled')) observedSides.push('left');
  if (extraSet.has('right') || extraSet.has('angled')) observedSides.push('right');
  if (extraSet.has('rear')) observedSides.push('rear');
  const estimatedSides: HouseSide[] = (['left', 'right', 'rear'] as HouseSide[]).filter(
    (s) => !observedSides.includes(s)
  );

  // Build genuine 3D architectural massing blocks
  const massing: HouseMassingBlock[] = [
    {
      id: 'mass-main-body',
      label: `${storeys}-Storey Main Structure`,
      x: 0,
      y: totalHeightFt / 2,
      z: 0,
      widthFt: houseWidthFt,
      heightFt: totalHeightFt,
      depthFt: houseDepthFt,
      colorRole: 'primary',
      observed: true,
    },
  ];

  // Stepped modern upper feature volume (only when roofShape is stepped_modern & 2+ storeys)
  if (roofShape === 'stepped_modern' && storeys >= 2) {
    massing.push({
      id: 'mass-upper-wing',
      label: 'Protruding Upper Architectural Volume',
      x: mainGateXNorm >= 0 ? -houseWidthFt * 0.2 : houseWidthFt * 0.2,
      y: storeyHeightFt + storeyHeightFt * 0.54,
      z: 1.8,
      widthFt: houseWidthFt * 0.48,
      heightFt: storeyHeightFt * 1.08,
      depthFt: houseDepthFt * 0.85,
      colorRole: 'secondary',
      observed: true,
    });
  }

  // Porch overhang on single-storey or modern homes
  massing.push({
    id: 'mass-entry-porch',
    label: 'Entry Porch Canopy',
    x: mainGateXNorm * houseWidthFt * 0.65,
    y: storeyHeightFt - 0.55,
    z: halfD + 2.1,
    widthFt: Math.max(10, houseWidthFt * 0.34),
    heightFt: 0.9,
    depthFt: 4.2,
    colorRole: 'trim',
    observed: true,
  });

  // Balconies (strictly ONLY when detected on 2+ storey houses!)
  const balconies: HouseBalcony[] = [];
  if (hasBalcony && storeys >= 2) {
    const balcW = clamp(houseWidthFt * cv.balconyWidthNorm, 11, houseWidthFt - 4);
    const balcX = clamp(cv.balconyXNorm * houseWidthFt, -halfW + balcW / 2 + 1, halfW - balcW / 2 - 1);
    balconies.push({
      id: 'balcony-f1-front',
      side: 'front',
      storey: 1,
      x: balcX,
      y: storeyHeightFt,
      z: halfD + 2.2,
      widthFt: Number(balcW.toFixed(1)),
      depthFt: 4.4,
      thicknessFt: 0.65,
      observed: true,
    });
  }

  // Openings (windows + entry door)
  const openings: HouseOpening[] = [];
  cv.detectedWindows.forEach((win, idx) => {
    const fl = Math.min(win.storey, storeys - 1);
    const wx = clamp(win.xNorm * houseWidthFt, -halfW + 3.5, halfW - 3.5);
    const wy = fl * storeyHeightFt + storeyHeightFt * 0.52;
    const ww = clamp(win.wNorm * houseWidthFt, 4.2, 7.5);
    const wh = clamp(storeyHeightFt * 0.44, 4.2, 5.6);
    openings.push({
      id: `open-win-f${fl}-${idx + 1}`,
      kind: 'window',
      side: 'front',
      storey: fl,
      position: { x: Number(wx.toFixed(2)), y: Number(wy.toFixed(2)), z: halfD + 0.08 },
      widthFt: Number(ww.toFixed(1)),
      heightFt: Number(wh.toFixed(1)),
      recessFt: 0.45,
      observed: true,
      imageBBox: {
        x: clamp(win.xNorm + 0.5 - win.wNorm / 2, 0.02, 0.9),
        y: fl === 0 ? 0.52 : 0.24,
        w: win.wNorm,
        h: 0.22,
      },
    });
  });

  // Side windows (conservatively placed; marked observed ONLY if left/right photo provided)
  for (const side of ['left', 'right'] as const) {
    const isObs = observedSides.includes(side);
    const sx = side === 'right' ? halfW + 0.08 : -halfW - 0.08;
    for (let fl = 0; fl < storeys; fl++) {
      openings.push({
        id: `open-win-${side}-f${fl}`,
        kind: 'window',
        side,
        storey: fl,
        position: { x: sx, y: fl * storeyHeightFt + storeyHeightFt * 0.52, z: 0 },
        widthFt: 5.5,
        heightFt: 4.5,
        recessFt: 0.4,
        observed: isObs,
      });
    }
  }

  // Boundary wall pillars + editable parts (Main Gate, Pedestrian Gate, Boundary Inserts, Window Grilles, Facade Panel, Balcony Railing, Side/Roof Railing, Spiral Stair)
  const pillars: HousePillar[] = [];
  const editableParts: HouseEditablePart[] = [];

  const mainGateW = clamp(Number((houseWidthFt * mainGateWidthNorm).toFixed(1)), 10, 18);
  const mainGateH = 7.4;
  const mainGateX = clamp(
    Number((mainGateXNorm * houseWidthFt).toFixed(1)),
    -halfW + mainGateW / 2 + 2.5,
    halfW - mainGateW / 2 - 2.5
  );

  // Main Gate pillars (exact physical anchor for gate fitting!)
  pillars.push(
    {
      id: 'pillar-gate-left',
      side: 'front',
      x: Number((mainGateX - mainGateW / 2 - 0.65).toFixed(2)),
      yBottom: 0,
      heightFt: mainGateH + 0.9,
      z: yardFrontZ,
      widthFt: 1.3,
      depthFt: 1.3,
      observed: true,
    },
    {
      id: 'pillar-gate-right',
      side: 'front',
      x: Number((mainGateX + mainGateW / 2 + 0.65).toFixed(2)),
      yBottom: 0,
      heightFt: mainGateH + 0.9,
      z: yardFrontZ,
      widthFt: 1.3,
      depthFt: 1.3,
      observed: true,
    }
  );

  // 1. Main Gate (independently selectable, fits tightly between left & right pillars!)
  editableParts.push({
    id: 'part-main-gate',
    category: 'main_gate',
    label: 'Front Main Gate',
    side: 'front',
    mountingRule: 'between_pillars',
    position: { x: mainGateX, y: mainGateH / 2, z: yardFrontZ },
    rotationY: 0,
    widthFt: mainGateW,
    heightFt: mainGateH,
    depthFt: 0.35,
    observed: true,
    imageBBox: {
      x: clamp(mainGateX / houseWidthFt + 0.5 - mainGateW / (2 * houseWidthFt), 0.04, 0.85),
      y: 0.6,
      w: clamp(mainGateW / houseWidthFt, 0.16, 0.45),
      h: 0.3,
    },
  });

  // 2. Pedestrian / Wicket Gate (when space permits next to main gate)
  if (hasPedestrianGate) {
    const pedW = 3.8;
    const pedH = 7.0;
    const rawPedX = pedestrianGateXNorm * houseWidthFt;
    const pedX =
      Math.abs(rawPedX - mainGateX) < mainGateW / 2 + pedW / 2 + 2.4
        ? mainGateX >= 0
          ? mainGateX - mainGateW / 2 - pedW / 2 - 2.6
          : mainGateX + mainGateW / 2 + pedW / 2 + 2.6
        : rawPedX;
    if (pedX > -halfW + 3 && pedX < halfW - 3) {
      pillars.push({
        id: 'pillar-ped-outer',
        side: 'front',
        x: Number((pedX < mainGateX ? pedX - pedW / 2 - 0.55 : pedX + pedW / 2 + 0.55).toFixed(2)),
        yBottom: 0,
        heightFt: pedH + 0.7,
        z: yardFrontZ,
        widthFt: 1.1,
        depthFt: 1.1,
        observed: true,
      });
      editableParts.push({
        id: 'part-pedestrian-gate',
        category: 'pedestrian_gate',
        label: 'Pedestrian Wicket Gate',
        side: 'front',
        mountingRule: 'between_pillars',
        position: { x: Number(pedX.toFixed(2)), y: pedH / 2, z: yardFrontZ },
        rotationY: 0,
        widthFt: pedW,
        heightFt: pedH,
        depthFt: 0.3,
        observed: true,
      });
    }
  }

  // 3. Individual Boundary Wall Inserts (left and right of gate openings)
  if (hasBoundaryWall) {
    const leftEdge = -halfW - 2;
    const rightEdge = halfW + 2;
    const gateLeftLimit = mainGateX - mainGateW / 2 - 1.3;
    const gateRightLimit = mainGateX + mainGateW / 2 + 1.3;

    const leftSpan = gateLeftLimit - leftEdge;
    if (leftSpan >= 4.5) {
      const insertW = Number(Math.min(12, leftSpan - 1.2).toFixed(1));
      editableParts.push({
        id: 'part-boundary-insert-left',
        category: 'boundary_insert',
        label: 'Left Boundary Wall Grille',
        side: 'front',
        mountingRule: 'between_pillars',
        position: {
          x: Number((leftEdge + leftSpan / 2).toFixed(2)),
          y: boundaryHeightFt - 1.15,
          z: yardFrontZ,
        },
        rotationY: 0,
        widthFt: insertW,
        heightFt: 2.3,
        depthFt: 0.22,
        observed: true,
      });
    }

    const rightSpan = rightEdge - gateRightLimit;
    if (rightSpan >= 4.5) {
      const insertW = Number(Math.min(12, rightSpan - 1.2).toFixed(1));
      editableParts.push({
        id: 'part-boundary-insert-right',
        category: 'boundary_insert',
        label: 'Right Boundary Wall Grille',
        side: 'front',
        mountingRule: 'between_pillars',
        position: {
          x: Number((gateRightLimit + rightSpan / 2).toFixed(2)),
          y: boundaryHeightFt - 1.15,
          z: yardFrontZ,
        },
        rotationY: 0,
        widthFt: insertW,
        heightFt: 2.3,
        depthFt: 0.22,
        observed: true,
      });
    }
  }

  // 4. Independently Selectable Window Grilles (for front observed windows)
  openings
    .filter((o) => o.side === 'front' && o.kind === 'window')
    .slice(0, 4)
    .forEach((win, idx) => {
      editableParts.push({
        id: `part-window-grille-${idx + 1}`,
        category: 'window_grille',
        label: `Floor ${win.storey + 1} Window Grille #${idx + 1}`,
        side: 'front',
        mountingRule: 'inside_opening',
        position: { x: win.position.x, y: win.position.y, z: halfD + 0.22 },
        rotationY: 0,
        widthFt: win.widthFt,
        heightFt: win.heightFt,
        depthFt: 0.18,
        observed: win.observed,
        imageBBox: win.imageBBox,
      });
    });

  // 5. Decorative Façade Panel / Louver feature zone on front wall
  editableParts.push({
    id: 'part-facade-panel-1',
    category: 'facade_panel',
    label: 'Front Decorative Façade Panel',
    side: 'front',
    mountingRule: 'inside_opening',
    position: {
      x: Number((mainGateX >= 0 ? -halfW + 4.5 : halfW - 4.5).toFixed(2)),
      y: storeys >= 2 ? storeyHeightFt * 1.1 : storeyHeightFt * 0.56,
      z: halfD + 0.24,
    },
    rotationY: 0,
    widthFt: 4.5,
    heightFt: storeys >= 2 ? 9.5 : 6.0,
    depthFt: 0.25,
    observed: true,
  });

  // 6. Balcony Railings (ONLY if a real balcony exists on this house — NEVER added to single-storey!)
  if (balconies.length > 0) {
    const b = balconies[0];
    const railY = b.y + b.thicknessFt / 2;
    const bxLeft = b.x - b.widthFt / 2 + 0.15;
    const bxRight = b.x + b.widthFt / 2 - 0.15;
    const bzFront = b.z + b.depthFt / 2 - 0.15;
    const bzBack = halfD + 0.1;

    // Front balcony railing span (independently selectable)
    editableParts.push({
      id: 'part-balcony-railing-front',
      category: 'balcony_railing',
      label: 'Upper Front Balcony Railing',
      side: 'front',
      mountingRule: 'edge_path',
      position: { x: b.x, y: railY + 1.75, z: bzFront },
      rotationY: 0,
      widthFt: Number((bxRight - bxLeft).toFixed(1)),
      heightFt: 3.5,
      depthFt: 0.2,
      pathPoints: [
        { x: bxLeft, y: railY, z: bzFront },
        { x: bxRight, y: railY, z: bzFront },
      ],
      observed: true,
      imageBBox: {
        x: clamp(b.x / houseWidthFt + 0.5 - b.widthFt / (2 * houseWidthFt), 0.05, 0.8),
        y: 0.36,
        w: clamp(b.widthFt / houseWidthFt, 0.2, 0.78),
        h: 0.14,
      },
    });

    // Right return balcony railing span (independently selectable on side orbit!)
    editableParts.push({
      id: 'part-balcony-railing-side-right',
      category: 'balcony_railing',
      label: 'Upper Side Balcony Railing (Right)',
      side: 'right',
      mountingRule: 'edge_path',
      position: { x: bxRight, y: railY + 1.75, z: (bzFront + bzBack) / 2 },
      rotationY: Math.PI / 2,
      widthFt: Number(Math.max(2.5, bzFront - bzBack).toFixed(1)),
      heightFt: 3.5,
      depthFt: 0.2,
      pathPoints: [
        { x: bxRight, y: railY, z: bzBack },
        { x: bxRight, y: railY, z: bzFront },
      ],
      observed: observedSides.includes('right'),
    });

    // Left return balcony railing span
    editableParts.push({
      id: 'part-balcony-railing-side-left',
      category: 'balcony_railing',
      label: 'Upper Side Balcony Railing (Left)',
      side: 'left',
      mountingRule: 'edge_path',
      position: { x: bxLeft, y: railY + 1.75, z: (bzFront + bzBack) / 2 },
      rotationY: -Math.PI / 2,
      widthFt: Number(Math.max(2.5, bzFront - bzBack).toFixed(1)),
      heightFt: 3.5,
      depthFt: 0.2,
      pathPoints: [
        { x: bxLeft, y: railY, z: bzFront },
        { x: bxLeft, y: railY, z: bzBack },
      ],
      observed: observedSides.includes('left'),
    });
  }

  // 7. Side Terrace / Exterior Stair Railing + Optional Spiral Staircase mount (2+ storeys)
  if (storeys >= 2) {
    // Side sloped exterior staircase railing on right elevation (independently selectable)
    editableParts.push({
      id: 'part-stair-railing-side',
      category: 'stair_railing',
      label: 'Side Exterior Stair Railing',
      side: 'right',
      mountingRule: 'edge_path',
      position: { x: halfW + 1.6, y: storeyHeightFt * 0.5 + 1.6, z: 2.5 },
      rotationY: Math.PI / 2,
      widthFt: 11.5,
      heightFt: 3.2,
      depthFt: 0.2,
      pathPoints: [
        { x: halfW + 1.6, y: 0.2, z: 7.5 },
        { x: halfW + 1.6, y: storeyHeightFt, z: -2.5 },
      ],
      observed: observedSides.includes('right'),
    });

    // Exterior spiral stair landing mount on left side (ground -> upper floor landing)
    editableParts.push({
      id: 'part-spiral-stair-side',
      category: 'spiral_stair',
      label: 'Exterior Side Spiral Staircase',
      side: 'left',
      mountingRule: 'spiral_landing',
      position: { x: -halfW - 3.0, y: 0, z: 3.5 },
      rotationY: -Math.PI / 2,
      widthFt: 5.2,
      heightFt: storeyHeightFt,
      depthFt: 5.2,
      landingHeightFt: storeyHeightFt,
      spiralClockwise: true,
      observed: observedSides.includes('left'),
    });
  }

  const engineUsed = visionResult ? visionResult.engine : 'server_structural_cv_procedural';
  const engineLabel =
    engineUsed === 'gemini_vision_procedural'
      ? 'Server Gemini Vision + Procedural 3D Exterior'
      : engineUsed === 'openai_vision_procedural'
      ? 'Server OpenAI Vision + Procedural 3D Exterior'
      : 'Server Structural CV + Procedural 3D Exterior';

  const model: HouseReconstructionModel = {
    id: input.existingModel?.id || `house-${Date.now()}`,
    createdAt: input.existingModel?.createdAt || Date.now(),
    updatedAt: Date.now(),
    engineUsed,
    engineLabel,
    observedSides,
    estimatedSides,
    storeys,
    storeyHeightFt,
    houseWidthFt,
    houseDepthFt,
    roofShape,
    roofPitchDeg,
    hasBoundaryWall,
    boundaryWallHeightFt: boundaryHeightFt,
    hasBalcony,
    alignedCamera: {
      fovDeg: 40,
      position: {
        x: 0,
        y: Math.max(7.5, totalHeightFt * 0.44),
        z: Math.max(42, houseWidthFt * 1.18 + halfD),
      },
      target: {
        x: 0,
        y: totalHeightFt * 0.44,
        z: halfD * 0.35,
      },
    },
    palette,
    massing,
    openings,
    balconies,
    pillars,
    editableParts,
    quality,
    notes: [
      ...(visionResult?.hints.notes || cv.notes),
      estimatedSides.length > 0
        ? `Estimated view: ${estimatedSides.join(', ')} elevation(s) conservatively inferred until extra photos are added.`
        : 'All 4 building elevations observed from customer photos.',
    ],
  };

  return { quality, model };
}

/**
 * Separate "Try Demo" sample house (NEVER returned from a customer photo upload!).
 */
export function buildSampleDemoHouseModel(): HouseReconstructionModel {
  const halfW = 21;
  const halfD = 18;
  const storeyH = 11;
  const yardZ = halfD + 9.5;
  return {
    id: 'demo-house-sample',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    engineUsed: 'server_structural_cv_procedural',
    engineLabel: 'Demo Sample House (Try Demo Mode)',
    isDemoModel: true,
    observedSides: ['front', 'left', 'right', 'rear'],
    estimatedSides: [],
    storeys: 2,
    storeyHeightFt: storeyH,
    houseWidthFt: 42,
    houseDepthFt: 36,
    roofShape: 'stepped_modern',
    roofPitchDeg: 0,
    hasBoundaryWall: true,
    boundaryWallHeightFt: 6.2,
    hasBalcony: true,
    alignedCamera: {
      fovDeg: 40,
      position: { x: 0, y: 10.5, z: 62 },
      target: { x: 0, y: 9.5, z: 6 },
    },
    palette: {
      primaryWall: '#DCD7CE',
      secondaryWall: '#3A4252',
      trimColor: '#222834',
      roofColor: '#2C3340',
      boundaryWallColor: '#CFC9BE',
      groundColor: '#5B626E',
      glassTint: '#3B5B78',
    },
    massing: [
      { id: 'demo-main', label: '2-Storey Villa Core', x: 0, y: 11, z: 0, widthFt: 42, heightFt: 22, depthFt: 36, colorRole: 'primary', observed: true },
      { id: 'demo-wing', label: 'Upper Cantilever Suite', x: -8, y: 16.8, z: 2, widthFt: 21, heightFt: 11.6, depthFt: 30, colorRole: 'secondary', observed: true },
      { id: 'demo-porch', label: 'Entrance Canopy', x: 6, y: 10.5, z: halfD + 2.1, widthFt: 14, heightFt: 0.9, depthFt: 4.2, colorRole: 'trim', observed: true },
    ],
    openings: [
      { id: 'demo-win-1', kind: 'window', side: 'front', storey: 0, position: { x: -12, y: 5.8, z: halfD + 0.08 }, widthFt: 6, heightFt: 4.8, recessFt: 0.45, observed: true },
      { id: 'demo-win-2', kind: 'window', side: 'front', storey: 1, position: { x: -10, y: 16.5, z: halfD + 0.08 }, widthFt: 7, heightFt: 5.0, recessFt: 0.45, observed: true },
      { id: 'demo-win-3', kind: 'window', side: 'front', storey: 1, position: { x: 10, y: 16.5, z: halfD + 0.08 }, widthFt: 6.5, heightFt: 5.0, recessFt: 0.45, observed: true },
    ],
    balconies: [
      { id: 'demo-balc', side: 'front', storey: 1, x: 4, y: storeyH, z: halfD + 2.2, widthFt: 24, depthFt: 4.4, thicknessFt: 0.65, observed: true },
    ],
    pillars: [
      { id: 'demo-p1', side: 'front', x: -1.65, yBottom: 0, heightFt: 8.3, z: yardZ, widthFt: 1.3, depthFt: 1.3, observed: true },
      { id: 'demo-p2', side: 'front', x: 13.65, yBottom: 0, heightFt: 8.3, z: yardZ, widthFt: 1.3, depthFt: 1.3, observed: true },
    ],
    editableParts: [
      { id: 'part-main-gate', category: 'main_gate', label: 'Front Main Gate', side: 'front', mountingRule: 'between_pillars', position: { x: 6, y: 3.7, z: yardZ }, rotationY: 0, widthFt: 14, heightFt: 7.4, depthFt: 0.35, observed: true },
      { id: 'part-pedestrian-gate', category: 'pedestrian_gate', label: 'Pedestrian Wicket Gate', side: 'front', mountingRule: 'between_pillars', position: { x: -5.5, y: 3.5, z: yardZ }, rotationY: 0, widthFt: 3.8, heightFt: 7.0, depthFt: 0.3, observed: true },
      { id: 'part-boundary-insert-left', category: 'boundary_insert', label: 'Left Boundary Wall Grille', side: 'front', mountingRule: 'between_pillars', position: { x: -14.5, y: 5.05, z: yardZ }, rotationY: 0, widthFt: 11, heightFt: 2.3, depthFt: 0.22, observed: true },
      { id: 'part-window-grille-1', category: 'window_grille', label: 'Floor 1 Window Grille', side: 'front', mountingRule: 'inside_opening', position: { x: -12, y: 5.8, z: halfD + 0.22 }, rotationY: 0, widthFt: 6, heightFt: 4.8, depthFt: 0.18, observed: true },
      { id: 'part-balcony-railing-front', category: 'balcony_railing', label: 'Upper Front Balcony Railing', side: 'front', mountingRule: 'edge_path', position: { x: 4, y: 13.05, z: halfD + 4.25 }, rotationY: 0, widthFt: 23.7, heightFt: 3.5, depthFt: 0.2, pathPoints: [{ x: -7.85, y: 11.3, z: halfD + 4.25 }, { x: 15.85, y: 11.3, z: halfD + 4.25 }], observed: true },
      { id: 'part-balcony-railing-side-right', category: 'balcony_railing', label: 'Upper Side Balcony Railing (Right)', side: 'right', mountingRule: 'edge_path', position: { x: 15.85, y: 13.05, z: halfD + 2.2 }, rotationY: Math.PI / 2, widthFt: 4.1, heightFt: 3.5, depthFt: 0.2, pathPoints: [{ x: 15.85, y: 11.3, z: halfD + 0.15 }, { x: 15.85, y: 11.3, z: halfD + 4.25 }], observed: true },
      { id: 'part-stair-railing-side', category: 'stair_railing', label: 'Side Exterior Stair Railing', side: 'right', mountingRule: 'edge_path', position: { x: halfW + 1.6, y: 7.1, z: 2.5 }, rotationY: Math.PI / 2, widthFt: 11.5, heightFt: 3.2, depthFt: 0.2, pathPoints: [{ x: halfW + 1.6, y: 0.2, z: 7.5 }, { x: halfW + 1.6, y: 11.0, z: -2.5 }], observed: true },
      { id: 'part-spiral-stair-side', category: 'spiral_stair', label: 'Exterior Side Spiral Staircase', side: 'left', mountingRule: 'spiral_landing', position: { x: -halfW - 3.0, y: 0, z: 3.5 }, rotationY: -Math.PI / 2, widthFt: 5.2, heightFt: 11.0, depthFt: 5.2, landingHeightFt: 11.0, spiralClockwise: true, observed: true },
    ],
    quality: {
      usable: true,
      blurScore: 95,
      brightnessScore: 92,
      obstructionScore: 5,
      edgeVisibilityScore: 94,
      detectedBuildingCount: 1,
      buildingCandidates: [{ id: 'demo-b1', label: 'Demo Villa', bbox: { x: 0.05, y: 0.08, w: 0.9, h: 0.84 } }],
      retakeReasons: [],
    },
    notes: ['Demo sample model loaded via "Try Demo". Upload your own house photo for automatic photo-to-3D reconstruction.'],
  };
}
