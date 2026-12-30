export type ARMeasurementMode = 'area_2d' | 'box_3d' | 'height' | 'line';
export type ARUnit = 'mm' | 'cm' | 'm' | 'ft' | 'in';
export type ARSurfacePlane = 'wall' | 'floor';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ARMeasurement {
  id: string;
  mode: ARMeasurementMode;
  plane: ARSurfacePlane;
  createdAt: number;
  label: string;
  /** Line / Height endpoints (meters in 3D space) */
  p1?: Vec3;
  p2?: Vec3;
  /** 4 ordered corners on base plane for 2D Area & 3D Box */
  baseCorners?: [Vec3, Vec3, Vec3, Vec3];
  /** 4 ordered corners on top/front extruded plane for 3D Box */
  topCorners?: [Vec3, Vec3, Vec3, Vec3];
  widthM: number;
  depthM: number;
  heightM: number;
  diagonalM: number;
  perimeterM: number;
  surfaceAreaM2: number;
  volumeM3: number;
}

export interface ScalePreset {
  id: string;
  label: string;
  hint: string;
  planeSpanMeters: number;
  defaultPlane: ARSurfacePlane;
  defaultTiltDeg: number;
}

export interface ReferenceCalibrationPreset {
  id: string;
  label: string;
  meters: number;
  display: string;
}

export const AR_REFERENCE_PRESETS: ReferenceCalibrationPreset[] = [
  { id: 'door_h', label: 'Standard Door Height', meters: 2.1336, display: "7' 0\" (213.4 cm)" },
  { id: 'door_w', label: 'Standard Door Width', meters: 0.9144, display: "3' 0\" (91.4 cm)" },
  { id: 'gate_12ft', label: '12 ft Main Gate', meters: 3.6576, display: "12' 0\" (3.66 m)" },
  { id: 'floor_tile_2ft', label: '2×2 ft Floor Tile', meters: 0.6096, display: "2' 0\" (61.0 cm)" },
  { id: 'brick_9in', label: 'Standard Brick (9 in)', meters: 0.2286, display: '9.0 in (22.86 cm)' },
  { id: 'a4_paper', label: 'A4 Sheet Height', meters: 0.297, display: '29.70 cm' },
  { id: 'cnic_card', label: 'CNIC / Credit Card', meters: 0.0856, display: '8.56 cm' },
];

export const AR_SCALE_PRESETS: ScalePreset[] = [
  {
    id: 'tabletop',
    label: 'Tabletop / Mat (1.4m)',
    hint: 'Rugs, pots, lamps, grills & small objects',
    planeSpanMeters: 1.4,
    defaultPlane: 'floor',
    defaultTiltDeg: 50,
  },
  {
    id: 'door_window',
    label: 'Door / Window (3.4m)',
    hint: 'Doors, windows & balcony sections',
    planeSpanMeters: 3.4,
    defaultPlane: 'wall',
    defaultTiltDeg: 0,
  },
  {
    id: 'front_gate',
    label: 'Main Gate / Porch (6.5m)',
    hint: 'Driveway gates, boundary walls & porches',
    planeSpanMeters: 6.5,
    defaultPlane: 'wall',
    defaultTiltDeg: 0,
  },
  {
    id: 'full_house',
    label: 'Full House Front (13.4m / 44ft)',
    hint: '10-Marla / 1-Kanal full front elevations',
    planeSpanMeters: 13.4112,
    defaultPlane: 'wall',
    defaultTiltDeg: 0,
  },
];

export const METERS_TO_MM = 1000;
export const METERS_TO_CM = 100;
export const METERS_TO_FEET = 3.280839895;
export const METERS_TO_INCHES = 39.37007874;
export const M2_TO_SQFT = 10.7639104167;

export function dist3(a: Vec3, b: Vec3): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function midpoint3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
  };
}

export function scaleVec3(v: Vec3, factor: number): Vec3 {
  return {
    x: v.x * factor,
    y: v.y * factor,
    z: v.z * factor,
  };
}

/**
 * Exponential Moving Average (EMA) pose filter for WebXR ARCore hit-test frames.
 * Eliminates sensor micro-jitter while preserving snappy motion tracking.
 */
