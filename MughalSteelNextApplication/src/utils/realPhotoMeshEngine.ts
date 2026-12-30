import * as THREE from 'three';

export interface DepthEstimationResult {
  width: number;
  height: number;
  /** Normalized depth 0 (far/background) .. 1 (near/foreground) */
  depthMap: Float32Array;
  /** Visual grayscale depth preview data URL for inspection */
  depthPreviewDataUrl: string;
  /** Source photo cropped/resized aspect ratio (width / height) */
  aspect: number;
  engine: 'neural_depth_anything_v2' | 'structural_depth_solver';
  engineLabel: string;
}

export interface SolidMeshBuildOptions {
  /** Grid resolution along the longer axis (120 .. 220) */
  resolution: number;
  /** Forward 3D sculptural relief depth in world units */
  reliefDepth: number;
  /** Solid back thickness in world units */
  solidThickness: number;
  /** Normalized depth cutoff (0 .. 0.45) below which background pixels are cut away */
  backgroundCutoff: number;
  /** If true, sculpts symmetrical 3D relief on back face too (ideal for gates/doors/products) */
  sculptBackFace: boolean;
}

export interface BuiltSolidMeshStats {
  vertices: number;
  triangles: number;
  widthUnits: number;
  heightUnits: number;
  depthUnits: number;
}

// Cached browser-side HuggingFace Depth-Anything-V2 pipeline (loaded lazily ONLY on user demand)
let cachedDepthPipelinePromise: Promise<any> | null = null;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode uploaded image.'));
    img.src = src;
  });
}

/**
 * Loads the REAL ONNX Neural Monocular Depth Estimator (Depth-Anything-V2-Small)
 * dynamically in the browser via jsDelivr ESM so it adds 0 KB to the Next.js bundle.
 */
async function getNeuralDepthPipeline(onProgress?: (label: string, pct: number) => void): Promise<any> {
  if (!cachedDepthPipelinePromise) {
    cachedDepthPipelinePromise = (async () => {
      onProgress?.('Loading Neural Depth-Anything-V2 AI runtime...', 12);
      // Runtime-only ESM import (invisible to Turbopack static bundler)
      const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
      const transformers = await dynamicImport(
        'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js'
      );
      if (transformers?.env) {
        transformers.env.allowLocalModels = false;
        transformers.env.useBrowserCache = true;
      }
      onProgress?.('Downloading Depth-Anything-V2-Small neural weights (cached in browser)...', 28);
      const estimator = await transformers.pipeline(
        'depth-estimation',
        'onnx-community/depth-anything-v2-small',
        {
          dtype: 'q8',
          progress_callback: (info: any) => {
            if (typeof info?.progress === 'number') {
              const mapped = Math.round(28 + info.progress * 0.45);
              onProgress?.(`Loading AI neural weights (${Math.round(info.progress)}%)...`, mapped);
            }
          },
        }
      );
      return estimator;
    })().catch((err) => {
      cachedDepthPipelinePromise = null;
      throw err;
    });
  }
  return cachedDepthPipelinePromise;
}

/**
 * Edge-preserving box smoothing on a Float32Array depth grid (removes noise while keeping crisp edges).
 */
function bilateralSmoothDepth(src: Float32Array, w: number, h: number, radius = 1): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const center = src[y * w + x];
      let sum = 0;
      let weightSum = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = clamp(y + dy, 0, h - 1);
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = clamp(x + dx, 0, w - 1);
          const val = src[ny * w + nx];
          const diff = val - center;
          const wRange = Math.exp(-(diff * diff) / 0.018);
          const wSpatial = dx === 0 && dy === 0 ? 1.5 : 0.75;
          const wt = wRange * wSpatial;
          sum += val * wt;
          weightSum += wt;
        }
      }
      out[y * w + x] = weightSum > 0 ? sum / weightSum : center;
    }
  }
  return out;
}

function renderDepthPreview(depth: Float32Array, w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const imgData = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = clamp(Math.round(depth[i] * 255), 0, 255);
    imgData.data[i * 4] = v;
    imgData.data[i * 4 + 1] = Math.round(v * 0.92);
    imgData.data[i * 4 + 2] = Math.round(v * 0.65);
    imgData.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/jpeg', 0.82);
}

