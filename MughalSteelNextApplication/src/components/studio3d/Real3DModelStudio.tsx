'use client';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Upload, Camera, Box, Sparkles, Download, Rotate3d, Layers, Cpu, Key,
  Maximize2, Minimize2, CheckCircle2, AlertCircle, Sliders, Eye, Grid,
  RefreshCw, FileBox, ShieldCheck, ShoppingCart,
} from 'lucide-react';
import {
  buildSolidWatertight3DMesh,
  estimateRealPhotoDepth,
  type DepthEstimationResult,
} from '../../utils/realPhotoMeshEngine';

type ShadingMode = 'pbr' | 'clay' | 'steel_gold' | 'wireframe';
type CloudProvider = 'fal' | 'tripo' | 'meshy';

export interface Real3DModelQuotePayload {
  title: string;
  widthFt: number;
  heightFt: number;
  depthFt: number;
  triangles: number;
  engineLabel: string;
}

interface Real3DModelStudioProps {
  activeProductLabel: string;
  activeRatePerSqFt: number;
  onApplyToQuote: (payload: Real3DModelQuotePayload) => void;
}

const SAMPLE_PHOTOS = [
  {
    id: 'gate-cnc',
    label: 'Modern House & Gate',
    widthFt: 14,
    heightFt: 8,
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=85',
  },
  {
    id: 'villa-arch',
    label: 'Luxury Villa Facade',
    widthFt: 35,
    heightFt: 24,
    url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=85',
  },
  {
    id: 'stair-balcony',
    label: 'Architectural Interior & Stairs',
    widthFt: 12,
    heightFt: 11,
    url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=85',
  },
];

function disposeThreeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      std.map?.dispose();
      std.normalMap?.dispose();
      std.roughnessMap?.dispose();
      std.metalnessMap?.dispose();
      m.dispose();
    }
  });
}

function measureModelGeometry(root: THREE.Object3D): {
  vertices: number;
  triangles: number;
  meshes: number;
  size: THREE.Vector3;
} {
  let vertices = 0;
  let triangles = 0;
  let meshes = 0;
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      meshes += 1;
      const pos = m.geometry.getAttribute('position');
      if (pos) vertices += pos.count;
      if (m.geometry.index) triangles += Math.floor(m.geometry.index.count / 3);
      else if (pos) triangles += Math.floor(pos.count / 3);
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  return { vertices, triangles, meshes, size };
}

function normalizeModelToStudioStage(root: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = 3.8 / maxDim;
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;
  root.updateMatrixWorld(true);
}

async function urlToCompressedDataUrl(src: string, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(64, Math.round((img.naturalWidth || 512) * scale));
      const h = Math.max(64, Math.round((img.naturalHeight || 512) * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable.'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => reject(new Error('Could not load source image.'));
    img.src = src;
  });
}