export function smoothVec3Pose(prev: Vec3 | null, next: Vec3, alpha = 0.35): Vec3 {
  if (!prev) return { ...next };
  const jump = dist3(prev, next);
  // If user jumped to a new surface quickly, snap immediately instead of lagging
  const a = jump > 0.25 ? 0.85 : alpha;
  return {
    x: prev.x + (next.x - prev.x) * a,
    y: prev.y + (next.y - prev.y) * a,
    z: prev.z + (next.z - prev.z) * a,
  };
}

/**
 * Converts user-entered known length in any ARUnit directly into exact meters.
 */
export function unitValueToMeters(value: number, unit: ARUnit): number {
  const safe = Math.max(0.0001, Number.isFinite(value) ? value : 1);
  switch (unit) {
    case 'mm':
      return safe / METERS_TO_MM;
    case 'cm':
      return safe / METERS_TO_CM;
    case 'in':
      return safe / METERS_TO_INCHES;
    case 'ft':
      return safe / METERS_TO_FEET;
    case 'm':
    default:
      return safe;
  }
}

export function metersToUnitValue(meters: number, unit: ARUnit): number {
  const safe = Math.max(0, Number.isFinite(meters) ? meters : 0);
  switch (unit) {
    case 'mm':
      return safe * METERS_TO_MM;
    case 'cm':
      return safe * METERS_TO_CM;
    case 'in':
      return safe * METERS_TO_INCHES;
    case 'ft':
      return safe * METERS_TO_FEET;
    case 'm':
    default:
      return safe;
  }
}

/**
 * Given a raw 3D point on the active surface plane, snaps magnetically to:
 * 1) Any existing corner/endpoint within `snapRadiusM` (ZERO-GAP join!)
 * 2) Optional 0° / 45° / 90° orthogonal guide relative to `anchorPoint`
 */
export interface SnapResult {
  point: Vec3;
  snappedToVertex: boolean;
  snappedOrthoAngleDeg: number | null;
}

export function applyPrecisionSnapping(params: {
  rawPoint: Vec3;
  plane: ARSurfacePlane;
  existingVertices: Vec3[];
  snapRadiusM: number;
  vertexSnapEnabled: boolean;
  orthoSnapEnabled: boolean;
  forceOrtho?: boolean;
  anchorPoint?: Vec3 | null;
}): SnapResult {
  const {
    rawPoint,
    plane,
    existingVertices,
    snapRadiusM,
    vertexSnapEnabled,
    orthoSnapEnabled,
    forceOrtho = false,
    anchorPoint = null,
  } = params;

  // 1. Magnetic vertex snap (highest priority — guarantees 0.00mm gap between adjacent elements)
  if (vertexSnapEnabled && existingVertices.length > 0) {
    let closest: Vec3 | null = null;
    let bestDist = snapRadiusM;
    for (const v of existingVertices) {
      const d = dist3(rawPoint, v);
      if (d < bestDist) {
        bestDist = d;
        closest = v;
      }
    }
    if (closest) {
      return {
        point: { ...closest },
        snappedToVertex: true,
        snappedOrthoAngleDeg: null,
      };
    }
  }

  // 2. Orthogonal 0° / 90° / 45° alignment lock relative to previous anchor corner
  if ((orthoSnapEnabled || forceOrtho) && anchorPoint) {
    const du = rawPoint.x - anchorPoint.x;
    const dv = plane === 'wall' ? rawPoint.y - anchorPoint.y : rawPoint.z - anchorPoint.z;
    const len = Math.hypot(du, dv);
    if (len > 0.005) {
      const angleRad = Math.atan2(dv, du);
      const angleDeg = (angleRad * 180) / Math.PI;
      const stepDeg = forceOrtho ? 45 : 90;
      const toleranceDeg = forceOrtho ? 45 : 5.5;
      const nearest = Math.round(angleDeg / stepDeg) * stepDeg;
      if (Math.abs(angleDeg - nearest) <= toleranceDeg) {
        const snappedRad = (nearest * Math.PI) / 180;
        const nu = Math.cos(snappedRad) * len;
        const nv = Math.sin(snappedRad) * len;
        const snappedPt: Vec3 =
          plane === 'wall'
            ? { x: anchorPoint.x + nu, y: anchorPoint.y + nv, z: anchorPoint.z }
            : { x: anchorPoint.x + nu, y: anchorPoint.y, z: anchorPoint.z + nv };
        return {
          point: snappedPt,
          snappedToVertex: false,
          snappedOrthoAngleDeg: ((nearest % 360) + 360) % 360,
        };
      }
    }
  }

  return {
    point: rawPoint,
    snappedToVertex: false,
    snappedOrthoAngleDeg: null,
  };
}

