'use client';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Rotate3d, PenTool, ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCcw,
  Undo2, Trash2, Eraser, Compass, CheckCircle2, AlertCircle, Layers, Box, Sparkles, Sliders,
} from 'lucide-react';
import type { BuildingCalibration, BuildingScanImages, BuildingSide, Point3D, Studio3DLine } from '../../types';
import { distance3D, formatFeetAndInches, getMaterialOption } from '../../utils/studio3DEngine';
import {
  reconstruct3DBlueprintFromImages,
  type Photo3DBlueprint,
  type SideReliefMaps,
} from '../../utils/photoTo3DReconstructor';

export type StudioToolMode = 'rotate' | 'draw';
type RenderDisplayMode = 'photo_relief' | 'pure_3d';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

interface Building3DViewerProps {
  scanImages: BuildingScanImages;
  calibration: BuildingCalibration;
  blueprint?: Photo3DBlueprint | null;
  onBlueprintReady?: (bp: Photo3DBlueprint) => void;
  lines: Studio3DLine[];
  selectedLineId: string | null;
  onSelectLine: (id: string | null) => void;
  toolMode: StudioToolMode;
  setToolMode: (mode: StudioToolMode) => void;
  activeProductLabel: string;
  onAddLine: (start: Point3D, end: Point3D, buildingSide: BuildingSide, surfaceName: string) => void;
  onUndoLine: () => void;
  onDeleteSelectedLine: () => void;
  onClearAllLines: () => void;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) std.map.dispose();
      if (std.displacementMap) std.displacementMap.dispose();
      if (std.normalMap) std.normalMap.dispose();
      if (std.roughnessMap) std.roughnessMap.dispose();
      m.dispose();
    }
  });
}

function buildFabrication3DGroup(line: Studio3DLine, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  group.userData = { lineId: line.id };

  const startVec = new THREE.Vector3(line.start.x, line.start.y, line.start.z);
  const endVec = new THREE.Vector3(line.end.x, line.end.y, line.end.z);
  const dir = new THREE.Vector3().subVectors(endVec, startVec);
  const horizDir = new THREE.Vector3(dir.x, 0, dir.z);
  const length = Math.max(0.8, horizDir.length() > 0.2 ? horizDir.length() : dir.length());
  const height = Math.max(1.5, line.heightFt);

  const matOpt = getMaterialOption(line.material);
  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(matOpt.color),
    metalness: matOpt.metalness,
    roughness: matOpt.roughness,
    emissive: isSelected ? new THREE.Color('#F5C542') : new THREE.Color('#000000'),
    emissiveIntensity: isSelected ? 0.22 : 0,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(matOpt.accentColor), metalness: 0.82, roughness: 0.28 });
  const glassMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#7DD3FC'), metalness: 0.15, roughness: 0.06, transparent: true, opacity: 0.42, side: THREE.DoubleSide });

  group.position.copy(startVec);
  group.rotation.y = Math.atan2(-dir.z, dir.x);
  const type = line.model3DType;

  if (type === 'front_gate') {
    const pillarGeo = new THREE.BoxGeometry(0.65, height + 0.5, 0.65);
    const lP = new THREE.Mesh(pillarGeo, accentMat); lP.position.set(0, (height + 0.5) / 2, 0); lP.castShadow = true;
    const rP = new THREE.Mesh(pillarGeo, accentMat); rP.position.set(length, (height + 0.5) / 2, 0); rP.castShadow = true;
    const railGeo = new THREE.BoxGeometry(length, 0.28, 0.26);
    const bR = new THREE.Mesh(railGeo, primaryMat); bR.position.set(length / 2, 0.3, 0);
    const tR = new THREE.Mesh(railGeo, primaryMat); tR.position.set(length / 2, height - 0.14, 0);
    const mR = new THREE.Mesh(new THREE.BoxGeometry(length, 0.18, 0.22), accentMat); mR.position.set(length / 2, height * 0.5, 0);
    const cB = new THREE.Mesh(new THREE.BoxGeometry(0.18, height, 0.28), accentMat); cB.position.set(length / 2, height / 2, 0);
    const lowerPlate = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.2, length - 0.5), height * 0.35, 0.12), primaryMat);
    lowerPlate.position.set(length / 2, height * 0.175 + 0.3, 0);
    group.add(lP, rP, bR, tR, mR, cB, lowerPlate);
    const slatCount = Math.max(4, Math.floor(length / 0.65));
    const slatGeo = new THREE.BoxGeometry(0.14, height - 0.5, 0.14);
    for (let i = 1; i < slatCount; i++) {
      const slat = new THREE.Mesh(slatGeo, i % 3 === 0 ? accentMat : primaryMat);
      slat.position.set((i / slatCount) * length, height / 2, 0);
      slat.castShadow = true;
      group.add(slat);
    }
  } else if (type === 'glass_railing' || (type === 'balcony_railing' && matOpt.isGlass)) {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.18, 0.22), accentMat); topRail.position.set(length / 2, height, 0);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.2), primaryMat); botRail.position.set(length / 2, 0.1, 0);
    const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.2, length - 0.15), height - 0.35, 0.08), glassMat); glassPanel.position.set(length / 2, height / 2 + 0.02, 0);
    group.add(topRail, botRail, glassPanel);
    const postCount = Math.max(2, Math.ceil(length / 3.5) + 1);
    const postGeo = new THREE.BoxGeometry(0.15, height, 0.15);
    for (let i = 0; i < postCount; i++) {
      const post = new THREE.Mesh(postGeo, primaryMat); post.position.set((i / (postCount - 1)) * length, height / 2, 0); group.add(post);
    }
  } else if (type === 'balcony_railing' || type === 'stair_railing') {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.18, 0.22), accentMat); topRail.position.set(length / 2, height, 0);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.16), primaryMat); botRail.position.set(length / 2, 0.22, 0);
    group.add(topRail, botRail);
    const postCount = Math.max(2, Math.ceil(length / 4) + 1);
    const postGeo = new THREE.BoxGeometry(0.18, height, 0.18);
    for (let i = 0; i < postCount; i++) {
      const post = new THREE.Mesh(postGeo, accentMat); post.position.set((i / (postCount - 1)) * length, height / 2, 0); group.add(post);
    }
    const balCount = Math.max(4, Math.floor(length / 0.55));
    const balGeo = new THREE.BoxGeometry(0.08, height - 0.3, 0.08);
    for (let i = 1; i < balCount; i++) {
      const bal = new THREE.Mesh(balGeo, primaryMat); bal.position.set((i / balCount) * length, height / 2 + 0.05, 0); group.add(bal);
    }
  } else if (type === 'spiral_staircase') {
    const radius = Math.max(2.2, Math.min(4.2, length / 2));
    const centerX = length / 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, height + 1.5, 16), accentMat);
    col.position.set(centerX, (height + 1.5) / 2, 0);
    group.add(col);
    const steps = Math.max(12, Math.round(height * 1.4));
    const treadGeo = new THREE.BoxGeometry(radius, 0.16, 0.95);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const sg = new THREE.Group(); sg.position.set(centerX, t * height + 0.4, 0); sg.rotation.y = t * Math.PI * 2.2;
      const tread = new THREE.Mesh(treadGeo, primaryMat); tread.position.set(radius / 2, 0, 0); sg.add(tread);
      group.add(sg);
    }
  } else if (type === 'boundary_grill' || type === 'window_grill') {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.16), primaryMat); topBar.position.set(length / 2, height - 0.08, 0);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.16), primaryMat); botBar.position.set(length / 2, 0.08, 0);
    group.add(topBar, botBar);
    const barCount = Math.max(4, Math.floor(length / 0.5));
    const barGeo = new THREE.BoxGeometry(0.09, height, 0.09);
    const spearGeo = new THREE.ConeGeometry(0.11, 0.35, 4);
    for (let i = 0; i <= barCount; i++) {
      const x = (i / barCount) * length;
      const bar = new THREE.Mesh(barGeo, primaryMat); bar.position.set(x, height / 2, 0); group.add(bar);
      if (type === 'boundary_grill') { const sp = new THREE.Mesh(spearGeo, accentMat); sp.position.set(x, height + 0.18, 0); group.add(sp); }
    }
  } else if (type === 'louvers') {
    const fT = new THREE.Mesh(new THREE.BoxGeometry(length, 0.2, 0.4), primaryMat); fT.position.set(length / 2, height, 0);
    const fB = new THREE.Mesh(new THREE.BoxGeometry(length, 0.2, 0.4), primaryMat); fB.position.set(length / 2, 0.1, 0);
    group.add(fT, fB);
    const finCount = Math.max(4, Math.floor(length / 0.65));
    const finGeo = new THREE.BoxGeometry(0.12, height, 0.42);
    for (let i = 0; i <= finCount; i++) {
      const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? primaryMat : accentMat); fin.position.set((i / finCount) * length, height / 2, 0); fin.rotation.y = Math.PI / 6; group.add(fin);
    }
  } else if (type === 'pergola_shed') {
    const depth = Math.max(6, Math.min(12, length * 0.65));
    const colGeo = new THREE.BoxGeometry(0.35, height, 0.35);
    [[0, -depth / 2], [length, -depth / 2], [0, depth / 2], [length, depth / 2]].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(colGeo, primaryMat); col.position.set(cx, height / 2, cz); group.add(col);
    });
    const rafterCount = Math.max(5, Math.floor(length / 1.1));
    const rafterGeo = new THREE.BoxGeometry(0.18, 0.22, depth + 0.6);
    for (let i = 0; i <= rafterCount; i++) {
      const r = new THREE.Mesh(rafterGeo, primaryMat); r.position.set((i / rafterCount) * length, height + 0.2, 0); group.add(r);
    }
  } else {
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.32), primaryMat); doorMesh.position.set(length / 2, height / 2, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 10), accentMat); handle.position.set(length * 0.82, height * 0.46, 0.24);
    group.add(doorMesh, handle);
  }

  if (isSelected) {
    const baseBar = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.45), new THREE.MeshBasicMaterial({ color: '#F5C542' }));
    baseBar.position.set(length / 2, 0.08, 0);
    group.add(baseBar);
  }
  return group;
}

