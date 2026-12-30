import type { AnalyzedPixelGrid } from '../server/houseReconstructor';
import type { HouseEditablePart, HousePalette, PrivateHouseProject } from '../types/houseConfigurator';

const PROJECTS_DB_NAME = 'MughalSteelPrivateHouseProjectsDB';
const PROJECTS_DB_VERSION = 1;
const PROJECTS_STORE = 'projects';
const GLB_STORE = 'glb_blobs';

function openProjectsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(PROJECTS_DB_NAME, PROJECTS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(GLB_STORE)) {
        db.createObjectStore(GLB_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open private projects DB'));
  });
}

/**
 * Corrects EXIF orientation automatically (using createImageBitmap when supported),
 * normalizes size for fast upload, and extracts the exact RGB pixel grid for server analysis.
 */
export async function prepareHousePhotoForServer(
  fileOrUrl: File | string,
  maxUploadDim = 1280
): Promise<{
  normalizedDataUrl: string;
  pixelGrid: AnalyzedPixelGrid;
}> {
  let sourceCanvas: HTMLCanvasElement;
  let origW = 0;
  let origH = 0;

  if (typeof fileOrUrl !== 'string' && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(fileOrUrl, { imageOrientation: 'from-image' });
      origW = bmp.width;
      origH = bmp.height;
      const scale = Math.min(1, maxUploadDim / Math.max(origW, origH, 1));
      const nw = Math.max(32, Math.round(origW * scale));
      const nh = Math.max(32, Math.round(origH * scale));
      sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = nw;
      sourceCanvas.height = nh;
      const ctx = sourceCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');
      ctx.drawImage(bmp, 0, 0, nw, nh);
      bmp.close();
    } catch {
      sourceCanvas = await loadViaImageElement(fileOrUrl, maxUploadDim, (w, h) => {
        origW = w;
        origH = h;
      });
    }
  } else {
    sourceCanvas = await loadViaImageElement(fileOrUrl, maxUploadDim, (w, h) => {
      origW = w;
      origH = h;
    });
  }

  const normalizedDataUrl = sourceCanvas.toDataURL('image/jpeg', 0.88);

  // Extract compact 96×72 RGB grid for deterministic server-side computer vision analysis
  const gw = 96;
  const gh = 72;
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = gw;
  gridCanvas.height = gh;
  const gCtx = gridCanvas.getContext('2d');
  if (!gCtx) throw new Error('Canvas 2D unavailable');
  gCtx.drawImage(sourceCanvas, 0, 0, gw, gh);
  const imgData = gCtx.getImageData(0, 0, gw, gh).data;

  const rgb: number[] = new Array(gw * gh * 3);
  for (let i = 0, j = 0; i < imgData.length; i += 4, j += 3) {
    rgb[j] = imgData[i];
    rgb[j + 1] = imgData[i + 1];
    rgb[j + 2] = imgData[i + 2];
  }

  return {
    normalizedDataUrl,
    pixelGrid: {
      width: gw,
      height: gh,
      rgb,
      originalWidth: origW || sourceCanvas.width,
      originalHeight: origH || sourceCanvas.height,
    },
  };
}

function loadViaImageElement(
  fileOrUrl: File | string,
  maxUploadDim: number,
  onOrigSize: (w: number, h: number) => void
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let revokeUrl: string | null = null;
    img.onload = () => {
      const origW = img.naturalWidth || 640;
      const origH = img.naturalHeight || 480;
      onOrigSize(origW, origH);
      const scale = Math.min(1, maxUploadDim / Math.max(origW, origH, 1));
      const nw = Math.max(32, Math.round(origW * scale));
      const nh = Math.max(32, Math.round(origH * scale));
      const c = document.createElement('canvas');
      c.width = nw;
      c.height = nh;
      const ctx = c.getContext('2d');
      if (!ctx) {
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
        return reject(new Error('Canvas 2D unavailable'));
      }
      ctx.drawImage(img, 0, 0, nw, nh);
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      resolve(c);
    };
    img.onerror = () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      reject(new Error('Could not read the selected image file. Use JPG, PNG, or WebP.'));
    };
    if (typeof fileOrUrl === 'string') {
      img.src = fileOrUrl;
    } else {
      revokeUrl = URL.createObjectURL(fileOrUrl);
      img.src = revokeUrl;
    }
  });
}

