'use client';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  Camera, Video, VideoOff, SwitchCamera, Upload, Plus, Check, Undo2, Trash2,
  Maximize2, Minimize2, Box, Square, ArrowUpDown, Ruler, Download, Send,
  Sparkles, Sliders, X, Layers, CheckCircle2, Smartphone, Crosshair, Magnet,
  Compass, ZoomIn, Move, ShieldCheck, RotateCcw,
} from 'lucide-react';
import {
  AR_REFERENCE_PRESETS,
  AR_SCALE_PRESETS,
  applyPrecisionSnapping,
  buildOrientedRectangle,
  collectMeasurementVertices,
  composeARSnapshotDataUrl,
  computeArea2DStats,
  computeBox3DStats,
  dist3,
  extrudeBoxCorners,
  formatArea,
  formatFeetInchesFromMeters,
  formatLength,
  formatVolume,
  measurementToFabricationDimsFt,
  metersToUnitValue,
  midpoint3,
  rescaleMeasurement,
  smoothVec3Pose,
  unitValueToMeters,
  updateMeasurementExactDims,
  type ARMeasurement,
  type ARMeasurementMode,
  type ARSurfacePlane,
  type ARUnit,
  type SnapshotCardOverlay,
  type SnapshotLabelOverlay,
  type Vec3,
} from '../../utils/arRulerEngine';

interface ARRulerStudioProps {
  activeProductLabel: string;
  activeRatePerSqFt: number;
  onApplyMeasurement: (measurement: ARMeasurement, snapshotDataUrl?: string | null) => void;
  onSendSnapshotWhatsApp?: (measurement: ARMeasurement, snapshotDataUrl?: string | null) => void;
}

interface ProjectedPill {
  id: string;
  x: number;
  y: number;
  text: string;
  angleDeg: number;
  isActive?: boolean;
}

interface ProjectedCard {
  id: string;
  measurementId?: string;
  x: number;
  y: number;
  lines: string[];
  deletable: boolean;
}

interface ProjectedHandle {
  id: string;
  measurementId: string;
  handleType: 'p1' | 'p2' | 'c0' | 'c1' | 'c2' | 'c3' | 'top';
  x: number;
  y: number;
}

type DraftState =
  | { stage: 'idle' }
  | { stage: 'calibrate_p1'; p1: Vec3 }
  | { stage: 'calibrate_confirm'; p1: Vec3; p2: Vec3; rawMeters: number }
  | { stage: 'line_p1'; p1: Vec3 }
  | { stage: 'height_base'; base: Vec3 }
  | { stage: 'area_p1'; p0: Vec3 }
  | { stage: 'area_p2'; p0: Vec3; p1: Vec3 }
  | { stage: 'box_p1'; p0: Vec3 }
  | { stage: 'box_p2'; p0: Vec3; p1: Vec3 }
  | {
      stage: 'box_extrude';
      baseCorners: [Vec3, Vec3, Vec3, Vec3];
      widthM: number;
      depthM: number;
      plane: ARSurfacePlane;
      anchor: Vec3;
    };

const SAMPLE_SCENES = [
  {
    id: 'house-front',
    label: 'House Gate & Elevation',
    presetId: 'full_house',
    plane: 'wall' as ARSurfacePlane,
    tiltDeg: 0,
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'porch-mat',
    label: 'Floor / Courtyard Area',
    presetId: 'tabletop',
    plane: 'floor' as ARSurfacePlane,
    tiltDeg: 50,
    url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'balcony-railing',
    label: 'Balcony / Terrace',
    presetId: 'door_window',
    plane: 'wall' as ARSurfacePlane,
    tiltDeg: 0,
    url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85',
  },
];

const MODE_META: Record<ARMeasurementMode, { label: string; short: string; hint: string }> = {
  area_2d: {
    label: '2D Area',
    short: 'Area',
    hint: 'Click corner 1 → corner 2 → expand width → click ✓ for exact P, S & Diagonal',
  },
  box_3d: {
    label: '3D Volume Box',
    short: '3D Box',
    hint: 'Draw 90° base (3 clicks) → move to extrude 3D height/depth → click ✓ for P, S, H & V',
  },
  height: {
    label: 'Vertical Height',
    short: 'Height',
    hint: 'Click base point → move straight UP along laser plumb-line → click ✓',
  },
  line: {
    label: 'Line Ruler',
    short: 'Line',
    hint: 'Click start point → move to end point → click ✓ to lock exact length',
  },
};

/**
 * Builds the iconic ARuler white dot-matrix circular target reticle using real 3D geometry
 * (CircleGeometry discs instead of GL Points) so it scales with crystal-sharp precision on every GPU.
 */
function createDotMatrixReticle(): { group: THREE.Group; ringMat: THREE.MeshBasicMaterial; dotMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();

  const dotGeo = new THREE.CircleGeometry(0.0095, 10);
  const dotMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    depthTest: false,
  });

  const gridRadius = 0.24;
  const steps = 5;
  const spacing = gridRadius / steps;
  for (let ix = -steps; ix <= steps; ix++) {
    for (let iy = -steps; iy <= steps; iy++) {
      const dx = ix * spacing;
      const dy = iy * spacing;
      const r = Math.hypot(dx, dy);
      if (r <= gridRadius && r > 0.068) {
        const d = new THREE.Mesh(dotGeo, dotMat);
        d.position.set(dx, dy, 0.002);
        d.renderOrder = 18;
        group.add(d);
      }
    }
  }

  // Crisp outer precision ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.98,
    depthTest: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.052, 0.061, 48), ringMat);
  ring.position.z = 0.003;
  ring.renderOrder = 19;
  group.add(ring);

  // 4 hairline crosshair ticks
  const tickGeo = new THREE.PlaneGeometry(0.007, 0.024);
  [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].forEach((ang) => {
    const tick = new THREE.Mesh(tickGeo, ringMat);
    tick.rotation.z = ang;
    tick.position.set(Math.sin(ang) * 0.066, Math.cos(ang) * 0.066, 0.0035);
    tick.renderOrder = 19;
    group.add(tick);
  });

  // Pinpoint center dot
  const centerDot = new THREE.Mesh(new THREE.CircleGeometry(0.011, 20), ringMat);
  centerDot.position.z = 0.004;
  centerDot.renderOrder = 20;
  group.add(centerDot);

  return { group, ringMat, dotMat };
}

function disposeGroupChildren(root: THREE.Object3D) {
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    mats.forEach((mat) => mat.dispose());
  });
  while (root.children.length > 0) root.remove(root.children[0]);
}

function addGoldenSegment(parent: THREE.Group, a: Vec3, b: Vec3, radius = 0.008, color = '#FACC15') {
  const va = new THREE.Vector3(a.x, a.y, a.z);
  const vb = new THREE.Vector3(b.x, b.y, b.z);
  const len = va.distanceTo(vb);
  if (len < 0.0005) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  mesh.renderOrder = 10;
  parent.add(mesh);
}

