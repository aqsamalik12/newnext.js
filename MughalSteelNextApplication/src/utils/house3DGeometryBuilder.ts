import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  HouseEditablePart,
  HouseReconstructionModel,
  LightingPreset,
  PlacedProductSelection,
  ProductBackingStyle,
  Vec3,
} from '../types/houseConfigurator';
import { HOUSE_PART_CATEGORY_META } from '../types/houseConfigurator';

const glbSceneCache = new Map<string, Promise<THREE.Group | null>>();

function loadCachedGLBScene(url: string): Promise<THREE.Group | null> {
  if (!url) return Promise.resolve(null);
  const existing = glbSceneCache.get(url);
  if (existing) return existing;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (gltf) => resolve(gltf.scene || null),
      undefined,
      () => resolve(null)
    );
  });
  glbSceneCache.set(url, promise);
  return promise;
}

/**
 * Loads a genuine external .GLB/.glTF product asset and auto-fits it tightly inside the house part span.
 */
function attachCustomGLBProduct(params: {
  parent: THREE.Group;
  fallbackGroup: THREE.Group;
  glbUrl: string;
  partId: string;
  category: string;
  width: number;
  height: number;
  depth: number;
}) {
  const { parent, fallbackGroup, glbUrl, partId, category, width, height, depth } = params;
  void loadCachedGLBScene(glbUrl).then((srcScene) => {
    if (!srcScene || !parent.parent) return;
    const clone = srcScene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const sx = size.x > 0.001 ? width / size.x : 1;
    const sy = size.y > 0.001 ? height / size.y : 1;
    const sz = size.z > 0.001 ? Math.min(Math.max(depth, 0.35) / size.z, Math.max(sx, sy)) : 1;
    clone.scale.set(sx, sy, sz);
    clone.position.set(-center.x * sx, -center.y * sy, -center.z * sz);
    clone.traverse((child) => {
      child.userData.partId = partId;
      child.userData.category = category;
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    fallbackGroup.visible = false;
    parent.add(clone);
  });
}

/**
 * Builds a crisp floating 3D CAD Dimension Callout Sprite (e.g. "14.0 ft × 7.5 ft").
 * Named '__selection_outline__' so it auto-hides during clean PNG & GLB exports.
 */
function createDimensionBadgeSprite(label: string, isSelected: boolean): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = isSelected ? 'rgba(15, 23, 42, 0.92)' : 'rgba(11, 19, 36, 0.82)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 72, 18);
  ctx.fill();

  ctx.strokeStyle = isSelected ? '#3B82F6' : '#F5C542';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = isSelected ? '#93C5FD' : '#F5C542';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.name = '__selection_outline__';
  sprite.renderOrder = 102;
  sprite.scale.set(7.2, 1.35, 1);
  return sprite;
}

interface ArchitecturalTextureBundle {
  stuccoNormal: THREE.CanvasTexture;
  paverAlbedo: THREE.CanvasTexture;
  lawnAlbedo: THREE.CanvasTexture;
  teakWpcAlbedo: THREE.CanvasTexture;
}

let cachedArchTextures: ArchitecturalTextureBundle | null = null;

function getArchitecturalTextures(): ArchitecturalTextureBundle | null {
  if (typeof document === 'undefined') return null;
  if (cachedArchTextures) return cachedArchTextures;

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Subtle architectural plaster / travertine micro-grain normal map
  const sSize = 128;
  const stuccoC = document.createElement('canvas');
  stuccoC.width = sSize;
  stuccoC.height = sSize;
  const sCtx = stuccoC.getContext('2d')!;
  const sImg = sCtx.createImageData(sSize, sSize);
  for (let i = 0; i < sSize * sSize; i++) {
    sImg.data[i * 4] = 128 + Math.round((rand() - 0.5) * 26);
    sImg.data[i * 4 + 1] = 128 + Math.round((rand() - 0.5) * 26);
    sImg.data[i * 4 + 2] = 248;
    sImg.data[i * 4 + 3] = 255;
  }
  sCtx.putImageData(sImg, 0, 0);
  const stuccoNormal = new THREE.CanvasTexture(stuccoC);
  stuccoNormal.wrapS = THREE.RepeatWrapping;
  stuccoNormal.wrapT = THREE.RepeatWrapping;
  stuccoNormal.repeat.set(6, 4);
  stuccoNormal.userData.sharedCache = true;

  // 2. Interlocking Tuff-Tile Driveway Paver Texture
  const pSize = 256;
  const paverC = document.createElement('canvas');
  paverC.width = pSize;
  paverC.height = pSize;
  const pCtx = paverC.getContext('2d')!;
  pCtx.fillStyle = '#4B5563';
  pCtx.fillRect(0, 0, pSize, pSize);
  const rows = 8;
  const cols = 4;
  const rh = pSize / rows;
  const cw = pSize / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw / 2);
    for (let c = -1; c <= cols; c++) {
      const shade = 86 + Math.round((rand() - 0.5) * 18);
      pCtx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
      pCtx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  const paverAlbedo = new THREE.CanvasTexture(paverC);
  paverAlbedo.colorSpace = THREE.SRGBColorSpace;
  paverAlbedo.wrapS = THREE.RepeatWrapping;
  paverAlbedo.wrapT = THREE.RepeatWrapping;
  paverAlbedo.repeat.set(6, 4);
  paverAlbedo.anisotropy = 4;
  paverAlbedo.userData.sharedCache = true;

  // 3. Manicured Architectural Lawn Texture
  const lSize = 128;
  const lawnC = document.createElement('canvas');
  lawnC.width = lSize;
  lawnC.height = lSize;
  const lCtx = lawnC.getContext('2d')!;
  lCtx.fillStyle = '#2F5233';
  lCtx.fillRect(0, 0, lSize, lSize);
  for (let i = 0; i < 900; i++) {
    lCtx.fillStyle = rand() > 0.5 ? '#3D6B42' : '#244127';
    lCtx.fillRect(rand() * lSize, rand() * lSize, 2, 3);
  }
  const lawnAlbedo = new THREE.CanvasTexture(lawnC);
  lawnAlbedo.colorSpace = THREE.SRGBColorSpace;
  lawnAlbedo.wrapS = THREE.RepeatWrapping;
  lawnAlbedo.wrapT = THREE.RepeatWrapping;
  lawnAlbedo.repeat.set(8, 8);
  lawnAlbedo.userData.sharedCache = true;

  // 4. Warm Teak WPC Louver Backing Texture
  const wSize = 256;
  const wpcC = document.createElement('canvas');
  wpcC.width = wSize;
  wpcC.height = wSize;
  const wCtx = wpcC.getContext('2d')!;
  wCtx.fillStyle = '#7C4D2B';
  wCtx.fillRect(0, 0, wSize, wSize);
  for (let y = 0; y < wSize; y += 16) {
    wCtx.fillStyle = '#4A2B16';
    wCtx.fillRect(0, y, wSize, 2);
    wCtx.fillStyle = y % 32 === 0 ? '#8B5832' : '#734524';
    wCtx.fillRect(0, y + 2, wSize, 14);
  }
  const teakWpcAlbedo = new THREE.CanvasTexture(wpcC);
  teakWpcAlbedo.colorSpace = THREE.SRGBColorSpace;
  teakWpcAlbedo.wrapS = THREE.RepeatWrapping;
  teakWpcAlbedo.wrapT = THREE.RepeatWrapping;
  teakWpcAlbedo.userData.sharedCache = true;

  cachedArchTextures = { stuccoNormal, paverAlbedo, lawnAlbedo, teakWpcAlbedo };
  return cachedArchTextures;
}

const skyTextureCache = new Map<LightingPreset, THREE.CanvasTexture>();

/**
 * Builds an atmospheric Architectural Sky Dome for Daylight, Golden Hour, and Night Showcase.
 */
export function createArchitecturalSkyDome(preset: LightingPreset): THREE.Mesh {
  let tex = skyTextureCache.get(preset);
  if (!tex && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);

    if (preset === 'daylight') {
      grad.addColorStop(0.0, '#1E40AF');
      grad.addColorStop(0.32, '#60A5FA');
      grad.addColorStop(0.51, '#DBEAFE');
      grad.addColorStop(0.57, '#E2E8F0');
      grad.addColorStop(1.0, '#64748B');
    } else if (preset === 'golden_hour') {
      grad.addColorStop(0.0, '#0F172A');
      grad.addColorStop(0.26, '#3B2F63');
      grad.addColorStop(0.44, '#C2410C');
      grad.addColorStop(0.53, '#F59E0B');
      grad.addColorStop(0.61, '#78350F');
      grad.addColorStop(1.0, '#1E293B');
    } else {
      grad.addColorStop(0.0, '#020617');
      grad.addColorStop(0.34, '#0B132B');
      grad.addColorStop(0.54, '#1E293B');
      grad.addColorStop(1.0, '#070C15');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    if (preset === 'night_showcase') {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
      let s = 42;
      for (let i = 0; i < 120; i++) {
        s = (s * 16807) % 2147483647;
        const sx = s % 512;
        s = (s * 16807) % 2147483647;
        const sy = s % 210;
        const r = i % 5 === 0 ? 1.5 : 0.85;
        ctx.fillRect(sx, sy, r, r);
      }
    }

    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.sharedCache = true;
    skyTextureCache.set(preset, tex);
  }

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(185, 32, 20),
    new THREE.MeshBasicMaterial({ map: tex || null, side: THREE.BackSide, depthWrite: false })
  );
  dome.name = 'ArchitecturalSkyDome';
  return dome;
}

