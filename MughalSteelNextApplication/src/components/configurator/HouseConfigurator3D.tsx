'use client';
import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Upload, Camera, Box, RotateCcw, Undo2, Redo2, Trash2, Save, FolderOpen,
  Download, Maximize2, Minimize2, Check, X, AlertTriangle, CheckCircle2,
  Sliders, Plus, PenTool, Ruler, Eye, Columns, ShieldCheck, RefreshCw,
  ShoppingCart, MessageCircle, Sparkles, Image as ImageIcon, Layers,
  Sun, Sunset, Moon, DoorOpen, RotateCw, Crosshair, FileText, Palette, Trees,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useCurrency } from '../../context/CurrencyContext';
import type { Product } from '../../types';
import {
  HOUSE_PART_CATEGORY_META,
  type HouseEditablePart,
  type HousePartCategory,
  type HouseReconstructionModel,
  type LightingPreset,
  type MeasurementUnit,
  type NormalizedBBox,
  type PhotoQualityReport,
  type PlacedProductSelection,
  type PrivateHouseProject,
  type ProductBackingStyle,
  type ScaleCalibrationData,
  type Vec3,
} from '../../types/houseConfigurator';
import {
  cleanOriginalPartsFromFacadeTexture,
  deletePrivateHouseProject,
  listPrivateHouseProjects,
  prepareHousePhotoForServer,
  savePrivateHouseProject,
} from '../../utils/housePhotoProcessor';
import {
  buildEditablePart3DGroup,
  buildProceduralHouseExterior,
  checkProductFitForPart,
  createArchitecturalSkyDome,
  disposeThreeHierarchy,
  exportHouseGroupToGLB,
} from '../../utils/house3DGeometryBuilder';
import { buildSampleDemoHouseModel } from '../../server/houseReconstructor';
import type { AnalyzedPixelGrid } from '../../server/houseReconstructor';
import { computeStudioLine } from '../../utils/studio3DEngine';
import {
  PROJECT_CATEGORIES_DATA,
  SEED_PRODUCTS,
  SEED_WHAT_IS_YOUR_PROJECT,
} from '../../data/seedData';

interface HouseConfigurator3DProps {
  initialProduct?: Product | null;
  onSwitchTo2DFallback?: (uploadedPhotoDataUrl?: string | null) => void;
}

interface SnapshotHistoryEntry {
  parts: HouseEditablePart[];
  placements: Record<string, PlacedProductSelection>;
}

interface WebsiteCatalogChoice {
  uid: string;
  productId: string;
  productCode: string;
  name: string;
  category: string;
  itemType: string;
  thumbnail: string;
  pricePerSqFt: number;
  material: string;
  finish: string;
  glbUrl?: string;
  transparentPngUrl?: string;
  inferredPartCategory: HousePartCategory;
  isLiveAdmin?: boolean;
}

function inferPartCategoryFromText(text: string): HousePartCategory {
  const hay = text.toLowerCase();
  if (hay.includes('spiral')) return 'spiral_stair';
  if (hay.includes('stair')) return 'stair_railing';
  if (hay.includes('balcony') || hay.includes('terrace') || hay.includes('balustrade') || hay.includes('railing')) {
    return 'balcony_railing';
  }
  if (hay.includes('boundary') || hay.includes('wall grill') || hay.includes('fence')) return 'boundary_insert';
  if (hay.includes('window')) return 'window_grille';
  if (
    hay.includes('louver') ||
    hay.includes('facade') ||
    hay.includes('cladding') ||
    hay.includes('panel') ||
    hay.includes('jaali') ||
    hay.includes('screen') ||
    hay.includes('shed') ||
    hay.includes('canopy') ||
    hay.includes('partition')
  ) {
    return 'facade_panel';
  }
  if (hay.includes('door') || hay.includes('wicket') || hay.includes('pedestrian')) return 'pedestrian_gate';
  if (hay.includes('grill') && !hay.includes('gate')) return 'window_grille';
  return 'main_gate';
}

const UNIT_TO_FEET: Record<MeasurementUnit, number> = {
  ft: 1,
  m: 3.28084,
  cm: 0.0328084,
  in: 1 / 12,
};

const FINISH_COLOR_SWATCHES: Array<{ id: string; label: string; hex: string }> = [
  { id: 'original', label: 'Original', hex: 'linear-gradient(135deg,#F5C542,#1E293B)' },
  { id: '#18181B', label: 'Matte Black', hex: '#18181B' },
  { id: '#334155', label: 'Charcoal', hex: '#334155' },
  { id: '#5C4033', label: 'Bronze', hex: '#5C4033' },
  { id: '#C9A449', label: 'Royal Gold', hex: '#C9A449' },
  { id: '#E2E8F0', label: 'Ivory Steel', hex: '#E2E8F0' },
  { id: '#7C2D12', label: 'Corten Rust', hex: '#7C2D12' },
];

const BACKING_STYLE_OPTIONS: Array<{ id: ProductBackingStyle; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'open_cutout', label: 'Open Bars' },
  { id: 'matte_black_sheet', label: 'Black Sheet' },
  { id: 'frosted_polycarbonate', label: 'Frosted Poly' },
  { id: 'teak_wpc', label: 'Teak WPC' },
];

const GAUGE_PRICE_MULTIPLIER: Record<'16G' | '14G' | '12G', number> = {
  '16G': 0.9,
  '14G': 1.0,
  '12G': 1.15,
};

const WALL_PAINT_SWATCHES: Array<{ id: string | null; label: string; hex: string }> = [
  { id: null, label: 'Photo', hex: 'linear-gradient(135deg,#94A3B8,#E2E8F0)' },
  { id: '#F8FAFC', label: 'Pure White', hex: '#F8FAFC' },
  { id: '#EFE6D5', label: 'Travertine', hex: '#EFE6D5' },
  { id: '#D6D3D1', label: 'Warm Grey', hex: '#D6D3D1' },
  { id: '#CBD5E1', label: 'Concrete', hex: '#CBD5E1' },
  { id: '#D4B996', label: 'Sandstone', hex: '#D4B996' },
  { id: '#334155', label: 'Charcoal', hex: '#334155' },
];

function formatSpan(feet: number, unit: MeasurementUnit, calibrated: boolean): string {
  const val = feet / UNIT_TO_FEET[unit];
  const suffix = calibrated ? '' : ' (Approx.)';
  return `${val.toFixed(1)} ${unit}${suffix}`;
}

