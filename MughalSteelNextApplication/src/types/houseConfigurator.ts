export type HousePartCategory =
  | 'main_gate'
  | 'pedestrian_gate'
  | 'window_grille'
  | 'facade_panel'
  | 'boundary_insert'
  | 'balcony_railing'
  | 'stair_railing'
  | 'spiral_stair';

export type HouseSide = 'front' | 'left' | 'right' | 'rear' | 'roof';

export type RoofShape = 'flat_parapet' | 'pitched_gable' | 'hip_sloped' | 'stepped_modern';

export type MountingRule = 'between_pillars' | 'inside_opening' | 'edge_path' | 'spiral_landing';

export type MeasurementUnit = 'ft' | 'm' | 'cm' | 'in';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface NormalizedBBox {
  x: number; // 0..1 from left
  y: number; // 0..1 from top
  w: number; // 0..1 width
  h: number; // 0..1 height
}

export interface HousePalette {
  primaryWall: string;
  secondaryWall: string;
  trimColor: string;
  roofColor: string;
  boundaryWallColor: string;
  groundColor: string;
  glassTint: string;
}

export interface HouseMassingBlock {
  id: string;
  label: string;
  /** Center position in world feet (ground y=0, front wall faces +Z) */
  x: number;
  y: number;
  z: number;
  widthFt: number;
  heightFt: number;
  depthFt: number;
  colorRole: 'primary' | 'secondary' | 'trim' | 'roof' | 'boundary';
  observed: boolean;
}

export interface HouseOpening {
  id: string;
  kind: 'window' | 'door' | 'garage' | 'balcony_door';
  side: HouseSide;
  storey: number;
  /** Center in world feet */
  position: Vec3;
  widthFt: number;
  heightFt: number;
  recessFt: number;
  observed: boolean;
  imageBBox?: NormalizedBBox;
}

export interface HouseBalcony {
  id: string;
  side: HouseSide;
  storey: number;
  x: number;
  y: number;
  z: number;
  widthFt: number;
  depthFt: number;
  thicknessFt: number;
  observed: boolean;
}

export interface HousePillar {
  id: string;
  side: HouseSide;
  x: number;
  yBottom: number;
  heightFt: number;
  z: number;
  widthFt: number;
  depthFt: number;
  observed: boolean;
}

export interface HouseEditablePart {
  id: string;
  category: HousePartCategory;
  label: string;
  side: HouseSide;
  mountingRule: MountingRule;
  /** Center position in world feet */
  position: Vec3;
  /** Y-axis rotation in radians (0 faces +Z front, PI/2 faces +X right, -PI/2 faces -X left, PI faces -Z rear) */
  rotationY: number;
  widthFt: number;
  heightFt: number;
  depthFt: number;
  /** For railings & sloped stair railings: ordered 3D polyline points in world feet */
  pathPoints?: Vec3[];
  /** For spiral stairs: upper landing height in feet & rotation direction */
  landingHeightFt?: number;
  spiralClockwise?: boolean;
  /** Whether directly observed in an uploaded photo vs conservatively estimated */
  observed: boolean;
  /** Whether original photo pixels in this bbox should be cleaned from facade texture */
  imageBBox?: NormalizedBBox;
  /** Optional user-drawn custom part flag */
  isCustomAdded?: boolean;
  /** Flagged true when extra photos regenerated the model and this placement should be reviewed */
  needsReview?: boolean;
}

export type LightingPreset = 'daylight' | 'golden_hour' | 'night_showcase';

export type ProductBackingStyle =
  | 'auto'
  | 'open_cutout'
  | 'matte_black_sheet'
  | 'frosted_polycarbonate'
  | 'teak_wpc';

export interface PlacedProductSelection {
  partId: string;
  productId: string;
  productCode: string;
  productName: string;
  category: HousePartCategory;
  thumbnail: string;
  pricePerSqFt: number;
  material: string;
  finish: string;
  /** Optional live powder-coat color override ('original' keeps real product photo color) */
  customFinishColor?: string;
  /** Optional backing sheet behind CNC/ironwork cutout */
  backingStyle?: ProductBackingStyle;
  /** Optional 3D relief depth multiplier (0.5 - 2.0) */
  reliefDepth?: number;
  /** Selected steel gauge specification */
  steelGauge?: '16G' | '14G' | '12G';
  assetMode: '3d_procedural' | '3d_glb' | '2d_image_preview';
  glbUrl?: string;
  transparentPngUrl?: string;
  /** Fit warning if selected design dimensions conflict with span */
  fitWarning?: string;
  /** Applied vs temporary preview */
  confirmed: boolean;
  updatedAt: number;
}

export interface PhotoQualityReport {
  usable: boolean;
  blurScore: number; // 0..100 (higher is sharper)
  brightnessScore: number; // 0..100
  obstructionScore: number; // 0..100 (higher means more obstructed)
  edgeVisibilityScore: number; // 0..100
  detectedBuildingCount: number;
  buildingCandidates: Array<{
    id: string;
    label: string;
    bbox: NormalizedBBox;
  }>;
  retakeReasons: string[];
}

export interface ScaleCalibrationData {
  calibrated: boolean;
  pointA?: Vec3;
  pointB?: Vec3;
  knownDistanceInput?: number;
  unit: MeasurementUnit;
  scaleFactor: number;
  confirmedForFabrication: boolean;
  note: string;
}