/**
 * Builds a mathematically exact 90.000° 4-corner rectangle on EITHER:
 * - 'floor' (XZ horizontal plane, y = p0.y)
 * - 'wall'  (XY vertical plane, z = p0.z — zero perspective distortion for gates/windows/doors!)
 */
export function buildOrientedRectangle(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  plane: ARSurfacePlane = 'floor'
): {
  corners: [Vec3, Vec3, Vec3, Vec3];
  widthM: number;
  depthM: number;
  diagonalM: number;
} {
  if (plane === 'wall') {
    const ux = p1.x - p0.x;
    const uy = p1.y - p0.y;
    const widthM = Math.max(0.002, Math.hypot(ux, uy));
    const nx = ux / widthM;
    const ny = uy / widthM;

    // Perpendicular unit vector on XY wall plane
    const px = -ny;
    const py = nx;

    const vx = p2.x - p1.x;
    const vy = p2.y - p1.y;
    const signedDepth = vx * px + vy * py;
    const depthM = Math.abs(signedDepth);
    const dx = px * signedDepth;
    const dy = py * signedDepth;
    const z = p0.z;

    const c0: Vec3 = { x: p0.x, y: p0.y, z };
    const c1: Vec3 = { x: p1.x, y: p1.y, z };
    const c2: Vec3 = { x: p1.x + dx, y: p1.y + dy, z };
    const c3: Vec3 = { x: p0.x + dx, y: p0.y + dy, z };
    return {
      corners: [c0, c1, c2, c3],
      widthM,
      depthM,
      diagonalM: Math.hypot(widthM, depthM),
    };
  }

  // Floor / Tabletop XZ plane
  const ux = p1.x - p0.x;
  const uz = p1.z - p0.z;
  const widthM = Math.max(0.002, Math.hypot(ux, uz));
  const nx = ux / widthM;
  const nz = uz / widthM;

  const px = -nz;
  const pz = nx;

  const vx = p2.x - p1.x;
  const vz = p2.z - p1.z;
  const signedDepth = vx * px + vz * pz;
  const depthM = Math.abs(signedDepth);
  const dx = px * signedDepth;
  const dz = pz * signedDepth;
  const y = p0.y;

  const c0: Vec3 = { x: p0.x, y, z: p0.z };
  const c1: Vec3 = { x: p1.x, y, z: p1.z };
  const c2: Vec3 = { x: p1.x + dx, y, z: p1.z + dz };
  const c3: Vec3 = { x: p0.x + dx, y, z: p0.z + dz };

  return {
    corners: [c0, c1, c2, c3],
    widthM,
    depthM,
    diagonalM: Math.hypot(widthM, depthM),
  };
}

/**
 * Extrudes a 4-corner base rectangle:
 * - On 'floor' plane: extrudes vertically upward (+Y)
 * - On 'wall' plane: extrudes outward toward the viewer (+Z) for porches, canopies, pergolas, and box grills
 */