export const HouseConfigurator3D: React.FC<HouseConfigurator3DProps> = ({
  onSwitchTo2DFallback,
}) => {
  const { products, categories, whatIsYourProject, addStudio3DDesign, getWhatsAppUrl } = useData();
  const { user } = useAuth();
  const { addStudio3DDesignToCart, setCartOpen } = useCart();
  const { formatPrice } = useCurrency();

  const ownerId = user?.id || user?.email || 'private-local-customer';

  // DOM & Three.js refs
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const frontFileRef = useRef<HTMLInputElement>(null);
  const cameraFileRef = useRef<HTMLInputElement>(null);
  const extraFileRef = useRef<HTMLInputElement>(null);
  const extraTargetSideRef = useRef<'left' | 'right' | 'rear' | 'angled'>('left');

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const houseRootRef = useRef<THREE.Group | null>(null);
  const partsGroupRef = useRef<THREE.Group | null>(null);
  const drawPreviewGroupRef = useRef<THREE.Group | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  // Upload & Reconstruction Job State
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [uploadedPixelGrid, setUploadedPixelGrid] = useState<AnalyzedPixelGrid | null>(null);
  const [cleanedFrontTextureUrl, setCleanedFrontTextureUrl] = useState<string | null>(null);
  const [extraPhotos, setExtraPhotos] = useState<Partial<Record<'left' | 'right' | 'rear' | 'angled', string>>>({});
  const [externalAiConsent, setExternalAiConsent] = useState<boolean>(true);
  const [serverCaps, setServerCaps] = useState<{ visionAiConfigured: boolean; visionProvider: string } | null>(null);

  const [jobStage, setJobStage] = useState<'idle' | 'finding_house' | 'building_exterior' | 'locating_parts' | 'opening_design' | 'failed' | 'rejected_quality' | 'needs_selection'>('idle');
  const [jobProgress, setJobProgress] = useState<number>(0);
  const [jobError, setJobError] = useState<string | null>(null);
  const [qualityReport, setQualityReport] = useState<PhotoQualityReport | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string | null>(null);

  // Active Reconstructed Model + Editable Parts + Placements
  const [projectId, setProjectId] = useState<string>('');
  const [projectName, setProjectName] = useState<string>('My House Exterior Design');
  const [model, setModel] = useState<HouseReconstructionModel | null>(null);
  const [placements, setPlacements] = useState<Record<string, PlacedProductSelection>>({});
  const [previewSelection, setPreviewSelection] = useState<PlacedProductSelection | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  // Undo / Redo History Stacks
  const [historyPast, setHistoryPast] = useState<SnapshotHistoryEntry[]>([]);
  const [historyFuture, setHistoryFuture] = useState<SnapshotHistoryEntry[]>([]);

  // Interactive Tool States
  const [compareMode, setCompareMode] = useState<'3d' | 'split' | 'original'>('3d');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Enterprise Studio Controls (Time-of-Day Lighting, Gate Swing, 360° Turntable, Landscaping, Hover HUD, CAD Dimensions, Before/After 3D, Wall Paint)
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('daylight');
  const [showLandscaping, setShowLandscaping] = useState<boolean>(true);
  const [gatesOpen, setGatesOpen] = useState<boolean>(false);
  const [turntableActive, setTurntableActive] = useState<boolean>(false);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [showDimensions3D, setShowDimensions3D] = useState<boolean>(true);
  const [beforeAfter3D, setBeforeAfter3D] = useState<'after' | 'before'>('after');
  const [wallPaintOverride, setWallPaintOverride] = useState<string | null>(null);
  const [wallPaintOpen, setWallPaintOpen] = useState<boolean>(false);

  const gatesOpenRef = useRef(gatesOpen);
  const turntableActiveRef = useRef(turntableActive);
  const hoveredPartIdRef = useRef<string | null>(null);
  useEffect(() => { gatesOpenRef.current = gatesOpen; }, [gatesOpen]);
  useEffect(() => { turntableActiveRef.current = turntableActive; }, [turntableActive]);

  // Draw Railing Tool
  const [drawRailingActive, setDrawRailingActive] = useState<boolean>(false);
  const [drawnRailingPoints, setDrawnRailingPoints] = useState<Vec3[]>([]);
  const [drawRailingCategory, setDrawRailingCategory] = useState<'balcony_railing' | 'stair_railing'>('balcony_railing');

  // Correct Area / Add Missing Area
  const [correctAreaOpen, setCorrectAreaOpen] = useState<boolean>(false);
  const [addAreaOpen, setAddAreaOpen] = useState<boolean>(false);
  const [newAreaCategory, setNewAreaCategory] = useState<HousePartCategory>('balcony_railing');

  // Scale Calibration
  const [calibrateOpen, setCalibrateOpen] = useState<boolean>(false);
  const [calibratingPoints, setCalibratingPoints] = useState<Vec3[]>([]);
  const [calibDistanceInput, setCalibDistanceInput] = useState<string>('14');
  const [calibration, setCalibration] = useState<ScaleCalibrationData>({
    calibrated: false,
    unit: 'ft',
    scaleFactor: 1,
    confirmedForFabrication: false,
    note: 'Approximate visual scale from single photo',
  });

  // Private Saved Projects Drawer
  const [savedProjectsOpen, setSavedProjectsOpen] = useState<boolean>(false);
  const [savedProjects, setSavedProjects] = useState<PrivateHouseProject[]>([]);

  // 3-Step Website Catalog → 3D Model Picker State (Category -> Product Type -> Item)
  const [catalogCategory, setCatalogCategory] = useState<string>('All');
  const [catalogProductType, setCatalogProductType] = useState<string>('All');
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [lockToSelectedSection, setLockToSelectedSection] = useState<boolean>(false);

  // Toast & UI feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  }, []);

  // Refs for pointer click raycasting inside Three.js
  const drawRailingActiveRef = useRef(drawRailingActive);
  const calibrateOpenRef = useRef(calibrateOpen);
  const calibratingPointsRef = useRef(calibratingPoints);
  const modelRef = useRef(model);
  useEffect(() => { drawRailingActiveRef.current = drawRailingActive; }, [drawRailingActive]);
  useEffect(() => { calibrateOpenRef.current = calibrateOpen; }, [calibrateOpen]);
  useEffect(() => { calibratingPointsRef.current = calibratingPoints; }, [calibratingPoints]);
  useEffect(() => { modelRef.current = model; }, [model]);

  // Fetch server capabilities & load private saved projects on mount
  useEffect(() => {
    fetch('/api/house-reconstruct?action=capabilities')
      .then((r) => r.json())
      .then((d) => setServerCaps(d))
      .catch(() => {});
    listPrivateHouseProjects(ownerId).then(setSavedProjects).catch(() => {});
  }, [ownerId]);

  const pushHistory = useCallback(() => {
    if (!model) return;
    setHistoryPast((prev) => [
      ...prev.slice(-24),
      {
        parts: JSON.parse(JSON.stringify(model.editableParts)),
        placements: JSON.parse(JSON.stringify(placements)),
      },
    ]);
    setHistoryFuture([]);
  }, [model, placements]);

  // =========================================================================
  // SERVER-SIDE AUTOMATIC RECONSTRUCTION PIPELINE
  // =========================================================================
  const runServerReconstruction = useCallback(
    async (params: {
      photoDataUrl: string;
      pixelGrid: AnalyzedPixelGrid;
      selectedBuildingBBox?: NormalizedBBox;
      extraSidesList?: Array<'left' | 'right' | 'rear' | 'angled'>;
      preserveExisting?: boolean;
      simulateFailure?: boolean;
    }) => {
      activeAbortRef.current?.abort();
      const ctrl = new AbortController();
      activeAbortRef.current = ctrl;

      setJobError(null);
      setQualityReport(null);
      setJobStage('finding_house');
      setJobProgress(18);

      // Step through genuine progress milestones while server processes
      const t1 = window.setTimeout(() => {
        setJobStage((cur) => (cur === 'finding_house' ? 'building_exterior' : cur));
        setJobProgress((p) => Math.max(p, 46));
      }, 420);
      const t2 = window.setTimeout(() => {
        setJobStage((cur) => (cur === 'building_exterior' ? 'locating_parts' : cur));
        setJobProgress((p) => Math.max(p, 76));
      }, 880);

      try {
        const res = await fetch('/api/house-reconstruct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            frontImageDataUrl: params.photoDataUrl,
            pixelGrid: params.pixelGrid,
            selectedBuildingBBox: params.selectedBuildingBBox,
            extraSides: params.extraSidesList || (Object.keys(extraPhotos) as Array<'left' | 'right' | 'rear' | 'angled'>),
            allowExternalAi: externalAiConsent,
            existingModel: params.preserveExisting ? model : null,
            simulateFailure: params.simulateFailure,
          }),
        });

        window.clearTimeout(t1);
        window.clearTimeout(t2);

        const data = await res.json();
        activeJobIdRef.current = data?.jobId || null;

        if (!res.ok || data?.status === 'failed') {
          setJobStage('failed');
          setJobProgress(0);
          setJobError(data?.error || 'Reconstruction failed. Click Retry without re-uploading.');
          return;
        }

        if (data?.status === 'rejected_quality') {
          setJobStage('rejected_quality');
          setJobProgress(100);
          setQualityReport(data.quality || null);
          setJobError(data.error || 'This photo cannot be reconstructed reliably.');
          return;
        }

        if (data?.status === 'needs_selection') {
          setJobStage('needs_selection');
          setJobProgress(45);
          setQualityReport(data.quality || null);
          return;
        }

        if (data?.status === 'completed' && data?.model) {
          setJobStage('opening_design');
          setJobProgress(94);

          const reconstructed: HouseReconstructionModel = data.model;
          // Clean old gate & railing pixels from front facade texture so replacements never bleed through
          const cleaned = await cleanOriginalPartsFromFacadeTexture(
            params.photoDataUrl,
            reconstructed.editableParts,
            reconstructed.palette
          );
          setCleanedFrontTextureUrl(cleaned);

          // If refining with extra photos, preserve confirmed placements & flag any changed spans for review
          if (params.preserveExisting && model) {
            const customParts = model.editableParts.filter((p) => p.isCustomAdded);
            const mergedParts = [
              ...reconstructed.editableParts.map((np) => {
                const oldP = model.editableParts.find((op) => op.id === np.id);
                const changed = oldP && (Math.abs(oldP.widthFt - np.widthFt) > 1.2 || Math.abs(oldP.heightFt - np.heightFt) > 1.0);
                return { ...np, needsReview: Boolean(changed && placements[np.id]?.confirmed) };
              }),
              ...customParts,
            ];
            reconstructed.editableParts = mergedParts;
            setModel(reconstructed);
            showToast('Extra view applied! Confirmed placements preserved (changed areas flagged for review).');
          } else {
            const newId = `proj-${Date.now()}`;
            setProjectId(newId);
            setProjectName(`${reconstructed.storeys}-Storey House Exterior`);
            setModel(reconstructed);
            setPlacements({});
            setPreviewSelection(null);
            setSelectedPartId(null);
            setHistoryPast([]);
            setHistoryFuture([]);
            setCalibration({
              calibrated: false,
              unit: 'ft',
              scaleFactor: 1,
              confirmedForFabrication: false,
              note: 'Approximate visual scale from single photo',
            });

            // Auto-save into the customer's private project immediately
            const privateProj: PrivateHouseProject = {
              id: newId,
              ownerId,
              name: `${reconstructed.storeys}-Storey House Exterior`,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              frontPhotoDataUrl: params.photoDataUrl,
              cleanedFrontTextureDataUrl: cleaned,
              extraPhotos: {},
              model: reconstructed,
              placements: {},
              calibration: {
                calibrated: false,
                unit: 'ft',
                scaleFactor: 1,
                confirmedForFabrication: false,
                note: 'Approximate visual scale from single photo',
              },
              externalProcessingConsented: externalAiConsent,
            };
            savePrivateHouseProject(privateProj)
              .then(() => listPrivateHouseProjects(ownerId).then(setSavedProjects))
              .catch(() => {});

            showToast(
              `Built editable ${reconstructed.storeys}-storey 3D exterior (${reconstructed.editableParts.length} selectable sections). Click any gate, grille or railing!`
            );
          }

          setJobProgress(100);
          setJobStage('idle');
          setCompareMode('3d');
        }
      } catch (err: any) {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        if (err?.name === 'AbortError') {
          setJobStage('idle');
          setJobProgress(0);
          showToast('Reconstruction cancelled.');
          return;
        }
        setJobStage('failed');
        setJobProgress(0);
        setJobError(err?.message || 'Network or server error during reconstruction.');
      }
    },
    [externalAiConsent, extraPhotos, model, ownerId, placements, showToast]
  );

  const handleCancelJob = () => {
    activeAbortRef.current?.abort();
    if (activeJobIdRef.current) {
      fetch(`/api/house-reconstruct?jobId=${encodeURIComponent(activeJobIdRef.current)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
    setJobStage('idle');
    setJobProgress(0);
  };

  const handleFrontPhotoInput = async (fileOrUrl: File | string) => {
    setJobError(null);
    try {
      const { normalizedDataUrl, pixelGrid } = await prepareHousePhotoForServer(fileOrUrl, 1280);
      setUploadedPhotoUrl(normalizedDataUrl);
      setUploadedPixelGrid(pixelGrid);
      setExtraPhotos({});
      await runServerReconstruction({
        photoDataUrl: normalizedDataUrl,
        pixelGrid,
        extraSidesList: [],
        preserveExisting: false,
      });
    } catch (err: any) {
      setJobStage('failed');
      setJobError(err?.message || 'Could not process the selected photo.');
    }
  };

  const handleExtraSideUpload = async (file: File, side: 'left' | 'right' | 'rear' | 'angled') => {
    if (!uploadedPhotoUrl) return;
    try {
      let activeGrid = uploadedPixelGrid;
      if (!activeGrid) {
        const preparedFront = await prepareHousePhotoForServer(uploadedPhotoUrl, 1280);
        activeGrid = preparedFront.pixelGrid;
        setUploadedPixelGrid(activeGrid);
      }
      const { normalizedDataUrl } = await prepareHousePhotoForServer(file, 1024);
      const nextExtras = { ...extraPhotos, [side]: normalizedDataUrl };
      setExtraPhotos(nextExtras);
      await runServerReconstruction({
        photoDataUrl: uploadedPhotoUrl,
        pixelGrid: activeGrid,
        extraSidesList: Object.keys(nextExtras) as Array<'left' | 'right' | 'rear' | 'angled'>,
        preserveExisting: true,
      });
    } catch (err: any) {
      showToast(err?.message || 'Could not load extra view photo.');
    }
  };

  // =========================================================================
  // THREE.JS 360° STUDIO ENGINE (Loaded strictly on Configurator Page!)
  // =========================================================================
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount || !model) return;

    const width = mount.clientWidth || 840;
    const height = mount.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1220');
    scene.fog = new THREE.Fog('#DBEAFE', 85, 225);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(model.alignedCamera.fovDeg || 40, width / height, 0.2, 340);
    camera.position.set(
      model.alignedCamera.position.x,
      model.alignedCamera.position.y,
      model.alignedCamera.position.z
    );
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemi = new THREE.HemisphereLight('#F8FAFC', '#334155', 0.85);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const sun = new THREE.DirectionalLight('#FFFBEB', 1.65);
    sun.position.set(32, 46, 38);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.camera.left = -52;
    sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52;
    sun.shadow.camera.bottom = -52;
    scene.add(sun);
    sunLightRef.current = sun;

    const fill = new THREE.DirectionalLight('#93C5FD', 0.48);
    fill.position.set(-28, 18, -22);
    scene.add(fill);
    fillLightRef.current = fill;

    const skyDome = createArchitecturalSkyDome(lightingPreset);
    scene.add(skyDome);

    const houseRoot = new THREE.Group();
    houseRoot.name = 'ConfiguredHouseRoot';
    scene.add(houseRoot);
    houseRootRef.current = houseRoot;

    const partsGroup = new THREE.Group();
    partsGroup.name = 'EditablePartsGroup';
    houseRoot.add(partsGroup);
    partsGroupRef.current = partsGroup;

    const drawGroup = new THREE.Group();
    drawGroup.name = 'DrawPreviewGroup';
    scene.add(drawGroup);
    drawPreviewGroupRef.current = drawGroup;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.015;
    controls.minDistance = 10;
    controls.maxDistance = 125;
    controls.autoRotateSpeed = 1.1;
    controls.target.set(
      model.alignedCamera.target.x,
      model.alignedCamera.target.y,
      model.alignedCamera.target.z
    );
    controls.update();
    controlsRef.current = controls;

    // Pause animated camera glide or turntable the moment user grabs the scene
    const onControlStart = () => {
      camGoalRef.current = null;
      if (turntableActiveRef.current) {
        turntableActiveRef.current = false;
        setTurntableActive(false);
      }
    };
    controls.addEventListener('start', onControlStart);

    // Click/tap selection + smooth hover highlight without triggering on camera orbit drag!
    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 55 || !partsGroupRef.current) return;
      lastHoverCheck = now;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, camera);
      const hits = rc.intersectObject(partsGroupRef.current, true);
      const found = hits.find((h) => h.object.userData?.partId);
      const nextId = found ? String(found.object.userData.partId) : null;
      renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
      if (nextId !== hoveredPartIdRef.current) {
        hoveredPartIdRef.current = nextId;
        setHoveredPartId(nextId);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);

      // Priority 1: Scale Calibration 2-Point Picker
      if (calibrateOpenRef.current && houseRootRef.current) {
        const hits = raycaster.intersectObject(houseRootRef.current, true);
        if (hits.length > 0) {
          const pt = hits[0].point;
          const v: Vec3 = { x: Number(pt.x.toFixed(2)), y: Number(pt.y.toFixed(2)), z: Number(pt.z.toFixed(2)) };
          setCalibratingPoints((prev) => (prev.length >= 2 ? [v] : [...prev, v]));
        }
        return;
      }

      // Priority 2: "Draw Railing" interactive 3D point picker
      if (drawRailingActiveRef.current && houseRootRef.current) {
        const hits = raycaster.intersectObject(houseRootRef.current, true);
        if (hits.length > 0) {
          const pt = hits[0].point;
          const v: Vec3 = { x: Number(pt.x.toFixed(2)), y: Number(Math.max(0.1, pt.y).toFixed(2)), z: Number(pt.z.toFixed(2)) };
          setDrawnRailingPoints((prev) => [...prev, v]);
        }
        return;
      }

      // Priority 3: Select independently clickable part (blue outline!)
      if (partsGroupRef.current) {
        const hits = raycaster.intersectObject(partsGroupRef.current, true);
        const found = hits.find((h) => h.object.userData?.partId);
        if (found) {
          const pid = String(found.object.userData.partId);
          setSelectedPartId(pid);
          setPreviewSelection(null);
          return;
        }
      }
      // Clicked empty space -> deselect
      setSelectedPartId(null);
      setPreviewSelection(null);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (!mount || !rendererRef.current || !cameraRef.current) return;
      const w = mount.clientWidth || 840;
      const h = mount.clientHeight || 560;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    });
    ro.observe(mount);

    let rafId = 0;
    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);

      // 1. Smooth Animated Camera Glide
      if (camGoalRef.current) {
        camera.position.lerp(camGoalRef.current.pos, 0.11);
        controls.target.lerp(camGoalRef.current.target, 0.11);
        if (
          camera.position.distanceTo(camGoalRef.current.pos) < 0.25 &&
          controls.target.distanceTo(camGoalRef.current.target) < 0.15
        ) {
          camGoalRef.current = null;
        }
      }

      // 2. Smooth 360° Cinematic Turntable Orbit
      controls.autoRotate = turntableActiveRef.current;

      // 3. Smooth Hinged Gate Open / Close Animation (76 deg inward swing!)
      if (partsGroupRef.current) {
        const targetAngle = gatesOpenRef.current ? 1.32 : 0;
        partsGroupRef.current.traverse((obj) => {
          if (obj.userData?.gateHinge === 'left') {
            obj.rotation.y += (targetAngle - obj.rotation.y) * 0.08;
          } else if (obj.userData?.gateHinge === 'right') {
            obj.rotation.y += (-targetAngle - obj.rotation.y) * 0.08;
          }
        });
      }

      controls.update();
      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposeThreeHierarchy(houseRoot);
      disposeThreeHierarchy(drawGroup);
      renderer.dispose();
    };
  }, [model?.id]);

  // Apply Time-of-Day Sky Dome, Atmospheric Fog & Architectural Studio Lighting Preset
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const hemi = hemiLightRef.current;
    const sun = sunLightRef.current;
    const fill = fillLightRef.current;
    if (!scene || !renderer || !hemi || !sun || !fill) return;

    const oldSky = scene.getObjectByName('ArchitecturalSkyDome');
    if (oldSky) {
      disposeThreeHierarchy(oldSky);
      scene.remove(oldSky);
    }
    scene.add(createArchitecturalSkyDome(lightingPreset));

    if (lightingPreset === 'daylight') {
      scene.fog = new THREE.Fog('#DBEAFE', 90, 230);
      hemi.color.set('#F8FAFC');
      hemi.groundColor.set('#475569');
      hemi.intensity = 0.88;
      sun.color.set('#FFFBEB');
      sun.intensity = 1.65;
      sun.position.set(32, 46, 38);
      fill.color.set('#93C5FD');
      fill.intensity = 0.48;
      renderer.toneMappingExposure = 1.08;
    } else if (lightingPreset === 'golden_hour') {
      scene.fog = new THREE.Fog('#9A3412', 85, 225);
      hemi.color.set('#FDE68A');
      hemi.groundColor.set('#3F2A1D');
      hemi.intensity = 0.65;
      sun.color.set('#FB923C');
      sun.intensity = 1.95;
      sun.position.set(55, 16, 26);
      fill.color.set('#A855F7');
      fill.intensity = 0.32;
      renderer.toneMappingExposure = 1.02;
    } else {
      scene.fog = new THREE.Fog('#070C15', 75, 210);
      hemi.color.set('#3B82F6');
      hemi.groundColor.set('#090D16');
      hemi.intensity = 0.32;
      sun.color.set('#93C5FD');
      sun.intensity = 0.42;
      sun.position.set(-24, 38, 22);
      fill.color.set('#1E3A8A');
      fill.intensity = 0.25;
      renderer.toneMappingExposure = 1.15;
    }
  }, [lightingPreset, model?.id]);

  // Rebuild Base House Exterior when model, cleaned texture, lighting preset, wall paint, or landscaping updates
  useEffect(() => {
    const houseRoot = houseRootRef.current;
    const partsGroup = partsGroupRef.current;
    if (!houseRoot || !partsGroup || !model) return;

    const oldBase = houseRoot.getObjectByName('HouseBaseExterior');
    if (oldBase) {
      disposeThreeHierarchy(oldBase);
      houseRoot.remove(oldBase);
    }

    const baseExterior = buildProceduralHouseExterior(model, cleanedFrontTextureUrl, {
      lightingPreset,
      showLandscaping,
      wallPaintOverride,
    });
    houseRoot.add(baseExterior);
    const sf = calibration.scaleFactor || 1;
    houseRoot.scale.set(sf, sf, sf);
  }, [model, cleanedFrontTextureUrl, calibration.scaleFactor, lightingPreset, showLandscaping, wallPaintOverride]);

  // Rebuild Editable Parts & Blue/Cyan Selection/Hover Outline + 3D CAD Dimension Badges
  useEffect(() => {
    const partsGroup = partsGroupRef.current;
    if (!partsGroup || !model) return;
    disposeThreeHierarchy(partsGroup);
    while (partsGroup.children.length > 0) partsGroup.remove(partsGroup.children[0]);

    const sf = calibration.scaleFactor || 1;
    const uFactor = UNIT_TO_FEET[calibration.unit];
    for (const part of model.editableParts) {
      const activeSel =
        beforeAfter3D === 'before'
          ? undefined
          : previewSelection && previewSelection.partId === part.id
          ? previewSelection
          : placements[part.id];
      const dimLabel = `${((part.widthFt * sf) / uFactor).toFixed(1)} ${calibration.unit} × ${((part.heightFt * sf) / uFactor).toFixed(1)} ${calibration.unit}`;
      const partObj = buildEditablePart3DGroup(
        part,
        activeSel,
        selectedPartId === part.id,
        false,
        hoveredPartId === part.id && selectedPartId !== part.id,
        { show: showDimensions3D, label: dimLabel }
      );
      partsGroup.add(partObj);
    }
  }, [model, placements, previewSelection, selectedPartId, hoveredPartId, showDimensions3D, beforeAfter3D, calibration.scaleFactor, calibration.unit]);

  // Pro Studio Keyboard Shortcuts (Ctrl+Z Undo, Ctrl+Y Redo, G Open/Close Gate, 1/2/3 Lighting, Esc Cancel)
  useEffect(() => {
    if (!model) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        setSelectedPartId(null);
        setPreviewSelection(null);
        setDrawRailingActive(false);
        setCalibrateOpen(false);
      } else if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setGatesOpen((v) => !v);
      } else if (e.key === '1' && !e.ctrlKey && !e.metaKey) {
        setLightingPreset('daylight');
      } else if (e.key === '2' && !e.ctrlKey && !e.metaKey) {
        setLightingPreset('golden_hour');
      } else if (e.key === '3' && !e.ctrlKey && !e.metaKey) {
        setLightingPreset('night_showcase');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Render live Draw Railing & Scale Calibration markers in 3D
  useEffect(() => {
    const dg = drawPreviewGroupRef.current;
    if (!dg) return;
    disposeThreeHierarchy(dg);
    while (dg.children.length > 0) dg.remove(dg.children[0]);

    const addMarker = (pt: Vec3, color: string) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 16, 16),
        new THREE.MeshBasicMaterial({ color, depthTest: false })
      );
      m.position.set(pt.x, pt.y, pt.z);
      m.renderOrder = 100;
      dg.add(m);
    };

    if (drawRailingActive && drawnRailingPoints.length > 0) {
      drawnRailingPoints.forEach((pt) => addMarker(pt, '#3B82F6'));
      if (drawnRailingPoints.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(
          drawnRailingPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.2, p.z))
        );
        dg.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#3B82F6', depthTest: false })));
      }
    }

    if (calibrateOpen && calibratingPoints.length > 0) {
      calibratingPoints.forEach((pt) => addMarker(pt, '#22D3EE'));
      if (calibratingPoints.length === 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(
          calibratingPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z))
        );
        dg.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#22D3EE', depthTest: false })));
      }
    }
  }, [drawRailingActive, drawnRailingPoints, calibrateOpen, calibratingPoints]);

  // =========================================================================
  // SMOOTH ANIMATED CAMERA SHORTCUTS (Front, Left, Right, Back, Top, Focus, Reset)
  // =========================================================================
  const setCameraView = (view: 'front' | 'left' | 'right' | 'back' | 'top' | 'reset' | 'focus') => {
    if (!model) return;
    setTurntableActive(false);
    const d = Math.max(46, model.houseWidthFt * 1.2 + model.houseDepthFt * 0.5);
    const ty = model.storeys * model.storeyHeightFt * 0.44;
    if (view === 'focus' && selectedPart) {
      const sf = calibration.scaleFactor || 1;
      const tgt = new THREE.Vector3(
        selectedPart.position.x * sf,
        selectedPart.position.y * sf,
        selectedPart.position.z * sf
      );
      const dist = Math.max(15, selectedPart.widthFt * 1.35);
      const offset =
        selectedPart.side === 'left'
          ? new THREE.Vector3(-dist, 3, 5)
          : selectedPart.side === 'right'
          ? new THREE.Vector3(dist, 3, 5)
          : selectedPart.side === 'rear'
          ? new THREE.Vector3(0, 3, -dist)
          : new THREE.Vector3(3, 2.5, dist);
      camGoalRef.current = { pos: tgt.clone().add(offset), target: tgt };
      return;
    }
    if (view === 'reset' || view === 'front') {
      camGoalRef.current = {
        pos: new THREE.Vector3(model.alignedCamera.position.x, model.alignedCamera.position.y, model.alignedCamera.position.z),
        target: new THREE.Vector3(model.alignedCamera.target.x, model.alignedCamera.target.y, model.alignedCamera.target.z),
      };
    } else if (view === 'left') {
      camGoalRef.current = { pos: new THREE.Vector3(-d, ty + 4, 8), target: new THREE.Vector3(0, ty, 2) };
    } else if (view === 'right') {
      camGoalRef.current = { pos: new THREE.Vector3(d, ty + 4, 8), target: new THREE.Vector3(0, ty, 2) };
    } else if (view === 'back') {
      camGoalRef.current = { pos: new THREE.Vector3(0, ty + 5, -d), target: new THREE.Vector3(0, ty, 0) };
    } else if (view === 'top') {
      camGoalRef.current = { pos: new THREE.Vector3(0, d * 1.25, 10), target: new THREE.Vector3(0, 0, 4) };
    }
  };

  // =========================================================================
  // SELECTED PART & COMPATIBLE CATALOG PRODUCTS
  // =========================================================================
  const selectedPart = useMemo(
    () => model?.editableParts.find((p) => p.id === selectedPartId) || null,
    [model, selectedPartId]
  );

  // =========================================================================
  // 3-STEP WEBSITE CATALOG (CATEGORY -> PRODUCT TYPE -> ITEM) -> AUTO 3D MODEL
  // Merges Live Admin/Supabase `products` & `whatIsYourProject` FIRST,
  // PLUS full Mughal Steel website catalog (`SEED_PRODUCTS`, `SEED_WHAT_IS_YOUR_PROJECT`,
  // `PROJECT_CATEGORIES_DATA`) so EVERY category, product type & item is available!
  // =========================================================================
  const allWebsiteCatalogChoices = useMemo<WebsiteCatalogChoice[]>(() => {
    const list: WebsiteCatalogChoice[] = [];
    const seen = new Set<string>();
    const allKnownProducts: Product[] = [...products];
    for (const sp of SEED_PRODUCTS) {
      if (!allKnownProducts.some((p) => p.id === sp.id || p.productCode === sp.productCode)) {
        allKnownProducts.push(sp);
      }
    }

    const pushChoice = (c: WebsiteCatalogChoice) => {
      if (!c.name) return;
      const key = `${c.category.toLowerCase()}::${c.itemType.toLowerCase()}::${(c.productCode || c.name).toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push(c);
    };

    const ingestProducts = (prods: Product[], isLive: boolean) => {
      for (const p of prods) {
        const cat = String(p.category || 'Modern Home').trim();
        if (cat === 'Buyer Guide' || cat === 'Technology') continue;
        const itemType = String(p.subcategory || p.item || 'Front Gates').trim();
        const thumb = p.frontImage || p.images?.[0] || '';
        pushChoice({
          uid: `${isLive ? 'live' : 'seed'}-prod-${p.id}`,
          productId: p.id,
          productCode: p.productCode || 'MSF',
          name: p.name,
          category: cat,
          itemType,
          thumbnail: thumb,
          pricePerSqFt: p.pricePerSqFt || 2500,
          material: p.materials?.[0] || 'Mild Steel',
          finish: p.finishes?.[0] || 'Electrostatic Powder Coat',
          glbUrl: p.glbUrl,
          transparentPngUrl: p.transparentPngUrl,
          inferredPartCategory: inferPartCategoryFromText(`${itemType} ${p.item || ''} ${p.name}`),
          isLiveAdmin: isLive,
        });
      }
    };

    const ingestWhatIsYourProject = (items: typeof whatIsYourProject, isLive: boolean) => {
      for (const projCat of items || []) {
        const catName = String(projCat.category || projCat.title || 'Modern Home').trim();
        for (const sub of projCat.subcategories || []) {
          const subTitle = String(sub.title || projCat.primaryItem || 'Front Gates').trim();
          const designs = sub.designs || [];
          if (designs.length === 0 && sub.image) {
            pushChoice({
              uid: `${isLive ? 'live' : 'seed'}-sub-${projCat.id}-${sub.id}`,
              productId: sub.id,
              productCode: `MSF-${subTitle.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || '3D'}`,
              name: `${catName} ${subTitle}`,
              category: catName,
              itemType: subTitle,
              thumbnail: sub.image,
              pricePerSqFt: 2600,
              material: 'Mild Steel',
              finish: 'Electrostatic Powder Coat',
              inferredPartCategory: inferPartCategoryFromText(`${subTitle} ${catName}`),
              isLiveAdmin: isLive,
            });
          }
          for (const des of designs) {
            const linked = allKnownProducts.find(
              (p) =>
                (des.associatedProductId && p.id === des.associatedProductId) ||
                (des.associatedProductCode && p.productCode === des.associatedProductCode) ||
                (des.productCode && p.productCode === des.productCode)
            );
            const thumb = des.image || des.images?.[0] || linked?.frontImage || linked?.images?.[0] || sub.image || '';
            pushChoice({
              uid: `${isLive ? 'live' : 'seed'}-wiyp-${projCat.id}-${sub.id}-${des.id}`,
              productId: linked?.id || des.id,
              productCode: des.productCode || des.associatedProductCode || linked?.productCode || 'MSF',
              name: des.title || linked?.name || subTitle,
              category: catName,
              itemType: subTitle,
              thumbnail: thumb,
              pricePerSqFt: des.pricePerSqFt || des.basePrice || linked?.pricePerSqFt || 2600,
              material: des.materials?.[0] || linked?.materials?.[0] || 'Mild Steel',
              finish: des.finishes?.[0] || des.finishSpec || linked?.finishes?.[0] || 'Electrostatic Powder Coat',
              glbUrl: linked?.glbUrl,
              transparentPngUrl: linked?.transparentPngUrl,
              inferredPartCategory: inferPartCategoryFromText(`${subTitle} ${des.itemType || ''} ${des.title}`),
              isLiveAdmin: isLive,
            });
          }
        }
        for (const des of projCat.designs || []) {
          const subTitle = String(des.subcategory || des.itemType || projCat.primaryItem || 'Front Gates').trim();
          const linked = allKnownProducts.find(
            (p) =>
              (des.associatedProductId && p.id === des.associatedProductId) ||
              (des.productCode && p.productCode === des.productCode)
          );
          const thumb = des.image || des.images?.[0] || linked?.frontImage || linked?.images?.[0] || projCat.image || '';
          pushChoice({
            uid: `${isLive ? 'live' : 'seed'}-wiyp-root-${projCat.id}-${des.id}`,
            productId: linked?.id || des.id,
            productCode: des.productCode || des.associatedProductCode || linked?.productCode || 'MSF',
            name: des.title || linked?.name || subTitle,
            category: catName,
            itemType: subTitle,
            thumbnail: thumb,
            pricePerSqFt: des.pricePerSqFt || des.basePrice || linked?.pricePerSqFt || 2600,
            material: des.materials?.[0] || linked?.materials?.[0] || 'Mild Steel',
            finish: des.finishes?.[0] || des.finishSpec || linked?.finishes?.[0] || 'Electrostatic Powder Coat',
            glbUrl: linked?.glbUrl,
            transparentPngUrl: linked?.transparentPngUrl,
            inferredPartCategory: inferPartCategoryFromText(`${subTitle} ${des.title}`),
            isLiveAdmin: isLive,
          });
        }
      }
    };

    // 1. Live Admin / Supabase Catalog FIRST (highest priority!)
    ingestProducts(products, true);
    ingestWhatIsYourProject(whatIsYourProject, true);

    // 2. Full Website Catalog (All 10 Categories, 15+ Products, 35+ What-Is-Your-Project Designs)
    ingestProducts(SEED_PRODUCTS, false);
    ingestWhatIsYourProject(SEED_WHAT_IS_YOUR_PROJECT, false);

    // 3. Guarantee EVERY Website Category x Product Type listed in `categories` / `PROJECT_CATEGORIES_DATA`
    // has real matching Mughal Steel items ready to convert to 3D!
    const allCategoryDefs = [...(categories || []), ...PROJECT_CATEGORIES_DATA];
    const basePool = [...list];
    const seenCats = new Set<string>();
    for (const catDef of allCategoryDefs) {
      const catName = String(catDef.name || '').trim();
      if (!catName || seenCats.has(catName.toLowerCase())) continue;
      seenCats.add(catName.toLowerCase());
      for (const itemName of catDef.items || []) {
        const cleanItem = String(itemName).trim();
        if (!cleanItem) continue;
        const alreadyHas = list.some(
          (c) =>
            c.category.toLowerCase() === catName.toLowerCase() &&
            c.itemType.toLowerCase() === cleanItem.toLowerCase()
        );
        if (alreadyHas) continue;
        const targetPartCat = inferPartCategoryFromText(cleanItem);
        const matches = basePool
          .filter((b) => b.inferredPartCategory === targetPartCat)
          .slice(0, 4);
        matches.forEach((m, idx) => {
          pushChoice({
            ...m,
            uid: `catmap-${catName}-${cleanItem}-${m.productCode}-${idx}`,
            category: catName,
            itemType: cleanItem,
            isLiveAdmin: false,
          });
        });
      }
    }

    return list;
  }, [products, whatIsYourProject, categories]);

  const compatibleProducts = useMemo<WebsiteCatalogChoice[]>(() => {
    if (!selectedPart) return [];
    const meta = HOUSE_PART_CATEGORY_META[selectedPart.category];
    const dedup = new Map<string, WebsiteCatalogChoice>();
    for (const c of allWebsiteCatalogChoices) {
      const hay = `${c.name} ${c.itemType} ${c.category} ${c.productCode}`.toLowerCase();
      const matches =
        c.inferredPartCategory === selectedPart.category ||
        meta.keywords.some((kw) => hay.includes(kw));
      if (!matches) continue;
      const k = `${c.productCode.toLowerCase()}::${c.name.toLowerCase()}`;
      if (!dedup.has(k)) dedup.set(k, c);
    }
    const res = Array.from(dedup.values());
    if (res.length > 0) return res;
    // Safe fallback: return unique catalog items
    const allDedup = new Map<string, WebsiteCatalogChoice>();
    for (const c of allWebsiteCatalogChoices) {
      const k = `${c.productCode.toLowerCase()}::${c.name.toLowerCase()}`;
      if (!allDedup.has(k)) allDedup.set(k, c);
    }
    return Array.from(allDedup.values()).slice(0, 16);
  }, [selectedPart, allWebsiteCatalogChoices]);

  const handlePreviewProduct = (choice: WebsiteCatalogChoice) => {
    if (!selectedPart) return;
    const fitWarning = checkProductFitForPart(selectedPart, choice.name);
    const hasGlb = Boolean(choice.glbUrl);
    const sel: PlacedProductSelection = {
      partId: selectedPart.id,
      productId: choice.productId,
      productCode: choice.productCode || 'MSF',
      productName: choice.name,
      category: selectedPart.category,
      thumbnail: choice.thumbnail || '',
      pricePerSqFt: choice.pricePerSqFt || 2500,
      material: choice.material || 'Mild Steel',
      finish: choice.finish || 'Electrostatic Powder Coat',
      assetMode: hasGlb ? '3d_glb' : '3d_procedural',
      glbUrl: choice.glbUrl,
      transparentPngUrl: choice.transparentPngUrl,
      fitWarning,
      confirmed: false,
      updatedAt: Date.now(),
    };
    setPreviewSelection(sel);
  };

  // Step 1 Categories list (Live Admin categories FIRST + all 10 Website Categories)
  const catalogCategoryOptions = useMemo<string[]>(() => {
    const ordered: string[] = [];
    const addUnique = (name?: string) => {
      const clean = (name || '').trim();
      if (clean && !ordered.includes(clean)) ordered.push(clean);
    };
    (whatIsYourProject || []).forEach((w) => addUnique(w.category || w.title));
    (categories || []).forEach((c) => addUnique(c.name));
    PROJECT_CATEGORIES_DATA.forEach((c) => addUnique(c.name));
    allWebsiteCatalogChoices.forEach((c) => addUnique(c.category));
    return ordered.filter((cat) => allWebsiteCatalogChoices.some((item) => item.category === cat));
  }, [whatIsYourProject, categories, allWebsiteCatalogChoices]);

  // Step 2 Product Types / Subcategories filtered by Step 1 Category
  const catalogProductTypeOptions = useMemo<string[]>(() => {
    const subset =
      catalogCategory === 'All'
        ? allWebsiteCatalogChoices
        : allWebsiteCatalogChoices.filter((c) => c.category === catalogCategory);
    const ordered: string[] = [];
    for (const c of subset) {
      if (c.itemType && !ordered.includes(c.itemType)) ordered.push(c.itemType);
    }
    return ordered;
  }, [allWebsiteCatalogChoices, catalogCategory]);

  // Step 3 Items / Designs filtered by Step 1 Category + Step 2 Product Type + Search (deduplicated when "All")
  const filteredCatalogItems = useMemo<WebsiteCatalogChoice[]>(() => {
    const q = catalogSearch.trim().toLowerCase();
    const seenAll = new Set<string>();
    return allWebsiteCatalogChoices.filter((c) => {
      if (catalogCategory !== 'All' && c.category !== catalogCategory) return false;
      if (catalogProductType !== 'All' && c.itemType !== catalogProductType) return false;
      if (q) {
        const hay = `${c.name} ${c.productCode} ${c.itemType} ${c.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (catalogCategory === 'All' && catalogProductType === 'All') {
        const dk = `${c.productCode.toLowerCase()}::${c.name.toLowerCase()}`;
        if (seenAll.has(dk)) return false;
        seenAll.add(dk);
      }
      return true;
    });
  }, [allWebsiteCatalogChoices, catalogCategory, catalogProductType, catalogSearch]);

  // Convert ANY website catalog item directly into a 3D model placed on the house!
  const handleSelectWebsiteItemFor3D = (choice: WebsiteCatalogChoice, mode: 'preview' | 'apply') => {
    if (!model) return;

    // 1. Determine which 3D house section receives this converted 3D item
    let targetPart: HouseEditablePart | undefined = undefined;
    if (lockToSelectedSection && selectedPart) {
      targetPart = selectedPart;
    } else if (selectedPart && selectedPart.category === choice.inferredPartCategory) {
      targetPart = selectedPart;
    } else {
      targetPart = model.editableParts.find((p) => p.category === choice.inferredPartCategory);
    }

    // 2. If house doesn't have a section of this category yet, create one cleanly on the 3D house!
    let nextModel = model;
    if (!targetPart) {
      const cat = choice.inferredPartCategory;
      const meta = HOUSE_PART_CATEGORY_META[cat];
      const halfD = model.houseDepthFt / 2;
      const halfW = model.houseWidthFt / 2;
      const isRailing = cat === 'balcony_railing' || cat === 'stair_railing';
      const isSpiral = cat === 'spiral_stair';
      const pos: Vec3 = isSpiral
        ? { x: -halfW - 3.2, y: 0, z: 4 }
        : cat === 'main_gate' || cat === 'pedestrian_gate' || cat === 'boundary_insert'
        ? { x: 0, y: meta.defaultHeightFt / 2, z: halfD + 9.5 }
        : { x: 0, y: model.storeyHeightFt * 0.58, z: halfD + 0.28 };

      targetPart = {
        id: `part-auto-${cat}-${Date.now()}`,
        category: cat,
        label: `${meta.label} (${choice.itemType})`,
        side: isSpiral ? 'left' : 'front',
        mountingRule: meta.mountingRule,
        position: pos,
        rotationY: isSpiral ? -Math.PI / 2 : 0,
        widthFt: isSpiral ? 5.2 : cat === 'main_gate' ? 12 : 8,
        heightFt: isSpiral ? model.storeyHeightFt : meta.defaultHeightFt,
        depthFt: isSpiral ? 5.2 : 0.25,
        landingHeightFt: isSpiral ? model.storeyHeightFt : undefined,
        pathPoints: isRailing
          ? [
              { x: -6, y: model.storeyHeightFt + 0.3, z: halfD + 1.5 },
              { x: 6, y: model.storeyHeightFt + 0.3, z: halfD + 1.5 },
            ]
          : undefined,
        observed: true,
        isCustomAdded: true,
      };
      nextModel = { ...model, editableParts: [...model.editableParts, targetPart] };
      setModel(nextModel);
    }

    const fitWarning = checkProductFitForPart(targetPart, choice.name);
    const sel: PlacedProductSelection = {
      partId: targetPart.id,
      productId: choice.productId,
      productCode: choice.productCode || 'MSF',
      productName: choice.name,
      category: targetPart.category,
      thumbnail: choice.thumbnail,
      pricePerSqFt: choice.pricePerSqFt || 2500,
      material: choice.material || 'Mild Steel',
      finish: choice.finish || 'Electrostatic Powder Coat',
      assetMode: choice.glbUrl ? '3d_glb' : '3d_procedural',
      glbUrl: choice.glbUrl,
      transparentPngUrl: choice.transparentPngUrl,
      fitWarning,
      confirmed: mode === 'apply',
      updatedAt: Date.now(),
    };

    setSelectedPartId(targetPart.id);

    if (mode === 'apply') {
      pushHistory();
      setPlacements((prev) => ({ ...prev, [targetPart!.id]: sel }));
      setPreviewSelection(null);
      showToast(`Converted ${choice.productCode} (${choice.name}) into 3D model & applied on ${targetPart.label}!`);
    } else {
      setPreviewSelection(sel);
      showToast(`Converted ${choice.productCode} into 3D preview on ${targetPart.label}. Click "Apply Design" to lock!`);
    }
  };

  const handleApplyProduct = () => {
    if (!previewSelection) return;
    pushHistory();
    const confirmedSel: PlacedProductSelection = { ...previewSelection, confirmed: true, updatedAt: Date.now() };
    setPlacements((prev) => ({ ...prev, [confirmedSel.partId]: confirmedSel }));
    setModel((prev) =>
      prev
        ? {
            ...prev,
            editableParts: prev.editableParts.map((p) =>
              p.id === confirmedSel.partId ? { ...p, needsReview: false } : p
            ),
          }
        : prev
    );
    setPreviewSelection(null);
    showToast(`Applied ${confirmedSel.productCode} (${confirmedSel.productName}) to ${selectedPart?.label}.`);
  };

  const handleCancelPreview = () => {
    setPreviewSelection(null);
  };

  const handleRemoveFromSelectedPart = () => {
    if (!selectedPart) return;
    pushHistory();
    setPreviewSelection(null);
    if (placements[selectedPart.id]) {
      setPlacements((prev) => {
        const next = { ...prev };
        delete next[selectedPart.id];
        return next;
      });
      showToast(`Removed selected design from ${selectedPart.label}.`);
    } else if (selectedPart.isCustomAdded && model) {
      setModel({
        ...model,
        editableParts: model.editableParts.filter((p) => p.id !== selectedPart.id),
      });
      setSelectedPartId(null);
      showToast(`Deleted custom section ${selectedPart.label}.`);
    }
  };

  // Undo / Redo / Reset Design
  const handleUndo = () => {
    if (historyPast.length === 0 || !model) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryFuture((f) => [
      { parts: JSON.parse(JSON.stringify(model.editableParts)), placements: JSON.parse(JSON.stringify(placements)) },
      ...f.slice(0, 24),
    ]);
    setHistoryPast((p) => p.slice(0, -1));
    setModel({ ...model, editableParts: prev.parts });
    setPlacements(prev.placements);
    setPreviewSelection(null);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0 || !model) return;
    const next = historyFuture[0];
    setHistoryPast((p) => [
      ...p,
      { parts: JSON.parse(JSON.stringify(model.editableParts)), placements: JSON.parse(JSON.stringify(placements)) },
    ]);
    setHistoryFuture((f) => f.slice(1));
    setModel({ ...model, editableParts: next.parts });
    setPlacements(next.placements);
    setPreviewSelection(null);
  };

  const handleResetDesign = () => {
    if (!model) return;
    pushHistory();
    setPlacements({});
    setPreviewSelection(null);
    setModel({
      ...model,
      editableParts: model.editableParts.filter((p) => !p.isCustomAdded),
    });
    showToast('Design reset to base reconstructed house.');
  };

  // Finish "Draw Railing" custom path (supports start, optional corners, end + slopes!)
  const handleFinishDrawnRailing = () => {
    if (!model || drawnRailingPoints.length < 2) {
      showToast('Click at least a start point and an end point on the 3D house to draw a railing.');
      return;
    }
    pushHistory();
    let totalLen = 0;
    for (let i = 1; i < drawnRailingPoints.length; i++) {
      const a = drawnRailingPoints[i - 1];
      const b = drawnRailingPoints[i];
      totalLen += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    const mid = drawnRailingPoints[Math.floor(drawnRailingPoints.length / 2)];
    const newId = `part-custom-railing-${Date.now()}`;
    const newPart: HouseEditablePart = {
      id: newId,
      category: drawRailingCategory,
      label: `Custom ${drawRailingCategory === 'stair_railing' ? 'Stair' : 'Balcony'} Railing (${totalLen.toFixed(1)}ft)`,
      side: 'front',
      mountingRule: 'edge_path',
      position: { x: mid.x, y: mid.y + 1.7, z: mid.z },
      rotationY: 0,
      widthFt: Number(totalLen.toFixed(1)),
      heightFt: drawRailingCategory === 'stair_railing' ? 3.2 : 3.5,
      depthFt: 0.2,
      pathPoints: [...drawnRailingPoints],
      observed: true,
      isCustomAdded: true,
    };
    setModel({ ...model, editableParts: [...model.editableParts, newPart] });
    setSelectedPartId(newId);
    setDrawRailingActive(false);
    setDrawnRailingPoints([]);
    showToast(`Custom ${newPart.label} created! Choose a railing style from the sidebar.`);
  };

  // Add Missing Area (e.g., add a spiral stair, window grille, facade panel, balcony railing)
  const handleAddMissingArea = () => {
    if (!model) return;
    pushHistory();
    const meta = HOUSE_PART_CATEGORY_META[newAreaCategory];
    const halfD = model.houseDepthFt / 2;
    const halfW = model.houseWidthFt / 2;
    const newId = `part-added-${newAreaCategory}-${Date.now()}`;
    const isRailing = newAreaCategory === 'balcony_railing' || newAreaCategory === 'stair_railing';
    const isSpiral = newAreaCategory === 'spiral_stair';
    const pos: Vec3 = isSpiral
      ? { x: -halfW - 3.2, y: 0, z: 4 }
      : newAreaCategory === 'main_gate' || newAreaCategory === 'pedestrian_gate' || newAreaCategory === 'boundary_insert'
      ? { x: 0, y: meta.defaultHeightFt / 2, z: halfD + 9.5 }
      : { x: 0, y: model.storeyHeightFt * 0.55, z: halfD + 0.25 };

    const newPart: HouseEditablePart = {
      id: newId,
      category: newAreaCategory,
      label: `Added ${meta.label}`,
      side: isSpiral ? 'left' : 'front',
      mountingRule: meta.mountingRule,
      position: pos,
      rotationY: isSpiral ? -Math.PI / 2 : 0,
      widthFt: isSpiral ? 5.2 : 8.0,
      heightFt: isSpiral ? model.storeyHeightFt : meta.defaultHeightFt,
      depthFt: isSpiral ? 5.2 : 0.25,
      landingHeightFt: isSpiral ? model.storeyHeightFt : undefined,
      pathPoints: isRailing
        ? [
            { x: -6, y: model.storeyHeightFt + 0.3, z: halfD + 1.5 },
            { x: 6, y: model.storeyHeightFt + 0.3, z: halfD + 1.5 },
          ]
        : undefined,
      observed: true,
      isCustomAdded: true,
    };
    setModel({ ...model, editableParts: [...model.editableParts, newPart] });
    setSelectedPartId(newId);
    setAddAreaOpen(false);
    showToast(`Added ${meta.label}. Use "Correct Area" to fine-tune position or dimensions.`);
  };

  // Correct Area live edit
  const updateSelectedPartGeometry = (patch: Partial<HouseEditablePart>) => {
    if (!model || !selectedPart) return;
    setModel({
      ...model,
      editableParts: model.editableParts.map((p) => (p.id === selectedPart.id ? { ...p, ...patch } : p)),
    });
  };

  // Apply 2-Point Scale Calibration
  const handleApplyScaleCalibration = () => {
    if (calibratingPoints.length !== 2) {
      showToast('Click two points on the 3D house (e.g., left and right gate pillars) first.');
      return;
    }
    const rawFt = Math.hypot(
      calibratingPoints[1].x - calibratingPoints[0].x,
      calibratingPoints[1].y - calibratingPoints[0].y,
      calibratingPoints[1].z - calibratingPoints[0].z
    );
    const knownVal = parseFloat(calibDistanceInput);
    if (!Number.isFinite(knownVal) || knownVal <= 0 || rawFt < 0.2) return;
    const targetFt = knownVal * UNIT_TO_FEET[calibration.unit];
    const ratio = Math.max(0.4, Math.min(2.5, targetFt / rawFt));
    setCalibration((prev) => ({
      ...prev,
      calibrated: true,
      pointA: calibratingPoints[0],
      pointB: calibratingPoints[1],
      knownDistanceInput: knownVal,
      scaleFactor: Number(ratio.toFixed(3)),
      note: `Calibrated to ${knownVal} ${prev.unit}`,
    }));
    setCalibrateOpen(false);
    setCalibratingPoints([]);
    showToast(`Scale calibrated to ${knownVal} ${calibration.unit} (×${ratio.toFixed(2)}).`);
  };

  // =========================================================================
  // SAVE PRIVATE PROJECT (Optimized Binary GLB + JSON) & REOPEN / DELETE
  // =========================================================================
  const handleSavePrivateProject = async () => {
    if (!model) return;
    try {
      let glbBuf: ArrayBuffer | null = null;
      if (houseRootRef.current) {
        glbBuf = await exportHouseGroupToGLB(houseRootRef.current);
      }
      const id = projectId || `proj-${Date.now()}`;
      setProjectId(id);
      const proj: PrivateHouseProject = {
        id,
        ownerId,
        name: projectName.trim() || 'My House Design',
        createdAt: model.createdAt,
        updatedAt: Date.now(),
        frontPhotoDataUrl: uploadedPhotoUrl || '',
        cleanedFrontTextureDataUrl: cleanedFrontTextureUrl || undefined,
        extraPhotos,
        model,
        placements,
        calibration,
        externalProcessingConsented: externalAiConsent,
      };
      await savePrivateHouseProject(proj, glbBuf);
      const list = await listPrivateHouseProjects(ownerId);
      setSavedProjects(list);
      showToast(
        `Saved private project & optimized GLB (${glbBuf ? `${Math.round(glbBuf.byteLength / 1024)} KB` : 'JSON'}). Only visible in your private projects!`
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not save private project.');
    }
  };

  const handleReopenProject = (proj: PrivateHouseProject) => {
    setProjectId(proj.id);
    setProjectName(proj.name);
    setUploadedPhotoUrl(proj.frontPhotoDataUrl || null);
    setCleanedFrontTextureUrl(proj.cleanedFrontTextureDataUrl || null);
    setExtraPhotos(proj.extraPhotos || {});
    setModel(proj.model);
    setPlacements(proj.placements || {});
    setCalibration(proj.calibration);
    setSelectedPartId(null);
    setPreviewSelection(null);
    setSavedProjectsOpen(false);
    setCompareMode('3d');
    showToast(`Reopened private project: ${proj.name}`);
  };

  const handleDeleteProject = async (id: string) => {
    await deletePrivateHouseProject(id);
    const list = await listPrivateHouseProjects(ownerId);
    setSavedProjects(list);
    if (projectId === id) {
      setModel(null);
      setUploadedPhotoUrl(null);
      setPlacements({});
      setProjectId('');
    }
    showToast('Private project & uploaded photo data deleted.');
  };

  // =========================================================================
  // CLEAN PNG PREVIEW EXPORT (No menus, no blue selection outline, preserves Estimated notice!)
  // =========================================================================
  const handleDownloadCleanPreview = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const partsGroup = partsGroupRef.current;
    if (!renderer || !scene || !camera || !model) return;

    // Hide any blue selection outlines before clean frame capture
    const hiddenOutlines: THREE.Object3D[] = [];
    partsGroup?.traverse((obj) => {
      if (obj.name === '__selection_outline__' && obj.visible) {
        obj.visible = false;
        hiddenOutlines.push(obj);
      }
    });

    renderer.render(scene, camera);
    const srcCanvas = renderer.domElement;

    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(srcCanvas, 0, 0);
      // Preserve estimated-view / approximate scale notice cleanly in bottom-left corner
      const notices: string[] = [];
      if (model.estimatedSides.length > 0) {
        notices.push(`Estimated view: ${model.estimatedSides.join('/')} side(s) inferred`);
      }
      if (!calibration.calibrated) {
        notices.push('Dimensions: Approximate (confirm on-site before fabrication)');
      }
      if (model.isDemoModel) {
        notices.push('Demo Sample Model');
      }
      if (notices.length > 0) {
        const text = notices.join('  •  ');
        ctx.font = 'bold 14px Inter, sans-serif';
        const tw = ctx.measureText(text).width + 28;
        ctx.fillStyle = 'rgba(7, 13, 25, 0.78)';
        ctx.beginPath();
        ctx.roundRect(18, out.height - 46, tw, 30, 8);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.fillText(text, 32, out.height - 26);
      }
    }

    // Restore selection outlines
    hiddenOutlines.forEach((o) => {
      o.visible = true;
    });
    renderer.render(scene, camera);

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/\s+/g, '-').toLowerCase()}-preview.png`;
    a.click();
    showToast('Clean PNG preview downloaded (without menus or selection outlines).');
  };

  // Export real binary .GLB of the customer's customized 3D house + converted website products!
  const handleDownloadGLB = async () => {
    if (!houseRootRef.current || !model) return;
    try {
      const glbBuf = await exportHouseGroupToGLB(houseRootRef.current);
      const blob = new Blob([glbBuf], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectName.replace(/\s+/g, '-').toLowerCase()}-3d-house.glb`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Exported 3D .GLB model (${Math.round(glbBuf.byteLength / 1024)} KB) ready for any 3D/AR viewer!`);
    } catch (err: any) {
      showToast(err?.message || 'Could not export 3D .GLB model.');
    }
  };

  // Generate Branded Mughal Steel Architectural Proposal & BOQ Spec Sheet PNG!
  const handleDownloadSpecSheetPNG = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const partsGroup = partsGroupRef.current;
    if (!renderer || !scene || !camera || !model) return;

    const hiddenOutlines: THREE.Object3D[] = [];
    partsGroup?.traverse((obj) => {
      if (obj.name === '__selection_outline__' && obj.visible) {
        obj.visible = false;
        hiddenOutlines.push(obj);
      }
    });
    renderer.render(scene, camera);
    const srcCanvas = renderer.domElement;

    const sheetW = 1600;
    const rowH = 38;
    const rowsCount = Math.max(1, confirmedSelections.length);
    const sheetH = 820 + rowsCount * rowH + 130;
    const out = document.createElement('canvas');
    out.width = sheetW;
    out.height = sheetH;
    const ctx = out.getContext('2d');
    if (ctx) {
      // Dark architectural navy backdrop
      ctx.fillStyle = '#070C15';
      ctx.fillRect(0, 0, sheetW, sheetH);

      // Gold top header bar
      ctx.fillStyle = '#0B1324';
      ctx.fillRect(0, 0, sheetW, 92);
      ctx.fillStyle = '#F5C542';
      ctx.fillRect(0, 88, sheetW, 4);
      ctx.font = 'bold 28px Inter, sans-serif';
      ctx.fillText('MUGHAL STEEL FABRICATION — 3D ARCHITECTURAL PROPOSAL', 42, 46);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '15px monospace';
      ctx.fillText(
        `PROJECT: ${projectName.toUpperCase()}  |  ${model.storeys}-STOREY  |  LIGHTING: ${lightingPreset.replace('_', ' ').toUpperCase()}  |  DATE: ${new Date().toLocaleDateString()}`,
        42,
        74
      );

      // Clean 3D house render viewport
      const imgW = sheetW - 84;
      const imgH = 660;
      ctx.drawImage(srcCanvas, 42, 114, imgW, imgH);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 114, imgW, imgH);

      // Itemized BOQ Table
      const tableY = 804;
      ctx.fillStyle = '#142038';
      ctx.fillRect(42, tableY, imgW, 38);
      ctx.fillStyle = '#F5C542';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('SECTION', 58, tableY + 24);
      ctx.fillText('PRODUCT CODE & DESIGN', 360, tableY + 24);
      ctx.fillText('DIMENSIONS', 820, tableY + 24);
      ctx.fillText('FINISH / GAUGE / BACKING', 1030, tableY + 24);
      ctx.fillText('EST. PKR', 1390, tableY + 24);

      const sf = calibration.scaleFactor || 1;
      if (confirmedSelections.length === 0) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '15px Inter, sans-serif';
        ctx.fillText('Base 3D Exterior Preview — No Mughal Steel items applied yet.', 58, tableY + 66);
      } else {
        confirmedSelections.forEach((sel, idx) => {
          const y = tableY + 38 + idx * rowH;
          ctx.fillStyle = idx % 2 === 0 ? '#0B1324' : '#0F1A2E';
          ctx.fillRect(42, y, imgW, rowH);
          const part = model.editableParts.find((p) => p.id === sel.partId);
          const wFt = (part?.widthFt || 8) * sf;
          const hFt = (part?.heightFt || 6) * sf;
          const gMult = GAUGE_PRICE_MULTIPLIER[sel.steelGauge || '14G'];
          const est = Math.round(Math.max(4, wFt * hFt) * (sel.pricePerSqFt || 2500) * gMult);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = 'bold 14px Inter, sans-serif';
          ctx.fillText((part?.label || sel.category).slice(0, 30), 58, y + 24);
          ctx.fillStyle = '#F5C542';
          ctx.fillText(`${sel.productCode} — ${sel.productName}`.slice(0, 40), 360, y + 24);
          ctx.fillStyle = '#CBD5E1';
          ctx.font = '13px monospace';
          ctx.fillText(`${wFt.toFixed(1)}ft x ${hFt.toFixed(1)}ft`, 820, y + 24);
          const finishLabel = FINISH_COLOR_SWATCHES.find((f) => f.id === (sel.customFinishColor || 'original'))?.label || 'Original';
          const backLabel = BACKING_STYLE_OPTIONS.find((b) => b.id === (sel.backingStyle || 'auto'))?.label || 'Auto';
          ctx.fillText(`${finishLabel} / ${sel.steelGauge || '14G'} / ${backLabel}`, 1030, y + 24);
          ctx.fillStyle = '#34D399';
          ctx.font = 'bold 14px monospace';
          ctx.fillText(`Rs. ${est.toLocaleString()}`, 1390, y + 24);
        });
      }

      // Footer total + disclaimer
      const footY = tableY + 38 + rowsCount * rowH + 18;
      ctx.fillStyle = '#0B1324';
      ctx.fillRect(42, footY, imgW, 64);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '13px monospace';
      const notice = `${model.estimatedSides.length > 0 ? `Estimated views: ${model.estimatedSides.join('/')}  •  ` : ''}${calibration.calibrated ? calibration.note : 'Approximate dimensions — on-site laser verification before fabrication'}`;
      ctx.fillText(notice, 58, footY + 38);
      ctx.fillStyle = '#F5C542';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`TOTAL EST: Rs. ${totalEstimatedPKR.toLocaleString()}`, 1180, footY + 40);
    }

    hiddenOutlines.forEach((o) => {
      o.visible = true;
    });
    renderer.render(scene, camera);

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/\s+/g, '-').toLowerCase()}-mughal-steel-proposal.png`;
    a.click();
    showToast('Downloaded Mughal Steel Branded Architectural Proposal & BOQ Spec Sheet!');
  };

  // Live update powder-coat finish, backing sheet, relief depth, or steel gauge on active 3D selection
  const activePartSelection: PlacedProductSelection | null = selectedPart
    ? previewSelection && previewSelection.partId === selectedPart.id
      ? previewSelection
      : placements[selectedPart.id] || null
    : null;

  const updateActiveSelectionStyle = (patch: Partial<PlacedProductSelection>) => {
    if (!selectedPart || !activePartSelection) return;
    if (previewSelection && previewSelection.partId === selectedPart.id) {
      setPreviewSelection({ ...previewSelection, ...patch, updatedAt: Date.now() });
    } else if (placements[selectedPart.id]) {
      setPlacements((prev) => ({
        ...prev,
        [selectedPart.id]: { ...prev[selectedPart.id], ...patch, updatedAt: Date.now() },
      }));
    }
  };

  // Sync the active powder-coat finish, backing sheet & gauge across ALL customized sections on the house!
  const handleSyncFinishToAllSections = () => {
    if (!activePartSelection) return;
    const keys = Object.keys(placements);
    if (keys.length === 0) return;
    pushHistory();
    setPlacements((prev) => {
      const next: Record<string, PlacedProductSelection> = {};
      for (const k of Object.keys(prev)) {
        next[k] = {
          ...prev[k],
          customFinishColor: activePartSelection.customFinishColor,
          finish: activePartSelection.finish,
          backingStyle: activePartSelection.backingStyle,
          steelGauge: activePartSelection.steelGauge,
          updatedAt: Date.now(),
        };
      }
      return next;
    });
    showToast(`Synced ${activePartSelection.finish} (${activePartSelection.steelGauge || '14G'}) across all ${keys.length} customized sections!`);
  };

  const totalCustomizedSqFt = useMemo(() => {
    if (!model) return 0;
    const sf = calibration.scaleFactor || 1;
    return Object.values(placements)
      .filter((s) => s.confirmed)
      .reduce((sum, sel) => {
        const part = model.editableParts.find((p) => p.id === sel.partId);
        return sum + (part ? Math.max(4, Math.round(part.widthFt * sf * part.heightFt * sf)) : 0);
      }, 0);
  }, [placements, model, calibration.scaleFactor]);

  // =========================================================================
  // CHECKOUT / CART / WHATSAPP INQUIRY BRIDGE (Requires confirmed measurements!)
  // =========================================================================
  const confirmedSelections = useMemo(
    () => Object.values(placements).filter((s) => s.confirmed),
    [placements]
  );

  const totalEstimatedPKR = useMemo(() => {
    if (!model) return 0;
    const sf = calibration.scaleFactor || 1;
    return confirmedSelections.reduce((sum, sel) => {
      const part = model.editableParts.find((p) => p.id === sel.partId);
      if (!part) return sum;
      const area = Math.max(4, part.widthFt * sf * part.heightFt * sf);
      const gaugeMult = GAUGE_PRICE_MULTIPLIER[sel.steelGauge || '14G'];
      return sum + Math.round(area * (sel.pricePerSqFt || 2500) * gaugeMult);
    }, 0);
  }, [confirmedSelections, model, calibration.scaleFactor]);

  const handleSendToCartOrQuote = async (target: 'cart' | 'whatsapp') => {
    if (!model || confirmedSelections.length === 0) {
      showToast('Select at least one section on your 3D house and apply a Mughal Steel product first.');
      return;
    }
    if (!calibration.confirmedForFabrication) {
      showToast('Please tick "Confirm measurements / request site laser verification" before ordering fabrication.');
      return;
    }
    const sf = calibration.scaleFactor || 1;
    const cal = {
      buildingWidthFt: Math.round(model.houseWidthFt * sf),
      buildingDepthFt: Math.round(model.houseDepthFt * sf),
      floorCount: model.storeys,
      floorHeightFt: model.storeyHeightFt,
      referenceMode: calibration.calibrated ? ('known_reference' as const) : ('estimated_preview' as const),
      referenceNote: calibration.note,
    };

    const studioLines = confirmedSelections.map((sel) => {
      const part = model.editableParts.find((p) => p.id === sel.partId)!;
      const foundProd =
        products.find((p) => p.id === sel.productId) ||
        products.find((p) => p.productCode === sel.productCode);
      const matchedProd: Product = foundProd || {
        ...(products[0] || {}),
        id: sel.productId,
        productCode: sel.productCode,
        name: sel.productName,
        slug: sel.productCode.toLowerCase(),
        category: 'Modern Home',
        item: HOUSE_PART_CATEGORY_META[sel.category].label,
        description: sel.productName,
        pricePerSqFt: sel.pricePerSqFt || 2500,
        images: sel.thumbnail ? [sel.thumbnail] : [],
        frontImage: sel.thumbnail,
        materials: [sel.material || 'Mild Steel'],
        finishes: [sel.finish || 'Electrostatic Powder Coat'],
      };
      const wFt = Number((part.widthFt * sf).toFixed(2));
      const hFt = Number((part.heightFt * sf).toFixed(2));
      const gaugeText = sel.steelGauge === '12G' ? '12-Gauge' : sel.steelGauge === '16G' ? '16-Gauge' : '14-Gauge';
      const backingText = BACKING_STYLE_OPTIONS.find((b) => b.id === (sel.backingStyle || 'auto'))?.label || 'Auto';
      return computeStudioLine({
        start: { x: -wFt / 2, y: 0, z: 0 },
        end: { x: wFt / 2, y: 0, z: 0 },
        buildingSide: part.side === 'roof' ? 'front' : part.side,
        surfaceName: part.label,
        product: matchedProd,
        materialName: sel.material,
        gaugeLabel: gaugeText,
        coating: `${sel.finish} • Backing: ${backingText}`,
        heightFt: hFt,
        quantity: 1,
        calibration: cal,
      });
    });

    const saved = await addStudio3DDesign({
      title: projectName,
      customerName: user?.displayName || user?.firstName || 'House Configurator Client',
      customerPhone: user?.phone || 'To be confirmed',
      customerEmail: user?.email || '',
      customerCity: 'Rawalpindi / Islamabad',
      projectCategory: `${model.storeys}-Storey Exterior`,
      calibration: cal,
      scanImages: {},
      lines: studioLines,
      totalItems: studioLines.length,
      totalLines: studioLines.length,
      totalSqFt: studioLines.reduce((a, b) => a + b.areaSqFt, 0),
      totalRunningFt: 0,
      estimatedTotalPKR: totalEstimatedPKR,
      siteInstallation: true,
      status: 'saved',
    });

    if (target === 'cart') {
      addStudio3DDesignToCart(studioLines, saved.designCode, saved.id);
      setCartOpen(true);
      showToast(`Added ${studioLines.length} customized house sections to Cart (${saved.designCode})!`);
    } else {
      let msg = `*MUGHAL STEEL — DESIGN YOUR HOUSE 3D QUOTATION*\nRef: ${saved.designCode}\nHouse: ${projectName} (${model.storeys}-Storey)\nScale: ${calibration.calibrated ? calibration.note : 'Approximate — Site verification requested'}\n\n`;
      confirmedSelections.forEach((sel, idx) => {
        const part = model.editableParts.find((p) => p.id === sel.partId);
        const backingText = BACKING_STYLE_OPTIONS.find((b) => b.id === (sel.backingStyle || 'auto'))?.label || 'Auto';
        msg += `${idx + 1}. ${part?.label}: *${sel.productCode}* — ${sel.productName} | ${sel.steelGauge || '14G'} | ${sel.finish} | Backing: ${backingText} (${formatSpan((part?.widthFt || 8) * sf, calibration.unit, calibration.calibrated)})\n`;
      });
      msg += `\n*Estimated Total:* Rs. ${totalEstimatedPKR.toLocaleString()}`;
      window.open(getWhatsAppUrl(msg), '_blank');
    }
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

  const isBusy =
    jobStage === 'finding_house' ||
    jobStage === 'building_exterior' ||
    jobStage === 'locating_parts' ||
    jobStage === 'opening_design';

  return (
    <div
      ref={wrapperRef}
      className={`space-y-4 ${isFullscreen ? 'fixed inset-0 z-50 bg-[#070C15] p-4 overflow-y-auto' : ''}`}
    >
      {/* Hidden File Inputs (JPG, PNG, WebP) */}
      <input
        ref={frontFileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFrontPhotoInput(f);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraFileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFrontPhotoInput(f);
          e.target.value = '';
        }}
      />
      <input
        ref={extraFileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleExtraSideUpload(f, extraTargetSideRef.current);
          e.target.value = '';
        }}
      />

      {/* ============================================================ */}
      {/* TOP BAR: UPLOAD / TAKE PHOTO / PRIVATE PROJECTS / TRY DEMO   */}
      {/* ============================================================ */}
      <div className="bg-[#0B1324] border border-slate-700/80 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F5C542] text-[#070C15] flex items-center justify-center shrink-0 shadow">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Design Your House — Automatic Photo-to-3D Exterior Configurator
              </h2>
              <p className="text-[11px] text-slate-400">
                Upload one clear front photo showing roofline, ground &amp; full facade. Automatically builds your private editable 3D house.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => frontFileRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#F5C542] hover:brightness-110 disabled:opacity-50 text-[#070C15] text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Your House Photo</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => cameraFileRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-[#142038] border border-slate-700 hover:border-[#F5C542] text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#F5C542]" />
              <span>Take a Photo</span>
            </button>

            <button
              type="button"
              onClick={() => setSavedProjectsOpen((v) => !v)}
              className="px-3 py-2 rounded-xl bg-[#142038] border border-slate-700 hover:border-blue-400 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
              <span>My Projects ({savedProjects.length})</span>
            </button>

            {onSwitchTo2DFallback && (
              <button
                type="button"
                onClick={() => onSwitchTo2DFallback(uploadedPhotoUrl)}
                className="px-3 py-2 rounded-xl bg-[#142038] border border-slate-700 hover:border-emerald-400 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Try on Original Photo (2D Mode)</span>
              </button>
            )}
          </div>
        </div>

        {/* Privacy disclosure & optional extra views when a house photo is loaded */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-300">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={externalAiConsent}
              onChange={(e) => setExternalAiConsent(e.target.checked)}
              className="accent-[#F5C542]"
            />
            <span>
              Allow server-side exterior analysis
              {serverCaps?.visionAiConfigured ? ` (${serverCaps.visionProvider})` : ' (private server structural analysis)'}. Customer houses stay private &amp; are never published publicly.
            </span>
          </label>

          {model && !model.isDemoModel && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase text-slate-400">Refine Coverage:</span>
              {(['left', 'right', 'rear', 'angled'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    extraTargetSideRef.current = side;
                    extraFileRef.current?.click();
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase border cursor-pointer ${
                    extraPhotos[side]
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#121D33] border-slate-700 text-slate-300 hover:border-[#F5C542]'
                  }`}
                >
                  {extraPhotos[side] ? `✓ ${side}` : `+ ${side} photo`}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PRIVATE SAVED PROJECTS DRAWER */}
      {savedProjectsOpen && (
        <div className="bg-[#0B1324] border border-blue-500/40 rounded-2xl p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-blue-300 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Your Private House Projects (Never Published to Public Catalog)</span>
            </span>
            <button type="button" onClick={() => setSavedProjectsOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {savedProjects.length === 0 ? (
            <p className="text-xs text-slate-400">No saved private house projects yet. Upload your house photo to create one automatically.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {savedProjects.map((proj) => (
                <div key={proj.id} className="p-3 rounded-xl bg-[#070D19] border border-slate-800 flex items-center gap-3">
                  {proj.frontPhotoDataUrl && (
                    <img src={proj.frontPhotoDataUrl} alt={proj.name} className="w-14 h-11 rounded object-cover border border-slate-700 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">{proj.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {proj.model.storeys}-Storey • {Object.keys(proj.placements || {}).length} items
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => handleReopenProject(proj)}
                        className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Reopen
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProject(proj.id)}
                        className="px-2 py-0.5 rounded bg-red-600/20 hover:bg-red-600/40 text-red-300 text-[10px] font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* RECONSTRUCTION PROGRESS / QUALITY REJECTION / MULTI-BUILDING */}
      {/* ============================================================ */}
      {isBusy && (
        <div className="bg-[#0B1324] border border-[#F5C542]/50 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <RefreshCw className="w-8 h-8 text-[#F5C542] animate-spin mx-auto" />
          <div>
            <div className="text-sm font-extrabold text-white">
              {jobStage === 'finding_house' && 'Finding the house'}
              {jobStage === 'building_exterior' && 'Building the 3D exterior'}
              {jobStage === 'locating_parts' && 'Locating gates and railings'}
              {jobStage === 'opening_design' && 'Opening your design'}
            </div>
            <p className="text-xs text-slate-400 mt-1">Running server-side architectural exterior reconstruction...</p>
          </div>
          <div className="max-w-md mx-auto w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-[#F5C542] transition-all duration-300" style={{ width: `${jobProgress}%` }} />
          </div>
          <button
            type="button"
            onClick={handleCancelJob}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
          >
            Cancel Generation
          </button>
        </div>
      )}

      {(jobStage === 'failed' || jobStage === 'rejected_quality') && (
        <div className="bg-[#0B1324] border border-red-500/50 rounded-2xl p-5 space-y-3 shadow-xl">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <div className="text-sm font-extrabold text-red-200">
                {jobStage === 'rejected_quality'
                  ? 'Photo Quality Check Failed — Please Retake'
                  : '3D Reconstruction Job Failed'}
              </div>
              <p className="text-xs text-slate-300">{jobError}</p>
              {qualityReport && qualityReport.retakeReasons.length > 0 && (
                <ul className="list-disc list-inside text-xs text-amber-200 space-y-0.5 pt-1">
                  {qualityReport.retakeReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {jobStage === 'failed' && uploadedPhotoUrl && uploadedPixelGrid && (
              <button
                type="button"
                onClick={() =>
                  void runServerReconstruction({
                    photoDataUrl: uploadedPhotoUrl,
                    pixelGrid: uploadedPixelGrid,
                  })
                }
                className="px-4 py-2 rounded-xl bg-[#F5C542] text-[#070C15] text-xs font-extrabold cursor-pointer"
              >
                Retry Reconstruction (Without Re-Uploading)
              </button>
            )}
            <button
              type="button"
              onClick={() => frontFileRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-[#142038] border border-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              Upload Clearer Photo
            </button>
            {onSwitchTo2DFallback && (
              <button
                type="button"
                onClick={() => onSwitchTo2DFallback(uploadedPhotoUrl)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                Use 2D Mode (Try on Original Photo)
              </button>
            )}
          </div>
        </div>
      )}

      {jobStage === 'needs_selection' && uploadedPhotoUrl && qualityReport && (
        <div className="bg-[#0B1324] border border-blue-500/60 rounded-2xl p-5 space-y-3">
          <div className="text-sm font-extrabold text-white">
            Multiple Buildings Detected — Tap Your House to Reconstruct
          </div>
          <div className="relative max-w-2xl mx-auto rounded-xl overflow-hidden border border-slate-700">
            <img src={uploadedPhotoUrl} alt="Select your house" className="w-full h-auto block" />
            {qualityReport.buildingCandidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => {
                  if (uploadedPixelGrid) {
                    void runServerReconstruction({
                      photoDataUrl: uploadedPhotoUrl,
                      pixelGrid: uploadedPixelGrid,
                      selectedBuildingBBox: cand.bbox,
                    });
                  }
                }}
                style={{
                  left: `${cand.bbox.x * 100}%`,
                  top: `${cand.bbox.y * 100}%`,
                  width: `${cand.bbox.w * 100}%`,
                  height: `${cand.bbox.h * 100}%`,
                }}
                className="absolute border-2 border-blue-400 bg-blue-500/20 hover:bg-blue-500/35 flex items-center justify-center cursor-pointer transition"
              >
                <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-extrabold shadow">
                  Tap {cand.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* EMPTY STATE (No Fake Auto-Loaded Sample House!)              */}
      {/* ============================================================ */}
      {!model && !isBusy && jobStage !== 'needs_selection' && (
        <div className="bg-[#0B1324] border border-slate-700/80 rounded-2xl p-8 text-center space-y-5 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5C542]/15 border border-[#F5C542]/50 flex items-center justify-center text-[#F5C542]">
            <Camera className="w-7 h-7" />
          </div>
          <div className="max-w-xl mx-auto space-y-1.5">
            <h3 className="text-lg font-extrabold text-white">Upload One Ordinary Photo of Your House</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Stand across the street and capture the full front from ground to roofline (JPG, PNG, or WebP). Our server automatically builds an editable 3D exterior where every gate, grille, balcony railing, and stair section can be clicked and customized in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => frontFileRef.current?.click()}
              className="px-5 py-3 rounded-xl bg-[#F5C542] hover:brightness-110 text-[#070C15] text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Your House Photo</span>
            </button>
            <button
              type="button"
              onClick={() => cameraFileRef.current?.click()}
              className="px-5 py-3 rounded-xl bg-[#142038] border border-slate-700 hover:border-[#F5C542] text-white text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#F5C542]" />
              <span>Take a Photo</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-center gap-3 text-xs">
            <span className="text-slate-400">Want to explore controls before uploading your house?</span>
            <button
              type="button"
              onClick={() => {
                const demo = buildSampleDemoHouseModel();
                setModel(demo);
                setProjectName('Demo Sample Villa (Try Demo)');
                setProjectId('');
                setUploadedPhotoUrl(null);
                setCleanedFrontTextureUrl(null);
                setPlacements({});
                setSelectedPartId(null);
                showToast('Loaded separate Demo Sample House ("Try Demo"). Upload your own photo for automatic reconstruction.');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#121D33] border border-slate-600 hover:border-[#F5C542] text-slate-200 hover:text-[#F5C542] font-bold cursor-pointer"
            >
              Try Demo
            </button>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ACTIVE 3D HOUSE CONFIGURATOR WORKSPACE                       */}
      {/* ============================================================ */}
      {model && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT 8 COLS: 360° 3D VIEWPORT + TOOL RIBBON */}
          <div className="xl:col-span-8 space-y-3">
            {/* ACTION TOOLBAR */}
            <div className="bg-[#0B1324] border border-slate-700/80 rounded-xl p-2.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(['front', 'left', 'right', 'back', 'top', 'reset'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setCameraView(v)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#142038] hover:bg-[#F5C542] text-slate-200 hover:text-[#070C15] text-[10px] font-extrabold uppercase cursor-pointer transition"
                    >
                      {v === 'reset' ? 'Reset View' : v}
                    </button>
                  ))}
                  {selectedPart && (
                    <button
                      type="button"
                      onClick={() => setCameraView('focus')}
                      title="Smoothly zoom into the selected section"
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600/25 border border-blue-500/60 hover:bg-blue-600 text-blue-200 hover:text-white text-[10px] font-extrabold uppercase flex items-center gap-1 cursor-pointer transition"
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>Focus</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {uploadedPhotoUrl && (
                    <div className="flex bg-[#070D19] border border-slate-700 rounded-lg p-0.5 text-[10px] font-bold">
                      {(
                        [
                          { id: '3d', label: '3D' },
                          { id: 'split', label: 'Compare' },
                          { id: 'original', label: 'Original' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCompareMode(m.id)}
                          className={`px-2 py-1 rounded uppercase cursor-pointer ${
                            compareMode === m.id ? 'bg-[#F5C542] text-[#070C15]' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={historyPast.length === 0}
                    onClick={handleUndo}
                    title="Undo"
                    className="p-1.5 rounded-lg bg-[#142038] border border-slate-700 disabled:opacity-35 text-slate-200 hover:text-[#F5C542] cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={historyFuture.length === 0}
                    onClick={handleRedo}
                    title="Redo"
                    className="p-1.5 rounded-lg bg-[#142038] border border-slate-700 disabled:opacity-35 text-slate-200 hover:text-[#F5C542] cursor-pointer"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDesign}
                    title="Reset Design"
                    className="px-2 py-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-200 hover:text-red-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSavePrivateProject()}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    title="Fullscreen"
                    className="p-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-200 hover:text-[#F5C542] cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* STUDIO SHOWCASE CONTROLS: TIME-OF-DAY LIGHTING, GATE SWING, 360° TURNTABLE & PRO EXPORTS */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/90">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex bg-[#070D19] border border-slate-700 rounded-lg p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setLightingPreset('daylight')}
                      className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer ${
                        lightingPreset === 'daylight' ? 'bg-sky-500 text-[#070C15] font-extrabold' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Sun className="w-3 h-3" />
                      <span>Daylight</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightingPreset('golden_hour')}
                      className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer ${
                        lightingPreset === 'golden_hour' ? 'bg-amber-500 text-[#070C15] font-extrabold' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Sunset className="w-3 h-3" />
                      <span>Golden Hour</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightingPreset('night_showcase')}
                      className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer ${
                        lightingPreset === 'night_showcase' ? 'bg-indigo-500 text-white font-extrabold' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Moon className="w-3 h-3" />
                      <span>Night LED</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setGatesOpen((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold uppercase flex items-center gap-1 border cursor-pointer transition ${
                      gatesOpen
                        ? 'bg-[#F5C542] border-[#F5C542] text-[#070C15]'
                        : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-[#F5C542]'
                    }`}
                  >
                    <DoorOpen className="w-3.5 h-3.5" />
                    <span>{gatesOpen ? 'Close Gate' : 'Open Gate'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTurntableActive((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold uppercase flex items-center gap-1 border cursor-pointer transition ${
                      turntableActive
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-blue-400'
                    }`}
                  >
                    <RotateCw className={`w-3 h-3 ${turntableActive ? 'animate-spin' : ''}`} />
                    <span>360° Orbit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowLandscaping((v) => !v)}
                    title="Toggle driveway landscaping & planters"
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition ${
                      showLandscaping
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                        : 'bg-[#142038] border-slate-700 text-slate-400'
                    }`}
                  >
                    <Trees className="w-3 h-3" />
                    <span>Yard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDimensions3D((v) => !v)}
                    title="Toggle floating 3D CAD dimension badges"
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition ${
                      showDimensions3D
                        ? 'bg-blue-600/20 border-blue-400 text-blue-200'
                        : 'bg-[#142038] border-slate-700 text-slate-400'
                    }`}
                  >
                    <Ruler className="w-3 h-3" />
                    <span>3D Dims</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWallPaintOpen((v) => !v)}
                    title="Preview repainting house exterior walls"
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition ${
                      wallPaintOverride || wallPaintOpen
                        ? 'bg-purple-600/25 border-purple-400 text-purple-200'
                        : 'bg-[#142038] border-slate-700 text-slate-300 hover:border-purple-400'
                    }`}
                  >
                    <Palette className="w-3 h-3" />
                    <span>Wall Paint</span>
                  </button>

                  {confirmedSelections.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBeforeAfter3D((v) => (v === 'after' ? 'before' : 'after'))}
                      title="Compare Base 3D House vs Mughal Steel Customized 3D House"
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold uppercase flex items-center gap-1 border cursor-pointer transition ${
                        beforeAfter3D === 'before'
                          ? 'bg-amber-500 border-amber-300 text-[#070C15]'
                          : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-amber-400'
                      }`}
                    >
                      <Columns className="w-3 h-3" />
                      <span>{beforeAfter3D === 'before' ? 'Viewing Before' : 'Before / After'}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadCleanPreview}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>PNG Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSpecSheetPNG}
                    title="Download Mughal Steel branded 3D proposal & BOQ table"
                    className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-[#F5C542]/60 hover:bg-[#F5C542] text-[#F5C542] hover:text-[#070C15] text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Proposal Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadGLB()}
                    title="Download real binary 3D .GLB file"
                    className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-600 hover:border-blue-400 text-slate-200 hover:text-white text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition"
                  >
                    <Box className="w-3 h-3 text-blue-400" />
                    <span>3D .GLB</span>
                  </button>
                </div>
              </div>

              {/* OPTIONAL HOUSE EXTERIOR WALL PAINT PREVIEW STRIP */}
              {wallPaintOpen && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-[10px]">
                  <span className="font-mono font-bold uppercase text-purple-300">Exterior Wall Paint:</span>
                  {WALL_PAINT_SWATCHES.map((wp) => {
                    const active = wallPaintOverride === wp.id;
                    return (
                      <button
                        key={wp.label}
                        type="button"
                        onClick={() => setWallPaintOverride(wp.id)}
                        className={`px-2 py-1 rounded-md border font-bold flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-purple-600/30 border-purple-400 text-white'
                            : 'bg-[#070D19] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full border border-white/30" style={{ background: wp.hex }} />
                        <span>{wp.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3D VIEWPORT WITH ORIGINAL/3D COMPARISON */}
            <div className={`relative w-full rounded-2xl overflow-hidden border border-slate-700 bg-[#0B1220] shadow-2xl ${isFullscreen ? 'h-[68vh]' : 'h-[470px] sm:h-[550px]'}`}>
              <div ref={canvasMountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing" />

              {/* Original / Split Comparison Overlay */}
              {uploadedPhotoUrl && compareMode !== '3d' && (
                <div
                  className="absolute inset-0 pointer-events-none overflow-hidden"
                  style={{ clipPath: compareMode === 'split' ? `inset(0 ${100 - splitPercent}% 0 0)` : 'none' }}
                >
                  <img src={uploadedPhotoUrl} alt="Original house photo" className="w-full h-full object-cover" />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/75 text-white text-[10px] font-mono font-bold uppercase">
                    Original Photo
                  </span>
                </div>
              )}

              {uploadedPhotoUrl && compareMode === 'split' && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-black/80 px-4 py-1.5 rounded-full border border-white/20 flex items-center gap-2 text-[10px] text-white font-mono">
                  <Columns className="w-3.5 h-3.5 text-[#F5C542]" />
                  <span>Original</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    className="w-32 accent-[#F5C542]"
                  />
                  <span>3D Model</span>
                </div>
              )}

              {/* TOP-LEFT STATUS BADGES (Observed vs Estimated + Approximate Scale + Demo Notice) */}
              <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none z-10">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md border border-[#F5C542]/40 text-[10px] font-mono font-bold text-[#F5C542]">
                    {model.storeys}-Storey • {model.roofShape.replace('_', ' ')} • {model.balconies.length} Balcony
                  </span>
                  {model.estimatedSides.length > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 backdrop-blur-md border border-amber-400/60 text-[10px] font-mono font-bold text-amber-200">
                      Estimated view: {model.estimatedSides.join(', ')}
                    </span>
                  )}
                  <span className={`px-2.5 py-1 rounded-lg backdrop-blur-md border text-[10px] font-mono font-bold ${
                    calibration.calibrated
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-900/80 border-slate-600 text-slate-300'
                  }`}>
                    {calibration.calibrated ? `Calibrated (${calibration.note})` : 'Scale: Approximate'}
                  </span>
                  {model.isDemoModel && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-600/85 text-white text-[10px] font-mono font-extrabold uppercase">
                      Demo Model
                    </span>
                  )}
                  {beforeAfter3D === 'before' && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-[#070C15] text-[10px] font-mono font-extrabold uppercase">
                      BEFORE (BASE HOUSE)
                    </span>
                  )}
                </div>

                {confirmedSelections.length > 0 && (
                  <div className="px-3 py-1 rounded-lg bg-black/80 backdrop-blur-md border border-emerald-500/50 text-[10px] font-mono font-bold text-emerald-300 shadow">
                    {confirmedSelections.length} Item{confirmedSelections.length > 1 ? 's' : ''} • {totalCustomizedSqFt} sq.ft • {formatPrice(totalEstimatedPKR, true)}
                  </div>
                )}
              </div>

              {/* BOTTOM TOOL MODE PROMPT + LIVE HOVER ARCHITECTURAL HUD */}
              <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-10 pointer-events-none">
                <div className="px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11px] text-slate-200">
                  {drawRailingActive
                    ? `Draw Railing: Click points on 3D model (${drawnRailingPoints.length} pts placed)`
                    : calibrateOpen
                    ? `Calibrate Scale: Click 2 points of a known distance (${calibratingPoints.length}/2)`
                    : 'Click or tap any gate, grille, railing or stair to outline in blue & swap designs'}
                </div>
                {hoveredPartId && (() => {
                  const hp = model.editableParts.find((p) => p.id === hoveredPartId);
                  if (!hp) return null;
                  return (
                    <div className="px-3 py-1.5 rounded-full bg-cyan-950/90 backdrop-blur-md border border-cyan-400/70 text-[11px] font-mono font-bold text-cyan-200 shadow-lg">
                      {hp.label} • {(hp.widthFt * calibration.scaleFactor).toFixed(1)}×{(hp.heightFt * calibration.scaleFactor).toFixed(1)}ft
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* PRECISION EDIT TOOLS BAR (Draw Railing, Add Missing Area, Correct Area, Calibrate Scale) */}
            <div className="bg-[#0B1324] border border-slate-700/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCalibrateOpen(false);
                    setDrawRailingActive((v) => !v);
                    setDrawnRailingPoints([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 border cursor-pointer ${
                    drawRailingActive
                      ? 'bg-blue-600 border-blue-400 text-white'
                      : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-blue-400'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>{drawRailingActive ? 'Cancel Draw Railing' : 'Draw Railing'}</span>
                </button>

                {drawRailingActive && (
                  <>
                    <select
                      value={drawRailingCategory}
                      onChange={(e) => setDrawRailingCategory(e.target.value as any)}
                      className="px-2 py-1.5 rounded-lg bg-[#070D19] border border-blue-500 text-white text-xs"
                    >
                      <option value="balcony_railing">Balcony / Terrace Railing</option>
                      <option value="stair_railing">Sloped Staircase Railing</option>
                    </select>
                    <button
                      type="button"
                      disabled={drawnRailingPoints.length < 2}
                      onClick={handleFinishDrawnRailing}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold cursor-pointer"
                    >
                      Finish Railing ({drawnRailingPoints.length} pts) ✓
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setAddAreaOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#142038] border border-slate-700 hover:border-[#F5C542] text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F5C542]" />
                  <span>Add Missing Area</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedPart}
                  onClick={() => setCorrectAreaOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#142038] border border-slate-700 disabled:opacity-40 hover:border-[#F5C542] text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#F5C542]" />
                  <span>Correct Area</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDrawRailingActive(false);
                    setCalibrateOpen((v) => !v);
                    setCalibratingPoints([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 border cursor-pointer ${
                    calibrateOpen
                      ? 'bg-cyan-500 text-[#070D19] border-cyan-300'
                      : 'bg-[#142038] border-slate-700 text-cyan-200 hover:border-cyan-400'
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>Calibrate Scale</span>
                </button>
              </div>

              <span className="text-[10px] font-mono text-slate-400">{model.engineLabel}</span>
            </div>

            {/* OPTIONAL PANELS: ADD AREA / CORRECT AREA / SCALE CALIBRATION */}
            {addAreaOpen && (
              <div className="p-3.5 rounded-xl bg-[#0B1324] border border-[#F5C542]/50 flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-bold text-[#F5C542]">Add product area:</span>
                <select
                  value={newAreaCategory}
                  onChange={(e) => setNewAreaCategory(e.target.value as HousePartCategory)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#070D19] border border-slate-700 text-white"
                >
                  {(Object.keys(HOUSE_PART_CATEGORY_META) as HousePartCategory[]).map((cat) => (
                    <option key={cat} value={cat}>{HOUSE_PART_CATEGORY_META[cat].label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddMissingArea}
                  className="px-3.5 py-1.5 rounded-lg bg-[#F5C542] text-[#070D19] font-extrabold cursor-pointer"
                >
                  Add to 3D House
                </button>
              </div>
            )}

            {correctAreaOpen && selectedPart && (
              <div className="p-3.5 rounded-xl bg-[#0B1324] border border-blue-500/60 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-blue-300 uppercase">Correct Area: {selectedPart.label}</span>
                  <button type="button" onClick={() => setCorrectAreaOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Category</label>
                    <select
                      value={selectedPart.category}
                      onChange={(e) => updateSelectedPartGeometry({ category: e.target.value as HousePartCategory })}
                      className="w-full px-2 py-1 rounded bg-[#070D19] border border-slate-700 text-white text-[11px]"
                    >
                      {(Object.keys(HOUSE_PART_CATEGORY_META) as HousePartCategory[]).map((cat) => (
                        <option key={cat} value={cat}>{HOUSE_PART_CATEGORY_META[cat].shortLabel}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Width (ft)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="2"
                      max="40"
                      value={selectedPart.widthFt}
                      onChange={(e) => updateSelectedPartGeometry({ widthFt: Math.max(2, Number(e.target.value) || 4) })}
                      className="w-full px-2 py-1 rounded bg-[#070D19] border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Height (ft)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="2"
                      max="25"
                      value={selectedPart.heightFt}
                      onChange={(e) => updateSelectedPartGeometry({ heightFt: Math.max(2, Number(e.target.value) || 4) })}
                      className="w-full px-2 py-1 rounded bg-[#070D19] border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Left/Right (X)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={selectedPart.position.x}
                      onChange={(e) =>
                        updateSelectedPartGeometry({
                          position: { ...selectedPart.position, x: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2 py-1 rounded bg-[#070D19] border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Height Pos (Y)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={selectedPart.position.y}
                      onChange={(e) =>
                        updateSelectedPartGeometry({
                          position: { ...selectedPart.position, y: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2 py-1 rounded bg-[#070D19] border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {calibrateOpen && (
              <div className="p-3.5 rounded-xl bg-cyan-950/50 border border-cyan-500/50 flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-bold text-cyan-200">
                  2-Point Scale Calibration ({calibratingPoints.length}/2 points marked on 3D house):
                </span>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  value={calibDistanceInput}
                  onChange={(e) => setCalibDistanceInput(e.target.value)}
                  className="w-20 px-2 py-1 rounded bg-[#070D19] border border-cyan-400 text-white font-mono"
                />
                <select
                  value={calibration.unit}
                  onChange={(e) => setCalibration((c) => ({ ...c, unit: e.target.value as MeasurementUnit }))}
                  className="px-2 py-1 rounded bg-[#070D19] border border-cyan-400 text-white font-mono"
                >
                  <option value="ft">ft</option>
                  <option value="m">m</option>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                </select>
                <button
                  type="button"
                  disabled={calibratingPoints.length !== 2}
                  onClick={handleApplyScaleCalibration}
                  className="px-3 py-1 rounded-lg bg-cyan-400 disabled:opacity-40 text-[#070D19] font-extrabold cursor-pointer"
                >
                  Apply Calibration ✓
                </button>
              </div>
            )}

            {/* SELECTABLE SECTIONS QUICK CHIPS */}
            <div className="bg-[#0B1324] border border-slate-700/80 rounded-xl p-3 space-y-2">
              <div className="text-[10px] font-mono uppercase text-slate-400 font-bold flex items-center justify-between">
                <span>Detected Editable Sections ({model.editableParts.length}) — Click Any to Outline in Blue</span>
                <span>{confirmedSelections.length} customized</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {model.editableParts.map((part) => {
                  const isSel = selectedPartId === part.id;
                  const placed = placements[part.id];
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => {
                        setSelectedPartId(part.id);
                        setPreviewSelection(null);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                        isSel
                          ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/30'
                          : placed
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#121D33] border-slate-700 text-slate-300 hover:border-blue-400'
                      }`}
                    >
                      <span>{part.label}</span>
                      {placed && <span className="px-1 rounded bg-emerald-500/30 text-emerald-200 text-[9px] font-mono">3D ✓</span>}
                      {part.needsReview && <span className="px-1 rounded bg-amber-500 text-black text-[9px]">Review</span>}
                      {!part.observed && <span className="text-[9px] text-amber-300">(Est.)</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ============================================================ */}
            {/* 3-STEP WEBSITE CATALOG -> AUTOMATIC 3D MODEL CONVERTER       */}
            {/* Step 1: Category -> Step 2: Product Type -> Step 3: Item     */}
            {/* ============================================================ */}
            <div className="bg-[#0B1324] border border-[#F5C542]/45 rounded-2xl p-4 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#F5C542]/15 border border-[#F5C542]/50 text-[#F5C542] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-white tracking-tight">
                      Website Items → Auto 3D Model Converter
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Select Category → Product Type → Item from Mughal Steel catalog. Every item auto-converts into a real 3D model on your house!
                    </p>
                  </div>
                </div>

                {selectedPart && (
                  <label className="flex items-center gap-1.5 text-[10px] font-mono text-blue-300 bg-blue-950/50 border border-blue-500/40 px-2.5 py-1.5 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lockToSelectedSection}
                      onChange={(e) => setLockToSelectedSection(e.target.checked)}
                      className="accent-blue-500"
                    />
                    <span>Place on selected: {selectedPart.label}</span>
                  </label>
                )}
              </div>

              {/* STEP 1: SELECT CATEGORY */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#F5C542] font-bold">
                  Step 1 — Select Category ({catalogCategoryOptions.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogCategory('All');
                      setCatalogProductType('All');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      catalogCategory === 'All'
                        ? 'bg-[#F5C542] border-[#F5C542] text-[#070C15] shadow'
                        : 'bg-[#121D33] border-slate-700 text-slate-300 hover:border-[#F5C542]/70'
                    }`}
                  >
                    All Categories
                  </button>
                  {catalogCategoryOptions.map((cat) => {
                    const count = allWebsiteCatalogChoices.filter((c) => c.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCatalogCategory(cat);
                          setCatalogProductType('All');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                          catalogCategory === cat
                            ? 'bg-[#F5C542] border-[#F5C542] text-[#070C15] shadow'
                            : 'bg-[#121D33] border-slate-700 text-slate-300 hover:border-[#F5C542]/70'
                        }`}
                      >
                        <span>{cat}</span>
                        <span className={`text-[9px] font-mono px-1 rounded ${catalogCategory === cat ? 'bg-black/15 text-[#070C15]' : 'bg-black/35 text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 2: SELECT PRODUCT / SUBCATEGORY */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-blue-300 font-bold">
                  Step 2 — Select Product Type ({catalogProductTypeOptions.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatalogProductType('All')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      catalogProductType === 'All'
                        ? 'bg-blue-600 border-blue-400 text-white shadow'
                        : 'bg-[#121D33] border-slate-700 text-slate-300 hover:border-blue-400'
                    }`}
                  >
                    All Products
                  </button>
                  {catalogProductTypeOptions.map((ptype) => {
                    const count = allWebsiteCatalogChoices.filter(
                      (c) => (catalogCategory === 'All' || c.category === catalogCategory) && c.itemType === ptype
                    ).length;
                    return (
                      <button
                        key={ptype}
                        type="button"
                        onClick={() => setCatalogProductType(ptype)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                          catalogProductType === ptype
                            ? 'bg-blue-600 border-blue-400 text-white shadow'
                            : 'bg-[#121D33] border-slate-700 text-slate-300 hover:border-blue-400'
                        }`}
                      >
                        <span>{ptype}</span>
                        <span className={`text-[9px] font-mono px-1 rounded ${catalogProductType === ptype ? 'bg-black/25 text-white' : 'bg-black/35 text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 3: SELECT ITEM -> CONVERT TO 3D MODEL ON HOUSE */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 font-bold">
                    Step 3 — Select Item to Convert to 3D ({filteredCatalogItems.length} designs)
                  </div>
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search code or item name (e.g. MFG, CNC, Glass)..."
                    className="w-full sm:w-64 px-3 py-1.5 rounded-lg bg-[#070D19] border border-slate-700 focus:border-[#F5C542] text-xs text-white outline-none"
                  />
                </div>

                {filteredCatalogItems.length === 0 ? (
                  <div className="p-5 rounded-xl bg-[#070D19] border border-dashed border-slate-700 text-center text-xs text-slate-400">
                    No website items match this filter. Try switching Category or clearing search.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {filteredCatalogItems.map((choice) => {
                      const isPreviewing = previewSelection?.productId === choice.productId && previewSelection?.productName === choice.name;
                      const isAppliedSomewhere = Object.values(placements).some(
                        (p) => p.confirmed && p.productId === choice.productId && p.productName === choice.name
                      );
                      const targetMeta = HOUSE_PART_CATEGORY_META[choice.inferredPartCategory];
                      return (
                        <div
                          key={choice.uid}
                          onClick={() => handleSelectWebsiteItemFor3D(choice, 'preview')}
                          className={`group rounded-xl border p-2 transition cursor-pointer flex flex-col gap-1.5 ${
                            isPreviewing
                              ? 'bg-blue-600/20 border-blue-400 ring-1 ring-blue-400'
                              : isAppliedSomewhere
                              ? 'bg-emerald-500/15 border-emerald-400'
                              : 'bg-[#070D19] border-slate-800 hover:border-[#F5C542]/70'
                          }`}
                        >
                          <div className="relative w-full h-24 rounded-lg overflow-hidden bg-black border border-slate-800">
                            {choice.thumbnail ? (
                              <img
                                src={choice.thumbnail}
                                alt={choice.name}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500 font-mono">
                                3D STEEL
                              </div>
                            )}
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 border border-[#F5C542]/60 text-[#F5C542] text-[9px] font-mono font-bold">
                              {choice.isLiveAdmin ? 'Live 3D' : '3D Ready'}
                            </span>
                            {isAppliedSomewhere && (
                              <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-mono font-bold">
                                Applied ✓
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-mono font-bold text-[#F5C542] truncate">
                                {choice.productCode}
                              </span>
                              <span className="text-[9px] text-slate-400 truncate">{targetMeta.shortLabel}</span>
                            </div>
                            <div className="text-[11px] font-bold text-white line-clamp-1">{choice.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              Rs. {(choice.pricePerSqFt || 2500).toLocaleString()}/sq.ft
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectWebsiteItemFor3D(choice, 'apply');
                            }}
                            className="w-full py-1.5 rounded-lg bg-[#F5C542] hover:brightness-110 text-[#070C15] text-[10px] font-extrabold uppercase tracking-wide flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Box className="w-3 h-3" />
                            <span>Add in 3D</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT 4 COLS: DESKTOP SIDEBAR / MOBILE BOTTOM PANEL FOR SELECTED SECTION & QUOTE */}
          <div className="xl:col-span-4 space-y-4">
            <div className="bg-[#0B1324] border border-slate-700/80 rounded-2xl p-4 space-y-4 shadow-xl">
              {selectedPart ? (
                <>
                  <div className="border-b border-slate-800 pb-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-blue-600/25 border border-blue-500/60 text-blue-300 text-[10px] font-mono font-bold uppercase">
                        Selected (Blue Outline)
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveFromSelectedPart}
                        className="text-[11px] text-red-300 hover:text-red-200 flex items-center gap-1 font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                    <h3 className="text-sm font-extrabold text-white">{selectedPart.label}</h3>
                    <div className="text-[11px] font-mono text-slate-400">
                      Span: {formatSpan(selectedPart.widthFt * calibration.scaleFactor, calibration.unit, calibration.calibrated)} ×{' '}
                      {formatSpan(selectedPart.heightFt * calibration.scaleFactor, calibration.unit, calibration.calibrated)} •{' '}
                      {selectedPart.observed ? 'Observed' : 'Estimated view'}
                    </div>
                  </div>

                  {/* Preview Apply / Cancel Bar */}
                  {previewSelection && (
                    <div className="p-3 rounded-xl bg-blue-600/15 border border-blue-500/60 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-blue-200">
                          Previewing: {previewSelection.productCode} — {previewSelection.productName}
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[9px] font-mono font-bold shrink-0">
                          3D Converted ✓
                        </span>
                      </div>
                      {previewSelection.fitWarning && (
                        <div className="p-2 rounded bg-amber-500/20 border border-amber-500/50 text-[11px] text-amber-200 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{previewSelection.fitWarning}</span>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleApplyProduct}
                          className="flex-1 py-2 rounded-lg bg-[#F5C542] text-[#070D19] text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Apply Design</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelPreview}
                          className="px-3 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* LIVE 3D STEEL FINISH, BACKING SHEET, GAUGE & RELIEF STUDIO */}
                  {activePartSelection && (
                    <div className="p-3 rounded-xl bg-[#070D19] border border-[#F5C542]/40 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold uppercase text-[#F5C542] flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5" />
                          <span>Live 3D Steel Finish &amp; Backing</span>
                        </span>
                        <span className="text-[10px] font-mono text-emerald-300">
                          {activePartSelection.steelGauge || '14G'}
                        </span>
                      </div>

                      {/* Powder-Coat Color Swatches */}
                      <div className="space-y-1">
                        <div className="text-[10px] text-slate-400">Powder-Coat Finish Color</div>
                        <div className="flex flex-wrap gap-1.5">
                          {FINISH_COLOR_SWATCHES.map((sw) => {
                            const active = (activePartSelection.customFinishColor || 'original') === sw.id;
                            return (
                              <button
                                key={sw.id}
                                type="button"
                                title={sw.label}
                                onClick={() =>
                                  updateActiveSelectionStyle({
                                    customFinishColor: sw.id,
                                    finish: sw.id === 'original' ? activePartSelection.finish : `${sw.label} Powder Coat`,
                                  })
                                }
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer transition ${
                                  active
                                    ? 'bg-blue-600/25 border-[#F5C542] text-white'
                                    : 'bg-[#0B1324] border-slate-700 text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                                  style={{ background: sw.hex }}
                                />
                                <span>{sw.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Backing Sheet Behind Ironwork / CNC */}
                      <div className="space-y-1">
                        <div className="text-[10px] text-slate-400">Backing Sheet / Cutout Mode</div>
                        <div className="flex flex-wrap gap-1">
                          {BACKING_STYLE_OPTIONS.map((bk) => {
                            const active = (activePartSelection.backingStyle || 'auto') === bk.id;
                            return (
                              <button
                                key={bk.id}
                                type="button"
                                onClick={() => updateActiveSelectionStyle({ backingStyle: bk.id })}
                                className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer transition ${
                                  active
                                    ? 'bg-[#F5C542] border-[#F5C542] text-[#070C15]'
                                    : 'bg-[#0B1324] border-slate-700 text-slate-300 hover:border-[#F5C542]/60'
                                }`}
                              >
                                {bk.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Steel Gauge & 3D Emboss Relief Depth */}
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80">
                        <div className="space-y-1">
                          <div className="text-[10px] text-slate-400">Steel Gauge</div>
                          <div className="flex gap-1">
                            {(['16G', '14G', '12G'] as const).map((g) => {
                              const active = (activePartSelection.steelGauge || '14G') === g;
                              return (
                                <button
                                  key={g}
                                  type="button"
                                  onClick={() => updateActiveSelectionStyle({ steelGauge: g })}
                                  className={`flex-1 py-1 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                                    active
                                      ? 'bg-emerald-600 border-emerald-400 text-white'
                                      : 'bg-[#0B1324] border-slate-700 text-slate-300'
                                  }`}
                                >
                                  {g}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>3D Relief</span>
                            <span className="font-mono text-[#F5C542]">{(activePartSelection.reliefDepth ?? 1.0).toFixed(1)}×</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={1.8}
                            step={0.1}
                            value={activePartSelection.reliefDepth ?? 1.0}
                            onChange={(e) => updateActiveSelectionStyle({ reliefDepth: Number(e.target.value) })}
                            className="w-full accent-[#F5C542]"
                          />
                        </div>
                      </div>

                      {confirmedSelections.length >= 2 && (
                        <button
                          type="button"
                          onClick={handleSyncFinishToAllSections}
                          className="w-full py-1.5 rounded-lg bg-[#142038] hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <Sparkles className="w-3 h-3 text-[#F5C542]" />
                          <span>Sync Finish &amp; Gauge to All {confirmedSelections.length} Sections</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Compatible Products Grid */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase text-slate-300">
                      Compatible {HOUSE_PART_CATEGORY_META[selectedPart.category].label}s ({compatibleProducts.length})
                    </div>
                    <div className="grid grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
                      {compatibleProducts.map((prod) => {
                        const isPreviewing = previewSelection?.productId === prod.productId && previewSelection?.productName === prod.name;
                        const isApplied = placements[selectedPart.id]?.productId === prod.productId && placements[selectedPart.id]?.productName === prod.name && !previewSelection;
                        return (
                          <button
                            key={prod.uid}
                            type="button"
                            onClick={() => handlePreviewProduct(prod)}
                            className={`p-2 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1.5 ${
                              isPreviewing
                                ? 'bg-blue-600/20 border-blue-400 ring-1 ring-blue-400'
                                : isApplied
                                ? 'bg-emerald-500/15 border-emerald-400'
                                : 'bg-[#070D19] border-slate-800 hover:border-[#F5C542]/60'
                            }`}
                          >
                            <img
                              src={prod.thumbnail || ''}
                              alt={prod.name}
                              className="w-full h-20 rounded-lg object-cover bg-black border border-slate-800"
                            />
                            <div className="min-w-0">
                              <div className="text-[10px] font-mono font-bold text-[#F5C542]">{prod.productCode}</div>
                              <div className="text-[11px] font-bold text-white line-clamp-1">{prod.name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                Rs. {(prod.pricePerSqFt || 2500).toLocaleString()}/sq.ft
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-[#070D19] border border-dashed border-slate-700 text-center space-y-2">
                  <Sparkles className="w-6 h-6 text-blue-400 mx-auto" />
                  <div className="text-xs font-bold text-white">Click Any Section on Your 3D House</div>
                  <p className="text-[11px] text-slate-400">
                    Tap the main gate, window grille, boundary insert, balcony railing, or side stairs to outline it in blue and preview compatible Mughal Steel designs in place.
                  </p>
                </div>
              )}

              {/* SUMMARY + FABRICATION CONFIRMATION + CART / WHATSAPP */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-bold">Applied Products ({confirmedSelections.length})</span>
                  <span className="font-mono font-extrabold text-[#F5C542]">
                    {formatPrice(totalEstimatedPKR, true)}
                  </span>
                </div>

                {confirmedSelections.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {confirmedSelections.map((sel) => {
                      const part = model.editableParts.find((p) => p.id === sel.partId);
                      return (
                        <div
                          key={sel.partId}
                          onClick={() => setSelectedPartId(sel.partId)}
                          className="p-2 rounded-lg bg-[#070D19] border border-slate-800 hover:border-blue-500 flex items-center justify-between gap-2 text-[11px] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{part?.label}</div>
                            <div className="text-[10px] text-[#F5C542] font-mono truncate">
                              {sel.productCode} — {sel.productName}
                            </div>
                          </div>
                          <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                      );
                    })}
                  </div>
                )}

                <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer bg-[#070D19] p-2.5 rounded-lg border border-slate-800">
                  <input
                    type="checkbox"
                    checked={calibration.confirmedForFabrication}
                    onChange={(e) =>
                      setCalibration((c) => ({ ...c, confirmedForFabrication: e.target.checked }))
                    }
                    className="mt-0.5 accent-[#F5C542]"
                  />
                  <span>
                    I confirm these dimensions (or request Mughal Steel on-site laser verification) before fabrication.
                  </span>
                </label>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSendToCartOrQuote('cart')}
                    className="w-full py-2.5 rounded-xl bg-[#F5C542] hover:brightness-110 text-[#070C15] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>Add Customized House to Cart</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendToCartOrQuote('whatsapp')}
                    className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send House Design on WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
