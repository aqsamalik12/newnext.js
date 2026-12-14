'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Rotate3d, PenTool, ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCcw,
  Undo2, Trash2, Eraser, Compass, CheckCircle2, AlertCircle,
} from 'lucide-react';
import type { BuildingCalibration, BuildingScanImages, BuildingSide, Point3D, Studio3DLine } from '../../types';
import { distance3D, formatFeetAndInches, getMaterialOption } from '../../utils/studio3DEngine';

export type StudioToolMode = 'rotate' | 'draw';

interface Building3DViewerProps {
  scanImages: BuildingScanImages;
  calibration: BuildingCalibration;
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

function createArchitecturalFallbackTexture(sideLabel: string, angleLabel: string, floors: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#E2E8F0');
    grad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const floorRows = Math.max(1, Math.min(3, floors));
    const rowH = 512 / floorRows;
    for (let r = 0; r < floorRows; r++) {
      const yTop = r * rowH + rowH * 0.22;
      const winH = rowH * 0.48;
      for (let c = 0; c < 3; c++) {
        const x = 48 + c * 150;
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(x - 4, yTop - 4, 118, winH + 8);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(x, yTop, 110, winH);
      }
    }
    ctx.fillStyle = 'rgba(7, 12, 21, 0.72)';
    ctx.fillRect(16, 464, 210, 32);
    ctx.fillStyle = '#F5C542';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`${sideLabel.toUpperCase()} (${angleLabel})`, 26, 485);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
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

export const Building3DViewer: React.FC<Building3DViewerProps> = ({
  scanImages, calibration, lines, selectedLineId, onSelectLine, toolMode, setToolMode,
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

  const toolModeRef = useRef(toolMode);
  const drawStartRef = useRef(drawStart);
  const onAddLineRef = useRef(onAddLine);
  const onSelectLineRef = useRef(onSelectLine);

  useEffect(() => {
    toolModeRef.current = toolMode;
    drawStartRef.current = drawStart;
    onAddLineRef.current = onAddLine;
    onSelectLineRef.current = onSelectLine;
  }, [toolMode, drawStart, onAddLine, onSelectLine]);

  useEffect(() => {
    if (toolMode !== 'draw') { setDrawStart(null); setLiveHoverFeet(null); }
  }, [toolMode]);

  const moveCameraToView = useCallback((view: 'iso' | BuildingSide) => {
    setActiveView(view);
    const w = calibration.buildingWidthFt;
    const d = calibration.buildingDepthFt;
    const totalH = calibration.floorCount * calibration.floorHeightFt;
    const dist = Math.max(w, d) * 1.95 + 24;
    const midY = totalH * 0.42;
    const target = new THREE.Vector3(0, midY, 2);
    let pos = new THREE.Vector3(dist * 0.55, totalH * 1.05 + 14, dist * 0.92);
    if (view === 'front') pos = new THREE.Vector3(0, midY + 8, dist * 1.02);
    else if (view === 'right') pos = new THREE.Vector3(dist * 1.02, midY + 8, 0);
    else if (view === 'rear') pos = new THREE.Vector3(0, midY + 8, -dist * 1.02);
    else if (view === 'left') pos = new THREE.Vector3(-dist * 1.02, midY + 8, 0);
    else if (view === 'roof') pos = new THREE.Vector3(0, dist * 1.38, 0.01);
    cameraAnimTargetRef.current = { pos, target };
  }, [calibration]);

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current; const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target).multiplyScalar(factor);
    if (offset.length() >= 24 && offset.length() <= 240) { cam.position.copy(ctrl.target).add(offset); ctrl.update(); }
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) { await el.requestFullscreen(); setIsFullscreen(true); }
      else { await document.exitFullscreen(); setIsFullscreen(false); }
    } catch { setIsFullscreen((v) => !v); }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070D19');
    scene.fog = new THREE.Fog('#070D19', 130, 320);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 600);
    camera.position.set(42, 34, 104);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 24;
    controls.maxDistance = 240;
    controls.target.set(0, 9, 4);
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight('#E2E8F0', '#1E293B', 1.05));
    const sunLight = new THREE.DirectionalLight('#FFF7E6', 1.45);
    sunLight.position.set(48, 68, 52);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048; sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 220;
    sunLight.shadow.camera.left = -70; sunLight.shadow.camera.right = 70; sunLight.shadow.camera.top = 70; sunLight.shadow.camera.bottom = -70;
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight('#60A5FA', 0.55); rimLight.position.set(-55, 32, -45); scene.add(rimLight);

    const grid = new THREE.GridHelper(240, 48, '#2B4063', '#132038'); grid.position.y = -0.05; scene.add(grid);
    const buildingGroup = new THREE.Group(); scene.add(buildingGroup); buildingGroupRef.current = buildingGroup;
    const fabricationsGroup = new THREE.Group(); scene.add(fabricationsGroup); fabricationsGroupRef.current = fabricationsGroup;
    const drawOverlayGroup = new THREE.Group(); scene.add(drawOverlayGroup);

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
      controls.dispose(); renderer.dispose();
    };
  }, []);

  useEffect(() => { if (controlsRef.current) controlsRef.current.enableRotate = toolMode === 'rotate'; }, [toolMode]);

  useEffect(() => {
    const group = buildingGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) group.remove(group.children[0]);

    const W = calibration.buildingWidthFt;
    const D = calibration.buildingDepthFt;
    const floorH = calibration.floorHeightFt;
    const floors = calibration.floorCount;
    const totalH = floorH * floors;

    const padW = W + 24; const padD = D + 26;
    const padMesh = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.5, padD), new THREE.MeshStandardMaterial({ color: '#1E3F73', roughness: 0.72, metalness: 0.15 }));
    padMesh.position.set(0, -0.25, 2); padMesh.receiveShadow = true;
    padMesh.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Ground Courtyard / Entrance Line' };
    group.add(padMesh);

    const axisMat = new THREE.MeshBasicMaterial({ color: '#EAB308' });
    const fA = new THREE.Mesh(new THREE.BoxGeometry(padW + 30, 0.08, 0.22), axisMat); fA.position.set(0, 0.03, D / 2 + 12);
    const lA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, padD + 24), axisMat); lA.position.set(-W / 2 - 10, 0.03, 2);
    const rA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, padD + 24), axisMat); rA.position.set(W / 2 + 10, 0.03, 2);
    group.add(fA, lA, rA);

    const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
    const loadSideMat = (url: string | undefined, label: string, angle: string, planeAspect: number) => {
      const mat = new THREE.MeshStandardMaterial({ map: createArchitecturalFallbackTexture(label, angle, floors), roughness: 0.58, metalness: 0.06 });
      if (url) {
        loader.load(url, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
          const img = tex.image as HTMLImageElement | undefined;
          if (img?.width && img?.height) {
            const imgAspect = img.width / img.height;
            if (imgAspect > planeAspect) { const sx = planeAspect / imgAspect; tex.repeat.set(sx, 1); tex.offset.set((1 - sx) / 2, 0); }
            else { const sy = imgAspect / planeAspect; tex.repeat.set(1, sy); tex.offset.set(0, (1 - sy) / 2); }
          }
          mat.map = tex; mat.needsUpdate = true;
        });
      }
      return mat;
    };

    const stuccoMat = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.62, metalness: 0.04 });
    const darkCharcoalMat = new THREE.MeshStandardMaterial({ color: '#1A2332', roughness: 0.42, metalness: 0.35 });
    const warmAccentMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.2 });
    const glassWinMat = new THREE.MeshStandardMaterial({ color: '#67C6E3', roughness: 0.12, metalness: 0.55 });
    const ledStripMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });

    const groundH = floors >= 2 ? floorH : totalH;
    const upperH = floors >= 2 ? totalH - floorH : 0;

    const groundCore = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, groundH, D - 0.1), stuccoMat);
    groundCore.position.set(0, groundH / 2, 0); groundCore.castShadow = true; groundCore.receiveShadow = true;
    group.add(groundCore);

    const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.8, groundH - 0.4), loadSideMat(scanImages.front, 'Front View', '0Â°', W / groundH));
    fPlane.position.set(0, groundH / 2, D / 2 + 0.06); fPlane.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Facade (0Â°)' };
    const rPlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.8, groundH - 0.4), loadSideMat(scanImages.rear, 'Rear View', '180Â°', W / groundH));
    rPlane.position.set(0, groundH / 2, -D / 2 - 0.06); rPlane.rotation.y = Math.PI; rPlane.userData = { drawable: true, buildingSide: 'rear', surfaceName: 'Rear Facade (180Â°)' };
    const rtPlane = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.8, groundH - 0.4), loadSideMat(scanImages.right, 'Right View', '90Â°', D / groundH));
    rtPlane.position.set(W / 2 + 0.06, groundH / 2, 0); rtPlane.rotation.y = Math.PI / 2; rtPlane.userData = { drawable: true, buildingSide: 'right', surfaceName: 'Right Facade (90Â°)' };
    const ltPlane = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.8, groundH - 0.4), loadSideMat(scanImages.left, 'Left View', '270Â°', D / groundH));
    ltPlane.position.set(-W / 2 - 0.06, groundH / 2, 0); ltPlane.rotation.y = -Math.PI / 2; ltPlane.userData = { drawable: true, buildingSide: 'left', surfaceName: 'Left Facade (270Â°)' };
    group.add(fPlane, rPlane, rtPlane, ltPlane);

    const colGeo = new THREE.BoxGeometry(1.1, groundH + 0.2, 1.1);
    [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(colGeo, darkCharcoalMat); col.position.set(cx, groundH / 2, cz); col.castShadow = true; group.add(col);
    });

    if (floors >= 2) {
      const balcony = new THREE.Mesh(new THREE.BoxGeometry(W + 3.6, 0.9, 5.0), darkCharcoalMat);
      balcony.position.set(0, groundH + 0.1, D / 2 + 1.8); balcony.castShadow = true; balcony.receiveShadow = true;
      balcony.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Floor 1 Front Balcony Slab' };
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, 0.12, 0.2), ledStripMat); ledBar.position.set(0, groundH - 0.38, D / 2 + 3.8);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.75, D + 1.4), darkCharcoalMat); belt.position.set(0, groundH + 0.1, 0);
      group.add(balcony, ledBar, belt);

      const upperW = W - 2.6; const upperD = D - 3.6;
      const upperCore = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), stuccoMat);
      upperCore.position.set(0, groundH + upperH / 2 + 0.4, -1.2); upperCore.castShadow = true; upperCore.receiveShadow = true;
      upperCore.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Upper Floor Architectural Wall' };
      group.add(upperCore);

      const winW = upperW * 0.36; const winH = Math.min(7.2, upperH * 0.62);
      for (let i = 0; i < 2; i++) {
        const wx = (i === 0 ? -1 : 1) * (upperW * 0.24);
        const wy = groundH + upperH * 0.52 + 0.4;
        const wz = -1.2 + upperD / 2 + 0.08;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.6, winH + 0.6, 0.25), darkCharcoalMat); frame.position.set(wx, wy, wz);
        frame.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Upper Floor Window Frame' };
        const glass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.32), glassWinMat); glass.position.set(wx, wy, wz + 0.04);
        glass.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Upper Floor Window Opening' };
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.18, winH, 0.36), darkCharcoalMat); mullion.position.set(wx, wy, wz + 0.05);
        mullion.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Upper Floor Window Opening' };
        group.add(frame, glass, mullion);
      }

      [-1, 1].forEach((dirSign) => {
        for (let j = -1; j <= 1; j += 2) {
          const sx = dirSign * (upperW / 2 + 0.08); const sy = groundH + upperH * 0.52 + 0.4; const sz = -1.2 + j * (upperD * 0.24);
          const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.25, winH * 0.85, upperD * 0.32), darkCharcoalMat); sFrame.position.set(sx, sy, sz);
          const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.32, winH * 0.78, upperD * 0.28), glassWinMat); sGlass.position.set(sx + dirSign * 0.03, sy, sz);
          group.add(sFrame, sGlass);
        }
      });

      const roofY = groundH + upperH + 0.65;
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(upperW + 2.2, 0.7, upperD + 2.2), scanImages.roof ? loadSideMat(scanImages.roof, 'Roof', 'Top', upperW / upperD) : warmAccentMat);
      roofDeck.position.set(0, roofY, -1.2); roofDeck.castShadow = true; roofDeck.receiveShadow = true;
      roofDeck.userData = { drawable: true, buildingSide: 'roof', surfaceName: 'Roof Terrace Deck' };
      group.add(roofDeck);

      const pH = 1.8;
      const pF = new THREE.Mesh(new THREE.BoxGeometry(upperW + 2.2, pH, 0.55), stuccoMat); pF.position.set(0, roofY + pH / 2 + 0.2, -1.2 + (upperD + 2.2) / 2 - 0.28);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(upperW + 2.2, pH, 0.55), stuccoMat); pR.position.set(0, roofY + pH / 2 + 0.2, -1.2 - (upperD + 2.2) / 2 + 0.28);
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.55, pH, upperD + 2.2), stuccoMat); pL.position.set(-(upperW + 2.2) / 2 + 0.28, roofY + pH / 2 + 0.2, -1.2);
      const pRt = new THREE.Mesh(new THREE.BoxGeometry(0.55, pH, upperD + 2.2), stuccoMat); pRt.position.set((upperW + 2.2) / 2 - 0.28, roofY + pH / 2 + 0.2, -1.2);
      group.add(pF, pR, pL, pRt);
    } else {
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, 0.7, D + 1.6), scanImages.roof ? loadSideMat(scanImages.roof, 'Roof', 'Top', W / D) : warmAccentMat);
      roofDeck.position.set(0, totalH + 0.35, 0); roofDeck.receiveShadow = true;
      roofDeck.userData = { drawable: true, buildingSide: 'roof', surfaceName: 'Roof Terrace Deck' };
      group.add(roofDeck);
    }

    const driveway = new THREE.Mesh(new THREE.BoxGeometry(15, 0.14, 14), new THREE.MeshStandardMaterial({ color: '#2B3B54', roughness: 0.78 }));
    driveway.position.set(0, 0.06, D / 2 + 6.5); driveway.receiveShadow = true;
    driveway.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Entrance Driveway' };
    group.add(driveway);

    const wallSpan = Math.max(8, (W - 15) / 2); const wallCenterX = 7.5 + wallSpan / 2;
    const lW = new THREE.Mesh(new THREE.BoxGeometry(wallSpan, 3.6, 0.9), stuccoMat); lW.position.set(-wallCenterX, 1.8, D / 2 + 10); lW.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Boundary Wall (Left)' };
    const lC = new THREE.Mesh(new THREE.BoxGeometry(wallSpan + 0.3, 0.28, 1.15), darkCharcoalMat); lC.position.set(-wallCenterX, 3.74, D / 2 + 10);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(wallSpan, 3.6, 0.9), stuccoMat); rW.position.set(wallCenterX, 1.8, D / 2 + 10); rW.userData = { drawable: true, buildingSide: 'front', surfaceName: 'Front Boundary Wall (Right)' };
    const rC = new THREE.Mesh(new THREE.BoxGeometry(wallSpan + 0.3, 0.28, 1.15), darkCharcoalMat); rC.position.set(wallCenterX, 3.74, D / 2 + 10);
    group.add(lW, lC, rW, rC);
  }, [scanImages, calibration]);

  useEffect(() => {
    const fabGroup = fabricationsGroupRef.current;
    if (!fabGroup) return;
    while (fabGroup.children.length > 0) fabGroup.remove(fabGroup.children[0]);
    lines.forEach((line) => fabGroup.add(buildFabrication3DGroup(line, line.id === selectedLineId)));
  }, [lines, selectedLineId]);

  const isCalibrated = calibration.referenceMode !== 'estimated_preview';

  return (
    <div ref={wrapperRef} className={`bg-[#070D19] border border-slate-700/80 rounded-2xl overflow-hidden flex flex-col shadow-2xl ${isFullscreen ? 'fixed inset-0 z-50 rounded-none' : ''}`}>
      <div className="px-3 sm:px-4 py-2.5 bg-[#0D1628] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => setToolMode('rotate')} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${toolMode === 'rotate' ? 'bg-[#F5C542] text-[#070C15] shadow-md shadow-amber-500/20' : 'bg-[#142038] text-slate-300 border border-slate-700 hover:border-[#F5C542]/50'}`}>
            <Rotate3d className="w-3.5 h-3.5" /><span>360Â° Rotate</span>
          </button>
          <button type="button" onClick={() => setToolMode('draw')} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${toolMode === 'draw' ? 'bg-[#F5C542] text-[#070C15] shadow-md shadow-amber-500/20' : 'bg-[#142038] text-slate-300 border border-slate-700 hover:border-[#F5C542]/50'}`}>
            <PenTool className="w-3.5 h-3.5" /><span>Draw Line</span>
          </button>
          <div className="h-5 w-px bg-slate-700/80 mx-1 hidden sm:block" />
          <button type="button" onClick={onUndoLine} disabled={lines.length === 0} className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-300 hover:text-white disabled:opacity-40 text-xs flex items-center gap-1"><Undo2 className="w-3.5 h-3.5" /><span className="hidden md:inline">Undo</span></button>
          <button type="button" onClick={onDeleteSelectedLine} disabled={!selectedLineId} className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-red-300 hover:bg-red-500/20 disabled:opacity-40 text-xs flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /><span className="hidden md:inline">Delete</span></button>
          <button type="button" onClick={onClearAllLines} disabled={lines.length === 0} className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-300 hover:text-amber-300 disabled:opacity-40 text-xs flex items-center gap-1"><Eraser className="w-3.5 h-3.5" /><span className="hidden lg:inline">Clear All</span></button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {([{ id: 'front', label: 'Front (0Â°)' }, { id: 'right', label: 'Right (90Â°)' }, { id: 'rear', label: 'Rear (180Â°)' }, { id: 'left', label: 'Left (270Â°)' }, { id: 'roof', label: 'Roof / Top' }] as const).map((v) => (
            <button key={v.id} type="button" onClick={() => moveCameraToView(v.id)} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${activeView === v.id ? 'bg-[#F5C542]/20 border border-[#F5C542] text-[#F5C542]' : 'bg-[#121D33] border border-slate-700/80 text-slate-300 hover:text-white'}`}>
              {v.label}
            </button>
          ))}
          <div className="h-5 w-px bg-slate-700/80 mx-0.5 hidden sm:block" />
          <button type="button" onClick={() => handleZoom(0.82)} title="Zoom In" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-white"><ZoomIn className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => handleZoom(1.22)} title="Zoom Out" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-white"><ZoomOut className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => moveCameraToView('iso')} title="Reset Camera" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-[#F5C542]"><RotateCcw className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={toggleFullscreen} title="Fullscreen Mode" className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-[#F5C542]">{isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}</button>
        </div>
      </div>

      <div className={`relative w-full ${isFullscreen ? 'flex-1' : 'h-[430px] sm:h-[520px] lg:h-[560px]'}`}>
        <div ref={mountRef} className={`w-full h-full ${toolMode === 'draw' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`} />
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
                  <span className="leading-snug"><strong className="text-[#F5C542]">Draw Line Ready ({activeProductLabel}):</strong> Click start &amp; end points on any facade, balcony, or wall.</span>
                )
              ) : (
                <span className="leading-snug"><strong className="text-white">360Â° Interactive View:</strong> Drag to rotate â€¢ Scroll to zoom â€¢ Click any item to edit.</span>
              )}
            </div>
            {toolMode === 'draw' && hoverSurfaceLabel && (
              <div className="self-start px-2.5 py-1 rounded-lg bg-black/75 border border-[#F5C542]/40 text-[10px] font-mono text-[#F5C542]">Target Surface: {hoverSurfaceLabel}</div>
            )}
          </div>
          <div className="hidden sm:flex flex-col items-end gap-1.5 shrink-0">
            <div className={`px-3 py-1.5 rounded-lg backdrop-blur-md border text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 ${isCalibrated ? 'bg-emerald-950/85 border-emerald-500/40 text-emerald-300' : 'bg-amber-950/85 border-amber-500/40 text-amber-300'}`}>
              {isCalibrated ? <><CheckCircle2 className="w-3.5 h-3.5" /><span>Calibrated Scale ({calibration.buildingWidthFt}ft Ã— {calibration.buildingDepthFt}ft)</span></> : <><AlertCircle className="w-3.5 h-3.5" /><span>Textured Architectural Preview (Approx.)</span></>}
            </div>
            <div className="px-2.5 py-1 rounded-md bg-black/70 border border-slate-700/70 text-[10px] font-mono text-slate-300 flex items-center gap-1.5">
              <Compass className="w-3 h-3 text-[#F5C542]" /><span>{lines.length} {lines.length === 1 ? 'Fabrication Line' : 'Fabrication Lines'} Placed</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