/**
 * Builds a real 3D recessed window / door / arch unit (frame, recessed void, glass, mullions, sill).
 */
function build3DArchitecturalOpening(params: {
  w: number;
  h: number;
  kind: 'window' | 'door' | 'garage' | 'balcony_void' | 'arch';
  frameMat: THREE.Material;
  glassMat: THREE.Material;
  recessMat: THREE.Material;
  side: BuildingSide;
  surfaceName: string;
}): THREE.Group {
  const { w, h, kind, frameMat, glassMat, recessMat, side, surfaceName } = params;
  const g = new THREE.Group();
  const frameThick = Math.min(0.36, Math.max(0.18, w * 0.04));
  const frameDepth = kind === 'balcony_void' || kind === 'garage' ? 1.15 : 0.65;

  // Outer perimeter frame (top, bottom sill, left jamb, right jamb)
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + frameThick * 2, frameThick, frameDepth), frameMat);
  topBar.position.set(0, h / 2 + frameThick / 2, frameDepth * 0.22);
  topBar.castShadow = true;

  const sillBar = new THREE.Mesh(new THREE.BoxGeometry(w + frameThick * 2.4, frameThick * 1.1, frameDepth * 1.25), frameMat);
  sillBar.position.set(0, -h / 2 - frameThick / 2, frameDepth * 0.28);
  sillBar.castShadow = true;

  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, frameDepth), frameMat);
  leftJamb.position.set(-w / 2 - frameThick / 2, 0, frameDepth * 0.22);
  leftJamb.castShadow = true;

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, frameDepth), frameMat);
  rightJamb.position.set(w / 2 + frameThick / 2, 0, frameDepth * 0.22);
  rightJamb.castShadow = true;

  g.add(topBar, sillBar, leftJamb, rightJamb);

  // Classical arch crown if arch opening
  if (kind === 'arch') {
    const archGeo = new THREE.TorusGeometry(w / 2, frameThick * 0.65, 8, 20, Math.PI);
    const arch = new THREE.Mesh(archGeo, frameMat);
    arch.position.set(0, h / 2 - 0.05, frameDepth * 0.25);
    g.add(arch);
  }

  // Deep interior recess backing + reflective glass pane
  const backPlane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), kind === 'garage' || kind === 'balcony_void' ? recessMat : glassMat);
  backPlane.position.set(0, 0, -0.05);
  backPlane.userData = { drawable: true, buildingSide: side, surfaceName };
  g.add(backPlane);

  // Vertical & horizontal mullions for realistic architectural glazing
  if (kind === 'window' || kind === 'arch') {
    const vCount = w > 7 ? 2 : 1;
    for (let i = 1; i <= vCount; i++) {
      const mx = -w / 2 + (i / (vCount + 1)) * w;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.24), frameMat);
      m.position.set(mx, 0, 0.06);
      g.add(m);
    }
    if (h > 4.5) {
      const hm = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.22), frameMat);
      hm.position.set(0, h * 0.16, 0.06);
      g.add(hm);
    }
  } else if (kind === 'door') {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4, 0.28), frameMat);
    handle.position.set(w * 0.3, -h * 0.05, 0.22);
    g.add(handle);
  }

  return g;
}

/**
 * Builds a high-segment 3D relief facade mesh (displacementMap + normalMap + clean cropped albedo)
 * directly from a photo's extracted depth/normal maps.
 */
function buildDisplacedReliefMesh(params: {
  width: number;
  height: number;
  maps: SideReliefMaps;
  reliefScale: number;
  usePhotoAlbedo: boolean;
  fallbackWallHex: string;
  side: BuildingSide;
  surfaceName: string;
}): THREE.Mesh {
  const { width, height, maps, reliefScale, usePhotoAlbedo, fallbackWallHex, side, surfaceName } = params;
  const loader = new THREE.TextureLoader();

  const geo = new THREE.PlaneGeometry(width, height, 84, 56);
  const heightTex = loader.load(maps.heightDataUrl);
  heightTex.needsUpdate = true;

  const normalTex = loader.load(maps.normalDataUrl);
  normalTex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    color: usePhotoAlbedo ? new THREE.Color('#FFFFFF') : new THREE.Color(fallbackWallHex),
    roughness: 0.62,
    metalness: 0.08,
    displacementMap: heightTex,
    displacementScale: reliefScale,
    displacementBias: -reliefScale * 0.42,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(1.45, 1.45),
  });

  if (usePhotoAlbedo) {
    const albedoTex = loader.load(maps.albedoDataUrl);
    albedoTex.colorSpace = THREE.SRGBColorSpace;
    albedoTex.anisotropy = 8;
    mat.map = albedoTex;
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { drawable: true, buildingSide: side, surfaceName };
  return mesh;
}