interface Product3DReliefMaps {
  albedo: THREE.CanvasTexture;
  grayscaleAlbedo: THREE.CanvasTexture;
  displacement: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  alphaCutout: THREE.CanvasTexture | null;
  hasStudioCutout: boolean;
}

const product3DMapsCache = new Map<string, Promise<Product3DReliefMaps | null>>();

/**
 * Converts ANY Mughal Steel website product photo into high-definition 384×384 real 3D PBR maps:
 * Albedo + Grayscale Tintable Albedo + Height/Displacement Map + Sobel Normal Map + Smart Studio-White Cutout Alpha!
 */
function convertProductImageTo3DMaps(imageUrl: string): Promise<Product3DReliefMaps | null> {
  if (!imageUrl || typeof document === 'undefined') return Promise.resolve(null);
  const existing = product3DMapsCache.get(imageUrl);
  if (existing) return existing;

  const promise = new Promise<Product3DReliefMaps | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 384;
        const albedoCanvas = document.createElement('canvas');
        albedoCanvas.width = size;
        albedoCanvas.height = size;
        const aCtx = albedoCanvas.getContext('2d');
        if (!aCtx) return resolve(null);
        aCtx.drawImage(img, 0, 0, size, size);
        const src = aCtx.getImageData(0, 0, size, size).data;

        const isNearWhite = new Uint8Array(size * size);
        let whiteCount = 0;
        for (let i = 0; i < size * size; i++) {
          const r = src[i * 4];
          const g = src[i * 4 + 1];
          const b = src[i * 4 + 2];
          const a = src[i * 4 + 3];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          if (a < 30 || (r > 232 && g > 232 && b > 232 && maxC - minC < 18)) {
            isNearWhite[i] = 1;
            whiteCount++;
          }
        }
        const whiteRatio = whiteCount / (size * size);
        const hasStudioCutout = whiteRatio > 0.12 && whiteRatio < 0.82;

        const lum = new Float32Array(size * size);
        const grayCanvas = document.createElement('canvas');
        grayCanvas.width = size;
        grayCanvas.height = size;
        const gCtx = grayCanvas.getContext('2d')!;
        const grayData = gCtx.createImageData(size, size);

        const alphaCanvas = document.createElement('canvas');
        alphaCanvas.width = size;
        alphaCanvas.height = size;
        const alCtx = alphaCanvas.getContext('2d')!;
        const alphaData = alCtx.createImageData(size, size);

        for (let i = 0; i < size * size; i++) {
          const r = src[i * 4];
          const g = src[i * 4 + 1];
          const b = src[i * 4 + 2];
          const a = src[i * 4 + 3] / 255;
          const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const cutoutMask = hasStudioCutout && isNearWhite[i] ? 0 : 1;
          lum[i] = hasStudioCutout ? (1 - l * 0.65) * cutoutMask : l * a;

          const gVal = Math.min(255, Math.max(48, Math.round((0.42 + l * 0.58) * 255)));
          grayData.data[i * 4] = gVal;
          grayData.data[i * 4 + 1] = gVal;
          grayData.data[i * 4 + 2] = gVal;
          grayData.data[i * 4 + 3] = 255;

          const aOut = cutoutMask ? 255 : 0;
          alphaData.data[i * 4] = aOut;
          alphaData.data[i * 4 + 1] = aOut;
          alphaData.data[i * 4 + 2] = aOut;
          alphaData.data[i * 4 + 3] = 255;
        }
        gCtx.putImageData(grayData, 0, 0);
        alCtx.putImageData(alphaData, 0, 0);

        const heightField = new Float32Array(size * size);
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = y * size + x;
            const xm = Math.max(0, x - 1);
            const xp = Math.min(size - 1, x + 1);
            const ym = Math.max(0, y - 1);
            const yp = Math.min(size - 1, y + 1);
            const gx = lum[y * size + xp] - lum[y * size + xm];
            const gy = lum[yp * size + x] - lum[ym * size + x];
            const edge = Math.min(1, Math.hypot(gx, gy) * 2.8);
            heightField[idx] = Math.max(0, Math.min(1, lum[idx] * 0.62 + edge * 0.58));
          }
        }

        const dispCanvas = document.createElement('canvas');
        dispCanvas.width = size;
        dispCanvas.height = size;
        const dCtx = dispCanvas.getContext('2d')!;
        const dispData = dCtx.createImageData(size, size);

        const normCanvas = document.createElement('canvas');
        normCanvas.width = size;
        normCanvas.height = size;
        const nCtx = normCanvas.getContext('2d')!;
        const normData = nCtx.createImageData(size, size);

        const strength = 3.8;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = y * size + x;
            const hVal = Math.round(heightField[idx] * 255);
            dispData.data[idx * 4] = hVal;
            dispData.data[idx * 4 + 1] = hVal;
            dispData.data[idx * 4 + 2] = hVal;
            dispData.data[idx * 4 + 3] = 255;

            const xm = Math.max(0, x - 1);
            const xp = Math.min(size - 1, x + 1);
            const ym = Math.max(0, y - 1);
            const yp = Math.min(size - 1, y + 1);
            const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
            const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
            const invLen = 1 / Math.hypot(-dX, -dY, 1);
            normData.data[idx * 4] = Math.round(((-dX * invLen) * 0.5 + 0.5) * 255);
            normData.data[idx * 4 + 1] = Math.round(((-dY * invLen) * 0.5 + 0.5) * 255);
            normData.data[idx * 4 + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
            normData.data[idx * 4 + 3] = 255;
          }
        }
        dCtx.putImageData(dispData, 0, 0);
        nCtx.putImageData(normData, 0, 0);

        const albedo = new THREE.CanvasTexture(albedoCanvas);
        albedo.colorSpace = THREE.SRGBColorSpace;
        albedo.anisotropy = 4;
        albedo.userData.sharedCache = true;

        const grayscaleAlbedo = new THREE.CanvasTexture(grayCanvas);
        grayscaleAlbedo.colorSpace = THREE.SRGBColorSpace;
        grayscaleAlbedo.anisotropy = 4;
        grayscaleAlbedo.userData.sharedCache = true;

        const displacement = new THREE.CanvasTexture(dispCanvas);
        displacement.userData.sharedCache = true;

        const normal = new THREE.CanvasTexture(normCanvas);
        normal.userData.sharedCache = true;

        const alphaCutout = hasStudioCutout ? new THREE.CanvasTexture(alphaCanvas) : null;
        if (alphaCutout) alphaCutout.userData.sharedCache = true;

        resolve({ albedo, grayscaleAlbedo, displacement, normal, alphaCutout, hasStudioCutout });
      } catch {
        try {
          const size = 256;
          const albedoCanvas = document.createElement('canvas');
          albedoCanvas.width = size;
          albedoCanvas.height = size;
          const aCtx = albedoCanvas.getContext('2d');
          if (!aCtx) return resolve(null);
          aCtx.drawImage(img, 0, 0, size, size);

          const dispCanvas = document.createElement('canvas');
          dispCanvas.width = size;
          dispCanvas.height = size;
          const dCtx = dispCanvas.getContext('2d')!;
          dCtx.fillStyle = '#808080';
          dCtx.fillRect(0, 0, size, size);
          for (let x = 0; x < size; x += 16) {
            dCtx.fillStyle = '#D8D8D8';
            dCtx.fillRect(x, 0, 5, size);
          }
          dCtx.strokeStyle = '#FFFFFF';
          dCtx.lineWidth = 10;
          dCtx.strokeRect(5, 5, size - 10, size - 10);

          const normCanvas = document.createElement('canvas');
          normCanvas.width = size;
          normCanvas.height = size;
          const nCtx = normCanvas.getContext('2d')!;
          nCtx.fillStyle = '#8080FF';
          nCtx.fillRect(0, 0, size, size);

          const albedo = new THREE.CanvasTexture(albedoCanvas);
          albedo.colorSpace = THREE.SRGBColorSpace;
          albedo.anisotropy = 4;
          albedo.userData.sharedCache = true;
          const displacement = new THREE.CanvasTexture(dispCanvas);
          displacement.userData.sharedCache = true;
          const normal = new THREE.CanvasTexture(normCanvas);
          normal.userData.sharedCache = true;
          resolve({ albedo, grayscaleAlbedo: albedo, displacement, normal, alphaCutout: null, hasStudioCutout: false });
        } catch {
          resolve(null);
        }
      }
    };
    img.onerror = () => {
      if (img.crossOrigin) {
        img.crossOrigin = '';
        img.src = imageUrl;
        return;
      }
      resolve(null);
    };
    img.src = imageUrl;
  });

  product3DMapsCache.set(imageUrl, promise);
  return promise;
}