function addDashedGuide(parent: THREE.Group, a: Vec3, b: Vec3, span: number, color = '#22D3EE') {
  const pts = [new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineDashedMaterial({
    color,
    dashSize: Math.max(0.02, span * 0.018),
    gapSize: Math.max(0.015, span * 0.014),
    transparent: true,
    opacity: 0.9,
    depthTest: false,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  line.renderOrder = 9;
  parent.add(line);
}

function addGoldenDot(parent: THREE.Group, p: Vec3, radius = 0.02, color = '#FACC15') {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 16),
    new THREE.MeshBasicMaterial({ color, depthTest: false })
  );
  mesh.position.set(p.x, p.y, p.z);
  mesh.renderOrder = 12;
  parent.add(mesh);
}

function addTranslucentQuad(parent: THREE.Group, c0: Vec3, c1: Vec3, c2: Vec3, c3: Vec3, opacity = 0.22, color = '#FACC15') {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    c0.x, c0.y, c0.z,
    c1.x, c1.y, c1.z,
    c2.x, c2.y, c2.z,
    c0.x, c0.y, c0.z,
    c2.x, c2.y, c2.z,
    c3.x, c3.y, c3.z,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 5;
  parent.add(mesh);
}

function addVerticalDashedLaser(parent: THREE.Group, base: Vec3, heightSpan: number) {
  const pts = [
    new THREE.Vector3(base.x, base.y - heightSpan * 0.28, base.z),
    new THREE.Vector3(base.x, base.y + heightSpan * 1.45, base.z),
  ];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineDashedMaterial({
    color: '#FACC15',
    dashSize: Math.max(0.025, heightSpan * 0.028),
    gapSize: Math.max(0.02, heightSpan * 0.022),
    transparent: true,
    opacity: 0.9,
    depthTest: false,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  line.renderOrder = 8;
  parent.add(line);
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export const ARRulerStudio: React.FC<ARRulerStudioProps> = ({
  activeProductLabel,
  activeRatePerSqFt,
  onApplyMeasurement,
  onSendSnapshotWhatsApp,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const webglMountRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const phoneCamInputRef = useRef<HTMLInputElement>(null);

  // Three.js scene refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const reticleRef = useRef<THREE.Group | null>(null);
  const reticleRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const measurementsGroupRef = useRef<THREE.Group | null>(null);
  const draftGroupRef = useRef<THREE.Group | null>(null);
  const floorPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const wallPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));
  const xrHitTestSourceRef = useRef<any>(null);
  const xrSmoothedPoseRef = useRef<Vec3 | null>(null);

  // Media & AR mode state
  const [sourceMode, setSourceMode] = useState<'photo' | 'camera' | 'webxr'>('photo');
  const [photoUrl, setPhotoUrl] = useState<string>(SAMPLE_SCENES[0].url);
  const [photoFit, setPhotoFit] = useState<'contain' | 'cover'>('contain');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [webXRSupported, setWebXRSupported] = useState(false);
  const [webXRActive, setWebXRActive] = useState(false);

  // Precision & Surface Plane State
  const [surfacePlane, setSurfacePlane] = useState<ARSurfacePlane>('wall');
  const [mode, setMode] = useState<ARMeasurementMode>('area_2d');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [unit, setUnit] = useState<ARUnit>('cm');
  const [scalePresetId, setScalePresetId] = useState<string>('full_house');
  const [planeSpanMeters, setPlaneSpanMeters] = useState<number>(13.4112);
  const [cameraTiltDeg, setCameraTiltDeg] = useState<number>(0);
  const [showCalibPanel, setShowCalibPanel] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Precision CAD toggles
  const [vertexSnapEnabled, setVertexSnapEnabled] = useState(true);
  const [orthoSnapEnabled, setOrthoSnapEnabled] = useState(true);
  const [loupeEnabled, setLoupeEnabled] = useState(true);
  const [pointerInViewport, setPointerInViewport] = useState(false);
  const [pointerScreenPos, setPointerScreenPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeSnapBadge, setActiveSnapBadge] = useState<'vertex' | 'ortho' | null>(null);

  // 2-Point Known-Reference Calibration state
  const [isCalibratingRef, setIsCalibratingRef] = useState(false);
  const [calibPresetId, setCalibPresetId] = useState<string>('door_h');
  const [calibCustomVal, setCalibCustomVal] = useState<string>('7');
  const [calibCustomUnit, setCalibCustomUnit] = useState<ARUnit>('ft');
  const [calibratedInfo, setCalibratedInfo] = useState<{ label: string; mmPerPx: number } | null>(null);

  // Measurement & Draft state
  const [measurements, setMeasurements] = useState<ARMeasurement[]>([]);
  const [draft, setDraft] = useState<DraftState>({ stage: 'idle' });
  const [cursor3D, setCursor3D] = useState<Vec3>({ x: 0, y: 0, z: 0 });
  const [extrudeAmountM, setExtrudeAmountM] = useState<number>(0);
  const [draggingHandle, setDraggingHandle] = useState<{ measurementId: string; handleType: ProjectedHandle['handleType'] } | null>(null);
  const [editingMeasurementId, setEditingMeasurementId] = useState<string | null>(null);

  // Projected DOM overlay state
  const [projectedPills, setProjectedPills] = useState<ProjectedPill[]>([]);
  const [projectedCards, setProjectedCards] = useState<ProjectedCard[]>([]);
  const [projectedHandles, setProjectedHandles] = useState<ProjectedHandle[]>([]);
  const [lastSnapshot, setLastSnapshot] = useState<string | null>(null);
  const [snapshotLightbox, setSnapshotLightbox] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Synchronous refs (guarantees 0ms click lag — never reads stale React state!)
  const modeRef = useRef(mode);
  const planeRef = useRef(surfacePlane);
  const draftRef = useRef(draft);
  const cursor3DRef = useRef(cursor3D);
  const extrudeAmountRef = useRef(extrudeAmountM);
  const measurementsRef = useRef(measurements);
  const unitRef = useRef(unit);
  const planeSpanRef = useRef(planeSpanMeters);
  const vertexSnapRef = useRef(vertexSnapEnabled);
  const orthoSnapRef = useRef(orthoSnapEnabled);
  const isCalibratingRefRef = useRef(isCalibratingRef);
  const draggingHandleRef = useRef(draggingHandle);
  const shiftHeldRef = useRef(false);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { planeRef.current = surfacePlane; }, [surfacePlane]);
  useEffect(() => { draftRef.current = draft; }, [draft]);
  useEffect(() => { cursor3DRef.current = cursor3D; }, [cursor3D]);
  useEffect(() => { extrudeAmountRef.current = extrudeAmountM; }, [extrudeAmountM]);
  useEffect(() => { measurementsRef.current = measurements; }, [measurements]);
  useEffect(() => { unitRef.current = unit; }, [unit]);
  useEffect(() => { planeSpanRef.current = planeSpanMeters; }, [planeSpanMeters]);
  useEffect(() => { vertexSnapRef.current = vertexSnapEnabled; }, [vertexSnapEnabled]);
  useEffect(() => { orthoSnapRef.current = orthoSnapEnabled; }, [orthoSnapEnabled]);
  useEffect(() => { isCalibratingRefRef.current = isCalibratingRef; }, [isCalibratingRef]);
  useEffect(() => { draggingHandleRef.current = draggingHandle; }, [draggingHandle]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3600);
  }, []);

  // Check hardware WebXR ARCore support once
  useEffect(() => {
    const xr = (navigator as any).xr;
    if (xr?.isSessionSupported) {
      xr.isSessionSupported('immersive-ar')
        .then((ok: boolean) => setWebXRSupported(Boolean(ok)))
        .catch(() => setWebXRSupported(false));
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startLiveCamera = async (requested: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera unavailable in this browser. Upload any photo or use a sample scene below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: requested }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setSourceMode('camera');
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission denied or no camera detected. You can measure with surgical precision on any uploaded photo!');
      setCameraActive(false);
    }
  };

  // True Hardware WebXR ARCore Session with EMA Pose Smoothing
  const startTrueWebXR = async () => {
    const xr = (navigator as any).xr;
    const renderer = rendererRef.current;
    if (!xr || !renderer) return;
    try {
      stopCamera();
      const session = await xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: wrapperRef.current ? { root: wrapperRef.current } : undefined,
      });
      renderer.xr.enabled = true;
      await renderer.xr.setSession(session);
      const refSpace = await session.requestReferenceSpace('viewer');
      xrHitTestSourceRef.current = await session.requestHitTestSource({ space: refSpace });
      xrSmoothedPoseRef.current = null;
      setSurfacePlane('floor');
      planeRef.current = 'floor';
      setSourceMode('webxr');
      setWebXRActive(true);
      setCalibratedInfo({ label: 'ARCore Hardware Metric', mmPerPx: 0.5 });
      showToast('True WebXR ARCore Hardware Tracking active — millimeter-level real-world metric scale!');
      session.addEventListener('end', () => {
        xrHitTestSourceRef.current = null;
        xrSmoothedPoseRef.current = null;
        renderer.xr.enabled = false;
        setWebXRActive(false);
        setSourceMode('photo');
      });
    } catch {
      showToast('WebXR AR session not available on this device — using Calibrated Camera / Photo ARuler mode.');
    }
  };

  // Sync camera perspective to EXACT active plane (Wall ortho-aligned vs Floor tilted 3D)
  const syncCameraPose = useCallback(() => {
    const cam = cameraRef.current;
    const vp = viewportRef.current;
    if (!cam || webXRActive) return;
    const aspect = vp && vp.clientHeight > 0 ? vp.clientWidth / vp.clientHeight : 1.4;
    const vFovRad = (cam.fov * Math.PI) / 180;
    // Exact distance so horizontal plane width across the viewport equals `planeSpanMeters`!
    const exactDist = planeSpanMeters / (2 * Math.tan(vFovRad / 2) * aspect);

    if (surfacePlane === 'wall') {
      cam.position.set(0, 0, exactDist);
      cam.lookAt(0, 0, 0);
    } else {
      const tiltRad = (Math.max(12, cameraTiltDeg || 42) * Math.PI) / 180;
      cam.position.set(0, Math.sin(tiltRad) * exactDist, Math.cos(tiltRad) * exactDist);
      cam.lookAt(0, 0, 0);
    }
    cam.updateMatrixWorld();
  }, [cameraTiltDeg, planeSpanMeters, surfacePlane, webXRActive]);

  useEffect(() => {
    syncCameraPose();
  }, [syncCameraPose]);

  // Project 3D point → exact viewport CSS pixels
  const projectToScreen = useCallback((p: Vec3, width: number, height: number): { x: number; y: number; visible: boolean } => {
    const cam = cameraRef.current;
    if (!cam || width <= 0 || height <= 0) return { x: 0, y: 0, visible: false };
    const v = new THREE.Vector3(p.x, p.y, p.z).project(cam);
    return {
      x: (v.x * 0.5 + 0.5) * width,
      y: (-v.y * 0.5 + 0.5) * height,
      visible: v.z < 1,
    };
  }, []);

  // Draw crisp 3× Precision Magnifier Loupe in corner canvas
  const drawPrecisionLoupe = useCallback(
    (clientX: number, clientY: number, snappedType: 'vertex' | 'ortho' | null) => {
      const canvas = loupeCanvasRef.current;
      const vp = viewportRef.current;
      if (!canvas || !vp || !loupeEnabled) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = canvas.width;
      const rect = vp.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const zoom = 3.0;
      const srcRadius = size / (2 * zoom);

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#060B15';
      ctx.fillRect(0, 0, size, size);

      // Draw zoomed media background (matching exact contain/cover box)
      const drawMediaSource = (
        src: HTMLVideoElement | HTMLImageElement,
        natW: number,
        natH: number,
        fit: 'contain' | 'cover'
      ) => {
        if (!natW || !natH) return;
        const scale = fit === 'cover' ? Math.max(rect.width / natW, rect.height / natH) : Math.min(rect.width / natW, rect.height / natH);
        const drawW = natW * scale;
        const drawH = natH * scale;
        const offX = (rect.width - drawW) / 2;
        const offY = (rect.height - drawH) / 2;

        const imgX = (px - offX) / scale;
        const imgY = (py - offY) / scale;
        const imgRad = srcRadius / scale;

        ctx.drawImage(
          src,
          imgX - imgRad,
          imgY - imgRad,
          imgRad * 2,
          imgRad * 2,
          0,
          0,
          size,
          size
        );
      };

      if (sourceMode === 'camera' && videoRef.current && videoRef.current.readyState >= 2) {
        drawMediaSource(videoRef.current, videoRef.current.videoWidth, videoRef.current.videoHeight, 'cover');
      } else if (sourceMode === 'photo' && photoRef.current && photoRef.current.complete && photoRef.current.naturalWidth > 0) {
        drawMediaSource(photoRef.current, photoRef.current.naturalWidth, photoRef.current.naturalHeight, photoFit);
      }

      // Overlay zoomed WebGL canvas lines & dots so user sees exact snapped geometry inside the loupe!
      const webgl = rendererRef.current?.domElement;
      if (webgl && webgl.width > 0 && rect.width > 0) {
        const dprX = webgl.width / rect.width;
        const dprY = webgl.height / rect.height;
        ctx.drawImage(
          webgl,
          (px - srcRadius) * dprX,
          (py - srcRadius) * dprY,
          srcRadius * 2 * dprX,
          srcRadius * 2 * dprY,
          0,
          0,
          size,
          size
        );
      }

      // Surgical crosshair inside loupe
      const accent = snappedType === 'vertex' ? '#22D3EE' : snappedType === 'ortho' ? '#34D399' : '#FACC15';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(size / 2 - 22, size / 2);
      ctx.lineTo(size / 2 - 5, size / 2);
      ctx.moveTo(size / 2 + 5, size / 2);
      ctx.lineTo(size / 2 + 22, size / 2);
      ctx.moveTo(size / 2, size / 2 - 22);
      ctx.lineTo(size / 2, size / 2 - 5);
      ctx.moveTo(size / 2, size / 2 + 5);
      ctx.lineTo(size / 2, size / 2 + 22);
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Crisp outer bezel
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
      ctx.stroke();
    },
    [loupeEnabled, photoFit, sourceMode]
  );

  // Rebuild all 3D WebGL meshes + collision-safe HTML pills, cards & draggable corner handles
  const rebuildARVisuals = useCallback(() => {
    const mGroup = measurementsGroupRef.current;
    const dGroup = draftGroupRef.current;
    const vp = viewportRef.current;
    if (!mGroup || !dGroup || !vp) return;

    const width = vp.clientWidth || 800;
    const height = vp.clientHeight || 560;
    const curUnit = unitRef.current;
    const span = planeSpanRef.current;
    const lineRadius = Math.max(0.0032, span * 0.0022);
    const dotRadius = Math.max(0.011, span * 0.0068);

    disposeGroupChildren(mGroup);
    disposeGroupChildren(dGroup);

    const pills: ProjectedPill[] = [];
    const cards: ProjectedCard[] = [];
    const handles: ProjectedHandle[] = [];

    const pushEdgePill = (id: string, a: Vec3, b: Vec3, text: string, isActive = false, offsetPx = 0) => {
      const pa = projectToScreen(a, width, height);
      const pb = projectToScreen(b, width, height);
      const mid = projectToScreen(midpoint3(a, b), width, height);
      if (!mid.visible) return;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const screenLen = Math.hypot(dx, dy);
      if (screenLen < 18) return;
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg > 90) deg -= 180;
      if (deg < -90) deg += 180;
      const nx = -dy / screenLen;
      const ny = dx / screenLen;
      pills.push({
        id,
        x: clamp(mid.x + nx * offsetPx, 44, width - 44),
        y: clamp(mid.y + ny * offsetPx, 36, height - 80),
        text,
        angleDeg: deg,
        isActive,
      });
    };

    const pushHandle = (measurementId: string, handleType: ProjectedHandle['handleType'], p: Vec3) => {
      const sc = projectToScreen(p, width, height);
      if (!sc.visible) return;
      handles.push({ id: `${measurementId}-${handleType}`, measurementId, handleType, x: sc.x, y: sc.y });
    };

    // 1. Render completed locked measurements
    for (const m of measurementsRef.current) {
      if (m.mode === 'line' && m.p1 && m.p2) {
        addGoldenSegment(mGroup, m.p1, m.p2, lineRadius);
        addGoldenDot(mGroup, m.p1, dotRadius);
        addGoldenDot(mGroup, m.p2, dotRadius);
        pushHandle(m.id, 'p1', m.p1);
        pushHandle(m.id, 'p2', m.p2);
        pushEdgePill(`${m.id}-e`, m.p1, m.p2, formatLength(m.widthM, curUnit), false, -16);
        const anchor = projectToScreen(midpoint3(m.p1, m.p2), width, height);
        cards.push({
          id: `${m.id}-card`,
          measurementId: m.id,
          x: clamp(anchor.x, 86, width - 86),
          y: clamp(anchor.y + 34, 52, height - 108),
          lines: [`L=${formatLength(m.widthM, curUnit)} (${formatFeetInchesFromMeters(m.widthM)})`],
          deletable: true,
        });
      } else if (m.mode === 'height' && m.p1 && m.p2) {
        addVerticalDashedLaser(mGroup, m.p1, Math.max(m.heightM, span * 0.35));
        addGoldenSegment(mGroup, m.p1, m.p2, lineRadius * 1.1);
        addGoldenDot(mGroup, m.p1, dotRadius);
        addGoldenDot(mGroup, m.p2, dotRadius);
        pushHandle(m.id, 'p1', m.p1);
        pushHandle(m.id, 'p2', m.p2);
        const mid = projectToScreen(midpoint3(m.p1, m.p2), width, height);
        const sideDir = mid.x > width * 0.65 ? -74 : 74;
        pills.push({
          id: `${m.id}-h`,
          x: clamp(mid.x + sideDir, 76, width - 76),
          y: clamp(mid.y - 16, 44, height - 120),
          text: `Height=${formatLength(m.heightM, curUnit)}`,
          angleDeg: 0,
        });
        // Non-overlapping badge neatly positioned below the Height pill
        cards.push({
          id: `${m.id}-card`,
          measurementId: m.id,
          x: clamp(mid.x + sideDir, 76, width - 76),
          y: clamp(mid.y + 24, 78, height - 104),
          lines: [`${formatFeetInchesFromMeters(m.heightM)}`],
          deletable: true,
        });
      } else if (m.mode === 'area_2d' && m.baseCorners) {
        const [c0, c1, c2, c3] = m.baseCorners;
        addTranslucentQuad(mGroup, c0, c1, c2, c3, 0.24);
        addGoldenSegment(mGroup, c0, c1, lineRadius);
        addGoldenSegment(mGroup, c1, c2, lineRadius);
        addGoldenSegment(mGroup, c2, c3, lineRadius);
        addGoldenSegment(mGroup, c3, c0, lineRadius);
        // Subtle dashed diagonal inside rectangle for squareness confirmation
        addDashedGuide(mGroup, c0, c2, span, 'rgba(255,255,255,0.45)');
        [c0, c1, c2, c3].forEach((c) => addGoldenDot(mGroup, c, dotRadius));
        pushHandle(m.id, 'c0', c0);
        pushHandle(m.id, 'c1', c1);
        pushHandle(m.id, 'c2', c2);
        pushHandle(m.id, 'c3', c3);

        pushEdgePill(`${m.id}-e0`, c0, c1, formatLength(m.widthM, curUnit));
        pushEdgePill(`${m.id}-e1`, c1, c2, formatLength(m.depthM, curUnit));
        pushEdgePill(`${m.id}-e2`, c2, c3, formatLength(m.widthM, curUnit));
        pushEdgePill(`${m.id}-e3`, c3, c0, formatLength(m.depthM, curUnit));

        // Position P/S card neatly at screen centroid or below bottom-most edge without overlapping pills
        const scPts = [c0, c1, c2, c3].map((p) => projectToScreen(p, width, height));
        const cx = scPts.reduce((a, b) => a + b.x, 0) / 4;
        const maxY = Math.max(...scPts.map((p) => p.y));
        const cy = scPts.reduce((a, b) => a + b.y, 0) / 4;
        const fitsBelow = maxY + 62 < height - 88;
        cards.push({
          id: `${m.id}-card`,
          measurementId: m.id,
          x: clamp(cx, 92, width - 92),
          y: clamp(fitsBelow ? maxY + 46 : cy, 56, height - 108),
          lines: [
            `P=${formatLength(m.perimeterM, curUnit)}`,
            `S=${formatArea(m.surfaceAreaM2, curUnit)}`,
          ],
          deletable: true,
        });
      } else if (m.mode === 'box_3d' && m.baseCorners && m.topCorners) {
        const [b0, b1, b2, b3] = m.baseCorners;
        const [t0, t1, t2, t3] = m.topCorners;
        addTranslucentQuad(mGroup, b0, b1, b2, b3, 0.24);
        addTranslucentQuad(mGroup, b0, b1, t1, t0, 0.14);
        addTranslucentQuad(mGroup, b1, b2, t2, t1, 0.14);
        addTranslucentQuad(mGroup, b2, b3, t3, t2, 0.14);
        addTranslucentQuad(mGroup, b3, b0, t0, t3, 0.14);
        [
          [b0, b1], [b1, b2], [b2, b3], [b3, b0],
          [t0, t1], [t1, t2], [t2, t3], [t3, t0],
          [b0, t0], [b1, t1], [b2, t2], [b3, t3],
        ].forEach(([a, b]) => addGoldenSegment(mGroup, a, b, lineRadius));
        [b0, b1, b2, b3, t0, t1, t2, t3].forEach((c) => addGoldenDot(mGroup, c, dotRadius * 0.88));
        pushHandle(m.id, 'c0', b0);
        pushHandle(m.id, 'c1', b1);
        pushHandle(m.id, 'c2', b2);
        pushHandle(m.id, 'top', t1);

        pushEdgePill(`${m.id}-t0`, t0, t1, formatLength(m.widthM, curUnit));
        pushEdgePill(`${m.id}-t1`, t1, t2, formatLength(m.depthM, curUnit));
        pushEdgePill(`${m.id}-h`, b0, t0, formatLength(m.heightM, curUnit));

        // Position P/S/H/V card cleanly OUTSIDE the rightmost/leftmost edge so zero pills overlap!
        const allPts = [b0, b1, b2, b3, t0, t1, t2, t3].map((p) => projectToScreen(p, width, height));
        const maxX = Math.max(...allPts.map((p) => p.x));
        const minX = Math.min(...allPts.map((p) => p.x));
        const midY = (Math.min(...allPts.map((p) => p.y)) + Math.max(...allPts.map((p) => p.y))) / 2;
        const cardX = maxX + 94 < width ? maxX + 76 : Math.max(94, minX - 76);

        cards.push({
          id: `${m.id}-card`,
          measurementId: m.id,
          x: clamp(cardX, 94, width - 94),
          y: clamp(midY, 76, height - 118),
          lines: [
            `P=${formatLength(m.perimeterM, curUnit)}`,
            `S=${formatArea(m.surfaceAreaM2, curUnit)}`,
            `H=${formatLength(m.heightM, curUnit)}`,
            `V=${formatVolume(m.volumeM3, curUnit)}`,
          ],
          deletable: true,
        });
      }
    }

    // 2. Render active live draft (including 2-Point Known-Reference Calibration bar!)
    const curDraft = draftRef.current;
    const curPt = cursor3DRef.current;
    const curEx = extrudeAmountRef.current;

    if (curDraft.stage === 'calibrate_p1') {
      const len = dist3(curDraft.p1, curPt);
      addGoldenSegment(dGroup, curDraft.p1, curPt, lineRadius * 1.25, '#22D3EE');
      addGoldenDot(dGroup, curDraft.p1, dotRadius * 1.25, '#22D3EE');
      addGoldenDot(dGroup, curPt, dotRadius * 1.1, '#22D3EE');
      if (len > 0.005) pushEdgePill('draft-cal', curDraft.p1, curPt, `Ref Span: ${formatLength(len, curUnit)}`, true);
    } else if (curDraft.stage === 'calibrate_confirm') {
      addGoldenSegment(dGroup, curDraft.p1, curDraft.p2, lineRadius * 1.35, '#22D3EE');
      addGoldenDot(dGroup, curDraft.p1, dotRadius * 1.3, '#22D3EE');
      addGoldenDot(dGroup, curDraft.p2, dotRadius * 1.3, '#22D3EE');
      pushEdgePill('draft-cal-ok', curDraft.p1, curDraft.p2, `Reference Locked ✓`, true);
    } else if (curDraft.stage === 'line_p1') {
      const len = dist3(curDraft.p1, curPt);
      addGoldenSegment(dGroup, curDraft.p1, curPt, lineRadius * 1.1);
      addGoldenDot(dGroup, curDraft.p1, dotRadius * 1.1);
      addGoldenDot(dGroup, curPt, dotRadius * 0.9);
      if (len > 0.005) pushEdgePill('draft-line', curDraft.p1, curPt, formatLength(len, curUnit), true);
    } else if (curDraft.stage === 'height_base') {
      const topPt: Vec3 = { x: curDraft.base.x, y: curDraft.base.y + Math.max(0.01, curEx), z: curDraft.base.z };
      addVerticalDashedLaser(dGroup, curDraft.base, Math.max(curEx, span * 0.4));
      addGoldenSegment(dGroup, curDraft.base, topPt, lineRadius * 1.15);
      addGoldenDot(dGroup, curDraft.base, dotRadius * 1.1);
      addGoldenDot(dGroup, topPt, dotRadius * 1.1);
      const levelRing = new THREE.Mesh(
        new THREE.RingGeometry(span * 0.026, span * 0.032, 36),
        new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide, depthTest: false })
      );
      if (planeRef.current === 'floor') levelRing.rotation.x = -Math.PI / 2;
      levelRing.position.set(topPt.x, topPt.y, topPt.z);
      dGroup.add(levelRing);

      const mid = projectToScreen(midpoint3(curDraft.base, topPt), width, height);
      pills.push({
        id: 'draft-h',
        x: clamp(mid.x + 70, 74, width - 74),
        y: clamp(mid.y, 44, height - 104),
        text: `Height=${formatLength(curEx, curUnit)}`,
        angleDeg: 0,
        isActive: true,
      });
    } else if (curDraft.stage === 'area_p1' || curDraft.stage === 'box_p1') {
      const len = dist3(curDraft.p0, curPt);
      addGoldenSegment(dGroup, curDraft.p0, curPt, lineRadius * 1.1);
      addGoldenDot(dGroup, curDraft.p0, dotRadius * 1.1);
      if (len > 0.005) pushEdgePill('draft-e0', curDraft.p0, curPt, formatLength(len, curUnit), true);
    } else if (curDraft.stage === 'area_p2' || curDraft.stage === 'box_p2') {
      const { corners, widthM, depthM } = buildOrientedRectangle(curDraft.p0, curDraft.p1, curPt, planeRef.current);
      const [c0, c1, c2, c3] = corners;
      addTranslucentQuad(dGroup, c0, c1, c2, c3, 0.28);
      addGoldenSegment(dGroup, c0, c1, lineRadius * 1.1);
      addGoldenSegment(dGroup, c1, c2, lineRadius * 1.1);
      addGoldenSegment(dGroup, c2, c3, lineRadius * 1.1);
      addGoldenSegment(dGroup, c3, c0, lineRadius * 1.1);
      [c0, c1, c2, c3].forEach((c) => addGoldenDot(dGroup, c, dotRadius));
      pushEdgePill('draft-r0', c0, c1, formatLength(widthM, curUnit), true);
      if (depthM > 0.005) {
        pushEdgePill('draft-r1', c1, c2, formatLength(depthM, curUnit), true);
        pushEdgePill('draft-r2', c2, c3, formatLength(widthM, curUnit), true);
        pushEdgePill('draft-r3', c3, c0, formatLength(depthM, curUnit), true);
        const { perimeterM, surfaceAreaM2 } = computeArea2DStats(widthM, depthM);
        const scPts = [c0, c1, c2, c3].map((p) => projectToScreen(p, width, height));
        const cx = scPts.reduce((a, b) => a + b.x, 0) / 4;
        const maxY = Math.max(...scPts.map((p) => p.y));
        cards.push({
          id: 'draft-area-card',
          x: clamp(cx, 92, width - 92),
          y: clamp(maxY + 46, 56, height - 108),
          lines:
            curDraft.stage === 'box_p2'
              ? [
                  `P=${formatLength(perimeterM, curUnit)}`,
                  `S=${formatArea(surfaceAreaM2, curUnit)}`,
                  `H=${formatLength(0, curUnit)}`,
                  `V=${formatVolume(0, curUnit)}`,
                ]
              : [
                  `P=${formatLength(perimeterM, curUnit)}`,
                  `S=${formatArea(surfaceAreaM2, curUnit)}`,
                ],
          deletable: false,
        });
      }
    } else if (curDraft.stage === 'box_extrude') {
      const [b0, b1, b2, b3] = curDraft.baseCorners;
      const h = Math.max(0.01, curEx);
      const [t0, t1, t2, t3] = extrudeBoxCorners(curDraft.baseCorners, h, curDraft.plane);
      addTranslucentQuad(dGroup, b0, b1, b2, b3, 0.24);
      addTranslucentQuad(dGroup, b0, b1, t1, t0, 0.16);
      addTranslucentQuad(dGroup, b1, b2, t2, t1, 0.16);
      addTranslucentQuad(dGroup, b2, b3, t3, t2, 0.16);
      addTranslucentQuad(dGroup, b3, b0, t0, t3, 0.16);
      [
        [b0, b1], [b1, b2], [b2, b3], [b3, b0],
        [t0, t1], [t1, t2], [t2, t3], [t3, t0],
        [b0, t0], [b1, t1], [b2, t2], [b3, t3],
      ].forEach(([a, b]) => addGoldenSegment(dGroup, a, b, lineRadius * 1.1));
      [b0, b1, b2, b3, t0, t1, t2, t3].forEach((c) => addGoldenDot(dGroup, c, dotRadius * 0.92));
      pushEdgePill('draft-bt0', t0, t1, formatLength(curDraft.widthM, curUnit), true);
      pushEdgePill('draft-bt1', t1, t2, formatLength(curDraft.depthM, curUnit), true);
      pushEdgePill('draft-bh', b0, t0, formatLength(h, curUnit), true);

      const stats = computeBox3DStats(curDraft.widthM, curDraft.depthM, h);
      const allPts = [b0, b1, b2, b3, t0, t1, t2, t3].map((p) => projectToScreen(p, width, height));
      const maxX = Math.max(...allPts.map((p) => p.x));
      const minX = Math.min(...allPts.map((p) => p.x));
      const midY = (Math.min(...allPts.map((p) => p.y)) + Math.max(...allPts.map((p) => p.y))) / 2;
      const cardX = maxX + 94 < width ? maxX + 76 : Math.max(94, minX - 76);

      cards.push({
        id: 'draft-box-card',
        x: clamp(cardX, 94, width - 94),
        y: clamp(midY, 76, height - 118),
        lines: [
          `P=${formatLength(stats.perimeterM, curUnit)}`,
          `S=${formatArea(stats.surfaceAreaM2, curUnit)}`,
          `H=${formatLength(h, curUnit)}`,
          `V=${formatVolume(stats.volumeM3, curUnit)}`,
        ],
        deletable: false,
      });
    }

    setProjectedPills(pills);
    setProjectedCards(cards);
    setProjectedHandles(handles);
  }, [projectToScreen]);

  const rebuildARVisualsRef = useRef(rebuildARVisuals);
  useEffect(() => { rebuildARVisualsRef.current = rebuildARVisuals; }, [rebuildARVisuals]);

  useEffect(() => {
    rebuildARVisuals();
  }, [measurements, draft, cursor3D, extrudeAmountM, unit, planeSpanMeters, cameraTiltDeg, surfacePlane, rebuildARVisuals]);

  // Initialize Transparent Three.js WebGL Overlay with ResizeObserver re-projection sync
  useEffect(() => {
    const mount = webglMountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 560;
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.005, 300);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const { group: reticle, ringMat } = createDotMatrixReticle();
    scene.add(reticle);
    reticleRef.current = reticle;
    reticleRingMatRef.current = ringMat;

    const measurementsGroup = new THREE.Group();
    scene.add(measurementsGroup);
    measurementsGroupRef.current = measurementsGroup;

    const draftGroup = new THREE.Group();
    scene.add(draftGroup);
    draftGroupRef.current = draftGroup;

    // Initial exact wall pose
    const aspect = width / height;
    const vFovRad = (44 * Math.PI) / 180;
    const initDist = planeSpanRef.current / (2 * Math.tan(vFovRad / 2) * aspect);
    camera.position.set(0, 0, initDist);
    camera.lookAt(0, 0, 0);

    const ro = new ResizeObserver(() => {
      if (!mount || !rendererRef.current || !cameraRef.current) return;
      const w = mount.clientWidth || 800;
      const h = mount.clientHeight || 560;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      // Re-sync camera distance & immediately re-project pills/cards (ZERO resize drift!)
      const a = w / h;
      const f = (cameraRef.current.fov * Math.PI) / 180;
      const d = planeSpanRef.current / (2 * Math.tan(f / 2) * a);
      if (planeRef.current === 'wall') {
        cameraRef.current.position.set(0, 0, d);
      } else {
        const t = (42 * Math.PI) / 180;
        cameraRef.current.position.set(0, Math.sin(t) * d, Math.cos(t) * d);
      }
      cameraRef.current.lookAt(0, 0, 0);
      cameraRef.current.updateMatrixWorld();
      rebuildARVisualsRef.current();
    });
    ro.observe(mount);

    renderer.setAnimationLoop((_time: number, frame?: any) => {
      if (reticleRef.current && !frame) {
        const s = Math.max(0.28, planeSpanRef.current * 0.25);
        reticleRef.current.scale.set(s, s, s);
        reticleRef.current.rotation.set(planeRef.current === 'floor' ? -Math.PI / 2 : 0, 0, 0);

        const cur = cursor3DRef.current;
        const dr = draftRef.current;
        if (dr.stage === 'height_base') {
          reticleRef.current.position.set(dr.base.x, dr.base.y + extrudeAmountRef.current, dr.base.z);
        } else if (dr.stage === 'box_extrude') {
          if (dr.plane === 'wall') {
            reticleRef.current.position.set(dr.anchor.x, dr.anchor.y, dr.anchor.z + extrudeAmountRef.current);
          } else {
            reticleRef.current.position.set(dr.anchor.x, dr.anchor.y + extrudeAmountRef.current, dr.anchor.z);
          }
        } else {
          reticleRef.current.position.set(cur.x, cur.y, cur.z);
        }
      }

      // True WebXR hardware hit-test with EMA smoothing
      if (frame && xrHitTestSourceRef.current && renderer.xr.isPresenting) {
        const refSpace = renderer.xr.getReferenceSpace();
        const hits = frame.getHitTestResults(xrHitTestSourceRef.current);
        if (hits.length > 0 && refSpace) {
          const pose = hits[0].getPose(refSpace);
          if (pose && reticleRef.current) {
            const raw: Vec3 = {
              x: pose.transform.position.x,
              y: pose.transform.position.y,
              z: pose.transform.position.z,
            };
            const smoothed = smoothVec3Pose(xrSmoothedPoseRef.current, raw, 0.35);
            xrSmoothedPoseRef.current = smoothed;
            reticleRef.current.visible = true;
            reticleRef.current.scale.set(1, 1, 1);
            reticleRef.current.rotation.set(-Math.PI / 2, 0, 0);
            reticleRef.current.position.set(smoothed.x, smoothed.y, smoothed.z);
            cursor3DRef.current = smoothed;
          }
        }
      }

      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      disposeGroupChildren(measurementsGroup);
      disposeGroupChildren(draftGroup);
      renderer.dispose();
    };
  }, []);

  // Synchronous raycast with Magnetic Vertex Snapping + 90° Ortho Lock!
  // Returns the exact computed 3D point immediately so click-to-place has ZERO lag.
  const raycastPointerToAR = useCallback(
    (clientX: number, clientY: number, excludeMeasurementId?: string): Vec3 | null => {
      const vp = viewportRef.current;
      const cam = cameraRef.current;
      if (!vp || !cam) return null;
      const rect = vp.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      setPointerScreenPos({ x: px, y: py });

      const ndcX = (px / rect.width) * 2 - 1;
      const ndcY = -(py / rect.height) * 2 + 1;
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);

      const curDraft = draftRef.current;
      const curPlane = planeRef.current;

      // Vertical Height OR 3D Box Extrusion mode
      if (!excludeMeasurementId && (curDraft.stage === 'height_base' || curDraft.stage === 'box_extrude')) {
        if (curDraft.stage === 'box_extrude' && curDraft.plane === 'wall') {
          // On a Wall plane, moving pointer away from anchor extrudes depth outward along +Z
          const anchorScreen = projectToScreen(curDraft.anchor, rect.width, rect.height);
          const pixelDelta = Math.hypot(px - anchorScreen.x, py - anchorScreen.y);
          const metersPerPx = planeSpanRef.current / Math.max(300, rect.width);
          const depth = clamp(pixelDelta * metersPerPx * 1.15, 0.01, planeSpanRef.current * 0.9);
          const rounded = parseFloat(depth.toFixed(4));
          extrudeAmountRef.current = rounded;
          setExtrudeAmountM(rounded);
          drawPrecisionLoupe(clientX, clientY, null);
          return curDraft.anchor;
        }

        // Floor or Vertical Height: intersect vertical plane facing camera at base anchor
        const anchor =
          curDraft.stage === 'height_base'
            ? new THREE.Vector3(curDraft.base.x, curDraft.base.y, curDraft.base.z)
            : new THREE.Vector3(curDraft.anchor.x, curDraft.anchor.y, curDraft.anchor.z);
        const camDir = new THREE.Vector3();
        cam.getWorldDirection(camDir);
        camDir.y = 0;
        if (camDir.lengthSq() < 0.001) camDir.set(0, 0, -1);
        camDir.normalize();
        const vertPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, anchor);
        const hit = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(vertPlane, hit)) {
          const h = clamp(hit.y - anchor.y, 0.005, planeSpanRef.current * 1.5);
          const rounded = parseFloat(h.toFixed(4));
          extrudeAmountRef.current = rounded;
          setExtrudeAmountM(rounded);
        }
        drawPrecisionLoupe(clientX, clientY, null);
        return curDraft.stage === 'height_base' ? curDraft.base : curDraft.anchor;
      }

      // Intersect active surface plane (Wall XY vs Floor XZ)
      const targetPlane = curPlane === 'wall' ? wallPlaneRef.current : floorPlaneRef.current;
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(targetPlane, hit)) return null;

      const limit = planeSpanRef.current * 1.35;
      const rawPt: Vec3 =
        curPlane === 'wall'
          ? { x: clamp(hit.x, -limit, limit), y: clamp(hit.y, -limit, limit), z: 0 }
          : { x: clamp(hit.x, -limit, limit), y: 0, z: clamp(hit.z, -limit, limit) };

      // Determine anchor for 90° ortho alignment
      let anchorPoint: Vec3 | null = null;
      if (curDraft.stage === 'calibrate_p1' || curDraft.stage === 'line_p1') anchorPoint = curDraft.p1;
      else if (curDraft.stage === 'area_p1' || curDraft.stage === 'box_p1') anchorPoint = curDraft.p0;

      // Collect snappable vertices (existing measurements + draft start)
      const vertices = collectMeasurementVertices(measurementsRef.current, excludeMeasurementId);
      const snapRadiusM = (planeSpanRef.current / Math.max(320, rect.width)) * 16; // 16px magnetic snap zone

      const snapped = applyPrecisionSnapping({
        rawPoint: rawPt,
        plane: curPlane,
        existingVertices: vertices,
        snapRadiusM,
        vertexSnapEnabled: vertexSnapRef.current,
        orthoSnapEnabled: orthoSnapRef.current,
        forceOrtho: shiftHeldRef.current,
        anchorPoint,
      });

      const finalPt: Vec3 = {
        x: parseFloat(snapped.point.x.toFixed(5)),
        y: parseFloat(snapped.point.y.toFixed(5)),
        z: parseFloat(snapped.point.z.toFixed(5)),
      };

      // Update synchronous ref FIRST (zero click lag!)
      cursor3DRef.current = finalPt;
      setCursor3D(finalPt);

      const snapKind = snapped.snappedToVertex ? 'vertex' : snapped.snappedOrthoAngleDeg !== null ? 'ortho' : null;
      setActiveSnapBadge(snapKind);
      if (reticleRingMatRef.current) {
        reticleRingMatRef.current.color.set(
          snapKind === 'vertex' ? '#22D3EE' : snapKind === 'ortho' ? '#34D399' : '#FFFFFF'
        );
      }

      drawPrecisionLoupe(clientX, clientY, snapKind);
      return finalPt;
    },
    [drawPrecisionLoupe, projectToScreen]
  );

  // Drag any placed corner handle to refine geometry to sub-millimeter precision!
  const applyHandleDrag = useCallback((measurementId: string, handleType: ProjectedHandle['handleType'], pt: Vec3) => {
    setMeasurements((prev) =>
      prev.map((m) => {
        if (m.id !== measurementId) return m;
        if (m.mode === 'line' && m.p1 && m.p2) {
          const p1 = handleType === 'p1' ? pt : m.p1;
          const p2 = handleType === 'p2' ? pt : m.p2;
          const len = Math.max(0.005, dist3(p1, p2));
          return { ...m, p1, p2, widthM: len, diagonalM: len, perimeterM: len };
        }
        if (m.mode === 'height' && m.p1 && m.p2) {
          if (handleType === 'p1') {
            const nextTop: Vec3 = { x: pt.x, y: pt.y + m.heightM, z: pt.z };
            return { ...m, p1: pt, p2: nextTop };
          }
          const h = Math.max(0.01, Math.abs(pt.y - m.p1.y));
          return { ...m, p2: { x: m.p1.x, y: m.p1.y + h, z: m.p1.z }, heightM: h, diagonalM: h, perimeterM: h };
        }
        if ((m.mode === 'area_2d' || m.mode === 'box_3d') && m.baseCorners) {
          const [c0, c1, c2, c3] = m.baseCorners;
          if (handleType === 'top' && m.mode === 'box_3d') {
            const h = Math.max(0.01, m.plane === 'wall' ? Math.hypot(pt.x - c1.x, pt.y - c1.y) : Math.abs(pt.y - c1.y));
            const topCorners = extrudeBoxCorners(m.baseCorners, h, m.plane);
            const stats = computeBox3DStats(m.widthM, m.depthM, h);
            return { ...m, topCorners, heightM: h, ...stats };
          }
          let rebuilt;
          if (handleType === 'c0') rebuilt = buildOrientedRectangle(pt, c1, c2, m.plane);
          else if (handleType === 'c1') rebuilt = buildOrientedRectangle(c0, pt, c2, m.plane);
          else if (handleType === 'c2') rebuilt = buildOrientedRectangle(c0, c1, pt, m.plane);
          else rebuilt = buildOrientedRectangle(c1, c0, pt, m.plane);

          if (m.mode === 'area_2d') {
            const stats = computeArea2DStats(rebuilt.widthM, rebuilt.depthM);
            return {
              ...m,
              baseCorners: rebuilt.corners,
              widthM: rebuilt.widthM,
              depthM: rebuilt.depthM,
              ...stats,
            };
          }
          const topCorners = extrudeBoxCorners(rebuilt.corners, m.heightM, m.plane);
          const stats = computeBox3DStats(rebuilt.widthM, rebuilt.depthM, m.heightM);
          return {
            ...m,
            baseCorners: rebuilt.corners,
            topCorners,
            widthM: rebuilt.widthM,
            depthM: rebuilt.depthM,
            ...stats,
          };
        }
        return m;
      })
    );
  }, []);

  // Apply 2-Point Known-Reference Calibration to entire 3D coordinate system + all existing measurements!
  const applyReferenceCalibration = useCallback(
    (rawMeters: number, targetMeters: number, label: string) => {
      if (rawMeters <= 0.001 || targetMeters <= 0.001) return;
      const ratio = targetMeters / rawMeters;
      const newSpan = clamp(planeSpanRef.current * ratio, 0.25, 80);
      const vpWidth = viewportRef.current?.clientWidth || 850;
      const mmPerPx = (newSpan * 1000) / vpWidth;

      planeSpanRef.current = newSpan;
      setPlaneSpanMeters(newSpan);
      setScalePresetId('calibrated');
      setMeasurements((prev) => prev.map((m) => rescaleMeasurement(m, ratio)));
      setDraft({ stage: 'idle' });
      setIsCalibratingRef(false);
      setCalibratedInfo({ label, mmPerPx: parseFloat(mmPerPx.toFixed(2)) });
      showToast(`100% Calibrated to ${label}! Resolution: ${mmPerPx.toFixed(2)} mm/px — all measurements rescaled!`);
    },
    [showToast]
  );

  // Main ARuler Step Action (viewport click OR yellow + / ✓ button)
  const handlePlaceOrConfirmStep = useCallback(
    (explicitPoint?: Vec3) => {
      const pt = explicitPoint || cursor3DRef.current;
      const curMode = modeRef.current;
      const curPlane = planeRef.current;
      const curDraft = draftRef.current;
      const curEx = extrudeAmountRef.current;

      // Priority 1: 2-Point Known-Reference Calibration workflow
      if (isCalibratingRefRef.current) {
        if (curDraft.stage === 'idle') {
          setDraft({ stage: 'calibrate_p1', p1: pt });
          showToast('Reference Point 1 set — now click Point 2 at the opposite end of your known object.');
        } else if (curDraft.stage === 'calibrate_p1') {
          const rawM = dist3(curDraft.p1, pt);
          if (rawM < 0.005) return;
          setDraft({ stage: 'calibrate_confirm', p1: curDraft.p1, p2: pt, rawMeters: rawM });
        }
        return;
      }

      if (curMode === 'line') {
        if (curDraft.stage === 'idle') {
          setDraft({ stage: 'line_p1', p1: pt });
        } else if (curDraft.stage === 'line_p1') {
          const len = dist3(curDraft.p1, pt);
          if (len < 0.005) return;
          const next: ARMeasurement = {
            id: `arm-${Date.now()}`,
            mode: 'line',
            plane: curPlane,
            createdAt: Date.now(),
            label: `Line Span #${measurementsRef.current.length + 1}`,
            p1: curDraft.p1,
            p2: pt,
            widthM: len,
            depthM: 0,
            heightM: 0,
            diagonalM: len,
            perimeterM: len,
            surfaceAreaM2: 0,
            volumeM3: 0,
          };
          setMeasurements((prev) => [...prev, next]);
          setDraft({ stage: 'idle' });
          showToast(`Line locked: ${formatLength(len, unitRef.current)} (${formatFeetInchesFromMeters(len)})`);
        }
        return;
      }

      if (curMode === 'height') {
        if (curDraft.stage === 'idle') {
          const initH = Math.max(0.1, planeSpanRef.current * 0.14);
          extrudeAmountRef.current = initH;
          setExtrudeAmountM(initH);
          setDraft({ stage: 'height_base', base: pt });
        } else if (curDraft.stage === 'height_base') {
          const h = Math.max(0.01, curEx);
          const top: Vec3 = { x: curDraft.base.x, y: curDraft.base.y + h, z: curDraft.base.z };
          const next: ARMeasurement = {
            id: `arm-${Date.now()}`,
            mode: 'height',
            plane: curPlane,
            createdAt: Date.now(),
            label: `Vertical Height #${measurementsRef.current.length + 1}`,
            p1: curDraft.base,
            p2: top,
            widthM: 0,
            depthM: 0,
            heightM: h,
            diagonalM: h,
            perimeterM: h,
            surfaceAreaM2: 0,
            volumeM3: 0,
          };
          setMeasurements((prev) => [...prev, next]);
          setDraft({ stage: 'idle' });
          extrudeAmountRef.current = 0;
          setExtrudeAmountM(0);
          showToast(`Height locked: ${formatLength(h, unitRef.current)} (${formatFeetInchesFromMeters(h)})`);
        }
        return;
      }

      if (curMode === 'area_2d') {
        if (curDraft.stage === 'idle') {
          setDraft({ stage: 'area_p1', p0: pt });
        } else if (curDraft.stage === 'area_p1') {
          if (dist3(curDraft.p0, pt) < 0.005) return;
          setDraft({ stage: 'area_p2', p0: curDraft.p0, p1: pt });
        } else if (curDraft.stage === 'area_p2') {
          const { corners, widthM, depthM, diagonalM } = buildOrientedRectangle(curDraft.p0, curDraft.p1, pt, curPlane);
          if (depthM < 0.005) return;
          const { perimeterM, surfaceAreaM2 } = computeArea2DStats(widthM, depthM);
          const next: ARMeasurement = {
            id: `arm-${Date.now()}`,
            mode: 'area_2d',
            plane: curPlane,
            createdAt: Date.now(),
            label: `2D Area #${measurementsRef.current.length + 1}`,
            baseCorners: corners,
            widthM,
            depthM,
            heightM: 0,
            diagonalM,
            perimeterM,
            surfaceAreaM2,
            volumeM3: 0,
          };
          setMeasurements((prev) => [...prev, next]);
          setDraft({ stage: 'idle' });
          showToast(`2D Area locked: ${formatArea(surfaceAreaM2, unitRef.current)} • Diag ${formatLength(diagonalM, unitRef.current)}`);
        }
        return;
      }

      if (curMode === 'box_3d') {
        if (curDraft.stage === 'idle') {
          setDraft({ stage: 'box_p1', p0: pt });
        } else if (curDraft.stage === 'box_p1') {
          if (dist3(curDraft.p0, pt) < 0.005) return;
          setDraft({ stage: 'box_p2', p0: curDraft.p0, p1: pt });
        } else if (curDraft.stage === 'box_p2') {
          const { corners, widthM, depthM } = buildOrientedRectangle(curDraft.p0, curDraft.p1, pt, curPlane);
          if (depthM < 0.005) return;
          const initEx = Math.max(0.1, (widthM + depthM) * 0.35);
          extrudeAmountRef.current = initEx;
          setExtrudeAmountM(initEx);
          setDraft({
            stage: 'box_extrude',
            baseCorners: corners,
            widthM,
            depthM,
            plane: curPlane,
            anchor: corners[1],
          });
        } else if (curDraft.stage === 'box_extrude') {
          const h = Math.max(0.01, curEx);
          const topCorners = extrudeBoxCorners(curDraft.baseCorners, h, curDraft.plane);
          const { perimeterM, surfaceAreaM2, volumeM3, diagonalM } = computeBox3DStats(curDraft.widthM, curDraft.depthM, h);
          const next: ARMeasurement = {
            id: `arm-${Date.now()}`,
            mode: 'box_3d',
            plane: curDraft.plane,
            createdAt: Date.now(),
            label: `3D Volume Box #${measurementsRef.current.length + 1}`,
            baseCorners: curDraft.baseCorners,
            topCorners,
            widthM: curDraft.widthM,
            depthM: curDraft.depthM,
            heightM: h,
            diagonalM,
            perimeterM,
            surfaceAreaM2,
            volumeM3,
          };
          setMeasurements((prev) => [...prev, next]);
          setDraft({ stage: 'idle' });
          extrudeAmountRef.current = 0;
          setExtrudeAmountM(0);
          showToast(`3D Box locked: H=${formatLength(h, unitRef.current)}, V=${formatVolume(volumeM3, unitRef.current)}`);
        }
      }
    },
    [showToast]
  );

  const handleUndo = useCallback(() => {
    const cur = draftRef.current;
    if (cur.stage === 'calibrate_confirm') {
      setDraft({ stage: 'calibrate_p1', p1: cur.p1 });
      return;
    }
    if (cur.stage === 'calibrate_p1' || cur.stage === 'line_p1' || cur.stage === 'height_base' || cur.stage === 'area_p1' || cur.stage === 'box_p1') {
      setDraft({ stage: 'idle' });
      extrudeAmountRef.current = 0;
      setExtrudeAmountM(0);
      return;
    }
    if (cur.stage === 'area_p2') {
      setDraft({ stage: 'area_p1', p0: cur.p0 });
      return;
    }
    if (cur.stage === 'box_p2') {
      setDraft({ stage: 'box_p1', p0: cur.p0 });
      return;
    }
    if (cur.stage === 'box_extrude') {
      setDraft({ stage: 'box_p2', p0: cur.baseCorners[0], p1: cur.baseCorners[1] });
      extrudeAmountRef.current = 0;
      setExtrudeAmountM(0);
      return;
    }
    setMeasurements((prev) => prev.slice(0, -1));
  }, []);

  // Keyboard precision shortcuts (Shift = 45/90° lock, Esc = cancel draft, Ctrl+Z = undo, Enter = confirm)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = true;
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (e.key === 'Escape') {
        setDraft({ stage: 'idle' });
        setIsCalibratingRef(false);
        extrudeAmountRef.current = 0;
        setExtrudeAmountM(0);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Enter' && draftRef.current.stage !== 'idle' && draftRef.current.stage !== 'calibrate_confirm') {
        e.preventDefault();
        handlePlaceOrConfirmStep();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handlePlaceOrConfirmStep, handleUndo]);

  const handleCaptureSnapshot = () => {
    const vp = viewportRef.current;
    const webglCanvas = rendererRef.current?.domElement;
    if (!vp) return;
    const pillOverlays: SnapshotLabelOverlay[] = projectedPills.map((p) => ({
      x: p.x,
      y: p.y,
      text: p.text,
      angleDeg: p.angleDeg,
    }));
    const cardOverlays: SnapshotCardOverlay[] = projectedCards.map((c) => ({
      x: c.x,
      y: c.y,
      lines: c.lines,
    }));
    const dataUrl = composeARSnapshotDataUrl({
      width: vp.clientWidth || 900,
      height: vp.clientHeight || 560,
      videoEl: sourceMode === 'camera' ? videoRef.current : null,
      photoEl: sourceMode === 'photo' ? photoRef.current : null,
      photoFit,
      webglCanvas,
      pills: pillOverlays,
      cards: cardOverlays,
      calibrationBadge: calibratedInfo ? `CALIBRATED (${calibratedInfo.label})` : `${surfacePlane.toUpperCase()} PLANE`,
    });
    if (dataUrl) {
      setLastSnapshot(dataUrl);
      showToast('High-DPI annotated ARuler snapshot saved with 0px offset! Click thumbnail to view/download.');
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url) {
        stopCamera();
        setSourceMode('photo');
        setPhotoUrl(url);
        setPhotoFit('contain');
        setDraft({ stage: 'idle' });
        setCalibratedInfo(null);
        showToast('Photo loaded (100% uncropped)! Tip: Click "Calibrate 2-Pt" on a door/tile/brick for millimeter accuracy.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const isConfirmStep =
    draft.stage === 'line_p1' ||
    draft.stage === 'height_base' ||
    draft.stage === 'area_p2' ||
    draft.stage === 'box_extrude';

  const activeModeIcon =
    mode === 'area_2d' ? <Square className="w-5 h-5" /> :
    mode === 'box_3d' ? <Box className="w-5 h-5" /> :
    mode === 'height' ? <ArrowUpDown className="w-5 h-5" /> :
    <Ruler className="w-5 h-5" />;

  return (
    <div
      ref={wrapperRef}
      className={`bg-[#070D19] border border-[#FACC15]/45 rounded-2xl overflow-hidden flex flex-col shadow-2xl ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : ''
      }`}
    >
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
      <input ref={phoneCamInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoUpload} />

      {/* ============================================================ */}
      {/* TOP CONTROL BAR — Media + Precision Calibration + Units      */}
      {/* ============================================================ */}
      <div className="px-3 sm:px-4 py-2.5 bg-[#0C1426] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-2 pr-2 border-r border-slate-700/80">
            <div className="w-7 h-7 rounded-lg bg-[#FACC15] text-[#070D19] flex items-center justify-center font-black shadow">
              <Ruler className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-white tracking-wide uppercase leading-none">ARuler Pro 3D</div>
              <div className="text-[9px] text-[#FACC15] font-mono mt-0.5">
                {calibratedInfo ? `✓ ${calibratedInfo.mmPerPx}mm/px` : 'Laser Precision Engine'}
              </div>
            </div>
          </div>

          {webXRSupported && (
            <button
              type="button"
              onClick={startTrueWebXR}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition ${
                webXRActive
                  ? 'bg-emerald-500 text-black'
                  : 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{webXRActive ? 'ARCore Active' : 'True AR'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => (cameraActive ? stopCamera() : startLiveCamera())}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition cursor-pointer ${
              cameraActive
                ? 'bg-red-500/20 border-red-400/50 text-red-200'
                : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-[#FACC15]'
            }`}
          >
            {cameraActive ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5 text-[#FACC15]" />}
            <span>{cameraActive ? 'Stop Cam' : 'Live Camera'}</span>
          </button>

          {cameraActive && (
            <button
              type="button"
              onClick={() => {
                const next = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(next);
                startLiveCamera(next);
              }}
              className="px-2 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-200 hover:text-[#FACC15] text-[11px] cursor-pointer"
              title="Flip Camera"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => phoneCamInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 hover:border-[#FACC15] text-slate-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#FACC15]" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 hover:border-[#FACC15] text-slate-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#FACC15]" />
            <span>Upload Pic</span>
          </button>

          {/* 2-POINT KNOWN REFERENCE CALIBRATOR BUTTON */}
          <button
            type="button"
            onClick={() => {
              if (isCalibratingRef) {
                setIsCalibratingRef(false);
                setDraft({ stage: 'idle' });
              } else {
                setIsCalibratingRef(true);
                setDraft({ stage: 'idle' });
                showToast('2-Point Calibration active: Click both ends of any known object (door, tile, brick, gate)!');
              }
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 border transition cursor-pointer ${
              isCalibratingRef
                ? 'bg-cyan-400 text-[#070D19] border-cyan-300 shadow-lg shadow-cyan-500/25'
                : calibratedInfo
                ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200 hover:bg-emerald-500/30'
                : 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/25'
            }`}
          >
            {calibratedInfo && !isCalibratingRef ? <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Crosshair className="w-3.5 h-3.5" />}
            <span>{isCalibratingRef ? 'Cancel Calib' : calibratedInfo ? 'Calibrated ✓' : 'Calibrate 2-Pt'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Scale Settings Popover */}
          <button
            type="button"
            onClick={() => setShowCalibPanel((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer transition ${
              showCalibPanel
                ? 'bg-[#FACC15]/20 border-[#FACC15] text-[#FACC15]'
                : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-[#FACC15]/60'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[#FACC15]" />
            <span>{planeSpanMeters.toFixed(2)}m</span>
          </button>

          {/* Units Switcher (mm / cm / m / ft / in) */}
          <div className="flex items-center bg-[#070D19] border border-slate-700 rounded-lg p-0.5 text-[10px] font-mono font-bold">
            {(['mm', 'cm', 'm', 'ft', 'in'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-1.5 sm:px-2 py-1 rounded uppercase cursor-pointer transition ${
                  unit === u ? 'bg-[#FACC15] text-[#070D19]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Fullscreen ARuler"
            className="p-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-200 hover:text-[#FACC15] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* PRECISION ENGINEERING STRIP (Plane Mode • Snap • 90° • Loupe) */}
      {/* ============================================================ */}
      <div className="px-3 sm:px-4 py-1.5 bg-[#091020] border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {/* Dual Surface Plane Switcher */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">Surface Plane:</span>
          <div className="flex bg-[#070D19] border border-slate-700/80 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => {
                setSurfacePlane('wall');
                setCameraTiltDeg(0);
                setDraft({ stage: 'idle' });
                showToast('Wall / Elevation Plane active — ZERO perspective distortion for gates, windows, doors & railings!');
              }}
              className={`px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase cursor-pointer transition ${
                surfacePlane === 'wall' ? 'bg-[#FACC15] text-[#070D19]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Wall / Gate (Ortho)
            </button>
            <button
              type="button"
              onClick={() => {
                setSurfacePlane('floor');
                setCameraTiltDeg((t) => (t < 15 ? 46 : t));
                setDraft({ stage: 'idle' });
                showToast('Floor / 3D Perspective Plane active — ideal for mats, courtyards, porches & standing 3D objects!');
              }}
              className={`px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase cursor-pointer transition ${
                surfacePlane === 'floor' ? 'bg-[#FACC15] text-[#070D19]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Floor / 3D Ground
            </button>
          </div>
        </div>

        {/* CAD Precision Toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setVertexSnapEnabled((v) => !v)}
            className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition ${
              vertexSnapEnabled
                ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                : 'bg-[#121D33] border-slate-700 text-slate-400'
            }`}
            title="Magnetically snap to existing corners for 0.00mm gap"
          >
            <Magnet className="w-3 h-3" />
            <span>Snap 0mm</span>
          </button>

          <button
            type="button"
            onClick={() => setOrthoSnapEnabled((v) => !v)}
            className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition ${
              orthoSnapEnabled
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                : 'bg-[#121D33] border-slate-700 text-slate-400'
            }`}
            title="Lock straight edges to exact 0° / 90° (hold Shift for 45°)"
          >
            <Compass className="w-3 h-3" />
            <span>90° Ortho</span>
          </button>

          <button
            type="button"
            onClick={() => setLoupeEnabled((v) => !v)}
            className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition ${
              loupeEnabled
                ? 'bg-[#FACC15]/15 border-[#FACC15]/60 text-[#FACC15]'
                : 'bg-[#121D33] border-slate-700 text-slate-400'
            }`}
            title="3× Pixel Precision Magnifier Loupe"
          >
            <ZoomIn className="w-3 h-3" />
            <span>3× Loupe</span>
          </button>

          {sourceMode === 'photo' && (
            <button
              type="button"
              onClick={() => setPhotoFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
              className="px-2 py-1 rounded-md text-[10px] font-bold bg-[#121D33] border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title="Toggle full uncropped photo (Fit) vs edge-to-edge (Fill)"
            >
              {photoFit === 'contain' ? 'Fit: Full Photo' : 'Fit: Fill'}
            </button>
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2-POINT KNOWN REFERENCE CALIBRATION BAR (When Active!)       */}
      {/* ============================================================ */}
      {isCalibratingRef && (
        <div className="px-4 py-3 bg-cyan-950/60 border-b border-cyan-500/50 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-cyan-200 font-bold">
              <Crosshair className="w-4 h-4 text-cyan-400" />
              <span>
                {draft.stage === 'idle' && 'Step 1/2: Click the FIRST endpoint of any known object in your photo/camera'}
                {draft.stage === 'calibrate_p1' && 'Step 2/2: Click the SECOND endpoint of that known object'}
                {draft.stage === 'calibrate_confirm' && 'Reference span marked! Select or enter its true real-world length:'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsCalibratingRef(false);
                setDraft({ stage: 'idle' });
              }}
              className="text-slate-300 hover:text-white text-[11px] font-bold cursor-pointer"
            >
              Close ✕
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AR_REFERENCE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setCalibPresetId(preset.id);
                  if (draft.stage === 'calibrate_confirm') {
                    applyReferenceCalibration(draft.rawMeters, preset.meters, preset.label);
                  } else {
                    setCalibCustomVal(metersToUnitValue(preset.meters, calibCustomUnit).toFixed(2));
                  }
                }}
                className={`px-2.5 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition ${
                  calibPresetId === preset.id
                    ? 'bg-cyan-400 text-[#070D19] border-cyan-300'
                    : 'bg-[#0C182D] text-cyan-100 border-cyan-700/70 hover:border-cyan-400'
                }`}
              >
                {preset.label} • {preset.display}
              </button>
            ))}
          </div>

          {draft.stage === 'calibrate_confirm' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-cyan-100 font-semibold">Or enter exact custom length:</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={calibCustomVal}
                onChange={(e) => setCalibCustomVal(e.target.value)}
                className="w-24 px-2.5 py-1 rounded-lg bg-[#070D19] border border-cyan-400 text-xs font-mono text-white"
              />
              <select
                value={calibCustomUnit}
                onChange={(e) => setCalibCustomUnit(e.target.value as ARUnit)}
                className="px-2 py-1 rounded-lg bg-[#070D19] border border-cyan-400 text-xs font-mono text-white"
              >
                <option value="ft">ft</option>
                <option value="m">m</option>
                <option value="cm">cm</option>
                <option value="mm">mm</option>
                <option value="in">in</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(calibCustomVal);
                  if (!Number.isFinite(val) || val <= 0) return;
                  const targetM = unitValueToMeters(val, calibCustomUnit);
                  applyReferenceCalibration(draft.rawMeters, targetM, `${val} ${calibCustomUnit}`);
                }}
                className="px-3.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#070D19] font-extrabold text-xs uppercase cursor-pointer shadow"
              >
                Lock Exact Calibration ✓
              </button>
            </div>
          )}
        </div>
      )}

      {/* OPTIONAL MANUAL SCALE & TILT PANEL */}
      {showCalibPanel && (
        <div className="px-4 py-3 bg-[#091020] border-b border-slate-800 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#FACC15] uppercase tracking-wider">
              Quick Scale Presets &amp; Perspective Alignment
            </span>
            <div className="flex flex-wrap gap-1.5">
              {AR_SCALE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setScalePresetId(preset.id);
                    setPlaneSpanMeters(preset.planeSpanMeters);
                    setSurfacePlane(preset.defaultPlane);
                    setCameraTiltDeg(preset.defaultTiltDeg);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition ${
                    scalePresetId === preset.id
                      ? 'bg-[#FACC15] text-[#070D19] border-[#FACC15]'
                      : 'bg-[#121D33] text-slate-300 border-slate-700 hover:border-[#FACC15]/60'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="flex items-center gap-2.5 bg-[#0D1628] px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 uppercase shrink-0">Scene Span (m)</span>
              <input
                type="range"
                min={0.4}
                max={24}
                step={0.1}
                value={planeSpanMeters}
                onChange={(e) => {
                  setScalePresetId('custom');
                  setPlaneSpanMeters(Number(e.target.value));
                }}
                className="flex-1 accent-[#FACC15] cursor-pointer"
              />
              <span className="text-[11px] font-mono font-bold text-[#FACC15] w-20 text-right">
                {planeSpanMeters.toFixed(2)}m
              </span>
            </div>

            <div className="flex items-center gap-2.5 bg-[#0D1628] px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 uppercase shrink-0">Floor Tilt (°)</span>
              <input
                type="range"
                min={14}
                max={74}
                step={1}
                disabled={surfacePlane === 'wall'}
                value={surfacePlane === 'wall' ? 14 : cameraTiltDeg}
                onChange={(e) => setCameraTiltDeg(Number(e.target.value))}
                className="flex-1 accent-[#FACC15] cursor-pointer disabled:opacity-40"
              />
              <span className="text-[11px] font-mono font-bold text-[#FACC15] w-14 text-right">
                {surfacePlane === 'wall' ? 'Ortho' : `${cameraTiltDeg}°`}
              </span>
            </div>
          </div>
        </div>
      )}

      {cameraError && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/40 text-amber-200 text-xs">
          {cameraError}
        </div>
      )}

      {toast && (
        <div className="px-4 py-2 bg-emerald-500/15 border-b border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* ARULER INTERACTIVE CAMERA / PHOTO 3D PRECISION VIEWPORT      */}
      {/* ============================================================ */}
      <div
        ref={viewportRef}
        onPointerEnter={() => setPointerInViewport(true)}
        onPointerLeave={() => {
          setPointerInViewport(false);
          setDraggingHandle(null);
        }}
        onPointerMove={(e) => {
          const drag = draggingHandleRef.current;
          const pt = raycastPointerToAR(e.clientX, e.clientY, drag?.measurementId);
          if (drag && pt) {
            applyHandleDrag(drag.measurementId, drag.handleType, pt);
          }
        }}
        onPointerUp={() => {
          if (draggingHandleRef.current) {
            setDraggingHandle(null);
            showToast('Corner fine-tuned — P, S, H & V recalculated to exact millimeter!');
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest('button')) return;
          if ((e.target as HTMLElement).dataset.arHandle) return;
          const exactPt = raycastPointerToAR(e.clientX, e.clientY);
          if (exactPt) handlePlaceOrConfirmStep(exactPt);
        }}
        className={`relative w-full select-none overflow-hidden bg-[#060B15] ${
          draggingHandle ? 'cursor-grabbing' : 'cursor-crosshair'
        } ${isFullscreen ? 'flex-1' : 'h-[480px] sm:h-[560px] lg:h-[600px]'}`}
      >
        {/* Background Layer 1: Live Camera Video */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover ${sourceMode === 'camera' && cameraActive ? 'block' : 'hidden'}`}
        />

        {/* Background Layer 2: Uploaded / Sample Photo (100% Uncropped in Contain Mode!) */}
        {sourceMode === 'photo' && photoUrl && (
          <img
            ref={photoRef}
            src={photoUrl}
            alt="ARuler Precision Surface"
            crossOrigin="anonymous"
            className={`absolute inset-0 w-full h-full pointer-events-none ${
              photoFit === 'cover' ? 'object-cover' : 'object-contain'
            }`}
          />
        )}

        {/* Layer 3: Transparent Three.js 3D AR Overlay */}
        <div ref={webglMountRef} className="absolute inset-0 w-full h-full pointer-events-none" />

        {/* Layer 3.5: Interactive Draggable Corner Handles (Hover to Fine-Tune!) */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {projectedHandles.map((h) => (
            <div
              key={h.id}
              data-ar-handle="1"
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingHandle({ measurementId: h.measurementId, handleType: h.handleType });
              }}
              style={{ left: `${h.x}px`, top: `${h.y}px`, transform: 'translate(-50%, -50%)' }}
              title="Drag corner to fine-tune measurement"
              className="pointer-events-auto absolute w-5 h-5 rounded-full border-2 border-white/0 hover:border-cyan-300 hover:bg-cyan-400/35 cursor-grab active:cursor-grabbing transition"
            />
          ))}
        </div>

        {/* Layer 4: Projected ARuler Yellow Dimension Pills */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {projectedPills.map((pill) => (
            <div
              key={pill.id}
              style={{
                left: `${pill.x}px`,
                top: `${pill.y}px`,
                transform: `translate(-50%, -50%) rotate(${pill.angleDeg}deg)`,
                backgroundColor: pill.isActive ? '#FACC15' : 'rgba(250, 204, 21, 0.96)',
              }}
              className={`absolute px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-extrabold tracking-tight text-[#0F172A] shadow-lg whitespace-nowrap ${
                pill.isActive ? 'ring-2 ring-white/80' : ''
              }`}
            >
              {pill.text}
            </div>
          ))}
        </div>

        {/* Layer 5: Signature Royal-Blue ARuler P / S / H / V Summary Cards + Inline Trash */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {projectedCards.map((card) => (
            <div
              key={card.id}
              style={{
                left: `${card.x}px`,
                top: `${card.y}px`,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute flex flex-col items-start gap-1.5 z-10"
            >
              <div
                style={{ backgroundColor: 'rgba(79, 98, 224, 0.94)' }}
                className="px-3 py-1.5 rounded-xl backdrop-blur-md border border-white/30 text-white text-[11px] sm:text-xs font-bold leading-snug shadow-2xl whitespace-nowrap"
              >
                {card.lines.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
              {card.deletable && card.measurementId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMeasurements((prev) => prev.filter((m) => m.id !== card.measurementId));
                  }}
                  title="Delete Measurement"
                  style={{ backgroundColor: 'rgba(79, 98, 224, 0.96)' }}
                  className="pointer-events-auto w-7 h-7 rounded-full hover:bg-red-500 text-white border border-white/30 shadow-lg flex items-center justify-center transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* LIVE 3× PIXEL PRECISION MAGNIFIER LOUPE (Docked opposite pointer so it never blocks your click!) */}
        {loupeEnabled && pointerInViewport && (
          <div
            className={`absolute top-14 z-20 pointer-events-none flex flex-col items-center gap-1 transition-all duration-150 ${
              pointerScreenPos.x < 220 ? 'right-16' : 'left-3'
            }`}
          >
            <div className="relative w-[112px] h-[112px] rounded-full shadow-2xl">
              <canvas ref={loupeCanvasRef} width={112} height={112} className="w-[112px] h-[112px] rounded-full" />
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#070D19]/90 border border-white/25 text-[9px] font-mono font-bold text-[#FACC15] whitespace-nowrap">
                {activeSnapBadge === 'vertex'
                  ? '● SNAP 0mm'
                  : activeSnapBadge === 'ortho'
                  ? '∟ 90° LOCK'
                  : '3× PRECISION'}
              </span>
            </div>
          </div>
        )}

        {/* TOP-LEFT LIVE INSTRUCTION + SNAP STATUS PILL */}
        <div className="absolute top-3 left-3 right-16 flex flex-wrap items-center gap-2 pointer-events-none z-20">
          <div className="px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] text-white flex items-center gap-2 shadow-lg">
            <span className={`w-2 h-2 rounded-full ${isCalibratingRef ? 'bg-cyan-400' : 'bg-[#FACC15]'} animate-pulse`} />
            <span className={`font-bold uppercase ${isCalibratingRef ? 'text-cyan-300' : 'text-[#FACC15]'}`}>
              {isCalibratingRef ? '2-Pt Calibrate:' : `${MODE_META[mode].label}:`}
            </span>
            <span className="text-slate-200 hidden sm:inline">
              {isCalibratingRef
                ? 'Mark both ends of any known object (door / tile / brick)'
                : MODE_META[mode].hint}
            </span>
          </div>

          {draft.stage !== 'idle' && !isCalibratingRef && (
            <span className="px-2.5 py-1 rounded-full bg-[#FACC15] text-[#070D19] text-[10px] font-black uppercase shadow">
              {draft.stage === 'box_extrude'
                ? 'Move pointer to extrude 3D depth/height, then click ✓'
                : draft.stage === 'height_base'
                ? 'Move straight UP along laser line, then click ✓'
                : 'Click next corner • Drag any placed dot later to fine-tune'}
            </span>
          )}
        </div>

        {/* TOP-RIGHT CIRCULAR UNDO BUTTON */}
        <div className="absolute top-3 right-3 flex flex-col gap-2 z-20">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleUndo();
            }}
            disabled={draft.stage === 'idle' && measurements.length === 0}
            title="Undo Last Point / Measurement (Ctrl+Z)"
            style={{ backgroundColor: 'rgba(58, 61, 92, 0.85)' }}
            className="w-10 h-10 rounded-full hover:bg-[#4F62E0] disabled:opacity-35 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-xl transition cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
        </div>

        {/* BOTTOM ARULER ACTION DOCK */}
        <div className="absolute bottom-4 inset-x-4 flex items-end justify-between z-20 pointer-events-none">
          {/* Bottom-Left: Snapshot Shutter + Thumbnail */}
          <div className="flex items-end gap-2.5 pointer-events-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCaptureSnapshot();
              }}
              title="Capture High-DPI Annotated ARuler Snapshot"
              className="w-12 h-12 rounded-full border-[3px] border-white bg-white/20 hover:bg-white/35 backdrop-blur-md flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-white/95" />
            </button>

            {lastSnapshot && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSnapshotLightbox(true);
                }}
                title="View / Download Snapshot"
                className="w-11 h-14 rounded-lg overflow-hidden border-2 border-white shadow-2xl hover:scale-105 transition cursor-pointer bg-black"
              >
                <img src={lastSnapshot} alt="Captured ARuler Snapshot" className="w-full h-full object-cover" />
              </button>
            )}
          </div>

          {/* Bottom-Center: Iconic Big Yellow + / ✓ Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePlaceOrConfirmStep();
            }}
            title={isConfirmStep ? 'Confirm Measurement (Enter)' : 'Add Measurement Point'}
            className="pointer-events-auto w-16 h-16 rounded-full bg-[#FACC15] hover:bg-[#FDE047] text-white shadow-[0_0_30px_rgba(250,204,21,0.55)] border-4 border-white/25 flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            {isConfirmStep ? (
              <Check className="w-8 h-8 stroke-[3] text-white drop-shadow" />
            ) : (
              <Plus className="w-8 h-8 stroke-[3] text-white drop-shadow" />
            )}
          </button>

          {/* Bottom-Right: Tool Mode Switcher */}
          <div className="relative pointer-events-auto">
            {modeMenuOpen && (
              <div className="absolute bottom-14 right-0 w-48 rounded-2xl bg-[#0D1528]/95 backdrop-blur-xl border border-white/20 p-1.5 shadow-2xl space-y-1">
                {(['area_2d', 'box_3d', 'height', 'line'] as const).map((mKey) => (
                  <button
                    key={mKey}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsCalibratingRef(false);
                      setMode(mKey);
                      setDraft({ stage: 'idle' });
                      extrudeAmountRef.current = 0;
                      setExtrudeAmountM(0);
                      setModeMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center gap-2.5 transition cursor-pointer ${
                      mode === mKey ? 'bg-[#FACC15] text-[#070D19]' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {mKey === 'area_2d' && <Square className="w-4 h-4" />}
                    {mKey === 'box_3d' && <Box className="w-4 h-4" />}
                    {mKey === 'height' && <ArrowUpDown className="w-4 h-4" />}
                    {mKey === 'line' && <Ruler className="w-4 h-4" />}
                    <span>{MODE_META[mKey].label}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setModeMenuOpen((v) => !v);
              }}
              title="Switch ARuler Measurement Mode"
              style={{ backgroundColor: 'rgba(58, 61, 92, 0.88)' }}
              className="w-12 h-12 rounded-full hover:bg-[#4F62E0] backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-xl transition cursor-pointer"
            >
              {activeModeIcon}
            </button>
          </div>
        </div>
      </div>

      {/* QUICK MODE TABS + SAMPLE SCENES STRIP */}
      <div className="px-3.5 py-2.5 bg-[#0C1426] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['area_2d', 'box_3d', 'height', 'line'] as const).map((mKey) => (
            <button
              key={mKey}
              type="button"
              onClick={() => {
                setIsCalibratingRef(false);
                setMode(mKey);
                setDraft({ stage: 'idle' });
                extrudeAmountRef.current = 0;
                setExtrudeAmountM(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                mode === mKey && !isCalibratingRef
                  ? 'bg-[#FACC15] text-[#070D19] border-[#FACC15] shadow'
                  : 'bg-[#142038] text-slate-300 border-slate-700 hover:border-[#FACC15]/60'
              }`}
            >
              {mKey === 'area_2d' && <Square className="w-3.5 h-3.5" />}
              {mKey === 'box_3d' && <Box className="w-3.5 h-3.5" />}
              {mKey === 'height' && <ArrowUpDown className="w-3.5 h-3.5" />}
              {mKey === 'line' && <Ruler className="w-3.5 h-3.5" />}
              <span>{MODE_META[mKey].label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono text-slate-500 uppercase">Quick Scenes:</span>
          {SAMPLE_SCENES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                stopCamera();
                setSourceMode('photo');
                setPhotoUrl(sc.url);
                setScalePresetId(sc.presetId);
                const found = AR_SCALE_PRESETS.find((p) => p.id === sc.presetId);
                if (found) setPlaneSpanMeters(found.planeSpanMeters);
                setSurfacePlane(sc.plane);
                setCameraTiltDeg(sc.tiltDeg);
                setCalibratedInfo(null);
                setDraft({ stage: 'idle' });
              }}
              className="px-2.5 py-1 rounded-md bg-[#121D33] hover:bg-[#1B2B4B] border border-slate-700 text-[10px] text-slate-300 hover:text-[#FACC15] font-semibold cursor-pointer transition"
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      {/* ============================================================ */}
      {/* MEASURED DIMENSIONS — FINE-TUNE + DIRECT MUGHAL STEEL BRIDGE */}
      {/* ============================================================ */}
      <div className="p-4 bg-[#091020] border-t border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#FACC15]" />
            <h4 className="text-xs font-extrabold text-white uppercase tracking-wider">
              Measured Dimensions ({measurements.length}) — Apply to {activeProductLabel}
            </h4>
          </div>
          {measurements.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMeasurements([]);
                setDraft({ stage: 'idle' });
                setEditingMeasurementId(null);
              }}
              className="text-[11px] text-red-300 hover:text-red-200 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear All</span>
            </button>
          )}
        </div>

        {measurements.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-[#0D1628] border border-dashed border-slate-700 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>
              Tip: Click <strong className="text-cyan-300">Calibrate 2-Pt</strong> on any known door/brick/tile first, then measure with <strong className="text-[#FACC15]">0.00mm snap</strong> &amp; <strong className="text-[#FACC15]">3× Loupe</strong>!
            </span>
            <span className="text-[11px] font-mono text-[#FACC15]">
              Active Steel Rate: Rs. {activeRatePerSqFt.toLocaleString()} / sq.ft
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {measurements.map((m) => {
              const dims = measurementToFabricationDimsFt(m);
              const estPkr = Math.round(dims.sqFt * Math.max(500, activeRatePerSqFt));
              const isEditing = editingMeasurementId === m.id;

              return (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-[#0E172B] border border-slate-700/80 hover:border-[#FACC15]/60 flex flex-col justify-between gap-2.5 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                        <span
                          style={{ backgroundColor: 'rgba(79, 98, 224, 0.35)' }}
                          className="px-1.5 py-0.5 rounded border border-[#4F62E0]/70 text-[#C7D2FE] text-[9px] font-mono uppercase"
                        >
                          {MODE_META[m.mode].short}
                        </span>
                        <span>{m.label}</span>
                        <span className="text-[9px] font-mono text-slate-400 uppercase">({m.plane})</span>
                      </div>

                      <div className="text-[11px] font-mono text-slate-300 mt-1 space-y-0.5">
                        {m.mode === 'area_2d' && (
                          <div>
                            {formatLength(m.widthM, unit)} × {formatLength(m.depthM, unit)} •{' '}
                            <span className="text-[#FACC15] font-bold">S={formatArea(m.surfaceAreaM2, unit)}</span>
                            <div className="text-[10px] text-slate-400">
                              P={formatLength(m.perimeterM, unit)} • Diag={formatLength(m.diagonalM, unit)} • 90.0° Square
                            </div>
                          </div>
                        )}
                        {m.mode === 'box_3d' && (
                          <div>
                            {formatLength(m.widthM, unit)} × {formatLength(m.depthM, unit)} × H={formatLength(m.heightM, unit)} •{' '}
                            <span className="text-[#FACC15] font-bold">V={formatVolume(m.volumeM3, unit)}</span>
                            <div className="text-[10px] text-slate-400">
                              P={formatLength(m.perimeterM, unit)} • S={formatArea(m.surfaceAreaM2, unit)}
                            </div>
                          </div>
                        )}
                        {m.mode === 'height' && (
                          <div>
                            Height: <span className="text-[#FACC15] font-bold">{formatLength(m.heightM, unit)}</span> ({formatFeetInchesFromMeters(m.heightM)})
                          </div>
                        )}
                        {m.mode === 'line' && (
                          <div>
                            Length: <span className="text-[#FACC15] font-bold">{formatLength(m.widthM, unit)}</span> ({formatFeetInchesFromMeters(m.widthM)})
                          </div>
                        )}
                        <div className="text-[10px] text-emerald-300 font-semibold">
                          Exact Steel Size: {dims.widthFt}ft × {dims.heightFt}ft ({dims.sqFt} sq.ft) ≈ Rs. {estPkr.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingMeasurementId(isEditing ? null : m.id)}
                        className={`p-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition ${
                          isEditing
                            ? 'bg-[#FACC15] text-[#070D19] border-[#FACC15]'
                            : 'bg-[#142038] text-slate-300 border-slate-700 hover:border-[#FACC15]'
                        }`}
                        title="Exact Numeric Fine-Tune"
                      >
                        <Move className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMeasurements((prev) => prev.filter((item) => item.id !== m.id))}
                        className="p-1.5 text-slate-500 hover:text-red-400 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* EXACT NUMERIC FINE-TUNE DRAWER */}
                  {isEditing && (
                    <div className="p-2.5 rounded-lg bg-[#070D19] border border-[#FACC15]/40 grid grid-cols-3 gap-2 text-[10px] font-mono">
                      {(m.mode === 'line' || m.mode === 'area_2d' || m.mode === 'box_3d') && (
                        <div>
                          <label className="block text-slate-400 uppercase mb-0.5">Width ({unit})</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={Number(metersToUnitValue(m.widthM, unit).toFixed(2))}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!Number.isFinite(val) || val <= 0) return;
                              const nextM = unitValueToMeters(val, unit);
                              setMeasurements((prev) =>
                                prev.map((it) => (it.id === m.id ? updateMeasurementExactDims(it, { widthM: nextM }) : it))
                              );
                            }}
                            className="w-full px-1.5 py-1 rounded bg-[#101A2F] border border-slate-700 text-white"
                          />
                        </div>
                      )}
                      {(m.mode === 'area_2d' || m.mode === 'box_3d') && (
                        <div>
                          <label className="block text-slate-400 uppercase mb-0.5">
                            {m.plane === 'wall' ? `Height (${unit})` : `Depth (${unit})`}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={Number(metersToUnitValue(m.depthM, unit).toFixed(2))}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!Number.isFinite(val) || val <= 0) return;
                              const nextM = unitValueToMeters(val, unit);
                              setMeasurements((prev) =>
                                prev.map((it) => (it.id === m.id ? updateMeasurementExactDims(it, { depthM: nextM }) : it))
                              );
                            }}
                            className="w-full px-1.5 py-1 rounded bg-[#101A2F] border border-slate-700 text-white"
                          />
                        </div>
                      )}
                      {(m.mode === 'height' || m.mode === 'box_3d') && (
                        <div>
                          <label className="block text-slate-400 uppercase mb-0.5">
                            {m.mode === 'box_3d' && m.plane === 'wall' ? `Depth (${unit})` : `Height (${unit})`}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={Number(metersToUnitValue(m.heightM, unit).toFixed(2))}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (!Number.isFinite(val) || val <= 0) return;
                              const nextM = unitValueToMeters(val, unit);
                              setMeasurements((prev) =>
                                prev.map((it) => (it.id === m.id ? updateMeasurementExactDims(it, { heightM: nextM }) : it))
                              );
                            }}
                            className="w-full px-1.5 py-1 rounded bg-[#101A2F] border border-slate-700 text-white"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => onApplyMeasurement(m, lastSnapshot)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#FACC15] hover:brightness-110 text-[#070D19] font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Add to 3D Quote &amp; Cart</span>
                    </button>
                    {onSendSnapshotWhatsApp && (
                      <button
                        type="button"
                        onClick={() => onSendSnapshotWhatsApp(m, lastSnapshot)}
                        className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SNAPSHOT LIGHTBOX MODAL */}
      {snapshotLightbox && lastSnapshot && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSnapshotLightbox(false)}
        >
          <div
            className="max-w-3xl w-full bg-[#0C1426] border border-[#FACC15]/50 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#FACC15] uppercase tracking-wider">
                High-DPI Annotated ARuler 3D Snapshot
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={lastSnapshot}
                  download={`mughal-steel-aruler-${Date.now()}.jpg`}
                  className="px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#070D19] text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download JPG</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSnapshotLightbox(false)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img src={lastSnapshot} alt="ARuler Snapshot" className="w-full max-h-[75vh] object-contain bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};