export interface HouseReconstructionModel {
  id: string;
  createdAt: number;
  updatedAt: number;
  engineUsed: 'gemini_vision_procedural' | 'openai_vision_procedural' | 'server_structural_cv_procedural';
  engineLabel: string;
  isDemoModel?: boolean;
  observedSides: HouseSide[];
  estimatedSides: HouseSide[];
  storeys: number;
  storeyHeightFt: number;
  houseWidthFt: number;
  houseDepthFt: number;
  roofShape: RoofShape;
  roofPitchDeg: number;
  hasBoundaryWall: boolean;
  boundaryWallHeightFt: number;
  hasBalcony: boolean;
  /** Initial camera pose aligned to the uploaded front photo */
  alignedCamera: {
    fovDeg: number;
    position: Vec3;
    target: Vec3;
  };
  palette: HousePalette;
  massing: HouseMassingBlock[];
  openings: HouseOpening[];
  balconies: HouseBalcony[];
  pillars: HousePillar[];
  editableParts: HouseEditablePart[];
  quality: PhotoQualityReport;
  notes: string[];
}

export interface PrivateHouseProject {
  id: string;
  ownerId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  frontPhotoDataUrl: string;
  cleanedFrontTextureDataUrl?: string;
  extraPhotos: Partial<Record<'left' | 'right' | 'rear' | 'angled', string>>;
  model: HouseReconstructionModel;
  placements: Record<string, PlacedProductSelection>;
  calibration: ScaleCalibrationData;
  /** Key in IndexedDB where the exported optimized binary .GLB is stored privately */
  glbStorageKey?: string;
  externalProcessingConsented: boolean;
}

export interface ReconstructionJobStage {
  jobId: string;
  status: 'queued' | 'finding_house' | 'building_exterior' | 'locating_parts' | 'opening_design' | 'completed' | 'failed' | 'cancelled' | 'needs_selection' | 'rejected_quality';
  stageLabel: string;
  progress: number;
  error?: string;
  quality?: PhotoQualityReport;
  model?: HouseReconstructionModel;
}

export const HOUSE_PART_CATEGORY_META: Record<
  HousePartCategory,
  {
    label: string;
    shortLabel: string;
    mountingRule: MountingRule;
    keywords: string[];
    defaultMinSpanFt: number;
    defaultMaxSpanFt: number;
    defaultHeightFt: number;
  }
> = {
  main_gate: {
    label: 'Main Gate',
    shortLabel: 'Main Gate',
    mountingRule: 'between_pillars',
    keywords: ['gate', 'main gate', 'front gate', 'driveway', 'cnc gate', 'sliding'],
    defaultMinSpanFt: 8,
    defaultMaxSpanFt: 24,
    defaultHeightFt: 7.5,
  },
  pedestrian_gate: {
    label: 'Pedestrian / Wicket Gate',
    shortLabel: 'Wicket Gate',
    mountingRule: 'between_pillars',
    keywords: ['door', 'wicket', 'pedestrian', 'entry', 'gate'],
    defaultMinSpanFt: 2.5,
    defaultMaxSpanFt: 5.5,
    defaultHeightFt: 7.0,
  },
  window_grille: {
    label: 'Window Security Grille',
    shortLabel: 'Window Grille',
    mountingRule: 'inside_opening',
    keywords: ['window', 'grill', 'grille', 'security'],
    defaultMinSpanFt: 2,
    defaultMaxSpanFt: 12,
    defaultHeightFt: 4.5,
  },
  facade_panel: {
    label: 'Decorative Façade Panel / Louver',
    shortLabel: 'Façade Panel',
    mountingRule: 'inside_opening',
    keywords: ['cnc', 'panel', 'louver', 'screen', 'jaali', 'facade', 'cladding'],
    defaultMinSpanFt: 2,
    defaultMaxSpanFt: 18,
    defaultHeightFt: 8.0,
  },
  boundary_insert: {
    label: 'Boundary Wall Insert / Grille',
    shortLabel: 'Boundary Insert',
    mountingRule: 'between_pillars',
    keywords: ['boundary', 'wall', 'fence', 'grill', 'railing'],
    defaultMinSpanFt: 4,
    defaultMaxSpanFt: 20,
    defaultHeightFt: 3.0,
  },
  balcony_railing: {
    label: 'Balcony / Terrace Railing',
    shortLabel: 'Balcony Railing',
    mountingRule: 'edge_path',
    keywords: ['balcony', 'railing', 'balustrade', 'glass railing', 'terrace'],
    defaultMinSpanFt: 3,
    defaultMaxSpanFt: 60,
    defaultHeightFt: 3.5,
  },
  stair_railing: {
    label: 'Staircase Railing',
    shortLabel: 'Stair Railing',
    mountingRule: 'edge_path',
    keywords: ['stair', 'railing', 'handrail', 'balustrade'],
    defaultMinSpanFt: 3,
    defaultMaxSpanFt: 40,
    defaultHeightFt: 3.2,
  },
  spiral_stair: {
    label: 'Exterior Spiral Staircase',
    shortLabel: 'Spiral Stair',
    mountingRule: 'spiral_landing',
    keywords: ['spiral', 'staircase', 'stair'],
    defaultMinSpanFt: 4,
    defaultMaxSpanFt: 8,
    defaultHeightFt: 11.0,
  },
};