/**
 * Builds a true dual-sided displaced 3D sculpted panel mesh (front + back + solid steel core)
 * from a website product photo so orbiting 360° shows genuine 3D relief matching the website item!
 */
function attachConverted3DProductPanel(params: {
  parent: THREE.Group;
  fallbackGroup: THREE.Group;
  imageUrl: string;
  partId: string;
  category: string;
  width: number;
  height: number;
  thickness: number;
  reliefScale: number;
  metalness: number;
  roughness: number;
  position?: THREE.Vector3;
  rotationY?: number;
  isDoubleLeaf?: boolean;
  customFinishColor?: string;
  backingStyle?: ProductBackingStyle;
  leftHingeTarget?: THREE.Group;
  rightHingeTarget?: THREE.Group;
}) {
  const {
    parent,
    fallbackGroup,
    imageUrl,
    partId,
    category,
    width,
    height,
    thickness,
    reliefScale,
    metalness,
    roughness,
    position,
    rotationY = 0,
    isDoubleLeaf = false,
    customFinishColor,
    backingStyle = 'auto',
    leftHingeTarget,
    rightHingeTarget,
  } = params;

  void convertProductImageTo3DMaps(imageUrl).then((maps) => {
    if (!maps || !parent.parent) return;

    const useCustomTint = Boolean(customFinishColor && customFinishColor !== 'original');
    const useCutout =
      Boolean(maps.alphaCutout) &&
      (backingStyle === 'open_cutout' ||
        backingStyle === 'matte_black_sheet' ||
        backingStyle === 'frosted_polycarbonate' ||
        backingStyle === 'teak_wpc' ||
        (backingStyle === 'auto' && maps.hasStudioCutout));

    const pbrMat = new THREE.MeshStandardMaterial({
      map: useCustomTint ? maps.grayscaleAlbedo : maps.albedo,
      color: useCustomTint ? new THREE.Color(customFinishColor!) : new THREE.Color('#FFFFFF'),
      alphaMap: useCutout ? maps.alphaCutout : null,
      alphaTest: useCutout ? 0.45 : 0,
      displacementMap: maps.displacement,
      displacementScale: reliefScale,
      normalMap: maps.normal,
      normalScale: new THREE.Vector2(1.6, 1.6),
      metalness: useCustomTint ? 0.78 : Math.min(0.85, Math.max(0.32, metalness * 0.75)),
      roughness: useCustomTint ? 0.28 : Math.max(0.2, roughness),
      side: THREE.DoubleSide,
    });

    const archTex = getArchitecturalTextures();
    let backingMat: THREE.Material | null = null;
    if (backingStyle === 'open_cutout') {
      backingMat = null;
    } else if (backingStyle === 'matte_black_sheet') {
      backingMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.65, roughness: 0.48 });
    } else if (backingStyle === 'frosted_polycarbonate') {
      backingMat = new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        metalness: 0.1,
        roughness: 0.22,
        transparent: true,
        opacity: 0.56,
      });
    } else if (backingStyle === 'teak_wpc') {
      backingMat = new THREE.MeshStandardMaterial({
        map: archTex?.teakWpcAlbedo || null,
        color: '#FFFFFF',
        metalness: 0.08,
        roughness: 0.62,
      });
    } else if (!useCutout) {
      backingMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.75, roughness: 0.4 });
    }

    const buildLeafInto = (targetContainer: THREE.Group, leafW: number, offsetX: number, uvHalf?: 'left' | 'right') => {
      if (backingMat) {
        const core = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.3, leafW - 0.06), Math.max(0.3, height - 0.06), Math.max(0.06, thickness * 0.48)),
          backingMat
        );
        core.position.set(offsetX, 0, 0);
        core.castShadow = backingStyle !== 'frosted_polycarbonate';
        core.receiveShadow = true;
        targetContainer.add(core);
      }

      const makeLeafGeo = () => {
        const geo = new THREE.PlaneGeometry(leafW, height, 36, 28);
        if (uvHalf) {
          const uv = geo.attributes.uv;
          for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i);
            uv.setX(i, uvHalf === 'left' ? u * 0.5 : 0.5 + u * 0.5);
          }
          uv.needsUpdate = true;
        }
        return geo;
      };

      const frontMesh = new THREE.Mesh(makeLeafGeo(), pbrMat);
      frontMesh.position.set(offsetX, 0, thickness * 0.28);
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;
      targetContainer.add(frontMesh);

      const backMesh = new THREE.Mesh(makeLeafGeo(), pbrMat);
      backMesh.position.set(offsetX, 0, -thickness * 0.28);
      backMesh.rotation.y = Math.PI;
      backMesh.castShadow = true;
      backMesh.receiveShadow = true;
      targetContainer.add(backMesh);
    };

    if (isDoubleLeaf && leftHingeTarget && rightHingeTarget) {
      const leafW = Math.max(1.2, (width - 0.24) / 2);
      const lGroup = new THREE.Group();
      lGroup.name = 'ConvertedWebsiteProduct3DLeafLeft';
      buildLeafInto(lGroup, leafW, leafW / 2 + 0.05, 'left');
      lGroup.traverse((child) => {
        child.userData.partId = partId;
        child.userData.category = category;
      });
      leftHingeTarget.add(lGroup);

      const rGroup = new THREE.Group();
      rGroup.name = 'ConvertedWebsiteProduct3DLeafRight';
      buildLeafInto(rGroup, leafW, -leafW / 2 - 0.05, 'right');
      rGroup.traverse((child) => {
        child.userData.partId = partId;
        child.userData.category = category;
      });
      rightHingeTarget.add(rGroup);

      fallbackGroup.visible = false;
      return;
    }

    if (!isDoubleLeaf && leftHingeTarget) {
      const sGroup = new THREE.Group();
      sGroup.name = 'ConvertedWebsiteProduct3DSingleLeaf';
      buildLeafInto(sGroup, width, width / 2 + 0.04);
      sGroup.traverse((child) => {
        child.userData.partId = partId;
        child.userData.category = category;
      });
      leftHingeTarget.add(sGroup);
      fallbackGroup.visible = false;
      return;
    }

    const sculptedGroup = new THREE.Group();
    sculptedGroup.name = 'ConvertedWebsiteProduct3DMesh';
    if (position) sculptedGroup.position.copy(position);
    sculptedGroup.rotation.y = rotationY;

    if (isDoubleLeaf && width > 5.5) {
      const leafW = (width - 0.24) / 2;
      buildLeafInto(sculptedGroup, leafW, -leafW / 2 - 0.08, 'left');
      buildLeafInto(sculptedGroup, leafW, leafW / 2 + 0.08, 'right');
    } else {
      buildLeafInto(sculptedGroup, width, 0);
    }

    sculptedGroup.traverse((child) => {
      child.userData.partId = partId;
      child.userData.category = category;
    });

    fallbackGroup.visible = false;
    parent.add(sculptedGroup);
  });
}

export function disposeThreeHierarchy(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && !std.map.userData?.sharedCache) std.map.dispose();
      if (std.alphaMap && !std.alphaMap.userData?.sharedCache) std.alphaMap.dispose();
      if (std.displacementMap && !std.displacementMap.userData?.sharedCache) std.displacementMap.dispose();
      if (std.normalMap && !std.normalMap.userData?.sharedCache) std.normalMap.dispose();
      m.dispose();
    }
  });
}

function hashStyleIndex(seed: string, modulo: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h % modulo;
}

function pickProductMetalStyle(selection?: PlacedProductSelection): {
  primaryColor: string;
  accentColor: string;
  metalness: number;
  roughness: number;
  isGlass: boolean;
  patternVariant: number;
} {
  if (!selection) {
    return {
      primaryColor: '#475569',
      accentColor: '#94A3B8',
      metalness: 0.45,
      roughness: 0.55,
      isGlass: false,
      patternVariant: 0,
    };
  }
  const text = `${selection.productName} ${selection.material} ${selection.finish} ${selection.productCode}`.toLowerCase();
  const isGlass = text.includes('glass') || text.includes('tempered');
  const isGold = text.includes('gold') || text.includes('brass') || text.includes('champagne') || text.includes('pvd');
  const isBronze = text.includes('bronze') || text.includes('wrought') || text.includes('copper') || text.includes('heritage');
  const isStainless = text.includes('stainless') || text.includes('ss') || text.includes('chrome') || text.includes('silver');
  const isWhite = text.includes('white') || text.includes('ivory');

  const primaryColor = isGold
    ? '#C9A449'
    : isBronze
    ? '#6B4C35'
    : isStainless
    ? '#CBD5E1'
    : isWhite
    ? '#E2E8F0'
    : '#1F2937';

  const accentColor = isGold
    ? '#F5D061'
    : isBronze
    ? '#D4AF37'
    : isStainless
    ? '#F8FAFC'
    : '#C5A880';

  return {
    primaryColor,
    accentColor,
    metalness: isStainless ? 0.9 : isGold ? 0.86 : 0.72,
    roughness: isStainless ? 0.2 : isGold ? 0.24 : 0.36,
    isGlass,
    patternVariant: hashStyleIndex(selection.productCode || selection.productId, 4),
  };
}