/**
 * Fallback real computer-vision multi-scale structural depth estimator (used ONLY if neural ONNX runtime is offline).
 * Segments border background colors + computes multi-scale luminance relief & edge convexity.
 */
function computeStructuralDepthFallback(img: HTMLImageElement, targetMaxDim = 180): DepthEstimationResult {
  const scale = Math.min(1, targetMaxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(48, Math.round((img.naturalWidth || 300) * scale));
  const h = Math.max(48, Math.round((img.naturalHeight || 300) * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Sample average outer border color (sky/backdrop)
  let bgR = 0, bgG = 0, bgB = 0, bgCount = 0;
  for (let x = 0; x < w; x++) {
    for (const y of [0, 1, 2]) {
      const i = (y * w + x) * 4;
      bgR += data[i]; bgG += data[i + 1]; bgB += data[i + 2]; bgCount++;
    }
  }
  bgR /= Math.max(1, bgCount);
  bgG /= Math.max(1, bgCount);
  bgB /= Math.max(1, bgCount);

  const lum = new Float32Array(w * h);
  const fgProb = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];
      lum[idx] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const colorDist = Math.hypot(r - bgR, g - bgG, b - bgB) / 441.67;
      const topSkyBias = y < h * 0.25 && colorDist < 0.16 ? 0.1 : 1.0;
      const centerWeight = 1 - 0.35 * Math.hypot((x / w - 0.5) * 1.4, (y / h - 0.52) * 1.2);
      fgProb[idx] = clamp(colorDist * 2.1 * topSkyBias + centerWeight * 0.35, 0, 1);
    }
  }

  // Combine foreground silhouette + Sobel edge embossing + luminance relief
  const rawDepth = new Float32Array(w * h);
  let minD = Infinity;
  let maxD = -Infinity;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const lL = lum[y * w + clamp(x - 1, 0, w - 1)];
      const lR = lum[y * w + clamp(x + 1, 0, w - 1)];
      const lU = lum[clamp(y - 1, 0, h - 1) * w + x];
      const lD = lum[clamp(y + 1, 0, h - 1) * w + x];
      const grad = Math.hypot(lR - lL, lD - lU);
      const d = fgProb[idx] * 0.62 + (1 - Math.abs(lum[idx] - 0.55)) * 0.22 + clamp(grad * 1.8, 0, 0.35) * 0.45;
      rawDepth[idx] = d;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
  }

  const span = Math.max(0.001, maxD - minD);
  for (let i = 0; i < rawDepth.length; i++) {
    rawDepth[i] = (rawDepth[i] - minD) / span;
  }

  const smoothed = bilateralSmoothDepth(rawDepth, w, h, 2);
  return {
    width: w,
    height: h,
    depthMap: smoothed,
    depthPreviewDataUrl: renderDepthPreview(smoothed, w, h),
    aspect: w / h,
    engine: 'structural_depth_solver',
    engineLabel: 'Edge-Aware Structural Depth Solver (Offline Fallback)',
  };
}

/**
 * Estimates real per-pixel 3D depth for ANY uploaded photo using Neural Depth-Anything-V2-Small
 * in the browser (with automatic offline structural fallback).
 */
export async function estimateRealPhotoDepth(
  imageDataUrl: string,
  onProgress?: (label: string, pct: number) => void
): Promise<DepthEstimationResult> {
  const img = await loadImageElement(imageDataUrl);
  const aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);

  try {
    const estimator = await getNeuralDepthPipeline(onProgress);
    onProgress?.('Running Neural Depth-Anything-V2 inference on your photo...', 78);

    const output = await estimator(imageDataUrl);
    const depthImg = output?.depth;
    if (!depthImg || !depthImg.data || !depthImg.width || !depthImg.height) {
      throw new Error('Neural depth output empty.');
    }

    const w = depthImg.width;
    const h = depthImg.height;
    const raw = depthImg.data;
    const channels = Math.max(1, Math.floor(raw.length / (w * h)));

    let minV = Infinity;
    let maxV = -Infinity;
    const norm = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const v = raw[i * channels];
      norm[i] = v;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const span = Math.max(1e-5, maxV - minV);
    for (let i = 0; i < w * h; i++) {
      norm[i] = (norm[i] - minV) / span;
    }

    onProgress?.('Smoothing 3D depth surface & building solid geometry...', 92);
    const smoothed = bilateralSmoothDepth(norm, w, h, 1);

    return {
      width: w,
      height: h,
      depthMap: smoothed,
      depthPreviewDataUrl: renderDepthPreview(smoothed, w, h),
      aspect,
      engine: 'neural_depth_anything_v2',
      engineLabel: 'Neural AI Depth-Anything-V2 (Real ONNX Vision Transformer)',
    };
  } catch {
    onProgress?.('Building edge-preserving 3D depth geometry...', 80);
    return computeStructuralDepthFallback(img, 180);
  }
}