/**
 * Builds the extruded 3D silhouette core from the photo's real roofline profile
 * so sloped, gabled, asymmetric, or stepped shapes exist physically across the full 3D depth!
 */
function buildSilhouetteExtrudedCore(
  W: number,
  totalH: number,
  D: number,
  roofProfile: number[],
  wallMat: THREE.Material,
  side: BuildingSide
): THREE.Mesh {
  const shape = new THREE.Shape();
  const bins = roofProfile.length;
  shape.moveTo(-W / 2, 0);
  shape.lineTo(W / 2, 0);

  // Trace roof contour from right -> left using the real photo's extracted silhouette
  for (let i = bins - 1; i >= 0; i--) {
    const frac = i / Math.max(1, bins - 1);
    const x = -W / 2 + frac * W;
    const y = Math.max(totalH * 0.36, roofProfile[i] * totalH);
    shape.lineTo(x, y);
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: D,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.22,
    bevelSegments: 2,
    curveSegments: 2,
  });
  // Center extrusion along Z so it spans [-D/2, +D/2]
  extrudeGeo.translate(0, 0, -D / 2);

  const mesh = new THREE.Mesh(extrudeGeo, wallMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { drawable: true, buildingSide: side, surfaceName: 'Reconstructed 3D Building Core' };
  return mesh;
}