/**
 * Validates whether a selected product can physically fit a given editable part span.
 */
export function checkProductFitForPart(
  part: HouseEditablePart,
  productName: string,
  minSpanFt?: number,
  maxSpanFt?: number
): string | undefined {
  const meta = HOUSE_PART_CATEGORY_META[part.category];
  const minW = minSpanFt ?? meta.defaultMinSpanFt;
  const maxW = maxSpanFt ?? meta.defaultMaxSpanFt;

  let actualSpan = part.widthFt;
  if (part.pathPoints && part.pathPoints.length >= 2) {
    actualSpan = 0;
    for (let i = 1; i < part.pathPoints.length; i++) {
      const a = part.pathPoints[i - 1];
      const b = part.pathPoints[i];
      actualSpan += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
  }

  if (actualSpan < minW * 0.75) {
    return `${productName} needs at least ${minW}ft span (current area is ${actualSpan.toFixed(1)}ft). Custom fabrication sizing required.`;
  }
  if (actualSpan > maxW * 1.15) {
    return `${productName} max recommended single span is ${maxW}ft (current area is ${actualSpan.toFixed(1)}ft). Intermediate support post advised.`;
  }
  return undefined;
}

/**
 * Builds a subtle canvas texture marking unobserved elevations conservatively as "Estimated view"
 * while preserving the house's real extracted wall color.
 */
function createEstimatedWallTexture(hexColor: string, sideLabel: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural plaster texture lines
  ctx.strokeStyle = 'rgba(0,0,0,0.04)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Subtle conservative watermark stamp on estimated sides
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`ESTIMATED VIEW (${sideLabel.toUpperCase()})`, 256, 476);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1. BUILD GENUINE 3D PROCEDURAL HOUSE EXTERIOR (Unique per photo!)
 * Walls, roof (flat parapet / pitched gable / hip / stepped), balconies (ONLY if detected!),
 * pillars, recessed windows, boundary walls, side stairs, and cleaned observed front finish.
 */
export function buildProceduralHouseExterior(
  model: HouseReconstructionModel,
  cleanedFrontTextureUrl?: string | null,
  options?: { lightingPreset?: LightingPreset; showLandscaping?: boolean; wallPaintOverride?: string | null }
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'HouseBaseExterior';

  const preset: LightingPreset = options?.lightingPreset || 'daylight';
  const showLandscaping = options?.showLandscaping !== false;
  const wallPaintOverride = options?.wallPaintOverride || null;
  const isNight = preset === 'night_showcase';
  const isGolden = preset === 'golden_hour';
  const archTex = getArchitecturalTextures();

  const { palette, houseWidthFt, houseDepthFt, storeys, storeyHeightFt, roofShape, roofPitchDeg } = model;
  const totalH = storeys * storeyHeightFt;
  const halfW = houseWidthFt / 2;
  const halfD = houseDepthFt / 2;
  const yardFrontZ = halfD + 9.5;

  const effectivePrimaryWall = wallPaintOverride || palette.primaryWall;
  const effectiveBoundaryWall = wallPaintOverride || palette.boundaryWallColor;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: effectivePrimaryWall,
    roughness: 0.82,
    metalness: 0.03,
    normalMap: archTex?.stuccoNormal || null,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: palette.secondaryWall,
    roughness: 0.74,
    metalness: 0.06,
    normalMap: archTex?.stuccoNormal || null,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: palette.trimColor, roughness: 0.48, metalness: 0.2 });
  const roofMat = new THREE.MeshStandardMaterial({ color: palette.roofColor, roughness: 0.72, metalness: 0.08 });
  const boundaryMat = new THREE.MeshStandardMaterial({
    color: effectiveBoundaryWall,
    roughness: 0.84,
    metalness: 0.03,
    normalMap: archTex?.stuccoNormal || null,
    normalScale: new THREE.Vector2(0.32, 0.32),
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: isNight ? '#FDE68A' : palette.glassTint || '#2D4A66',
    emissive: isNight ? new THREE.Color('#F59E0B') : isGolden ? new THREE.Color('#B45309') : new THREE.Color('#000000'),
    emissiveIntensity: isNight ? 0.55 : isGolden ? 0.14 : 0,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: isNight ? 0.92 : 0.82,
  });

  // Expansive architectural ground plane blending into horizon fog
  const horizonGround = new THREE.Mesh(
    new THREE.CircleGeometry(165, 48),
    new THREE.MeshStandardMaterial({
      color: isNight ? '#111827' : isGolden ? '#3F3F46' : '#64748B',
      roughness: 0.96,
      metalness: 0.02,
    })
  );
  horizonGround.rotation.x = -Math.PI / 2;
  horizonGround.position.set(0, -0.32, 0);
  horizonGround.receiveShadow = true;
  root.add(horizonGround);

  // Road apron & paved street curb outside front boundary wall
  const roadMesh = new THREE.Mesh(
    new THREE.BoxGeometry(houseWidthFt + 95, 0.18, 22),
    new THREE.MeshStandardMaterial({ color: isNight ? '#18181B' : '#334155', roughness: 0.92 })
  );
  roadMesh.position.set(0, -0.22, yardFrontZ + 14.5);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const curbMesh = new THREE.Mesh(
    new THREE.BoxGeometry(houseWidthFt + 52, 0.36, 0.9),
    new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.78 })
  );
  curbMesh.position.set(0, -0.1, yardFrontZ + 3.8);
  curbMesh.receiveShadow = true;
  root.add(curbMesh);

  // Main property courtyard plinth
  const groundMesh = new THREE.Mesh(
    new THREE.BoxGeometry(houseWidthFt + 28, 0.46, houseDepthFt + 32),
    new THREE.MeshStandardMaterial({ color: palette.groundColor || '#4B5563', roughness: 0.9 })
  );
  groundMesh.position.set(0, -0.23, 3);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Interlocking Tuff-Tile Driveway Slab inside front yard & entrance ramp
  const yardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(houseWidthFt + 4.4, 0.16, 15.5),
    new THREE.MeshStandardMaterial({
      map: archTex?.paverAlbedo || null,
      color: '#CBD5E1',
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  yardMesh.position.set(0, 0.08, halfD + 5.6);
  yardMesh.receiveShadow = true;
  root.add(yardMesh);

  // Optional manicured lawn strips & minimalist gate-flanking planters
  if (showLandscaping) {
    const lawnMat = new THREE.MeshStandardMaterial({
      map: archTex?.lawnAlbedo || null,
      color: isNight ? '#1E3A24' : '#FFFFFF',
      roughness: 0.95,
    });
    const leftLawn = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, houseDepthFt + 22), lawnMat);
    leftLawn.position.set(-halfW - 10.6, 0.05, 3);
    leftLawn.receiveShadow = true;
    const rightLawn = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, houseDepthFt + 22), lawnMat);
    rightLawn.position.set(halfW + 10.6, 0.05, 3);
    rightLawn.receiveShadow = true;
    root.add(leftLawn, rightLawn);

    const planterMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: isNight ? '#14532D' : '#2E6B38', roughness: 0.88 });
    [-halfW - 1.4, halfW + 1.4].forEach((px) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 1.8), planterMat);
      box.position.set(px, 0.7, yardFrontZ + 1.7);
      box.castShadow = true;
      box.receiveShadow = true;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), hedgeMat);
      bush.scale.set(1.2, 0.85, 0.85);
      bush.position.set(px, 1.85, yardFrontZ + 1.7);
      bush.castShadow = true;
      root.add(box, bush);
    });
  }

  // Build each architectural massing volume
  for (const block of model.massing) {
    const mat =
      block.colorRole === 'secondary'
        ? secondaryMat
        : block.colorRole === 'trim'
        ? trimMat
        : block.colorRole === 'roof'
        ? roofMat
        : block.colorRole === 'boundary'
        ? boundaryMat
        : primaryMat;

    if (block.id === 'mass-main-body') {
      // Per-face material array: +X right, -X left, +Y top, -Y bottom, +Z front, -Z rear
      const rightMat = model.estimatedSides.includes('right')
        ? new THREE.MeshStandardMaterial({ map: createEstimatedWallTexture(palette.primaryWall, 'Right'), roughness: 0.8 })
        : primaryMat;
      const leftMat = model.estimatedSides.includes('left')
        ? new THREE.MeshStandardMaterial({ map: createEstimatedWallTexture(palette.primaryWall, 'Left'), roughness: 0.8 })
        : primaryMat;
      const rearMat = model.estimatedSides.includes('rear')
        ? new THREE.MeshStandardMaterial({ map: createEstimatedWallTexture(palette.primaryWall, 'Rear'), roughness: 0.8 })
        : primaryMat;

      // Observed front facade keeps genuine 3D material + cleaned texture blend (unless user overrides exterior paint!)
      const frontMat = primaryMat.clone();
      if (cleanedFrontTextureUrl && !model.isDemoModel && !wallPaintOverride) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(cleanedFrontTextureUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          frontMat.map = tex;
          frontMat.color.set('#FFFFFF');
          frontMat.needsUpdate = true;
        });
      }

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(block.widthFt, block.heightFt, block.depthFt),
        [rightMat, leftMat, roofMat, primaryMat, frontMat, rearMat]
      );
      body.position.set(block.x, block.y, block.z);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);

      // Architectural Slate Dado Plinth Skirting grounding the house massing to the courtyard
      const plinthMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75, metalness: 0.08 });
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(block.widthFt + 0.42, 1.75, block.depthFt + 0.42),
        plinthMat
      );
      plinth.position.set(block.x, 0.88, block.z);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      root.add(plinth);
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(block.widthFt, block.heightFt, block.depthFt), mat);
      m.position.set(block.x, block.y, block.z);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }
  }

  // Genuine 3D Roof Structure (Pitched Gable / Hip Sloped / Flat Parapet / Stepped Modern)
  if (roofShape === 'pitched_gable' || roofShape === 'hip_sloped') {
    const pitchRad = ((Math.max(15, roofPitchDeg || 22)) * Math.PI) / 180;
    const ridgeH = Math.min(11, Math.max(4.5, (houseDepthFt * 0.5) * Math.tan(pitchRad)));

    if (roofShape === 'pitched_gable') {
      const shape = new THREE.Shape();
      shape.moveTo(-halfW - 1.2, 0);
      shape.lineTo(0, ridgeH);
      shape.lineTo(halfW + 1.2, 0);
      shape.closePath();
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: houseDepthFt + 2.4,
        bevelEnabled: false,
      });
      extrudeGeo.translate(0, totalH, -halfD - 1.2);
      const gableRoof = new THREE.Mesh(extrudeGeo, roofMat);
      gableRoof.castShadow = true;
      gableRoof.receiveShadow = true;
      root.add(gableRoof);
    } else {
      // Hip sloped 4-sided pyramid roof
      const radius = Math.hypot(halfW + 1.4, halfD + 1.4);
      const hipGeo = new THREE.ConeGeometry(radius, ridgeH, 4);
      hipGeo.rotateY(Math.PI / 4);
      const hipRoof = new THREE.Mesh(hipGeo, roofMat);
      hipRoof.scale.set((houseWidthFt + 2.4) / (radius * Math.SQRT2), 1, (houseDepthFt + 2.4) / (radius * Math.SQRT2));
      hipRoof.position.set(0, totalH + ridgeH / 2, 0);
      hipRoof.castShadow = true;
      root.add(hipRoof);
    }
  } else {
    // Modern flat roof parapet walls + overhanging architectural coping cap
    const pH = 2.6;
    const pT = 0.8;
    const frontP = new THREE.Mesh(new THREE.BoxGeometry(houseWidthFt + 0.6, pH, pT), trimMat);
    frontP.position.set(0, totalH + pH / 2, halfD - pT / 2 + 0.15);
    const frontCoping = new THREE.Mesh(new THREE.BoxGeometry(houseWidthFt + 1.1, 0.28, pT + 0.42), roofMat);
    frontCoping.position.set(0, totalH + pH + 0.14, halfD - pT / 2 + 0.15);
    const backP = new THREE.Mesh(new THREE.BoxGeometry(houseWidthFt + 0.6, pH, pT), trimMat);
    backP.position.set(0, totalH + pH / 2, -halfD + pT / 2 - 0.15);
    const leftP = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, houseDepthFt), trimMat);
    leftP.position.set(-halfW + pT / 2 - 0.15, totalH + pH / 2, 0);
    const rightP = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, houseDepthFt), trimMat);
    rightP.position.set(halfW - pT / 2 + 0.15, totalH + pH / 2, 0);
    root.add(frontP, frontCoping, backP, leftP, rightP);
  }

  // Facade Architectural Up-Down LED Wall Sconces (soft warm glow in Golden Hour & Night LED modes!)
  const sconceHousingMat = new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.78, roughness: 0.3 });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: new THREE.Color('#F59E0B'),
    emissiveIntensity: isNight ? 2.4 : isGolden ? 1.1 : 0.05,
    roughness: 0.2,
  });
  [-halfW * 0.72, halfW * 0.72].forEach((sx) => {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 0.36), sconceHousingMat);
    housing.position.set(sx, storeyHeightFt * 0.62, halfD + 0.2);
    const topGlow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.28), sconceGlowMat);
    topGlow.position.set(sx, storeyHeightFt * 0.62 + 0.6, halfD + 0.2);
    const botGlow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.28), sconceGlowMat);
    botGlow.position.set(sx, storeyHeightFt * 0.62 - 0.6, halfD + 0.2);
    root.add(housing, topGlow, botGlow);
    if (isNight) {
      const wallLight = new THREE.PointLight('#FBBF24', 10, 18, 1.9);
      wallLight.position.set(sx, storeyHeightFt * 0.62, halfD + 1.1);
      root.add(wallLight);
    }
  });

  // Floor separation slab cornice on 2+ storey homes
  if (storeys >= 2) {
    for (let fl = 1; fl < storeys; fl++) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(houseWidthFt + 0.5, 0.55, houseDepthFt + 0.5),
        trimMat
      );
      band.position.set(0, fl * storeyHeightFt, 0);
      root.add(band);
    }
  }

  // Balconies (STRICTLY only built if model.balconies has entries — single-storey gets ZERO!)
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: new THREE.Color('#F59E0B'),
    emissiveIntensity: isNight ? 2.6 : isGolden ? 1.1 : 0.05,
    roughness: 0.3,
  });
  for (const b of model.balconies) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(b.widthFt, b.thicknessFt, b.depthFt), trimMat);
    slab.position.set(b.x, b.y, b.z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    root.add(slab);

    if (isNight || isGolden) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(b.widthFt * 0.88, 0.08, 0.16), ledStripMat);
      strip.position.set(b.x, b.y - b.thicknessFt / 2 - 0.04, b.z + b.depthFt * 0.35);
      root.add(strip);
    }

    const door = new THREE.Mesh(new THREE.BoxGeometry(Math.min(b.widthFt * 0.55, 10), 7.2, 0.25), glassMat);
    door.position.set(b.x, b.y + 3.9, halfD + 0.08);
    root.add(door);
  }

  // Recessed 3D Window & Door Openings (frames + recessed glazing)
  for (const op of model.openings) {
    const g = new THREE.Group();
    g.position.set(op.position.x, op.position.y, op.position.z);
    if (op.side === 'right') g.rotation.y = Math.PI / 2;
    else if (op.side === 'left') g.rotation.y = -Math.PI / 2;
    else if (op.side === 'rear') g.rotation.y = Math.PI;

    const frameThick = 0.24;
    const topF = new THREE.Mesh(new THREE.BoxGeometry(op.widthFt + 0.3, frameThick, 0.38), trimMat);
    topF.position.set(0, op.heightFt / 2, 0);
    const botF = new THREE.Mesh(new THREE.BoxGeometry(op.widthFt + 0.3, frameThick, 0.45), trimMat);
    botF.position.set(0, -op.heightFt / 2, 0.04);
    const leftF = new THREE.Mesh(new THREE.BoxGeometry(frameThick, op.heightFt, 0.38), trimMat);
    leftF.position.set(-op.widthFt / 2, 0, 0);
    const rightF = new THREE.Mesh(new THREE.BoxGeometry(frameThick, op.heightFt, 0.38), trimMat);
    rightF.position.set(op.widthFt / 2, 0, 0);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(op.widthFt - 0.2, op.heightFt - 0.2, 0.08), glassMat);
    pane.position.set(0, 0, -0.04);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, op.heightFt - 0.2, 0.14), trimMat);
    g.add(topF, botF, leftF, rightF, pane, mullion);
    root.add(g);
  }

  // Entrance & Boundary Pillars + Architectural Stone Caps + Warm LED Pillar Lamps!
  const lampGlassMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: new THREE.Color('#FBBF24'),
    emissiveIntensity: isNight ? 2.8 : isGolden ? 1.35 : 0.12,
    roughness: 0.2,
  });
  const lampBaseMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.8, roughness: 0.35 });

  model.pillars.forEach((p, idx) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(p.widthFt, p.heightFt, p.depthFt), boundaryMat);
    col.position.set(p.x, p.yBottom + p.heightFt / 2, p.z);
    col.castShadow = true;
    col.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(p.widthFt + 0.42, 0.34, p.depthFt + 0.42), trimMat);
    cap.position.set(p.x, p.yBottom + p.heightFt + 0.17, p.z);
    root.add(col, cap);

    const lampBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.68), lampBaseMat);
    lampBase.position.set(p.x, p.yBottom + p.heightFt + 0.42, p.z);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 0.56), lampGlassMat);
    lantern.position.set(p.x, p.yBottom + p.heightFt + 0.9, p.z);
    const lampHat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.76), lampBaseMat);
    lampHat.position.set(p.x, p.yBottom + p.heightFt + 1.36, p.z);
    root.add(lampBase, lantern, lampHat);

    if ((isNight || isGolden) && idx < 3) {
      const ptLight = new THREE.PointLight('#FBBF24', isNight ? 18 : 7, 26, 1.8);
      ptLight.position.set(p.x, p.yBottom + p.heightFt + 1.2, p.z + 1.0);
      root.add(ptLight);
    }
  });

  // Boundary Walls (left/right return walls + solid lower front base wall leaving clean gate & boundary-insert openings!)
  if (model.hasBoundaryWall) {
    const wallH = model.boundaryWallHeightFt;
    const leftX = -halfW - 2.2;
    const rightX = halfW + 2.2;

    // Side perimeter walls
    const sideLen = yardFrontZ + halfD;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, wallH, sideLen), boundaryMat);
    leftWall.position.set(leftX, wallH / 2, (yardFrontZ - halfD) / 2);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, wallH, sideLen), boundaryMat);
    rightWall.position.set(rightX, wallH / 2, (yardFrontZ - halfD) / 2);
    root.add(leftWall, rightWall);

    // Front boundary wall segments cleanly cut around Main Gate & Pedestrian Gate openings
    const cutouts = model.editableParts
      .filter((p) => p.side === 'front' && (p.category === 'main_gate' || p.category === 'pedestrian_gate'))
      .map((p) => ({ minX: p.position.x - p.widthFt / 2 - 0.8, maxX: p.position.x + p.widthFt / 2 + 0.8 }))
      .sort((a, b) => a.minX - b.minX);

    let cursorX = leftX;
    for (const cut of cutouts) {
      if (cut.minX - cursorX > 1.0) {
        const segW = cut.minX - cursorX;
        const baseWall = new THREE.Mesh(new THREE.BoxGeometry(segW, wallH * 0.62, 0.8), boundaryMat);
        baseWall.position.set(cursorX + segW / 2, (wallH * 0.62) / 2, yardFrontZ);
        baseWall.castShadow = true;
        baseWall.receiveShadow = true;
        root.add(baseWall);
      }
      cursorX = Math.max(cursorX, cut.maxX);
    }
    if (rightX - cursorX > 1.0) {
      const segW = rightX - cursorX;
      const baseWall = new THREE.Mesh(new THREE.BoxGeometry(segW, wallH * 0.62, 0.8), boundaryMat);
      baseWall.position.set(cursorX + segW / 2, (wallH * 0.62) / 2, yardFrontZ);
      baseWall.castShadow = true;
      baseWall.receiveShadow = true;
      root.add(baseWall);
    }
  }

  // Concrete side exterior staircase steps under any detected stair_railing
  for (const part of model.editableParts) {
    if (part.category === 'stair_railing' && part.pathPoints && part.pathPoints.length >= 2) {
      const p0 = part.pathPoints[0];
      const p1 = part.pathPoints[part.pathPoints.length - 1];
      const steps = 12;
      const stepMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.85 });
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const sx = p0.x + (p1.x - p0.x) * t - 1.2;
        const sy = p0.y + (p1.y - p0.y) * t;
        const sz = p0.z + (p1.z - p0.z) * t;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 1.1), stepMat);
        tread.position.set(sx, sy - 0.15, sz);
        tread.receiveShadow = true;
        root.add(tread);
      }
    }
  }

  return root;
}