export const Real3DModelStudio: React.FC<Real3DModelStudioProps> = ({
  activeProductLabel,
  activeRatePerSqFt,
  onApplyToQuote,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);

  // Three.js scene refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const originalMaterialsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
  const autoRotateRef = useRef<boolean>(false);

  // Source photo & depth state
  const [sourcePhotoUrl, setSourcePhotoUrl] = useState<string | null>(null);
  const [modelTitle, setModelTitle] = useState<string>('Custom 3D Model');
  const [depthResult, setDepthResult] = useState<DepthEstimationResult | null>(null);

  // Real 3D sculpt controls (for Browser Neural Depth 3D mesh)
  const [reliefDepth, setReliefDepth] = useState<number>(0.72);
  const [solidThickness, setSolidThickness] = useState<number>(0.26);
  const [backgroundCutoff, setBackgroundCutoff] = useState<number>(0.1);
  const [sculptBackFace, setSculptBackFace] = useState<boolean>(true);
  const [meshResolution, setMeshResolution] = useState<number>(164);

  // Viewer & Shading state
  const [shadingMode, setShadingMode] = useState<ShadingMode>('pbr');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [modelSourceType, setModelSourceType] = useState<'none' | 'neural_mesh' | 'cloud_glb' | 'uploaded_glb'>('none');
  const [engineBadge, setEngineBadge] = useState<string>('No 3D Model Loaded');
  const [modelStats, setModelStats] = useState<{ vertices: number; triangles: number; meshes: number; ratioText: string } | null>(null);

  // Real-world fabrication dimensions (linked to quote/cart)
  const [realWidthFt, setRealWidthFt] = useState<number>(12);
  const [realHeightFt, setRealHeightFt] = useState<number>(8);
  const [realDepthFt, setRealDepthFt] = useState<number>(1.5);

  // Generation progress & error state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [progressLabel, setProgressLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lastCloudGlbProxyUrl, setLastCloudGlbProxyUrl] = useState<string | null>(null);

  // Cloud 360° AI API (.GLB) configuration state
  const [serverProviders, setServerProviders] = useState<{ fal: boolean; tripo: boolean; meshy: boolean }>({
    fal: false,
    tripo: false,
    meshy: false,
  });
  const [selectedProvider, setSelectedProvider] = useState<CloudProvider>('fal');
  const [showKeyPanel, setShowKeyPanel] = useState<boolean>(false);
  const [customApiKey, setCustomApiKey] = useState<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  }, []);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  // Check which server-side 360° AI 3D keys are configured on Vercel
  useEffect(() => {
    fetch('/api/generate-3d?action=providers')
      .then((r) => r.json())
      .then((d) => {
        if (d?.configured) {
          setServerProviders(d.configured);
          if (d.configured.tripo) setSelectedProvider('tripo');
          else if (d.configured.fal) setSelectedProvider('fal');
          else if (d.configured.meshy) setSelectedProvider('meshy');
        }
      })
      .catch(() => {});
  }, []);

  // Initialize Real Three.js PBR Studio Viewport (RoomEnvironment IBL + Shadows + OrbitControls)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 840;
    const height = mount.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070C17');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 120);
    camera.position.set(2.8, 2.2, 5.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Real PBR Studio Environment reflections (crucial for realistic steel/gold/glass .GLB models!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // Balanced 3-point studio lighting
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#0F172A', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFFBEB', 1.6);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60A5FA', 0.75);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Architectural studio floor grid + shadow catcher
    const grid = new THREE.GridHelper(14, 28, '#334155', '#1E293B');
    grid.position.y = -0.002;
    scene.add(grid);

    const floorGeo = new THREE.CircleGeometry(7, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.35 });
    const shadowFloor = new THREE.Mesh(floorGeo, floorMat);
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const holder = new THREE.Group();
    holder.name = 'StudioModelHolder';
    scene.add(holder);
    modelHolderRef.current = holder;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 1.4, 0);
    controls.minDistance = 1.2;
    controls.maxDistance = 18;
    controls.autoRotateSpeed = 1.6;
    controls.update();
    controlsRef.current = controls;

    const ro = new ResizeObserver(() => {
      if (!mount || !rendererRef.current || !cameraRef.current) return;
      const w = mount.clientWidth || 840;
      const h = mount.clientHeight || 540;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    });
    ro.observe(mount);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposeThreeTree(holder);
      renderer.dispose();
    };
  }, []);

  // Apply Shading Mode (Photorealistic PBR / Clay Sculpt / Mughal Steel Gold / Wireframe Topology)
  const applyShadingToCurrentModel = useCallback((mode: ShadingMode) => {
    const holder = modelHolderRef.current;
    if (!holder) return;

    holder.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const orig = originalMaterialsRef.current.get(m);
      if (!orig) return;

      if (mode === 'pbr') {
        m.material = orig;
      } else if (mode === 'clay') {
        m.material = new THREE.MeshStandardMaterial({
          color: '#CBD5E1',
          roughness: 0.72,
          metalness: 0.06,
          side: THREE.DoubleSide,
        });
      } else if (mode === 'steel_gold') {
        m.material = new THREE.MeshStandardMaterial({
          color: '#D4AF37',
          roughness: 0.24,
          metalness: 0.88,
          side: THREE.DoubleSide,
        });
      } else if (mode === 'wireframe') {
        m.material = new THREE.MeshStandardMaterial({
          color: '#FACC15',
          emissive: '#92400E',
          emissiveIntensity: 0.35,
          roughness: 0.4,
          metalness: 0.5,
          wireframe: true,
        });
      }
    });
  }, []);

  useEffect(() => {
    applyShadingToCurrentModel(shadingMode);
  }, [shadingMode, applyShadingToCurrentModel]);

  // Mount any real THREE.Object3D (GLTF scene OR Neural Solid 3D Mesh) onto the studio stage
  const mountReal3DObject = useCallback(
    (
      object: THREE.Object3D,
      sourceKind: 'neural_mesh' | 'cloud_glb' | 'uploaded_glb',
      badge: string
    ) => {
      const holder = modelHolderRef.current;
      const cam = cameraRef.current;
      const controls = controlsRef.current;
      if (!holder) return;

      disposeThreeTree(holder);
      while (holder.children.length > 0) holder.remove(holder.children[0]);
      originalMaterialsRef.current.clear();

      normalizeModelToStudioStage(object);
      object.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          originalMaterialsRef.current.set(m, m.material);
        }
      });

      holder.add(object);
      const metrics = measureModelGeometry(object);
      const maxAxis = Math.max(metrics.size.x, metrics.size.y, 0.1);
      const wRatio = metrics.size.x / maxAxis;
      const hRatio = metrics.size.y / maxAxis;
      const dRatio = metrics.size.z / maxAxis;

      setModelSourceType(sourceKind);
      setEngineBadge(badge);
      setModelStats({
        vertices: metrics.vertices,
        triangles: metrics.triangles,
        meshes: metrics.meshes,
        ratioText: `${wRatio.toFixed(2)}W × ${hRatio.toFixed(2)}H × ${dRatio.toFixed(2)}D`,
      });
      setShadingMode('pbr');

      // Frame camera cleanly on the centered 3D object
      if (cam && controls) {
        const centerY = Math.max(0.8, metrics.size.y * 0.5);
        controls.target.set(0, centerY, 0);
        cam.position.set(2.6, centerY + 0.9, 5.2);
        controls.update();
      }
    },
    []
  );

  // Camera angle presets
  const setCameraPreset = (preset: 'front' | 'back' | 'left' | 'right' | 'iso') => {
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;
    const y = controls.target.y || 1.4;
    if (preset === 'front') cam.position.set(0, y + 0.25, 5.6);
    else if (preset === 'back') cam.position.set(0, y + 0.25, -5.6);
    else if (preset === 'left') cam.position.set(-5.6, y + 0.25, 0);
    else if (preset === 'right') cam.position.set(5.6, y + 0.25, 0);
    else cam.position.set(3.2, y + 1.3, 4.8);
    controls.update();
  };

  // ===========================================================================
  // WORKFLOW 1: Real Browser Neural AI Depth-Anything-V2 -> Watertight 3D Mesh
  // ===========================================================================
  const generateBrowserNeural3DMesh = useCallback(
    async (photoSrc: string, titleOverride?: string) => {
      setErrorMsg(null);
      setIsGenerating(true);
      setProgressPct(8);
      setProgressLabel('Preparing high-resolution source photo...');
      setLastCloudGlbProxyUrl(null);

      try {
        const compressed = photoSrc.startsWith('data:') ? photoSrc : await urlToCompressedDataUrl(photoSrc, 1024);
        setSourcePhotoUrl(compressed);
        if (titleOverride) setModelTitle(titleOverride);

        const depth = await estimateRealPhotoDepth(compressed, (label, pct) => {
          setProgressLabel(label);
          setProgressPct(pct);
        });
        setDepthResult(depth);

        setProgressLabel('Sculpting solid 60,000+ triangle watertight 3D mesh...');
        setProgressPct(96);

        const { group } = await buildSolidWatertight3DMesh(compressed, depth, {
          resolution: meshResolution,
          reliefDepth,
          solidThickness,
          backgroundCutoff,
          sculptBackFace,
        });

        mountReal3DObject(group, 'neural_mesh', depth.engineLabel);
        setProgressPct(100);
        showToast(
          `Real 3D Solid Mesh built (${depth.engine === 'neural_depth_anything_v2' ? 'Depth-Anything-V2 AI' : 'Structural Depth'})! Rotate 360° or switch to Clay/Wireframe to inspect.`
        );
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to build 3D mesh from photo.');
      } finally {
        setIsGenerating(false);
      }
    },
    [backgroundCutoff, meshResolution, mountReal3DObject, reliefDepth, sculptBackFace, showToast, solidThickness]
  );

  // Live rebuild when user adjusts 3D Depth Relief / Thickness / Background Cutoff sliders!
  useEffect(() => {
    if (modelSourceType !== 'neural_mesh' || !sourcePhotoUrl || !depthResult || isGenerating) return;
    const timer = window.setTimeout(async () => {
      try {
        const { group } = await buildSolidWatertight3DMesh(sourcePhotoUrl, depthResult, {
          resolution: meshResolution,
          reliefDepth,
          solidThickness,
          backgroundCutoff,
          sculptBackFace,
        });
        mountReal3DObject(group, 'neural_mesh', depthResult.engineLabel);
      } catch {}
    }, 120);
    return () => window.clearTimeout(timer);
  }, [reliefDepth, solidThickness, backgroundCutoff, sculptBackFace, meshResolution]);

  // ===========================================================================
  // WORKFLOW 2: Full 360° Cloud AI .GLB Generator (fal.ai TRELLIS / Tripo3D / Meshy)
  // ===========================================================================
  const loadGlbFromUrl = useCallback(
    async (glbUrl: string, badge: string, sourceKind: 'cloud_glb' | 'uploaded_glb') => {
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(draco);

      return new Promise<void>((resolve, reject) => {
        loader.load(
          glbUrl,
          (gltf) => {
            draco.dispose();
            mountReal3DObject(gltf.scene, sourceKind, badge);
            resolve();
          },
          undefined,
          (err) => {
            draco.dispose();
            reject(err instanceof Error ? err : new Error('Failed to parse .GLB 3D model.'));
          }
        );
      });
    },
    [mountReal3DObject]
  );

  const generateFull360CloudGLB = async () => {
    if (!sourcePhotoUrl) {
      setErrorMsg('Upload a photo first to generate a full 360° AI .GLB model.');
      return;
    }

    const hasKey = Boolean(customApiKey.trim()) || serverProviders[selectedProvider];
    if (!hasKey) {
      setShowKeyPanel(true);
      setErrorMsg(
        `Connect a ${selectedProvider.toUpperCase()} API key below (or add ${
          selectedProvider === 'fal' ? 'FAL_KEY' : selectedProvider === 'tripo' ? 'TRIPO_API_KEY' : 'MESHY_API_KEY'
        } in Vercel Env) to run full 360° cloud .GLB diffusion — OR click "Generate Browser Neural 3D Mesh" for free right now!`
      );
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    setProgressPct(8);
    setProgressLabel(`Submitting photo to ${selectedProvider.toUpperCase()} real 360° AI 3D engine...`);

    try {
      const compressed = sourcePhotoUrl.startsWith('data:')
        ? sourcePhotoUrl
        : await urlToCompressedDataUrl(sourcePhotoUrl, 1024);

      const startRes = await fetch('/api/generate-3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start',
          provider: selectedProvider,
          imageDataUrl: compressed,
          apiKey: customApiKey.trim() || undefined,
        }),
      });
      const startData = await startRes.json();
      if (!startRes.ok) {
        if (startData?.needsKey) setShowKeyPanel(true);
        throw new Error(startData?.error || 'Could not start 360° AI 3D generation.');
      }

      const taskId = startData.taskId;
      const statusUrl = startData.statusUrl;
      const responseUrl = startData.responseUrl;
      setProgressPct(18);
      setProgressLabel(`${selectedProvider.toUpperCase()} GPU is sculpting full 360° 3D geometry & PBR textures...`);

      // Poll up to 45 times (90s)
      let finalProxyUrl = '';
      for (let attempt = 0; attempt < 45; attempt++) {
        await new Promise((r) => setTimeout(r, 2200));
        const pollRes = await fetch('/api/generate-3d', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'status',
            provider: selectedProvider,
            taskId,
            statusUrl,
            responseUrl,
            apiKey: customApiKey.trim() || undefined,
          }),
        });
        const pollData = await pollRes.json();
        if (!pollRes.ok || pollData.status === 'failed') {
          throw new Error(pollData?.error || '360° 3D generation failed on AI server.');
        }
        if (typeof pollData.progress === 'number') {
          setProgressPct(Math.max(20, Math.min(96, pollData.progress)));
        }
        if (pollData.status === 'succeeded' && pollData.proxyUrl) {
          finalProxyUrl = pollData.proxyUrl;
          break;
        }
      }

      if (!finalProxyUrl) {
        throw new Error('3D generation timed out — please retry.');
      }

      setProgressLabel('Loading real 360° textured .GLB mesh into PBR Studio...');
      setProgressPct(98);
      await loadGlbFromUrl(
        finalProxyUrl,
        `${selectedProvider.toUpperCase()} Real 360° PBR .GLB`,
        'cloud_glb'
      );
      setLastCloudGlbProxyUrl(finalProxyUrl);
      setProgressPct(100);
      showToast(`Real 360° ${selectedProvider.toUpperCase()} .GLB model loaded! Rotate 360° or click Download .GLB.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Cloud 360° 3D generation error.');
    } finally {
      setIsGenerating(false);
    }
  };

  // ===========================================================================
  // WORKFLOW 3: Direct .GLB / .GLTF File Import
  // ===========================================================================
  const handleGlbFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setIsGenerating(true);
    setProgressPct(50);
    setProgressLabel(`Loading ${file.name} into Three.js GLTFLoader...`);
    try {
      const objectUrl = URL.createObjectURL(file);
      await loadGlbFromUrl(objectUrl, `Imported 3D File (${file.name})`, 'uploaded_glb');
      URL.revokeObjectURL(objectUrl);
      setModelTitle(file.name.replace(/\.(glb|gltf)$/i, ''));
      setDepthResult(null);
      setLastCloudGlbProxyUrl(null);
      showToast(`Loaded real 3D model: ${file.name}!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid .glb / .gltf file.');
    } finally {
      setIsGenerating(false);
      e.target.value = '';
    }
  };

  const handlePhotoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) {
        const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Uploaded 3D Model';
        void generateBrowserNeural3DMesh(dataUrl, cleanName);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Export current 3D model as a real binary .GLB file (openable in Blender, Windows 3D Viewer, SketchUp, WebAR!)
  const handleExportGLB = () => {
    if (lastCloudGlbProxyUrl) {
      const a = document.createElement('a');
      a.href = lastCloudGlbProxyUrl;
      a.download = `${modelTitle.replace(/\s+/g, '-').toLowerCase()}.glb`;
      a.click();
      return;
    }

    const holder = modelHolderRef.current;
    if (!holder || holder.children.length === 0) {
      showToast('Generate or load a 3D model first to export .GLB.');
      return;
    }

    // Restore PBR materials cleanly before export
    const prevMode = shadingMode;
    if (prevMode !== 'pbr') applyShadingToCurrentModel('pbr');

    const exporter = new GLTFExporter();
    exporter.parse(
      holder.children[0],
      (result) => {
        if (prevMode !== 'pbr') applyShadingToCurrentModel(prevMode);
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${modelTitle.replace(/\s+/g, '-').toLowerCase()}-mughal-steel.glb`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          showToast('Exported real binary .GLB 3D file! You can open it in Blender, Windows 3D Viewer, or AR.');
        }
      },
      (err) => {
        if (prevMode !== 'pbr') applyShadingToCurrentModel(prevMode);
        setErrorMsg(`GLB Export failed: ${String(err)}`);
      },
      { binary: true }
    );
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

  const estimatedSqFt = Math.max(1, Number((realWidthFt * realHeightFt).toFixed(2)));
  const estimatedPKR = Math.round(estimatedSqFt * Math.max(500, activeRatePerSqFt));
  const anyCloudConfigured = serverProviders.fal || serverProviders.tripo || serverProviders.meshy;

  return (
    <div
      ref={wrapperRef}
      className={`bg-[#070D19] border border-[#F5C542]/45 rounded-2xl overflow-hidden flex flex-col shadow-2xl ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : ''
      }`}
    >
      <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoFileSelected} />
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoFileSelected} />
      <input ref={glbInputRef} type="file" accept=".glb,.gltf" className="hidden" onChange={handleGlbFileUpload} />

      {/* ============================================================ */}
      {/* TOP BAR — REAL 3D MODEL ENGINE CONTROLS (ZERO FAKE BOXES!)   */}
      {/* ============================================================ */}
      <div className="px-3.5 py-3 bg-[#0C1426] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-2.5 border-r border-slate-700/80">
            <div className="w-8 h-8 rounded-lg bg-[#F5C542] text-[#070D19] flex items-center justify-center font-black shadow">
              <Box className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-white uppercase tracking-wide leading-none">
                Real Photo → 3D Model (.GLB)
              </div>
              <div className="text-[10px] text-emerald-400 font-mono mt-0.5">
                True 3D Triangle Mesh • Zero Fake Boxes
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => photoInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-[#F5C542] hover:brightness-110 disabled:opacity-50 text-[#070D19] text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Photo → 3D</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => cameraInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 hover:border-[#F5C542] text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#F5C542]" />
            <span className="hidden sm:inline">Phone Camera</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => glbInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-[#142038] border border-slate-700 hover:border-cyan-400 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileBox className="w-3.5 h-3.5 text-cyan-400" />
            <span>Import .GLB</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowKeyPanel((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer transition ${
              anyCloudConfigured || customApiKey.trim()
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                : 'bg-[#142038] border-slate-700 text-slate-200 hover:border-[#F5C542]'
            }`}
          >
            <Key className="w-3.5 h-3.5 text-[#F5C542]" />
            <span>{anyCloudConfigured || customApiKey.trim() ? '360° AI API Ready ✓' : 'Connect 360° AI API'}</span>
          </button>

          <button
            type="button"
            disabled={modelSourceType === 'none' || isGenerating}
            onClick={handleExportGLB}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .GLB</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
            className="p-1.5 rounded-lg bg-[#142038] border border-slate-700 text-slate-200 hover:text-[#F5C542] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* FULL 360° AI CLOUD ENGINE KEY CONFIG DRAWER (Optional)       */}
      {/* ============================================================ */}
      {showKeyPanel && (
        <div className="px-4 py-3 bg-[#091224] border-b border-cyan-500/40 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-cyan-200 font-bold">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span>Real 360° Neural .GLB Cloud Backends (Tripo3D / fal.ai TRELLIS / Meshy AI)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowKeyPanel(false)}
              className="text-slate-400 hover:text-white font-bold cursor-pointer"
            >
              Close ✕
            </button>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            For **100% free** local neural 3D sculpting right in Chrome, no key is needed. For full AI-imagined 360° back-and-sides `.GLB` generation (e.g., fal.ai TRELLIS at ~$0.02/model, Tripo3D, or Meshy), set `FAL_KEY`, `TRIPO_API_KEY`, or `MESHY_API_KEY` in Vercel Environment Variables — or paste your key below for this session:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {(['fal', 'tripo', 'meshy'] as const).map((prov) => (
              <button
                key={prov}
                type="button"
                onClick={() => setSelectedProvider(prov)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border uppercase cursor-pointer transition ${
                  selectedProvider === prov
                    ? 'bg-[#F5C542] text-[#070D19] border-[#F5C542]'
                    : 'bg-[#121D33] text-slate-300 border-slate-700'
                }`}
              >
                {prov === 'fal' ? 'fal.ai TRELLIS' : prov === 'tripo' ? 'Tripo3D v2.5' : 'Meshy AI v2'}
                {serverProviders[prov] ? ' (Env ✓)' : ''}
              </button>
            ))}
            <input
              type="password"
              value={customApiKey}
              onChange={(e) => setCustomApiKey(e.target.value)}
              placeholder={`Paste ${selectedProvider.toUpperCase()} API key (optional if set in Vercel)`}
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-[#070D19] border border-slate-700 text-xs font-mono text-white"
            />
          </div>
        </div>
      )}

      {/* GENERATION ACTION STRIP (Once a photo is chosen) */}
      {sourcePhotoUrl && (
        <div className="px-3.5 py-2.5 bg-[#091020] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={sourcePhotoUrl}
              alt="Source Photo"
              className="w-12 h-9 rounded-md object-cover border border-slate-600 bg-black"
            />
            {depthResult?.depthPreviewDataUrl && (
              <img
                src={depthResult.depthPreviewDataUrl}
                alt="Real Neural Depth Map"
                title="AI Depth Map (bright = near, dark = far)"
                className="w-12 h-9 rounded-md object-cover border border-[#F5C542]/60 bg-black"
              />
            )}
            <div>
              <div className="text-[11px] font-bold text-white truncate max-w-[180px]">{modelTitle}</div>
              <div className="text-[10px] font-mono text-slate-400">
                Source Photo + AI Depth Map
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void generateBrowserNeural3DMesh(sourcePhotoUrl, modelTitle)}
              className="px-3 py-1.5 rounded-lg bg-[#142038] hover:bg-[#1C2D4F] border border-[#F5C542]/60 text-[#F5C542] text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Rebuild Browser Neural 3D (Free)</span>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void generateFull360CloudGLB()}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Full 360° AI .GLB ({selectedProvider.toUpperCase()})</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-2.5 bg-red-500/15 border-b border-red-500/40 text-red-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {toast && (
        <div className="px-4 py-2 bg-emerald-500/15 border-b border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* THREE.JS REAL PBR 3D MODEL VIEWPORT                          */}
      {/* ============================================================ */}
      <div className={`relative w-full bg-[#070C17] ${isFullscreen ? 'flex-1' : 'h-[470px] sm:h-[540px]'}`}>
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Empty State CTA Overlay (When no model loaded yet — NO fake default house box!) */}
        {modelSourceType === 'none' && !isGenerating && (
          <div className="absolute inset-0 flex items-center justify-center p-5 pointer-events-none">
            <div className="pointer-events-auto max-w-lg w-full bg-[#0B1324]/92 backdrop-blur-xl border border-[#F5C542]/50 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F5C542]/15 border border-[#F5C542]/50 flex items-center justify-center text-[#F5C542]">
                <Box className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-white">
                  Real Photo → 3D Model Studio (Zero Fake Boxes)
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Upload any photo of a gate, steel door, railing, staircase, or building — our **Real Neural AI Depth-Anything-V2** sculpts an actual 60,000+ triangle watertight 3D mesh right in your browser (or connect **fal.ai TRELLIS / Tripo3D / Meshy** for full 360° AI `.GLB` generation), or import any `.GLB` file directly.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-[#F5C542] hover:brightness-110 text-[#070D19] text-xs font-extrabold flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Your Photo → Real 3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => glbInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-[#142038] border border-cyan-400/50 hover:border-cyan-300 text-cyan-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <FileBox className="w-4 h-4" />
                  <span>Open .GLB / .GLTF File</span>
                </button>
              </div>
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <div className="text-[10px] font-mono uppercase text-slate-400">Or Test Instantly With a Sample Photo:</div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {SAMPLE_PHOTOS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setRealWidthFt(s.widthFt);
                        setRealHeightFt(s.heightFt);
                        void generateBrowserNeural3DMesh(s.url, s.label);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#121D33] hover:bg-[#1B2B4B] border border-slate-700 text-[11px] text-slate-200 hover:text-[#F5C542] font-semibold cursor-pointer transition"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Live AI Progress Overlay */}
        {isGenerating && (
          <div className="absolute inset-0 bg-[#050914]/82 backdrop-blur-md flex items-center justify-center p-6 z-20">
            <div className="max-w-md w-full bg-[#0C1426] border border-[#F5C542]/50 rounded-2xl p-6 space-y-4 shadow-2xl text-center">
              <RefreshCw className="w-8 h-8 text-[#F5C542] animate-spin mx-auto" />
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-white">Building Real 3D Triangle Geometry...</div>
                <div className="text-xs text-slate-300">{progressLabel}</div>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#F5C542] to-amber-300 transition-all duration-300"
                  style={{ width: `${Math.max(6, progressPct)}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-[#F5C542] font-bold">{progressPct}%</div>
            </div>
          </div>
        )}

        {/* TOP-LEFT REAL 3D TOPOLOGY TELEMETRY HUD */}
        {modelStats && (
          <div className="absolute top-3 left-3 z-10 pointer-events-none flex flex-col gap-1.5">
            <div className="px-3 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-[#F5C542]/40 text-[11px] font-mono text-white shadow-lg flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-bold text-[#F5C542]">{engineBadge}</span>
            </div>
            <div className="px-3 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/15 text-[10px] font-mono text-slate-200 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>Triangles: <strong className="text-[#F5C542]">{modelStats.triangles.toLocaleString()}</strong></span>
              <span>Vertices: <strong className="text-cyan-300">{modelStats.vertices.toLocaleString()}</strong></span>
              <span>Ratio: <strong>{modelStats.ratioText}</strong></span>
            </div>
          </div>
        )}

        {/* TOP-RIGHT SHADING MODE INSPECTOR (Proves 100% Real 3D Geometry!) */}
        {modelSourceType !== 'none' && (
          <div className="absolute top-3 right-3 z-10 flex flex-wrap gap-1 bg-black/75 backdrop-blur-md border border-white/15 p-1 rounded-xl">
            {(
              [
                { id: 'pbr', label: 'PBR Texture', icon: Eye },
                { id: 'clay', label: 'Clay 3D', icon: Layers },
                { id: 'steel_gold', label: 'Gold Steel', icon: Sparkles },
                { id: 'wireframe', label: 'Wireframe', icon: Grid },
              ] as const
            ).map((sh) => {
              const Icon = sh.icon;
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setShadingMode(sh.id)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition ${
                    shadingMode === sh.id ? 'bg-[#F5C542] text-[#070D19]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{sh.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* BOTTOM CAMERA PRESETS BAR */}
        {modelSourceType !== 'none' && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center gap-1 bg-black/75 backdrop-blur-md border border-white/15 px-2 py-1.5 rounded-full shadow-xl">
            {(['front', 'iso', 'left', 'right', 'back'] as const).map((view) => (
              <button
                key={view}
                type="button"
                onClick={() => setCameraPreset(view)}
                className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase text-slate-200 hover:bg-[#F5C542] hover:text-[#070D19] transition cursor-pointer"
              >
                {view}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 transition cursor-pointer ${
                autoRotate ? 'bg-[#F5C542] text-[#070D19]' : 'text-slate-200 hover:bg-white/15'
              }`}
            >
              <Rotate3d className="w-3 h-3" />
              <span>360° Spin</span>
            </button>
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* REAL 3D MESH DEPTH TUNING (For Neural Depth-Anything Mesh)   */}
      {/* ============================================================ */}
      {modelSourceType === 'neural_mesh' && (
        <div className="px-4 py-3 bg-[#0C1426] border-t border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-[#F5C542] uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              <span>Live 3D Mesh Sculpt Controls (Real Geometry Displacement)</span>
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-200 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={sculptBackFace}
                onChange={(e) => setSculptBackFace(e.target.checked)}
                className="accent-[#F5C542]"
              />
              <span>3D Sculpted Back Face</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
            <label className="bg-[#070D19] border border-slate-800 rounded-lg px-2.5 py-2 flex flex-col gap-1">
              <span className="flex justify-between font-mono text-[10px] text-slate-400">
                <span>3D DEPTH RELIEF</span>
                <strong className="text-[#F5C542]">{reliefDepth.toFixed(2)}</strong>
              </span>
              <input
                type="range"
                min={0.15}
                max={1.4}
                step={0.05}
                value={reliefDepth}
                onChange={(e) => setReliefDepth(Number(e.target.value))}
                className="accent-[#F5C542] cursor-pointer"
              />
            </label>

            <label className="bg-[#070D19] border border-slate-800 rounded-lg px-2.5 py-2 flex flex-col gap-1">
              <span className="flex justify-between font-mono text-[10px] text-slate-400">
                <span>SOLID THICKNESS</span>
                <strong className="text-[#F5C542]">{solidThickness.toFixed(2)}</strong>
              </span>
              <input
                type="range"
                min={0.06}
                max={0.85}
                step={0.02}
                value={solidThickness}
                onChange={(e) => setSolidThickness(Number(e.target.value))}
                className="accent-[#F5C542] cursor-pointer"
              />
            </label>

            <label className="bg-[#070D19] border border-slate-800 rounded-lg px-2.5 py-2 flex flex-col gap-1">
              <span className="flex justify-between font-mono text-[10px] text-slate-400">
                <span>CUTOUT BACKGROUND</span>
                <strong className="text-[#F5C542]">{Math.round(backgroundCutoff * 100)}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={0.45}
                step={0.02}
                value={backgroundCutoff}
                onChange={(e) => setBackgroundCutoff(Number(e.target.value))}
                className="accent-[#F5C542] cursor-pointer"
              />
            </label>

            <label className="bg-[#070D19] border border-slate-800 rounded-lg px-2.5 py-2 flex flex-col gap-1">
              <span className="flex justify-between font-mono text-[10px] text-slate-400">
                <span>MESH RESOLUTION</span>
                <strong className="text-[#F5C542]">{meshResolution}px</strong>
              </span>
              <input
                type="range"
                min={100}
                max={210}
                step={10}
                value={meshResolution}
                onChange={(e) => setMeshResolution(Number(e.target.value))}
                className="accent-[#F5C542] cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MUGHAL STEEL REAL-WORLD CALIBRATION & QUOTE BRIDGE           */}
      {/* ============================================================ */}
      <div className="p-4 bg-[#091020] border-t border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-2 max-w-sm w-full text-xs">
          <div>
            <label htmlFor="real3d-width" className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Width (ft)</label>
            <input
              id="real3d-width"
              type="number"
              min={1}
              max={80}
              step={0.5}
              value={realWidthFt}
              onChange={(e) => setRealWidthFt(Math.max(1, Number(e.target.value) || 10))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#070D19] border border-slate-700 font-mono text-white"
            />
          </div>
          <div>
            <label htmlFor="real3d-height" className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Height (ft)</label>
            <input
              id="real3d-height"
              type="number"
              min={1}
              max={40}
              step={0.5}
              value={realHeightFt}
              onChange={(e) => setRealHeightFt(Math.max(1, Number(e.target.value) || 7))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#070D19] border border-slate-700 font-mono text-white"
            />
          </div>
          <div>
            <label htmlFor="real3d-depth" className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">Depth (ft)</label>
            <input
              id="real3d-depth"
              type="number"
              min={0.2}
              max={40}
              step={0.2}
              value={realDepthFt}
              onChange={(e) => setRealDepthFt(Math.max(0.2, Number(e.target.value) || 1))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#070D19] border border-slate-700 font-mono text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right">
            <div className="text-[10px] font-mono text-slate-400 uppercase">{activeProductLabel}</div>
            <div className="text-sm font-extrabold text-[#F5C542] font-mono">
              {estimatedSqFt} sq.ft ≈ Rs. {estimatedPKR.toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onApplyToQuote({
                title: modelTitle,
                widthFt: realWidthFt,
                heightFt: realHeightFt,
                depthFt: realDepthFt,
                triangles: modelStats?.triangles || 0,
                engineLabel: engineBadge,
              })
            }
            className="px-4 py-2.5 rounded-xl bg-[#F5C542] hover:brightness-110 text-[#070D19] text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Add 3D Model to Quote</span>
          </button>
        </div>
      </div>
    </div>
  );
};