/**
 * Cleans original gate and railing pixels from the front facade texture
 * so old steelwork NEVER bleeds through behind a newly placed Mughal Steel replacement!
 */
export async function cleanOriginalPartsFromFacadeTexture(
  frontPhotoDataUrl: string,
  parts: HouseEditablePart[],
  palette: HousePalette
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = Math.min(1024, img.naturalWidth || 800);
      const h = Math.round((w / Math.max(1, img.naturalWidth || 800)) * (img.naturalHeight || 600));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(frontPhotoDataUrl);
      ctx.drawImage(img, 0, 0, w, h);

      // Inpaint each detected replaceable gate / railing / grille bbox cleanly
      for (const part of parts) {
        if (!part.imageBBox) continue;
        const bx = Math.floor(part.imageBBox.x * w);
        const by = Math.floor(part.imageBBox.y * h);
        const bw = Math.max(8, Math.floor(part.imageBBox.w * w));
        const bh = Math.max(8, Math.floor(part.imageBBox.h * h));

        if (part.category === 'main_gate' || part.category === 'pedestrian_gate') {
          // Clean dark shaded courtyard recess behind the gate opening
          const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
          grad.addColorStop(0, '#141923');
          grad.addColorStop(0.75, '#1D2432');
          grad.addColorStop(1, palette.groundColor || '#4B5563');
          ctx.fillStyle = grad;
          ctx.fillRect(bx, by, bw, bh);
        } else if (part.category === 'balcony_railing' || part.category === 'boundary_insert') {
          // Smooth wall/shadow blend removing old railing bars
          const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
          grad.addColorStop(0, palette.secondaryWall || '#334155');
          grad.addColorStop(1, palette.primaryWall || '#CBD5E1');
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = grad;
          ctx.fillRect(bx, by, bw, bh);
          ctx.globalAlpha = 1;
        } else if (part.category === 'window_grille') {
          // Clean architectural tinted glass pane behind window grille
          const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
          grad.addColorStop(0, '#1E2F42');
          grad.addColorStop(0.5, '#2A435C');
          grad.addColorStop(1, '#162332');
          ctx.fillStyle = grad;
          ctx.fillRect(bx, by, bw, bh);
        }
      }

      resolve(c.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => resolve(frontPhotoDataUrl);
    img.src = frontPhotoDataUrl;
  });
}

/**
 * Private Customer Project Persistence (IndexedDB — strictly private to ownerId, NEVER public catalog!)
 */
export async function savePrivateHouseProject(
  project: PrivateHouseProject,
  glbBuffer?: ArrayBuffer | null
): Promise<void> {
  const db = await openProjectsDb();
  const glbKey = glbBuffer ? `glb-${project.id}` : project.glbStorageKey;
  const toSave: PrivateHouseProject = { ...project, glbStorageKey: glbKey, updatedAt: Date.now() };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([PROJECTS_STORE, GLB_STORE], 'readwrite');
    tx.objectStore(PROJECTS_STORE).put(toSave);
    if (glbBuffer && glbKey) {
      tx.objectStore(GLB_STORE).put({ key: glbKey, buffer: glbBuffer, savedAt: Date.now() });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save private project'));
  });
  db.close();
}

export async function listPrivateHouseProjects(ownerId: string): Promise<PrivateHouseProject[]> {
  try {
    const db = await openProjectsDb();
    const all = await new Promise<PrivateHouseProject[]>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      const req = tx.objectStore(PROJECTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as PrivateHouseProject[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return all
      .filter((p) => p.ownerId === ownerId)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export async function getPrivateProjectGlb(glbKey: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openProjectsDb();
    const rec = await new Promise<{ key: string; buffer: ArrayBuffer } | undefined>((resolve, reject) => {
      const tx = db.transaction(GLB_STORE, 'readonly');
      const req = tx.objectStore(GLB_STORE).get(glbKey);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec?.buffer || null;
  } catch {
    return null;
  }
}

export async function deletePrivateHouseProject(projectId: string): Promise<void> {
  const db = await openProjectsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([PROJECTS_STORE, GLB_STORE], 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(projectId);
    tx.objectStore(GLB_STORE).delete(`glb-${projectId}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