export function extrudeBoxCorners(
  baseCorners: [Vec3, Vec3, Vec3, Vec3],
  extrudeM: number,
  plane: ARSurfacePlane = 'floor'
): [Vec3, Vec3, Vec3, Vec3] {
  const h = Math.max(0, extrudeM);
  if (plane === 'wall') {
    return [
      { x: baseCorners[0].x, y: baseCorners[0].y, z: baseCorners[0].z + h },
      { x: baseCorners[1].x, y: baseCorners[1].y, z: baseCorners[1].z + h },
      { x: baseCorners[2].x, y: baseCorners[2].y, z: baseCorners[2].z + h },
      { x: baseCorners[3].x, y: baseCorners[3].y, z: baseCorners[3].z + h },
    ];
  }
  return [
    { x: baseCorners[0].x, y: baseCorners[0].y + h, z: baseCorners[0].z },
    { x: baseCorners[1].x, y: baseCorners[1].y + h, z: baseCorners[1].z },
    { x: baseCorners[2].x, y: baseCorners[2].y + h, z: baseCorners[2].z },
    { x: baseCorners[3].x, y: baseCorners[3].y + h, z: baseCorners[3].z },
  ];
}

export function computeArea2DStats(widthM: number, depthM: number) {
  const perimeterM = 2 * (widthM + depthM);
  const surfaceAreaM2 = widthM * depthM;
  const diagonalM = Math.hypot(widthM, depthM);
  return { perimeterM, surfaceAreaM2, diagonalM };
}

/**
 * Exact ARuler 3D Box formulas (verified against Download.mp4 00:08-00:10):
 * - Flat (H ~ 0): P = 2*(W+D), S = W*D, V = 0
 * - 3D Box (H > 0): P = 4*(W+D+H), S = 2*(W*D + W*H + D*H), V = W*D*H
 */
export function computeBox3DStats(widthM: number, depthM: number, heightM: number) {
  const h = Math.max(0, heightM);
  const diagonalM = Math.sqrt(widthM * widthM + depthM * depthM + h * h);
  if (h < 0.001) {
    return {
      perimeterM: 2 * (widthM + depthM),
      surfaceAreaM2: widthM * depthM,
      volumeM3: 0,
      diagonalM,
    };
  }
  return {
    perimeterM: 4 * (widthM + depthM + h),
    surfaceAreaM2: 2 * (widthM * depthM + widthM * h + depthM * h),
    volumeM3: widthM * depthM * h,
    diagonalM,
  };
}

/**
 * Rescales an existing measurement cleanly by `scaleFactor` when user runs
 * 2-Point Known-Reference Calibration — preserving every geometry anchor accurately.
 */
export function rescaleMeasurement(m: ARMeasurement, factor: number): ARMeasurement {
  const f = Math.max(0.01, Math.min(100, factor));
  const widthM = m.widthM * f;
  const depthM = m.depthM * f;
  const heightM = m.heightM * f;
  const p1 = m.p1 ? scaleVec3(m.p1, f) : undefined;
  const p2 = m.p2 ? scaleVec3(m.p2, f) : undefined;
  const baseCorners = m.baseCorners
    ? ([
        scaleVec3(m.baseCorners[0], f),
        scaleVec3(m.baseCorners[1], f),
        scaleVec3(m.baseCorners[2], f),
        scaleVec3(m.baseCorners[3], f),
      ] as [Vec3, Vec3, Vec3, Vec3])
    : undefined;
  const topCorners = m.topCorners
    ? ([
        scaleVec3(m.topCorners[0], f),
        scaleVec3(m.topCorners[1], f),
        scaleVec3(m.topCorners[2], f),
        scaleVec3(m.topCorners[3], f),
      ] as [Vec3, Vec3, Vec3, Vec3])
    : undefined;

  if (m.mode === 'area_2d') {
    const s = computeArea2DStats(widthM, depthM);
    return { ...m, p1, p2, baseCorners, topCorners, widthM, depthM, heightM: 0, ...s, volumeM3: 0 };
  }
  if (m.mode === 'box_3d') {
    const s = computeBox3DStats(widthM, depthM, heightM);
    return { ...m, p1, p2, baseCorners, topCorners, widthM, depthM, heightM, ...s };
  }
  if (m.mode === 'height') {
    return { ...m, p1, p2, widthM: 0, depthM: 0, heightM, diagonalM: heightM, perimeterM: heightM, surfaceAreaM2: 0, volumeM3: 0 };
  }
  return { ...m, p1, p2, widthM, depthM: 0, heightM: 0, diagonalM: widthM, perimeterM: widthM, surfaceAreaM2: 0, volumeM3: 0 };
}