/**
 * 2. BUILD GENUINE MULTI-ANGLE 3D PRODUCT FOR ANY EDITABLE HOUSE PART
 * Supports:
 * - Main Gate & Pedestrian Gate (fits tightly between pillars, 4 distinct architectural designs)
 * - Window Grille, Decorative Facade Panel, Boundary Insert (fits cleanly inside opening)
 * - Balcony & Stair Railings (follows sloped paths, keeps posts vertical, shares corner posts,
 *   repeats decorative modules at fixed pitch WITHOUT stretching patterns!)
 * - Exterior Spiral Staircase (anchored from ground to upper landing!)
 * - Crisp Blue Selection Outline (#3B82F6) on ONLY the selected part!
 */
export function buildEditablePart3DGroup(
  part: HouseEditablePart,
  selection: PlacedProductSelection | undefined,
  isSelected: boolean,
  hideOutlinesForExport = false,
  isHovered = false,
  dimensionOverlay?: { show: boolean; label: string }
): THREE.Group {
  const group = new THREE.Group();
  group.name = `EditablePart_${part.id}`;
  group.userData = { partId: part.id, category: part.category };

  const style = pickProductMetalStyle(selection);
  const effectivePrimary =
    selection?.customFinishColor && selection.customFinishColor !== 'original'
      ? selection.customFinishColor
      : style.primaryColor;
  const reliefMult = selection?.reliefDepth ?? 1.0;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: effectivePrimary,
    metalness: style.metalness,
    roughness: style.roughness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: style.accentColor,
    metalness: Math.min(0.95, style.metalness + 0.12),
    roughness: Math.max(0.15, style.roughness - 0.1),
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#7DD3FC',
    metalness: 0.15,
    roughness: 0.06,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
  });

  // Helper to tag every mesh inside this part with `partId` for single-click raycast selection
  const tagRecursive = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      child.userData.partId = part.id;
      child.userData.category = part.category;
    });
  };

  // =========================================================================
  // A. RAILINGS & SLOPED STAIR RAILINGS (Vertical posts, shared corners, non-stretched modules!)
  // =========================================================================
  if (part.category === 'balcony_railing' || part.category === 'stair_railing') {
    const pts: Vec3[] =
      part.pathPoints && part.pathPoints.length >= 2
        ? part.pathPoints
        : [
            { x: part.position.x - part.widthFt / 2, y: part.position.y - part.heightFt / 2, z: part.position.z },
            { x: part.position.x + part.widthFt / 2, y: part.position.y - part.heightFt / 2, z: part.position.z },
          ];
    const h = Math.max(2.6, part.heightFt);
    const postSize = 0.16;
    const modulePitchFt = 2.4; // Fixed non-stretched architectural module width!

    // Place ONE shared vertical corner post at every polyline vertex (no duplicates at corners!)
    pts.forEach((pt) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(postSize, h, postSize), accentMat);
      post.position.set(pt.x, pt.y + h / 2, pt.z);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(postSize + 0.08, 0.08, postSize + 0.08), accentMat);
      cap.position.set(pt.x, pt.y + h + 0.04, pt.z);
      group.add(cap);
    });

    // Build each span following exact 3D slope while keeping balusters & intermediate posts strictly vertical!
    for (let s = 0; s < pts.length - 1; s++) {
      const a = new THREE.Vector3(pts[s].x, pts[s].y, pts[s].z);
      const b = new THREE.Vector3(pts[s + 1].x, pts[s + 1].y, pts[s + 1].z);
      const segVec = new THREE.Vector3().subVectors(b, a);
      const segLen3D = segVec.length();
      if (segLen3D < 0.3) continue;

      const dir3D = segVec.clone().normalize();
      const horizLen = Math.hypot(segVec.x, segVec.z);

      // Sloped top handrail & bottom rail following exact stair/balcony angle
      const addSlopedRail = (yOff: number, radius: number, mat: THREE.Material) => {
        const railGeo = new THREE.CylinderGeometry(radius, radius, segLen3D, 10);
        const rail = new THREE.Mesh(railGeo, mat);
        rail.position.copy(a).add(b).multiplyScalar(0.5);
        rail.position.y += yOff;
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir3D);
        rail.castShadow = true;
        group.add(rail);
      };
      addSlopedRail(h, 0.085, accentMat);
      addSlopedRail(0.24, 0.06, primaryMat);

      // Repeat fixed-width modules without stretching patterns!
      const moduleCount = Math.max(1, Math.round(horizLen / modulePitchFt));
      for (let mIdx = 0; mIdx < moduleCount; mIdx++) {
        const t0 = mIdx / moduleCount;
        const t1 = (mIdx + 1) / moduleCount;
        const tMid = (t0 + t1) / 2;

        // Intermediate vertical post (skip 0 and moduleCount because corner posts already exist)
        if (mIdx > 0) {
          const px = a.x + segVec.x * t0;
          const py = a.y + segVec.y * t0;
          const pz = a.z + segVec.z * t0;
          const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.13, h, 0.13), accentMat);
          midPost.position.set(px, py + h / 2, pz);
          midPost.castShadow = true;
          group.add(midPost);
        }

        if (style.isGlass) {
          // Tempered glass panel fitted neatly between posts (parallel to horizontal projection, vertical height)
          const mx = a.x + segVec.x * tMid;
          const my = a.y + segVec.y * tMid;
          const mz = a.z + segVec.z * tMid;
          const panelW = Math.max(0.4, (horizLen / moduleCount) - 0.18);
          const glassFallback = new THREE.Group();
          const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, h - 0.42, 0.06), glassMat);
          panel.position.set(mx, my + h / 2 + 0.04, mz);
          panel.rotation.y = Math.atan2(-segVec.z, segVec.x);
          glassFallback.add(panel);
          group.add(glassFallback);

          const prodImg = selection?.transparentPngUrl || selection?.thumbnail;
          if (selection && prodImg) {
            attachConverted3DProductPanel({
              parent: group,
              fallbackGroup: glassFallback,
              imageUrl: prodImg,
              partId: part.id,
              category: part.category,
              width: panelW,
              height: Math.max(1.2, h - 0.42),
              thickness: 0.1,
              reliefScale: 0.08 * reliefMult,
              metalness: 0.35,
              roughness: 0.16,
              position: new THREE.Vector3(mx, my + h / 2 + 0.04, mz),
              rotationY: Math.atan2(-segVec.z, segVec.x),
              isDoubleLeaf: false,
              customFinishColor: selection.customFinishColor,
              backingStyle: selection.backingStyle,
            });
          }
        } else {
          // Procedural vertical balusters (immediate fallback) + 3D-converted website railing module when product photo exists!
          const modFallback = new THREE.Group();
          const balPerModule = style.patternVariant === 1 ? 3 : 4;
          for (let k = 1; k <= balPerModule; k++) {
            const tb = t0 + ((t1 - t0) * k) / (balPerModule + 1);
            const bx = a.x + segVec.x * tb;
            const by = a.y + segVec.y * tb;
            const bz = a.z + segVec.z * tb;
            const bal = new THREE.Mesh(new THREE.BoxGeometry(0.065, h - 0.3, 0.065), primaryMat);
            bal.position.set(bx, by + h / 2 + 0.06, bz);
            modFallback.add(bal);
          }
          if (selection && style.patternVariant >= 1) {
            const mx = a.x + segVec.x * tMid;
            const my = a.y + segVec.y * tMid;
            const mz = a.z + segVec.z * tMid;
            const motif =
              style.patternVariant === 2
                ? new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 18), accentMat)
                : new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08), accentMat);
            motif.position.set(mx, my + h * 0.55, mz);
            motif.rotation.y = Math.atan2(-segVec.z, segVec.x);
            if (style.patternVariant !== 2) motif.rotation.z = Math.PI / 4;
            modFallback.add(motif);
          }
          group.add(modFallback);

          const prodImg = selection?.transparentPngUrl || selection?.thumbnail;
          if (selection && prodImg) {
            const mx = a.x + segVec.x * tMid;
            const my = a.y + segVec.y * tMid;
            const mz = a.z + segVec.z * tMid;
            const panelW = Math.max(0.45, horizLen / moduleCount - 0.16);
            attachConverted3DProductPanel({
              parent: group,
              fallbackGroup: modFallback,
              imageUrl: prodImg,
              partId: part.id,
              category: part.category,
              width: panelW,
              height: Math.max(1.2, h - 0.42),
              thickness: 0.14,
              reliefScale: 0.12 * reliefMult,
              metalness: style.metalness,
              roughness: style.roughness,
              position: new THREE.Vector3(mx, my + h / 2 + 0.06, mz),
              rotationY: Math.atan2(-segVec.z, segVec.x),
              isDoubleLeaf: false,
              customFinishColor: selection.customFinishColor,
              backingStyle: selection.backingStyle,
            });
          }
        }
      }

      // Transparent clickable hit volume along the railing span for effortless click/tap selection
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(segLen3D, h + 0.4, 0.9),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false })
      );
      hitBox.position.copy(a).add(b).multiplyScalar(0.5);
      hitBox.position.y += h / 2;
      hitBox.rotation.y = Math.atan2(-segVec.z, segVec.x);
      group.add(hitBox);
    }
  }
  // =========================================================================
  // B. EXTERIOR SPIRAL STAIRCASE (Anchored to ground & upper landing!)
  // =========================================================================
  else if (part.category === 'spiral_stair') {
    group.position.set(part.position.x, part.position.y, part.position.z);
    group.rotation.y = part.rotationY;
    const radius = Math.max(2.1, part.widthFt / 2);
    const totalH = Math.max(8, part.landingHeightFt || part.heightFt);
    const dirSign = part.spiralClockwise === false ? -1 : 1;

    // Central structural steel column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, totalH + 3.2, 20), accentMat);
    col.position.set(0, (totalH + 3.2) / 2, 0);
    col.castShadow = true;
    group.add(col);

    // Radial steps + vertical outer balusters
    const stepCount = Math.max(13, Math.round(totalH * 1.45));
    const treadGeo = new THREE.BoxGeometry(radius, 0.14, 0.92);
    const handrailPts: THREE.Vector3[] = [];

    for (let i = 0; i <= stepCount; i++) {
      const t = i / stepCount;
      const angle = dirSign * t * Math.PI * 2.15;
      const sy = t * totalH;

      const sg = new THREE.Group();
      sg.position.set(0, sy, 0);
      sg.rotation.y = angle;
      const tread = new THREE.Mesh(treadGeo, primaryMat);
      tread.position.set(radius / 2, 0, 0);
      tread.castShadow = true;
      sg.add(tread);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 8), accentMat);
      post.position.set(radius - 0.1, 1.6, 0);
      sg.add(post);
      group.add(sg);

      handrailPts.push(new THREE.Vector3(Math.cos(angle) * (radius - 0.1), sy + 3.2, -Math.sin(angle) * (radius - 0.1)));
    }

    // Continuous smooth helical handrail tube
    const curve = new THREE.CatmullRomCurve3(handrailPts);
    const railTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.08, 10, false), accentMat);
    railTube.castShadow = true;
    group.add(railTube);

    // Upper landing platform deck
    const landing = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.2, 0.25, radius * 1.1), trimPlatformMat(accentMat));
    landing.position.set(radius * 0.5, totalH, 0);
    group.add(landing);
  }
  // =========================================================================
  // C. MAIN GATE / PEDESTRIAN GATE / WINDOW GRILLE / FACADE PANEL / BOUNDARY INSERT
  // =========================================================================
  else {
    group.position.set(part.position.x, part.position.y, part.position.z);
    group.rotation.y = part.rotationY;

    const w = Math.max(1.5, part.widthFt);
    const h = Math.max(1.5, part.heightFt);
    const d = Math.max(0.14, part.depthFt);
    const fT = part.category === 'main_gate' ? 0.26 : 0.16;

    const procInterior = new THREE.Group();
    let leftHingeGroup: THREE.Group | undefined;
    let rightHingeGroup: THREE.Group | undefined;

    if (part.category === 'main_gate' || part.category === 'pedestrian_gate') {
      leftHingeGroup = new THREE.Group();
      leftHingeGroup.name = 'GateHingeLeft';
      leftHingeGroup.position.set(-w / 2, 0, 0);
      leftHingeGroup.userData.gateHinge = 'left';
      group.add(leftHingeGroup);

      if (part.category === 'main_gate') {
        rightHingeGroup = new THREE.Group();
        rightHingeGroup.name = 'GateHingeRight';
        rightHingeGroup.position.set(w / 2, 0, 0);
        rightHingeGroup.userData.gateHinge = 'right';
        group.add(rightHingeGroup);

        const leafW = w / 2 - 0.06;
        const addLeafFrame = (target: THREE.Group, sign: 1 | -1) => {
          const cx = sign * (leafW / 2);
          const tBar = new THREE.Mesh(new THREE.BoxGeometry(leafW, fT, d), accentMat);
          tBar.position.set(cx, h / 2 - fT / 2, 0);
          const bBar = new THREE.Mesh(new THREE.BoxGeometry(leafW, fT, d), accentMat);
          bBar.position.set(cx, -h / 2 + fT / 2, 0);
          const outerStile = new THREE.Mesh(new THREE.BoxGeometry(fT, h, d), accentMat);
          outerStile.position.set(sign * (fT / 2), 0, 0);
          const innerStile = new THREE.Mesh(new THREE.BoxGeometry(fT * 0.85, h, d * 1.1), accentMat);
          innerStile.position.set(sign * (leafW - fT * 0.42), 0, 0);
          [-h * 0.34, h * 0.34].forEach((hy) => {
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.45, 10), accentMat);
            barrel.position.set(0, hy, 0);
            target.add(barrel);
          });
          target.add(tBar, bBar, outerStile, innerStile);
        };
        addLeafFrame(leftHingeGroup, 1);
        addLeafFrame(rightHingeGroup, -1);
      } else {
        const cx = w / 2;
        const tBar = new THREE.Mesh(new THREE.BoxGeometry(w, fT, d), accentMat);
        tBar.position.set(cx, h / 2 - fT / 2, 0);
        const bBar = new THREE.Mesh(new THREE.BoxGeometry(w, fT, d), accentMat);
        bBar.position.set(cx, -h / 2 + fT / 2, 0);
        const lBar = new THREE.Mesh(new THREE.BoxGeometry(fT, h, d), accentMat);
        lBar.position.set(fT / 2, 0, 0);
        const rBar = new THREE.Mesh(new THREE.BoxGeometry(fT, h, d), accentMat);
        rBar.position.set(w - fT / 2, 0, 0);
        leftHingeGroup.add(tBar, bBar, lBar, rBar);
      }

      group.add(procInterior);
      const plateH = h * (style.patternVariant === 0 ? 0.36 : 0.24);
      const buildProcLeafBars = (target: THREE.Group, leafW: number, sign: 1 | -1) => {
        const cx = sign * (leafW / 2);
        const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(leafW - fT * 1.6, plateH, d * 0.55), primaryMat);
        kickPlate.position.set(cx, -h / 2 + fT + plateH / 2, 0);
        kickPlate.castShadow = true;
        target.add(kickPlate);

        if (style.patternVariant === 0 || style.patternVariant === 2) {
          const slatCount = Math.max(5, Math.floor((h - plateH - 0.6) / 0.55));
          for (let i = 0; i < slatCount; i++) {
            const sy = -h / 2 + plateH + 0.5 + ((h - plateH - 0.8) * i) / Math.max(1, slatCount - 1);
            const slat = new THREE.Mesh(
              new THREE.BoxGeometry(leafW - fT * 1.8, 0.18, d * 0.65),
              i % 3 === 0 ? accentMat : primaryMat
            );
            slat.position.set(cx, sy, 0);
            slat.castShadow = true;
            target.add(slat);
          }
        } else {
          const barCount = Math.max(4, Math.floor(leafW / 0.62));
          for (let i = 1; i < barCount; i++) {
            const bx = sign * ((leafW * i) / barCount);
            const bar = new THREE.Mesh(
              new THREE.BoxGeometry(0.11, h - fT * 2, 0.11),
              i % 4 === 0 ? accentMat : primaryMat
            );
            bar.position.set(bx, 0, 0);
            bar.castShadow = true;
            target.add(bar);
          }
        }
      };

      const procLeft = new THREE.Group();
      const procRight = new THREE.Group();
      if (part.category === 'main_gate' && rightHingeGroup) {
        buildProcLeafBars(procLeft, w / 2 - 0.06, 1);
        buildProcLeafBars(procRight, w / 2 - 0.06, -1);
        leftHingeGroup.add(procLeft);
        rightHingeGroup.add(procRight);
        Object.defineProperty(procInterior, 'visible', {
          set(v: boolean) {
            procLeft.visible = v;
            procRight.visible = v;
          },
          get() {
            return procLeft.visible;
          },
        });
      } else {
        buildProcLeafBars(procLeft, w, 1);
        leftHingeGroup.add(procLeft);
        Object.defineProperty(procInterior, 'visible', {
          set(v: boolean) {
            procLeft.visible = v;
          },
          get() {
            return procLeft.visible;
          },
        });
      }
    } else {
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, fT, d), accentMat);
      topBar.position.set(0, h / 2 - fT / 2, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, fT, d), accentMat);
      botBar.position.set(0, -h / 2 + fT / 2, 0);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(fT, h, d), accentMat);
      leftBar.position.set(-w / 2 + fT / 2, 0, 0);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(fT, h, d), accentMat);
      rightBar.position.set(w / 2 - fT / 2, 0, 0);
      group.add(topBar, botBar, leftBar, rightBar, procInterior);

      if (part.category === 'window_grille' || part.category === 'boundary_insert') {
        const barCount = Math.max(4, Math.floor(w / 0.55));
        for (let i = 1; i < barCount; i++) {
          const bx = -w / 2 + (w * i) / barCount;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, h - fT * 2, 0.08), primaryMat);
          bar.position.set(bx, 0, 0);
          procInterior.add(bar);
          if (part.category === 'boundary_insert' && style.patternVariant >= 1) {
            const spear = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 4), accentMat);
            spear.position.set(bx, h / 2 + 0.15, 0);
            procInterior.add(spear);
          }
        }
        const horizCount = Math.max(2, Math.floor(h / 1.4));
        for (let j = 1; j < horizCount; j++) {
          const hy = -h / 2 + (h * j) / horizCount;
          const hBar = new THREE.Mesh(new THREE.BoxGeometry(w - fT * 2, 0.08, 0.08), accentMat);
          hBar.position.set(0, hy, 0);
          procInterior.add(hBar);
        }
      } else if (part.category === 'facade_panel') {
        const finCount = Math.max(5, Math.floor(w / 0.52));
        for (let i = 1; i < finCount; i++) {
          const fx = -w / 2 + (w * i) / finCount;
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, h - fT * 2, 0.36), i % 2 === 0 ? primaryMat : accentMat);
          fin.position.set(fx, 0, 0);
          fin.rotation.y = Math.PI / 6;
          fin.castShadow = true;
          procInterior.add(fin);
        }
      }
    }

    // Convert the selected website product into genuine 3D:
    // Priority 1: Load real .GLB/.glTF asset when admin attached `glbUrl`
    // Priority 2: Convert real website product photo into dual-sided 384px displaced PBR relief mesh!
    const prodImg = selection?.transparentPngUrl || selection?.thumbnail;
    if (selection?.glbUrl) {
      attachCustomGLBProduct({
        parent: group,
        fallbackGroup: procInterior,
        glbUrl: selection.glbUrl,
        partId: part.id,
        category: part.category,
        width: Math.max(1.0, w - fT * 1.4),
        height: Math.max(1.0, h - fT * 1.6),
        depth: Math.max(0.25, d),
      });
    } else if (selection && prodImg) {
      attachConverted3DProductPanel({
        parent: group,
        fallbackGroup: procInterior,
        imageUrl: prodImg,
        partId: part.id,
        category: part.category,
        width: Math.max(1.0, w - fT * 1.6),
        height: Math.max(1.0, h - fT * 1.8),
        thickness: Math.max(0.18, d),
        reliefScale: (part.category === 'main_gate' ? 0.26 : 0.16) * reliefMult,
        metalness: style.metalness,
        roughness: style.roughness,
        isDoubleLeaf: part.category === 'main_gate',
        customFinishColor: selection.customFinishColor,
        backingStyle: selection.backingStyle,
        leftHingeTarget: leftHingeGroup,
        rightHingeTarget: rightHingeGroup,
      });
    }

    // Authentic Mughal Steel Base Track Rail & Compact Automation Motor Box on Main Gate
    if (part.category === 'main_gate') {
      const trackMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.28 });
      const track = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.1, 0.34), trackMat);
      track.position.set(0, -h / 2 - 0.04, 0);
      const motorBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.72), new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.6, roughness: 0.35 }));
      motorBox.position.set(-w / 2 - 0.55, -h / 2 + 0.58, -0.55);
      motorBox.castShadow = true;
      group.add(track, motorBox);
    }

    // Invisible click-capture hitbox for smooth selection
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, h + 0.3, Math.max(0.8, d + 0.4)),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false })
    );
    group.add(hitBox);
  }

  tagRecursive(group);

  // =========================================================================
  // D. CRISP BLUE SELECTION OUTLINE (#3B82F6) OR SUBTLE CYAN HOVER OUTLINE (#22D3EE)
  // Automatically omitted when `hideOutlinesForExport === true` (clean PNG export).
  // =========================================================================
  if ((isSelected || isHovered) && !hideOutlinesForExport) {
    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const edges = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(Math.max(0.6, size.x + 0.35), Math.max(0.6, size.y + 0.35), Math.max(0.6, size.z + 0.35))
      );
      const outline = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({
          color: isSelected ? '#3B82F6' : '#22D3EE',
          linewidth: 2,
          depthTest: false,
          transparent: !isSelected,
          opacity: isSelected ? 1 : 0.72,
        })
      );
      outline.name = '__selection_outline__';
      outline.renderOrder = 99;
      if (part.category === 'balcony_railing' || part.category === 'stair_railing') {
        outline.position.copy(center);
      } else {
        outline.position.set(0, part.category === 'spiral_stair' ? size.y / 2 : 0, 0);
      }
      group.add(outline);
    }
  }

  // =========================================================================
  // E. FLOATING 3D CAD DIMENSION CALLOUT SPRITE (Selected or "Dimensions" Mode)
  // =========================================================================
  if (!hideOutlinesForExport && dimensionOverlay?.show && (isSelected || selection)) {
    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const badge = createDimensionBadgeSprite(dimensionOverlay.label, isSelected);
      if (badge) {
        if (part.category === 'balcony_railing' || part.category === 'stair_railing') {
          badge.position.set(center.x, center.y + size.y / 2 + 1.35, center.z);
        } else {
          badge.position.set(0, (part.category === 'spiral_stair' ? size.y : size.y / 2) + 1.35, 0.35);
        }
        group.add(badge);
      }
    }
  }

  return group;
}

function trimPlatformMat(fallback: THREE.Material): THREE.Material {
  return fallback;
}

/**
 * Exports the entire 3D house + selected products as a real optimized binary .GLB buffer
 * for saving inside the customer's private project (or downloading).
 */
export function exportHouseGroupToGLB(root: THREE.Object3D): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    // Temporarily hide any blue selection outlines before exporting clean GLB
    const hidden: THREE.Object3D[] = [];
    root.traverse((obj) => {
      if (obj.name === '__selection_outline__' && obj.visible) {
        obj.visible = false;
        hidden.push(obj);
      }
    });

    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (res) => {
        hidden.forEach((o) => {
          o.visible = true;
        });
        if (res instanceof ArrayBuffer) {
          resolve(res);
        } else {
          reject(new Error('Expected binary GLB output'));
        }
      },
      (err) => {
        hidden.forEach((o) => {
          o.visible = true;
        });
        reject(err);
      },
      { binary: true }
    );
  });
}