export const Building3DViewer: React.FC<Building3DViewerProps> = ({
  scanImages, calibration, blueprint: externalBlueprint, onBlueprintReady,
  lines, selectedLineId, onSelectLine, toolMode, setToolMode,
  activeProductLabel, onAddLine, onUndoLine, onDeleteSelectedLine, onClearAllLines,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const buildingGroupRef = useRef<THREE.Group | null>(null);
  const fabricationsGroupRef = useRef<THREE.Group | null>(null);
  const hoverMarkerRef = useRef<THREE.Mesh | null>(null);
  const previewLineRef = useRef<THREE.Line | null>(null);
  const startDotRef = useRef<THREE.Mesh | null>(null);
  const cameraAnimTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const [activeView, setActiveView] = useState<'iso' | BuildingSide>('iso');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [drawStart, setDrawStart] = useState<{ point: Point3D; side: BuildingSide; surfaceName: string } | null>(null);
  const [liveHoverFeet, setLiveHoverFeet] = useState<number | null>(null);
  const [hoverSurfaceLabel, setHoverSurfaceLabel] = useState<string>('');

  // Dynamic Photo-to-3D Reconstruction State
  const [internalBlueprint, setInternalBlueprint] = useState<Photo3DBlueprint | null>(null);
  const [isBuildingMesh, setIsBuildingMesh] = useState(false);
  const [displayMode, setDisplayMode] = useState<RenderDisplayMode>('photo_relief');
  const [reliefStrength, setReliefStrength] = useState<number>(1.5);

  const activeBlueprint = externalBlueprint || internalBlueprint;

  const toolModeRef = useRef(toolMode);
  const drawStartRef = useRef(drawStart);
  const onAddLineRef = useRef(onAddLine);
  const onSelectLineRef = useRef(onSelectLine);
  const onBlueprintReadyRef = useRef(onBlueprintReady);

  useEffect(() => {
    toolModeRef.current = toolMode;
    drawStartRef.current = drawStart;
    onAddLineRef.current = onAddLine;
    onSelectLineRef.current = onSelectLine;
    onBlueprintReadyRef.current = onBlueprintReady;
  }, [toolMode, drawStart, onAddLine, onSelectLine, onBlueprintReady]);

  useEffect(() => {
    if (toolMode !== 'draw') { setDrawStart(null); setLiveHoverFeet(null); }
  }, [toolMode]);

  // Automatically reconstruct a real 3D blueprint whenever scanImages change
  // (unless an up-to-date externalBlueprint matching the exact images was already passed)
  const scanSignature = [
    scanImages.front?.slice(0, 64) || '',
    scanImages.right?.slice(0, 32) || '',
    scanImages.rear?.slice(0, 32) || '',
    scanImages.left?.slice(0, 32) || '',
    scanImages.roof?.slice(0, 32) || '',
  ].join('|');

  useEffect(() => {
    if (externalBlueprint && externalBlueprint.sourceSignature === scanSignature) {
      setInternalBlueprint(externalBlueprint);
      return;
    }
    let cancelled = false;
    setIsBuildingMesh(true);
    void reconstruct3DBlueprintFromImages(scanImages, calibration).then((bp) => {
      if (cancelled) return;
      setInternalBlueprint(bp);
      setIsBuildingMesh(false);
      onBlueprintReadyRef.current?.(bp);
    });
    return () => { cancelled = true; };
  }, [scanSignature, externalBlueprint, calibration.buildingWidthFt, calibration.buildingDepthFt, calibration.floorCount, calibration.floorHeightFt]);

  const moveCameraToView = useCallback((view: 'iso' | BuildingSide) => {
    setActiveView(view);
    const w = calibration.buildingWidthFt;
    const d = calibration.buildingDepthFt;
    const totalH = calibration.floorCount * calibration.floorHeightFt;
    const dist = Math.max(w, d) * 1.9 + 24;
    const midY = totalH * 0.44;
    const target = new THREE.Vector3(0, midY, 1.5);
    let pos = new THREE.Vector3(dist * 0.56, totalH * 1.02 + 14, dist * 0.92);
    if (view === 'front') pos = new THREE.Vector3(0, midY + 7, dist * 1.02);
    else if (view === 'right') pos = new THREE.Vector3(dist * 1.02, midY + 7, 0);
    else if (view === 'rear') pos = new THREE.Vector3(0, midY + 7, -dist * 1.02);
    else if (view === 'left') pos = new THREE.Vector3(-dist * 1.02, midY + 7, 0);
    else if (view === 'roof') pos = new THREE.Vector3(0, dist * 1.38, 0.01);
    cameraAnimTargetRef.current = { pos, target };
  }, [calibration]);

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current; const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target).multiplyScalar(factor);
    if (offset.length() >= 22 && offset.length() <= 240) { cam.position.copy(ctrl.target).add(offset); ctrl.update(); }
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) { await el.requestFullscreen(); setIsFullscreen(true); }
      else { await document.exitFullscreen(); setIsFullscreen(false); }
    } catch { setIsFullscreen((v) => !v); }
  };

  // Initialize Three.js WebGL Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070D19');
    scene.fog = new THREE.Fog('#070D19', 140, 340);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 650);
    camera.position.set(44, 34, 102);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 22;
    controls.maxDistance = 240;
    controls.target.set(0, 10, 2);
    controlsRef.current = controls;

    // 3-Point Architectural Studio Lighting (makes 3D depth relief & normal maps pop crisply!)
    scene.add(new THREE.HemisphereLight('#F1F5F9', '#1E293B', 0.95));

    const sunLight = new THREE.DirectionalLight('#FFF5E0', 1.65);
    sunLight.position.set(52, 72, 58);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 230;
    sunLight.shadow.camera.left = -75;
    sunLight.shadow.camera.right = 75;
    sunLight.shadow.camera.top = 75;
    sunLight.shadow.camera.bottom = -75;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight('#93C5FD', 0.65);
    fillLight.position.set(-58, 36, -48);
    scene.add(fillLight);

    const rearKey = new THREE.DirectionalLight('#FDE68A', 0.45);
    rearKey.position.set(30, 28, -68);
    scene.add(rearKey);

    const grid = new THREE.GridHelper(240, 48, '#2B4063', '#132038');
    grid.position.y = -0.06;
    scene.add(grid);

    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);
    buildingGroupRef.current = buildingGroup;

    const fabricationsGroup = new THREE.Group();
    scene.add(fabricationsGroup);
    fabricationsGroupRef.current = fabricationsGroup;

    const drawOverlayGroup = new THREE.Group();
    scene.add(drawOverlayGroup);

    const hoverMarker = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), new THREE.MeshBasicMaterial({ color: '#F5C542' }));
    hoverMarker.visible = false; drawOverlayGroup.add(hoverMarker); hoverMarkerRef.current = hoverMarker;
    const startDot = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 16), new THREE.MeshBasicMaterial({ color: '#FACC15' }));
    startDot.visible = false; drawOverlayGroup.add(startDot); startDotRef.current = startDot;
    const previewLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#F5C542' }));
    previewLine.visible = false; drawOverlayGroup.add(previewLine); previewLineRef.current = previewLine;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const getHit = (cx: number, cy: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const drawables: THREE.Object3D[] = [];
      buildingGroup.traverse((obj) => { if ((obj as THREE.Mesh).isMesh && obj.userData?.drawable) drawables.push(obj); });
      return raycaster.intersectObjects(drawables, false)[0] || null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (toolModeRef.current !== 'draw') {
        if (hoverMarkerRef.current) hoverMarkerRef.current.visible = false;
        if (previewLineRef.current) previewLineRef.current.visible = false;
        return;
      }
      const hit = getHit(e.clientX, e.clientY);
      if (hit && hoverMarkerRef.current) {
        hoverMarkerRef.current.visible = true;
        hoverMarkerRef.current.position.copy(hit.point);
        setHoverSurfaceLabel(hit.object.userData?.surfaceName || 'Building Surface');
        if (drawStartRef.current && previewLineRef.current) {
          const s = drawStartRef.current.point;
          const pos = previewLineRef.current.geometry.attributes.position as THREE.BufferAttribute;
          pos.setXYZ(0, s.x, s.y + 0.15, s.z);
          pos.setXYZ(1, hit.point.x, hit.point.y + 0.15, hit.point.z);
          pos.needsUpdate = true;
          previewLineRef.current.visible = true;
          setLiveHoverFeet(distance3D(s, { x: hit.point.x, y: hit.point.y, z: hit.point.z }));
        }
      } else if (hoverMarkerRef.current) hoverMarkerRef.current.visible = false;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (toolModeRef.current === 'draw') {
        const hit = getHit(e.clientX, e.clientY);
        if (!hit) return;
        const pt: Point3D = { x: parseFloat(hit.point.x.toFixed(2)), y: parseFloat(Math.max(0, hit.point.y).toFixed(2)), z: parseFloat(hit.point.z.toFixed(2)) };
        const side = (hit.object.userData?.buildingSide || 'front') as BuildingSide;
        const surfaceName = (hit.object.userData?.surfaceName || 'Building Elevation') as string;
        if (!drawStartRef.current) {
          setDrawStart({ point: pt, side, surfaceName });
          if (startDotRef.current) { startDotRef.current.position.set(pt.x, pt.y + 0.15, pt.z); startDotRef.current.visible = true; }
        } else {
          const start = drawStartRef.current;
          if (distance3D(start.point, pt) >= 0.8) onAddLineRef.current(start.point, pt, start.side, start.surfaceName);
          setDrawStart(null); setLiveHoverFeet(null);
          if (startDotRef.current) startDotRef.current.visible = false;
          if (previewLineRef.current) previewLineRef.current.visible = false;
        }
      } else {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(fabricationsGroup.children, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && !curr.userData?.lineId) curr = curr.parent;
          if (curr?.userData?.lineId) onSelectLineRef.current(curr.userData.lineId);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const ro = new ResizeObserver(() => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 800; const h = container.clientHeight || 520;
      cameraRef.current.aspect = w / h; cameraRef.current.updateProjectionMatrix(); rendererRef.current.setSize(w, h);
    });
    ro.observe(container);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (cameraAnimTargetRef.current) {
        camera.position.lerp(cameraAnimTargetRef.current.pos, 0.09);
        controls.target.lerp(cameraAnimTargetRef.current.target, 0.09);
        if (camera.position.distanceTo(cameraAnimTargetRef.current.pos) < 0.25) cameraAnimTargetRef.current = null;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId); ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      if (buildingGroupRef.current) disposeObjectTree(buildingGroupRef.current);
      if (fabricationsGroupRef.current) disposeObjectTree(fabricationsGroupRef.current);
      controls.dispose(); renderer.dispose();
    };
  }, []);

  useEffect(() => { if (controlsRef.current) controlsRef.current.enableRotate = toolMode === 'rotate'; }, [toolMode]);

  // =========================================================================
  // DYNAMIC 360° 3D ARCHITECTURAL MODEL GENERATOR (DRIVEN BY PHOTO BLUEPRINT!)
  // =========================================================================
  useEffect(() => {
    const group = buildingGroupRef.current;
    if (!group || !activeBlueprint) return;

    disposeObjectTree(group);
    while (group.children.length > 0) group.remove(group.children[0]);

    const bp = activeBlueprint;
    const W = calibration.buildingWidthFt;
    const D = calibration.buildingDepthFt;
    const floorH = calibration.floorHeightFt;
    const floors = calibration.floorCount;
    const totalH = floorH * floors;
    const usePhotoAlbedo = displayMode === 'photo_relief';

    // 1. Dynamic Materials Extracted Directly from Uploaded Photo Palette
    const primaryWallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.palette.primaryWall),
      roughness: 0.68,
      metalness: 0.05,
    });
    const secondaryWallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.palette.secondaryWall),
      roughness: 0.62,
      metalness: 0.1,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.palette.accentTrim),
      roughness: 0.4,
      metalness: 0.35,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.palette.roofColor),
      roughness: 0.52,
      metalness: 0.22,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.palette.glassTint),
      roughness: 0.1,
      metalness: 0.72,
      transparent: true,
      opacity: 0.84,
    });
    const recessMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0B1120'),
      roughness: 0.9,
      metalness: 0.05,
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });

    // 2. Site Base Pad & Calibration Guides
    const padW = W + 24;
    const padD = D + 26;
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(padW, 0.5, padD),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(bp.palette.groundColor), roughness: 0.78, metalness: 0.1 })
    );
    padMesh.position.set(0, -0.25, 2);
    padMesh.receiveShadow = true;
    padMesh.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Ground Courtyard / Entrance Line' };
    group.add(padMesh);

    const axisMat = new THREE.MeshBasicMaterial({ color: '#EAB308' });
    const fA = new THREE.Mesh(new THREE.BoxGeometry(padW + 24, 0.08, 0.22), axisMat); fA.position.set(0, 0.03, D / 2 + 11.5);
    const lA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, padD + 20), axisMat); lA.position.set(-W / 2 - 10, 0.03, 2);
    const rA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, padD + 20), axisMat); rA.position.set(W / 2 + 10, 0.03, 2);
    group.add(fA, lA, rA);

    // 3. REAL EXTRUDED 3D SILHOUETTE CORE FROM PHOTO'S ROOFLINE PROFILE
    const coreSilhouette = buildSilhouetteExtrudedCore(W, totalH, D, bp.roofProfile, primaryWallMat, 'front');
    group.add(coreSilhouette);

    // 4. VOLUMETRIC STEPPED MASSING WINGS (Left, Center, Right depth & height steps from photo!)
    let maxBlockFrontZ = D / 2 + 0.35;
    for (const block of bp.massingBlocks) {
      const bw = Math.max(4, block.wNorm * W);
      const bh = Math.max(4, (block.yTopNorm - block.yBottomNorm) * totalH);
      const bd = D * block.depthRatio;
      const bx = block.xNorm * W;
      const by = block.yBottomNorm * totalH + bh / 2;
      const bz = block.zOffsetFt * 0.45;
      maxBlockFrontZ = Math.max(maxBlockFrontZ, bz + bd / 2);

      const blockMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        block.useSecondaryColor ? secondaryWallMat : primaryWallMat
      );
      blockMesh.position.set(bx, by, bz);
      blockMesh.castShadow = true;
      blockMesh.receiveShadow = true;
      blockMesh.userData = { drawable: true, buildingSide: 'front', surfaceName: `3D Massing Wing (${block.id})` };
      group.add(blockMesh);

      // Subtle architectural plinth & top fascia trim on each wing
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.5, 0.75, bd + 0.5), trimMat);
      plinth.position.set(bx, 0.375, bz);
      group.add(plinth);
    }

    // 5. TRUE 3D DISPLACED & NORMAL-MAPPED RELIEF FACADE (FRONT)
    const frontMaxZ = maxBlockFrontZ + 0.45;
    if (bp.frontMaps) {
      const reliefMesh = buildDisplacedReliefMesh({
        width: W - 0.3,
        height: totalH - 0.2,
        maps: bp.frontMaps,
        reliefScale: reliefStrength,
        usePhotoAlbedo,
        fallbackWallHex: bp.palette.primaryWall,
        side: 'front',
        surfaceName: 'Front 3D Reconstructed Facade (0°)',
      });
      reliefMesh.position.set(0, totalH / 2, frontMaxZ + 0.35);
      group.add(reliefMesh);
    }

    // 6. REAL 3D EXTRUDED ARCHITECTURAL FEATURES ON FRONT (From Detected Openings, Balconies & Columns!)
    //    - Protruding cantilevered balconies & floor slab belts (wrap around sides too!)
    for (const bal of bp.balconies) {
      const bw = Math.max(6, bal.widthNorm * W);
      const by = bal.yNorm * totalH;
      const bx = bal.xNorm * W;
      const slabD = bal.protrusionFt;

      // Front cantilevered balcony slab
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bal.thicknessFt, slabD + 1.4),
        trimMat
      );
      slab.position.set(bx, by, frontMaxZ + slabD / 2);
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Detected 3D Balcony Slab' };
      group.add(slab);

      // Wrap-around architectural floor belt across all 4 elevations for 360° cohesion
      const belt = new THREE.Mesh(new THREE.BoxGeometry(W + 1.8, bal.thicknessFt * 0.82, D + 1.8), trimMat);
      belt.position.set(0, by, 0);
      belt.castShadow = true;
      group.add(belt);

      if (bal.hasLedGlow) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.8, 0.14, 0.2), ledMat);
        led.position.set(bx, by - bal.thicknessFt / 2 - 0.06, frontMaxZ + slabD - 0.25);
        group.add(led);
      }
    }

    //    - Protruding 3D architectural columns / pilasters detected from vertical edges in the photo
    for (const col of bp.columns) {
      const cx = col.xNorm * W;
      const ch = Math.max(4, (col.yTopNorm - col.yBottomNorm) * totalH);
      const cw = Math.max(0.95, col.widthNorm * W);
      const cy = col.yBottomNorm * totalH + ch / 2;

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, col.depthFt), trimMat);
      pillar.position.set(cx, cy, frontMaxZ + col.depthFt * 0.32);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      pillar.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Detected 3D Column / Pillar' };
      group.add(pillar);

      if (bp.style === 'classical_arch') {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(cw * 1.4, 0.55, col.depthFt * 1.3), secondaryWallMat);
        cap.position.set(cx, col.yTopNorm * totalH - 0.28, frontMaxZ + col.depthFt * 0.32);
        const base = new THREE.Mesh(new THREE.BoxGeometry(cw * 1.35, 0.65, col.depthFt * 1.3), secondaryWallMat);
        base.position.set(cx, 0.32, frontMaxZ + col.depthFt * 0.32);
        group.add(cap, base);
      }
    }

    //    - Real 3D extruded window/door/arch frames & glass at detected coordinates
    //      (Full prominence in Pure 3D Mode, subtle real 3D frame protrusion in Photo + Relief Mode)
    for (const op of bp.openings) {
      const ox = op.xNorm * W;
      const oy = op.yNorm * totalH;
      const ow = Math.max(2.4, op.wNorm * W);
      const oh = Math.max(2.6, op.hNorm * totalH);
      const unit = build3DArchitecturalOpening({
        w: ow,
        h: oh,
        kind: op.kind,
        frameMat: trimMat,
        glassMat,
        recessMat,
        side: 'front',
        surfaceName: `Detected 3D ${op.kind.toUpperCase()} Opening`,
      });
      unit.position.set(ox, oy, frontMaxZ + (usePhotoAlbedo ? 0.55 : 0.72));
      group.add(unit);
    }

    // 7. COHESIVE 360° RIGHT (90°), REAR (180°), AND LEFT (270°) ELEVATIONS
    //    If the user uploaded distinct side photos -> full 3D depth-displaced relief mesh!
    //    Otherwise -> architecturally generated 3D elevations matching the front photo's exact
    //    palette, floor slabs, roof silhouette, window style, and columns!
    const buildCohesiveSideElevation = (
      side: 'right' | 'rear' | 'left',
      spanW: number,
      offsetDist: number,
      rotY: number,
      sideMaps: SideReliefMaps | null
    ) => {
      const sideGroup = new THREE.Group();
      sideGroup.rotation.y = rotY;
      const faceZ = offsetDist + 0.55;

      if (sideMaps) {
        const relief = buildDisplacedReliefMesh({
          width: spanW - 0.4,
          height: totalH - 0.2,
          maps: sideMaps,
          reliefScale: reliefStrength,
          usePhotoAlbedo,
          fallbackWallHex: bp.palette.primaryWall,
          side,
          surfaceName: `${side.toUpperCase()} 3D Reconstructed Facade`,
        });
        relief.position.set(0, totalH / 2, faceZ + 0.25);
        sideGroup.add(relief);
      } else {
        // Drawable architectural side wall
        const sideWall = new THREE.Mesh(
          new THREE.PlaneGeometry(spanW - 0.6, totalH - 0.4),
          primaryWallMat
        );
        sideWall.position.set(0, totalH / 2, faceZ);
        sideWall.receiveShadow = true;
        sideWall.userData = { drawable: true, buildingSide: side, surfaceName: `${side.toUpperCase()} Architectural Wall` };
        sideGroup.add(sideWall);

        // Corner pilasters & mid architectural fin matching front trim
        const pilGeo = new THREE.BoxGeometry(1.15, totalH, 1.15);
        [-spanW / 2 + 0.45, spanW / 2 - 0.45].forEach((px) => {
          const pil = new THREE.Mesh(pilGeo, trimMat);
          pil.position.set(px, totalH / 2, faceZ + 0.2);
          pil.castShadow = true;
          sideGroup.add(pil);
        });

        // Synthesize matching 3D windows per story on this elevation
        const colsPerFloor = spanW >= 42 ? 3 : 2;
        const winKind: 'window' | 'arch' = bp.style === 'classical_arch' ? 'arch' : 'window';
        const winW = clamp(spanW / (colsPerFloor * 2.1), 4.2, 8.8);
        const winH = clamp(floorH * 0.54, 4.2, 6.8);

        for (let f = 0; f < floors; f++) {
          const floorMidY = f * floorH + floorH * 0.54;
          for (let c = 0; c < colsPerFloor; c++) {
            const frac = (c + 0.5) / colsPerFloor - 0.5;
            const wx = frac * (spanW * 0.8);
            const isRearDoor = side === 'rear' && f === 0 && c === Math.floor(colsPerFloor / 2);
            const unit = build3DArchitecturalOpening({
              w: isRearDoor ? 5.2 : winW,
              h: isRearDoor ? Math.min(8.2, floorH * 0.78) : winH,
              kind: isRearDoor ? 'door' : winKind,
              frameMat: trimMat,
              glassMat,
              recessMat,
              side,
              surfaceName: `${side.toUpperCase()} Floor ${f + 1} ${isRearDoor ? 'Entry Door' : 'Window'}`,
            });
            unit.position.set(wx, isRearDoor ? Math.min(8.2, floorH * 0.78) / 2 : floorMidY, faceZ + 0.22);
            sideGroup.add(unit);
          }

          // Subtle side Juliet balcony / sun-shade overhang on upper floors for modern/villa styles
          if (f >= 1 && (bp.style === 'modern_cantilever' || bp.style === 'pitched_villa')) {
            const shade = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.74, 0.48, 2.2), secondaryWallMat);
            shade.position.set(0, f * floorH + 0.2, faceZ + 0.9);
            shade.castShadow = true;
            shade.userData = { drawable: true, buildingSide: side, surfaceName: `${side.toUpperCase()} Side Balcony Slab` };
            sideGroup.add(shade);
          }
        }
      }

      group.add(sideGroup);
    };

    buildCohesiveSideElevation('right', D, W / 2, Math.PI / 2, bp.rightMaps);
    buildCohesiveSideElevation('rear', W, D / 2, Math.PI, bp.rearMaps);
    buildCohesiveSideElevation('left', D, W / 2, -Math.PI / 2, bp.leftMaps);

    // 8. TRUE 3D ROOF GEOMETRY MATCHING DETECTED ROOF TYPE
    const roofBaseY = totalH + 0.1;
    if (bp.roofType === 'pitched_gable') {
      const peakH = Math.max(4.5, totalH * bp.roofPeakRatio);
      const overhang = 2.4;
      const halfSpan = W / 2 + overhang;
      const slopeLen = Math.sqrt(halfSpan * halfSpan + peakH * peakH);
      const slopeAngle = Math.atan2(peakH, halfSpan);

      const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.65, D + overhang * 2), roofMat);
      leftSlope.position.set(-halfSpan / 2, roofBaseY + peakH / 2, 0);
      leftSlope.rotation.z = slopeAngle;
      leftSlope.castShadow = true;
      leftSlope.receiveShadow = true;
      leftSlope.userData = { drawable: true, buildingSide: 'roof', surfaceName: 'Pitched Roof Slope (Left)' };

      const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.65, D + overhang * 2), roofMat);
      rightSlope.position.set(halfSpan / 2, roofBaseY + peakH / 2, 0);
      rightSlope.rotation.z = -slopeAngle;
      rightSlope.castShadow = true;
      rightSlope.receiveShadow = true;
      rightSlope.userData = { drawable: true, buildingSide: 'roof', surfaceName: 'Pitched Roof Slope (Right)' };

      // Triangular gable infill front & rear
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-W / 2, 0);
      gableShape.lineTo(W / 2, 0);
      gableShape.lineTo(0, peakH);
      gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false });
      gableGeo.translate(0, 0, -D / 2);
      const gableMesh = new THREE.Mesh(gableGeo, primaryWallMat);
      gableMesh.position.y = roofBaseY;
      gableMesh.castShadow = true;

      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, D + overhang * 2.1), trimMat);
      ridge.position.set(0, roofBaseY + peakH + 0.15, 0);
      group.add(leftSlope, rightSlope, gableMesh, ridge);
    } else if (bp.roofType === 'hip_sloped') {
      const peakH = Math.max(4.0, totalH * Math.max(0.18, bp.roofPeakRatio));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, peakH, 4), roofMat);
      cone.rotation.y = Math.PI / 4;
      cone.scale.set(W + 4.2, 1, D + 4.2);
      cone.position.set(0, roofBaseY + peakH / 2, 0);
      cone.castShadow = true;
      cone.receiveShadow = true;
      cone.userData = { drawable: true, buildingSide: 'roof', surfaceName: 'Sloped Hip Roof' };
      group.add(cone);
    } else {
      // Stepped / Classical / Flat Modern Roof with real parapet + cornice + rooftop stair mumty
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(W + 1.8, 0.65, D + 1.8), roofMat);
      roofDeck.position.set(0, roofBaseY + 0.2, 0);
      roofDeck.castShadow = true;
      roofDeck.receiveShadow = true;
      roofDeck.userData = { drawable: true, buildingSide: 'roof', surfaceName: 'Roof Terrace Deck' };
      group.add(roofDeck);

      if (bp.roofType === 'classical_cornice') {
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 3.2, 0.9, D + 3.2), secondaryWallMat);
        cornice.position.set(0, roofBaseY + 0.5, 0);
        const capCrown = new THREE.Mesh(new THREE.BoxGeometry(W + 3.8, 0.45, D + 3.8), trimMat);
        capCrown.position.set(0, roofBaseY + 1.1, 0);
        group.add(cornice, capCrown);
      }

      // Perimeter parapet walls
      const pH = 2.0;
      const pF = new THREE.Mesh(new THREE.BoxGeometry(W + 1.8, pH, 0.6), primaryWallMat); pF.position.set(0, roofBaseY + pH / 2 + 0.35, (D + 1.8) / 2 - 0.3);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(W + 1.8, pH, 0.6), primaryWallMat); pR.position.set(0, roofBaseY + pH / 2 + 0.35, -(D + 1.8) / 2 + 0.3);
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.6, pH, D + 1.8), primaryWallMat); pL.position.set(-(W + 1.8) / 2 + 0.3, roofBaseY + pH / 2 + 0.35, 0);
      const pRt = new THREE.Mesh(new THREE.BoxGeometry(0.6, pH, D + 1.8), primaryWallMat); pRt.position.set((W + 1.8) / 2 - 0.3, roofBaseY + pH / 2 + 0.35, 0);
      group.add(pF, pR, pL, pRt);

      // Rooftop architectural tower / mumty positioned over tallest detected wing
      const tallestBlock = [...bp.massingBlocks].sort((a, b) => b.yTopNorm - a.yTopNorm)[0];
      if (tallestBlock && bp.roofType === 'flat_stepped') {
        const mumtyW = Math.max(8, W * 0.28);
        const mumtyD = Math.max(8, D * 0.32);
        const mumtyH = Math.max(3.6, floorH * 0.42);
        const mumty = new THREE.Mesh(new THREE.BoxGeometry(mumtyW, mumtyH, mumtyD), secondaryWallMat);
        mumty.position.set(tallestBlock.xNorm * W * 0.7, roofBaseY + mumtyH / 2 + 0.45, -D * 0.12);
        mumty.castShadow = true;
        const mumtyCap = new THREE.Mesh(new THREE.BoxGeometry(mumtyW + 1.2, 0.5, mumtyD + 1.2), trimMat);
        mumtyCap.position.set(tallestBlock.xNorm * W * 0.7, roofBaseY + mumtyH + 0.7, -D * 0.12);
        group.add(mumty, mumtyCap);
      }
    }

    // 9. ENTRANCE DRIVEWAY & PERIMETER BOUNDARY WALL (Aligned to Photo's Detected Entrance!)
    const gateW = Math.max(10, Math.min(W * 0.55, W * bp.entranceWidthNorm));
    const gateCenterX = bp.entranceXNorm * W * 0.5;
    const driveway = new THREE.Mesh(
      new THREE.BoxGeometry(gateW + 1.5, 0.16, 13),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(bp.palette.accentTrim), roughness: 0.75 })
    );
    driveway.position.set(gateCenterX, 0.06, D / 2 + 6.4);
    driveway.receiveShadow = true;
    driveway.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Entrance Driveway' };
    group.add(driveway);

    if (bp.hasBoundaryWall) {
      const wallZ = D / 2 + 9.5;
      const wallH = 3.8;
      const leftEdge = -W / 2 - 4;
      const rightEdge = W / 2 + 4;
      const gateLeft = gateCenterX - gateW / 2;
      const gateRight = gateCenterX + gateW / 2;

      const leftSpan = Math.max(0, gateLeft - leftEdge);
      const rightSpan = Math.max(0, rightEdge - gateRight);

      if (leftSpan > 2) {
        const lcx = leftEdge + leftSpan / 2;
        const lW = new THREE.Mesh(new THREE.BoxGeometry(leftSpan, wallH, 0.95), primaryWallMat);
        lW.position.set(lcx, wallH / 2, wallZ);
        lW.castShadow = true; lW.receiveShadow = true;
        lW.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Boundary Wall (Left)' };
        const lC = new THREE.Mesh(new THREE.BoxGeometry(leftSpan + 0.3, 0.3, 1.2), trimMat);
        lC.position.set(lcx, wallH + 0.15, wallZ);
        group.add(lW, lC);
      }

      if (rightSpan > 2) {
        const rcx = gateRight + rightSpan / 2;
        const rW = new THREE.Mesh(new THREE.BoxGeometry(rightSpan, wallH, 0.95), primaryWallMat);
        rW.position.set(rcx, wallH / 2, wallZ);
        rW.castShadow = true; rW.receiveShadow = true;
        rW.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Boundary Wall (Right)' };
        const rC = new THREE.Mesh(new THREE.BoxGeometry(rightSpan + 0.3, 0.3, 1.2), trimMat);
        rC.position.set(rcx, wallH + 0.15, wallZ);
        group.add(rW, rC);
      }
    }
  }, [activeBlueprint, calibration, displayMode, reliefStrength]);

  useEffect(() => {
    const fabGroup = fabricationsGroupRef.current;
    if (!fabGroup) return;
    disposeObjectTree(fabGroup);
    while (fabGroup.children.length > 0) fabGroup.remove(fabGroup.children[0]);
    lines.forEach((line) => fabGroup.add(buildFabrication3DGroup(line, line.id === selectedLineId)));
  }, [lines, selectedLineId]);

  const isCalibrated = calibration.referenceMode !== 'estimated_preview';

  return (
    <div ref={wrapperRef} className={`bg-[#070D19] border border-slate-700/80 rounded-2xl overflow-hidden flex flex-col shadow-2xl ${isFullscreen ? 'fixed inset-0 z-50 rounded-none' : ''}`}>
      {/* TOP TOOLBAR */}
      <div className="px-3 sm:px-4 py-2.5 bg-[#0D1628] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => setToolMode('rotate')} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${toolMode === 'rotate' ? 'bg-[#F5C542] text-[#070C15] shadow-md shadow-amber-500/20' : 'bg-[#142038] text-slate-300 border border-slate-700 hover:border-[#F5C542]/50'}`}>
            <Rotate3d className="w-3.5 h-3.5" /><span>360° Rotate</span>
          </button>
          <button type="button" onClick={() => setToolMode('draw')} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${toolMode === 'draw' ? 'bg-[#F5C542] text-[#070C15] shadow-md shadow-amber-500/20' : 'bg-[#142038] text-slate-300 border border-slate-700 hover:border-[#F5C542]/50'}`}>
            <PenTool className="w-3.5 h-3.5" /><span>Draw Line</span>
          </button>
          <div className="h-5 w-px bg-slate-700/80 mx-0.5 hidden sm:block" />

          {/* 3D MODEL DISPLAY MODE SWITCHER */}
          <button
            type="button"
            onClick={() => setDisplayMode((m) => (m === 'photo_relief' ? 'pure_3d' : 'photo_relief'))}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
              displayMode === 'pure_3d'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 hover:border-[#F5C542]'
            }`}
            title="Switch between Photo-Mapped 3D Relief and Pure Constructed 3D Architecture"
          >
            {displayMode === 'pure_3d' ? <Box className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
            <span>{displayMode === 'pure_3d' ? 'Pure 3D Geometry' : 'Photo + 3D Relief'}</span>
          </button>

          {/* 3D DEPTH RELIEF SLIDER */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#142038] border border-slate-700 text-[10px] text-slate-300 font-mono">
            <Sliders className="w-3 h-3 text-[#F5C542]" />
            <span>3D Depth</span>
            <input
              type="range"
              min={0.5}
              max={2.6}
              step={0.1}
              value={reliefStrength}
              onChange={(e) => setReliefStrength(Number(e.target.value))}
              className="w-16 accent-[#F5C542] cursor-pointer"
            />
            <span className="text-[#F5C542] font-bold">{reliefStrength.toFixed(1)}ft</span>
          </div>

          <div className="h-5 w-px bg-slate-700/80 mx-0.5 hidden sm:block" />
          <button type="button" onClick={onUndoLine} disabled={lines.length === 0} className="px-2 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-300 hover:text-white disabled:opacity-40 text-xs flex items-center gap-1 cursor-pointer"><Undo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={onDeleteSelectedLine} disabled={!selectedLineId} className="px-2 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-red-300 hover:bg-red-500/20 disabled:opacity-40 text-xs flex items-center gap-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={onClearAllLines} disabled={lines.length === 0} className="px-2 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-300 hover:text-amber-300 disabled:opacity-40 text-xs flex items-center gap-1 cursor-pointer"><Eraser className="w-3.5 h-3.5" /></button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {([{ id: 'front', label: 'Front (0°)' }, { id: 'right', label: 'Right (90°)' }, { id: 'rear', label: 'Rear (180°)' }, { id: 'left', label: 'Left (270°)' }, { id: 'roof', label: 'Roof / Top' }] as const).map((v) => (
            <button key={v.id} type="button" onClick={() => moveCameraToView(v.id)} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${activeView === v.id ? 'bg-[#F5C542]/20 border border-[#F5C542] text-[#F5C542]' : 'bg-[#121D33] border border-slate-700/80 text-slate-300 hover:text-white'}`}>
              {v.label}
            </button>
          ))}
          <div className="h-5 w-px bg-slate-700/80 mx-0.5 hidden sm:block" />
          <button type="button" onClick={() => handleZoom(0.82)} title="Zoom In" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-white cursor-pointer"><ZoomIn className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => handleZoom(1.22)} title="Zoom Out" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-white cursor-pointer"><ZoomOut className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => moveCameraToView('iso')} title="Reset Camera" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-[#F5C542] cursor-pointer"><RotateCcw className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={toggleFullscreen} title="Fullscreen Mode" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-[#F5C542] cursor-pointer">{isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}</button>
        </div>
      </div>

      {/* 3D VIEWPORT */}
      <div className={`relative w-full ${isFullscreen ? 'flex-1' : 'h-[440px] sm:h-[530px] lg:h-[570px]'}`}>
        <div ref={mountRef} className={`w-full h-full ${toolMode === 'draw' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`} />

        {isBuildingMesh && (
          <div className="absolute inset-0 z-20 bg-[#070D19]/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 text-center p-4">
            <Sparkles className="w-7 h-7 text-[#F5C542] animate-spin" />
            <div className="text-sm font-heading font-black text-white uppercase tracking-wider">
              Extracting Structure &amp; Building 3D Geometry...
            </div>
            <p className="text-[11px] text-slate-300 font-mono">
              Computing roofline silhouette, depth relief map, normal map, openings &amp; 360° elevations
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute top-3 inset-x-3 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5 min-w-0 max-w-full sm:max-w-[62%]">
            <div className="px-3 py-2 rounded-xl bg-[#0B1324]/90 backdrop-blur-md border border-slate-700/80 text-xs text-slate-100 flex items-center gap-2 shadow-lg">
              <span className={`w-2 h-2 rounded-full shrink-0 ${toolMode === 'draw' ? 'bg-[#F5C542] animate-pulse' : 'bg-emerald-400'}`} />
              {toolMode === 'draw' ? (
                drawStart ? (
                  <span className="leading-snug">
                    <strong className="text-[#F5C542]">Start Point Set ({activeProductLabel})!</strong> Click end point to place along the line.
                    {liveHoverFeet !== null && <span className="ml-2 px-2 py-0.5 rounded bg-[#F5C542] text-[#070C15] font-mono font-bold">{formatFeetAndInches(liveHoverFeet)} ({liveHoverFeet.toFixed(1)} ft)</span>}
                  </span>
                ) : (
                  <span className="leading-snug"><strong className="text-[#F5C542]">Draw Line Ready ({activeProductLabel}):</strong> Click start &amp; end points on any reconstructed 3D wall, balcony, or entrance.</span>
                )
              ) : (
                <span className="leading-snug"><strong className="text-white">360° Reconstructed 3D Model:</strong> Drag to orbit all 4 sides • Scroll to zoom • Click any steel item to edit.</span>
              )}
            </div>
            {toolMode === 'draw' && hoverSurfaceLabel && (
              <div className="self-start px-2.5 py-1 rounded-lg bg-black/75 border border-[#F5C542]/40 text-[10px] font-mono text-[#F5C542]">Target Surface: {hoverSurfaceLabel}</div>
            )}
          </div>
          <div className="hidden sm:flex flex-col items-end gap-1.5 shrink-0">
            <div className={`px-3 py-1.5 rounded-lg backdrop-blur-md border text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 ${isCalibrated ? 'bg-emerald-950/85 border-emerald-500/40 text-emerald-300' : 'bg-amber-950/85 border-amber-500/40 text-amber-300'}`}>
              {isCalibrated ? <><CheckCircle2 className="w-3.5 h-3.5" /><span>Calibrated ({calibration.buildingWidthFt}ft × {calibration.buildingDepthFt}ft)</span></> : <><AlertCircle className="w-3.5 h-3.5" /><span>Approx 3D Preview</span></>}
            </div>
            <div className="px-2.5 py-1 rounded-md bg-black/70 border border-slate-700/70 text-[10px] font-mono text-slate-300 flex items-center gap-1.5">
              <Compass className="w-3 h-3 text-[#F5C542]" /><span>{lines.length} {lines.length === 1 ? 'Fabrication Line' : 'Fabrication Lines'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* LIVE RECONSTRUCTED 3D STRUCTURE TELEMETRY STRIP */}
      {activeBlueprint && (
        <div className="px-3.5 py-2 bg-[#0A1222] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span className="px-2 py-0.5 rounded bg-[#F5C542]/15 border border-[#F5C542]/40 text-[#F5C542] font-bold uppercase">
              {activeBlueprint.styleLabel}
            </span>
            <span className="text-slate-400">Roof: <strong className="text-white">{activeBlueprint.roofLabel}</strong></span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">Detected: <strong className="text-emerald-300">{activeBlueprint.openings.length} Openings</strong>, <strong className="text-emerald-300">{activeBlueprint.balconies.length} Balconies</strong>, <strong className="text-emerald-300">{activeBlueprint.columns.length} Pillars</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Extracted Palette:</span>
            {[
              { label: 'Wall', hex: activeBlueprint.palette.primaryWall },
              { label: 'Secondary', hex: activeBlueprint.palette.secondaryWall },
              { label: 'Trim', hex: activeBlueprint.palette.accentTrim },
              { label: 'Roof', hex: activeBlueprint.palette.roofColor },
            ].map((sw) => (
              <span
                key={sw.label}
                title={`${sw.label}: ${sw.hex}`}
                className="w-3.5 h-3.5 rounded-sm border border-white/25 inline-block"
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