/**
 * Recomputes a measurement after the user edits exact numeric width/depth/height in the inspector,
 * keeping geometry and derived P/S/H/V 100% synchronized.
 */
export function updateMeasurementExactDims(
  m: ARMeasurement,
  patch: { widthM?: number; depthM?: number; heightM?: number }
): ARMeasurement {
  const newW = patch.widthM !== undefined ? Math.max(0.005, patch.widthM) : m.widthM;
  const newD = patch.depthM !== undefined ? Math.max(0.005, patch.depthM) : m.depthM;
  const newH = patch.heightM !== undefined ? Math.max(0.005, patch.heightM) : m.heightM;

  if (m.mode === 'line' && m.p1 && m.p2) {
    const oldLen = Math.max(0.001, dist3(m.p1, m.p2));
    const ratio = newW / oldLen;
    const nextP2: Vec3 = {
      x: m.p1.x + (m.p2.x - m.p1.x) * ratio,
      y: m.p1.y + (m.p2.y - m.p1.y) * ratio,
      z: m.p1.z + (m.p2.z - m.p1.z) * ratio,
    };
    return { ...m, p2: nextP2, widthM: newW, diagonalM: newW, perimeterM: newW };
  }

  if (m.mode === 'height' && m.p1 && m.p2) {
    const nextP2: Vec3 = { x: m.p1.x, y: m.p1.y + newH, z: m.p1.z };
    return { ...m, p2: nextP2, heightM: newH, diagonalM: newH, perimeterM: newH };
  }

  if ((m.mode === 'area_2d' || m.mode === 'box_3d') && m.baseCorners) {
    const [c0, c1, , c3] = m.baseCorners;
    const oldW = Math.max(0.001, dist3(c0, c1));
    const oldD = Math.max(0.001, dist3(c0, c3));
    const ux = (c1.x - c0.x) / oldW;
    const uy = (c1.y - c0.y) / oldW;
    const uz = (c1.z - c0.z) / oldW;
    const vx = (c3.x - c0.x) / oldD;
    const vy = (c3.y - c0.y) / oldD;
    const vz = (c3.z - c0.z) / oldD;

    const nc0 = { ...c0 };
    const nc1: Vec3 = { x: c0.x + ux * newW, y: c0.y + uy * newW, z: c0.z + uz * newW };
    const nc3: Vec3 = { x: c0.x + vx * newD, y: c0.y + vy * newD, z: c0.z + vz * newD };
    const nc2: Vec3 = { x: nc1.x + vx * newD, y: nc1.y + vy * newD, z: nc1.z + vz * newD };
    const nextBase: [Vec3, Vec3, Vec3, Vec3] = [nc0, nc1, nc2, nc3];

    if (m.mode === 'area_2d') {
      const s = computeArea2DStats(newW, newD);
      return { ...m, baseCorners: nextBase, widthM: newW, depthM: newD, ...s };
    }

    const nextTop = extrudeBoxCorners(nextBase, newH, m.plane);
    const s = computeBox3DStats(newW, newD, newH);
    return { ...m, baseCorners: nextBase, topCorners: nextTop, widthM: newW, depthM: newD, heightM: newH, ...s };
  }

  return m;
}

/**
 * Extracts all clickable/snappable 3D vertices from all completed measurements.
 */
export function collectMeasurementVertices(measurements: ARMeasurement[], excludeId?: string): Vec3[] {
  const verts: Vec3[] = [];
  for (const m of measurements) {
    if (excludeId && m.id === excludeId) continue;
    if (m.p1) verts.push(m.p1);
    if (m.p2) verts.push(m.p2);
    if (m.baseCorners) verts.push(...m.baseCorners);
    if (m.topCorners) verts.push(...m.topCorners);
  }
  return verts;
}

export function formatLength(meters: number, unit: ARUnit): string {
  const safe = Math.max(0, Number.isFinite(meters) ? meters : 0);
  switch (unit) {
    case 'mm':
      return `${(safe * METERS_TO_MM).toFixed(1)}mm`;
    case 'cm':
      return `${(safe * METERS_TO_CM).toFixed(2)}cm`;
    case 'm':
      return `${safe.toFixed(3)}m`;
    case 'in':
      return `${(safe * METERS_TO_INCHES).toFixed(2)}in`;
    case 'ft':
    default:
      return `${(safe * METERS_TO_FEET).toFixed(2)}ft`;
  }
}