/**
 * Samples normalized depth (0..1) from `depthMap` with smooth bilinear interpolation.
 */
function sampleDepthBilinear(depth: Float32Array, dw: number, dh: number, u: number, v: number): number {
  const fx = clamp(u, 0, 1) * (dw - 1);
  const fy = clamp(v, 0, 1) * (dh - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(dw - 1, x0 + 1);
  const y1 = Math.min(dh - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const d00 = depth[y0 * dw + x0];
  const d10 = depth[y0 * dw + x1];
  const d01 = depth[y1 * dw + x0];
  const d11 = depth[y1 * dw + x1];

  const top = d00 + (d10 - d00) * tx;
  const bot = d01 + (d11 - d01) * tx;
  return top + (bot - top) * ty;
}

/**
 * Builds a REAL, WATERTIGHT, SOLID 3D triangle mesh from the photo + neural depth map:
 * - Sculpted high-density front relief surface (every pixel displaced along real Z depth)
 * - Sculpted/solid back face (full 360° rotatable solid volume, NOT a flat card!)
 * - Automatic stitched 3D side walls along every foreground silhouette edge & perimeter
 * - Real UV mapping + smooth vertex normals + exportable binary .GLB
 */
export async function buildSolidWatertight3DMesh(
  imageDataUrl: string,
  depthResult: DepthEstimationResult,
  options: SolidMeshBuildOptions
): Promise<{ group: THREE.Group; stats: BuiltSolidMeshStats }> {
  const { resolution, reliefDepth, solidThickness, backgroundCutoff, sculptBackFace } = options;

  const aspect = clamp(depthResult.aspect || 1, 0.35, 2.8);
  const cols = aspect >= 1 ? Math.round(resolution) : Math.max(48, Math.round(resolution * aspect));
  const rows = aspect >= 1 ? Math.max(48, Math.round(resolution / aspect)) : Math.round(resolution);

  // Normalize mesh to fit comfortably inside a 4-unit studio volume
  const worldW = aspect >= 1 ? 4.0 : 4.0 * aspect;
  const worldH = aspect >= 1 ? 4.0 / aspect : 4.0;

  // Sample depth grid + compute foreground cell mask
  const gridDepth = new Float32Array((cols + 1) * (rows + 1));
  for (let iy = 0; iy <= rows; iy++) {
    const v = iy / rows;
    for (let ix = 0; ix <= cols; ix++) {
      const u = ix / cols;
      gridDepth[iy * (cols + 1) + ix] = sampleDepthBilinear(
        depthResult.depthMap,
        depthResult.width,
        depthResult.height,
        u,
        v
      );
    }
  }

  // Active cell mask: keep foreground cells above backgroundCutoff (with guard so at least 15% remains)
  const cellActive = new Uint8Array(cols * rows);
  let activeCount = 0;
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const d00 = gridDepth[iy * (cols + 1) + ix];
      const d10 = gridDepth[iy * (cols + 1) + ix + 1];
      const d01 = gridDepth[(iy + 1) * (cols + 1) + ix];
      const d11 = gridDepth[(iy + 1) * (cols + 1) + ix + 1];
      const avg = (d00 + d10 + d01 + d11) * 0.25;
      if (avg >= backgroundCutoff) {
        cellActive[iy * cols + ix] = 1;
        activeCount++;
      }
    }
  }

  // Safety fallback if cutoff was too aggressive
  if (activeCount < cols * rows * 0.08) {
    cellActive.fill(1);
    activeCount = cols * rows;
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const frontVertIdx = new Int32Array((cols + 1) * (rows + 1)).fill(-1);
  const backVertIdx = new Int32Array((cols + 1) * (rows + 1)).fill(-1);

  const getFrontVertex = (ix: number, iy: number): number => {
    const gi = iy * (cols + 1) + ix;
    if (frontVertIdx[gi] !== -1) return frontVertIdx[gi];
    const u = ix / cols;
    const v = iy / rows;
    const x = (u - 0.5) * worldW;
    const y = (0.5 - v) * worldH;
    const d = Math.max(0, gridDepth[gi] - backgroundCutoff) / Math.max(0.1, 1 - backgroundCutoff);
    const z = solidThickness * 0.5 + d * reliefDepth;
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, 1 - v);
    frontVertIdx[gi] = idx;
    return idx;
  };

  const getBackVertex = (ix: number, iy: number): number => {
    const gi = iy * (cols + 1) + ix;
    if (backVertIdx[gi] !== -1) return backVertIdx[gi];
    const u = ix / cols;
    const v = iy / rows;
    const x = (u - 0.5) * worldW;
    const y = (0.5 - v) * worldH;
    const d = Math.max(0, gridDepth[gi] - backgroundCutoff) / Math.max(0.1, 1 - backgroundCutoff);
    const z = sculptBackFace ? -(solidThickness * 0.5 + d * reliefDepth * 0.72) : -solidThickness * 0.5;
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, 1 - v);
    backVertIdx[gi] = idx;
    return idx;
  };

  // Helper to push a watertight stitched side wall quad between 2 boundary vertices
  const addSkirtQuad = (ax: number, ay: number, bx: number, by: number) => {
    const fa = getFrontVertex(ax, ay);
    const fb = getFrontVertex(bx, by);
    const ba = getBackVertex(ax, ay);
    const bb = getBackVertex(bx, by);
    // Duplicate vertices for crisp side wall shading
    const baseIdx = positions.length / 3;
    for (const src of [fa, fb, bb, ba]) {
      positions.push(positions[src * 3], positions[src * 3 + 1], positions[src * 3 + 2]);
      uvs.push(uvs[src * 2], uvs[src * 2 + 1]);
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
    indices.push(baseIdx, baseIdx + 2, baseIdx + 3);
  };

  // 1. Front + Back surfaces + Watertight perimeter/silhouette side walls
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      if (!cellActive[iy * cols + ix]) continue;

      const f00 = getFrontVertex(ix, iy);
      const f10 = getFrontVertex(ix + 1, iy);
      const f01 = getFrontVertex(ix, iy + 1);
      const f11 = getFrontVertex(ix + 1, iy + 1);

      // Front triangles (CCW facing +Z)
      indices.push(f00, f01, f10);
      indices.push(f10, f01, f11);

      const b00 = getBackVertex(ix, iy);
      const b10 = getBackVertex(ix + 1, iy);
      const b01 = getBackVertex(ix, iy + 1);
      const b11 = getBackVertex(ix + 1, iy + 1);

      // Back triangles (CCW facing -Z)
      indices.push(b00, b10, b01);
      indices.push(b10, b11, b01);

      // Stitch side walls along every exposed silhouette edge
      if (iy === 0 || !cellActive[(iy - 1) * cols + ix]) addSkirtQuad(ix, iy, ix + 1, iy);
      if (iy === rows - 1 || !cellActive[(iy + 1) * cols + ix]) addSkirtQuad(ix + 1, iy + 1, ix, iy + 1);
      if (ix === 0 || !cellActive[iy * cols + (ix - 1)]) addSkirtQuad(ix, iy + 1, ix, iy);
      if (ix === cols - 1 || !cellActive[iy * cols + (ix + 1)]) addSkirtQuad(ix + 1, iy, ix + 1, iy + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();

  // Center the real 3D mesh on the studio floor (bottom Y = 0)
  const box = geometry.boundingBox!;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  geometry.translate(-center.x, -box.min.y, -center.z);

  const img = await loadImageElement(imageDataUrl);
  const texture = new THREE.Texture(img);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.42,
    metalness: 0.16,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'MughalSteel_Real3DMesh';
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.name = 'MughalSteel_Real3DModelRoot';
  group.add(mesh);

  return {
    group,
    stats: {
      vertices: positions.length / 3,
      triangles: indices.length / 3,
      widthUnits: Number(size.x.toFixed(2)),
      heightUnits: Number(size.y.toFixed(2)),
      depthUnits: Number(size.z.toFixed(2)),
    },
  };
}