export function formatFeetInchesFromMeters(meters: number): string {
  const totalInches = Math.max(0, meters * METERS_TO_INCHES);
  const wholeFeet = Math.floor(totalInches / 12);
  const remInches = totalInches - wholeFeet * 12;
  const roundedIn = Math.round(remInches * 10) / 10;
  if (roundedIn >= 12) return `${wholeFeet + 1}' 0"`;
  return `${wholeFeet}' ${Number.isInteger(roundedIn) ? roundedIn : roundedIn.toFixed(1)}"`;
}

export function formatArea(m2: number, unit: ARUnit): string {
  const safe = Math.max(0, Number.isFinite(m2) ? m2 : 0);
  switch (unit) {
    case 'mm':
      return `${Math.round(safe * 1_000_000).toLocaleString()}mm²`;
    case 'cm':
      return `${(safe * 10000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}cm²`;
    case 'm':
      return `${safe.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}m²`;
    case 'in':
      return `${(safe * 1550.0031).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}in²`;
    case 'ft':
    default:
      return `${(safe * M2_TO_SQFT).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}sq.ft`;
  }
}

export function formatVolume(m3: number, unit: ARUnit): string {
  const safe = Math.max(0, Number.isFinite(m3) ? m3 : 0);
  switch (unit) {
    case 'mm':
      return `${Math.round(safe * 1_000_000_000).toLocaleString()}mm³`;
    case 'cm':
      return `${(safe * 1_000_000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}cm³`;
    case 'm':
      return `${safe.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}m³`;
    case 'in':
      return `${(safe * 61023.7441).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}in³`;
    case 'ft':
    default:
      return `${(safe * 35.3146667).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}ft³`;
  }
}

/**
 * Exact, distortion-free conversion from ARuler measurement to Mughal Steel fabrication dimensions (ft).
 */
export function measurementToFabricationDimsFt(m: ARMeasurement): {
  widthFt: number;
  heightFt: number;
  depthFt: number;
  sqFt: number;
} {
  const round2 = (n: number) => Math.max(0.05, Number(n.toFixed(2)));
  if (m.mode === 'height') {
    const hFt = round2(m.heightM * METERS_TO_FEET);
    const wFt = 4.0;
    return { widthFt: wFt, heightFt: hFt, depthFt: 0, sqFt: round2(wFt * hFt) };
  }
  if (m.mode === 'line') {
    const wFt = round2(m.widthM * METERS_TO_FEET);
    const hFt = 3.5;
    return { widthFt: wFt, heightFt: hFt, depthFt: 0, sqFt: round2(wFt * hFt) };
  }
  if (m.mode === 'box_3d') {
    const wFt = round2(m.widthM * METERS_TO_FEET);
    const dFt = round2(m.depthM * METERS_TO_FEET);
    const hFt = round2(m.heightM * METERS_TO_FEET);
    // On wall plane: width × depth is the front face, heightM is outward projection; on floor: width × heightM is elevation
    const faceSqFt = m.plane === 'wall' ? round2(wFt * dFt) : round2(wFt * hFt);
    return {
      widthFt: wFt,
      heightFt: m.plane === 'wall' ? dFt : hFt,
      depthFt: m.plane === 'wall' ? hFt : dFt,
      sqFt: faceSqFt,
    };
  }
  // area_2d: exact width × depth (no artificial floor clamping!)
  const wFt = round2(m.widthM * METERS_TO_FEET);
  const hFt = round2(m.depthM * METERS_TO_FEET);
  return {
    widthFt: wFt,
    heightFt: hFt,
    depthFt: 0,
    sqFt: round2(m.surfaceAreaM2 * M2_TO_SQFT),
  };
}

export interface SnapshotLabelOverlay {
  x: number;
  y: number;
  text: string;
  angleDeg?: number;
}

export interface SnapshotCardOverlay {
  x: number;
  y: number;
  lines: string[];
}

/**
 * Composites background video/image (matching exact contain/cover fit with 0px offset!)
 * + transparent Three.js WebGL overlay + crisp ARuler yellow pills & royal-blue P/S/H/V cards.
 */
export function composeARSnapshotDataUrl(params: {
  width: number;
  height: number;
  videoEl?: HTMLVideoElement | null;
  photoEl?: HTMLImageElement | null;
  photoFit?: 'contain' | 'cover';
  webglCanvas?: HTMLCanvasElement | null;
  pills: SnapshotLabelOverlay[];
  cards: SnapshotCardOverlay[];
  calibrationBadge?: string;
}): string | null {
  const { width, height, videoEl, photoEl, photoFit = 'contain', webglCanvas, pills, cards, calibrationBadge } = params;
  if (width <= 0 || height <= 0) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const out = document.createElement('canvas');
  out.width = Math.round(width * dpr);
  out.height = Math.round(height * dpr);
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  ctx.scale(dpr, dpr);

  // 1. Background fill
  ctx.fillStyle = '#060B15';
  ctx.fillRect(0, 0, width, height);

  const drawFitted = (
    source: HTMLVideoElement | HTMLImageElement,
    srcW: number,
    srcH: number,
    fit: 'contain' | 'cover'
  ) => {
    if (!srcW || !srcH) return;
    const scale = fit === 'cover' ? Math.max(width / srcW, height / srcH) : Math.min(width / srcW, height / srcH);
    const dw = srcW * scale;
    const dh = srcH * scale;
    const dx = (width - dw) / 2;
    const dy = (height - dh) / 2;
    ctx.drawImage(source, dx, dy, dw, dh);
  };

  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    drawFitted(videoEl, videoEl.videoWidth, videoEl.videoHeight, 'cover');
  } else if (photoEl && photoEl.complete && photoEl.naturalWidth > 0) {
    drawFitted(photoEl, photoEl.naturalWidth, photoEl.naturalHeight, photoFit);
  }

  // 2. WebGL AR 3D overlay (exact 1:1 pixel match)
  if (webglCanvas) {
    ctx.drawImage(webglCanvas, 0, 0, width, height);
  }

  // 3. Yellow dimension pills
  ctx.font = 'bold 12px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pill of pills) {
    ctx.save();
    ctx.translate(pill.x, pill.y);
    if (pill.angleDeg) ctx.rotate((pill.angleDeg * Math.PI) / 180);
    const textW = ctx.measureText(pill.text).width;
    const pw = textW + 18;
    const ph = 24;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.fillText(pill.text, 0, 1);
    ctx.restore();
  }

  // 4. Royal-blue P/S/H/V summary cards
  ctx.font = 'bold 12px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const card of cards) {
    const padX = 11;
    const padY = 8;
    const lineH = 17;
    const maxW = Math.max(...card.lines.map((l) => ctx.measureText(l).width), 96);
    const cw = maxW + padX * 2;
    const ch = card.lines.length * lineH + padY * 2;
    const rx = Math.max(8, Math.min(width - cw - 8, card.x - cw / 2));
    const ry = Math.max(8, Math.min(height - ch - 8, card.y - ch / 2));

    ctx.fillStyle = 'rgba(79, 98, 224, 0.94)';
    ctx.beginPath();
    ctx.roundRect(rx, ry, cw, ch, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    card.lines.forEach((line, idx) => {
      ctx.fillText(line, rx + padX, ry + padY + idx * lineH);
    });
  }

  // 5. Crisp Mughal Steel ARuler precision stamp
  const badgeText = calibrationBadge
    ? `MUGHAL STEEL • ARuler 3D • ${calibrationBadge}`
    : 'MUGHAL STEEL • ARuler 3D PRECISION';
  ctx.font = 'bold 11px monospace';
  const bw = ctx.measureText(badgeText).width + 20;
  ctx.fillStyle = 'rgba(7, 13, 25, 0.8)';
  ctx.beginPath();
  ctx.roundRect(14, 14, bw, 26, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 24, 27);

  return out.toDataURL('image/jpeg', 0.94);
}
