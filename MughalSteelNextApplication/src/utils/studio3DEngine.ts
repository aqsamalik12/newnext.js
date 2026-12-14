import type {
  Product,
  Point3D,
  PricingMethod,
  Fabrication3DModelType,
  BuildingCalibration,
  BuildingSide,
  Studio3DLine,
} from '../types';

export interface StudioMaterialOption {
  id: string;
  name: string;
  shortName: string;
  color: string;
  accentColor: string;
  metalness: number;
  roughness: number;
  multiplier: number;
  isGlass?: boolean;
  swatchBg: string;
}

export const STUDIO_MATERIALS: StudioMaterialOption[] = [
  {
    id: 'champagne-gold-ss304',
    name: 'Champagne Gold SS 304',
    shortName: 'Champagne Gold',
    color: '#D4AF37',
    accentColor: '#F5D576',
    metalness: 0.86,
    roughness: 0.24,
    multiplier: 1.25,
    swatchBg: '#D4AF37',
  },
  {
    id: 'matte-charcoal-ms',
    name: 'Matte Charcoal MS',
    shortName: 'Matte Charcoal',
    color: '#232B38',
    accentColor: '#475569',
    metalness: 0.62,
    roughness: 0.48,
    multiplier: 1.0,
    swatchBg: '#334155',
  },
  {
    id: 'toughened-glass-steel',
    name: 'Toughened Glass + Steel',
    shortName: 'Glass + Steel',
    color: '#38BDF8',
    accentColor: '#94A3B8',
    metalness: 0.22,
    roughness: 0.08,
    multiplier: 1.18,
    isGlass: true,
    swatchBg: '#0EA5E9',
  },
  {
    id: 'wrought-bronze-heritage',
    name: 'Wrought Bronze Heritage',
    shortName: 'Wrought Bronze',
    color: '#8C6239',
    accentColor: '#C59B6D',
    metalness: 0.78,
    roughness: 0.34,
    multiplier: 1.15,
    swatchBg: '#8C6239',
  },
  {
    id: 'brushed-ss304',
    name: 'Brushed Stainless 304',
    shortName: 'SS 304 Silver',
    color: '#CBD5E1',
    accentColor: '#F8FAFC',
    metalness: 0.9,
    roughness: 0.2,
    multiplier: 1.2,
    swatchBg: '#CBD5E1',
  },
];

export interface GaugeOption {
  label: string;
  shortLabel: string;
  multiplier: number;
}

export const STUDIO_GAUGES: GaugeOption[] = [
  { label: '14-Gauge (Architectural Standard)', shortLabel: '14-Gauge', multiplier: 1.0 },
  { label: '12-Gauge (Heavy Commercial)', shortLabel: '12-Gauge', multiplier: 1.15 },
  { label: '16-Gauge (Standard Residential)', shortLabel: '16-Gauge', multiplier: 0.92 },
  { label: '18-Gauge (Light Interior)', shortLabel: '18-Gauge', multiplier: 0.86 },
];

export const STUDIO_COATINGS: string[] = [
  'Electrostatic Powder Coat',
  'Zinc Primer + Matte Enamel',
  'Hot-Dip Galvanized',
  'PVD Champagne Gold Finish',
  'Anti-Rust Epoxy Primer',
];

export const QUICK_FABRICATION_CATEGORIES = [
  { id: 'balcony_railing', label: 'Balcony Railing', matchKeywords: ['balcony', 'railing'] },
  { id: 'front_gate', label: 'Front Gate', matchKeywords: ['front gate', 'main gate', 'gate'] },
  { id: 'glass_railing', label: 'Glass Railing', matchKeywords: ['glass', 'railing', 'aluminum'] },
  { id: 'spiral_staircase', label: 'Spiral Staircase', matchKeywords: ['spiral', 'stair'] },
  { id: 'stair_railing', label: 'Indoor / Stair Railings', matchKeywords: ['stair', 'railing'] },
  { id: 'boundary_grill', label: 'Boundary Wall Grills', matchKeywords: ['boundary', 'grill', 'spike'] },
  { id: 'window_grill', label: 'Window Grills', matchKeywords: ['window', 'grill'] },
  { id: 'steel_door', label: 'Steel & Iron Doors', matchKeywords: ['door'] },
  { id: 'louvers', label: 'Architectural Louvers', matchKeywords: ['louver', 'screen', 'partition'] },
  { id: 'pergola_shed', label: 'Car Porch / Pergola', matchKeywords: ['shed', 'canop', 'pergola', 'structure'] },
] as const;

export function inferModel3DType(product: Partial<Product> | null | undefined): Fabrication3DModelType {
  if (product?.model3DType) return product.model3DType;
  const text = `${product?.item || ''} ${product?.name || ''} ${product?.subcategory || ''}`.toLowerCase();
  if (text.includes('spiral')) return 'spiral_staircase';
  if (text.includes('glass') && (text.includes('railing') || text.includes('balcony') || text.includes('partition'))) return 'glass_railing';
  if (text.includes('balcony')) return 'balcony_railing';
  if (text.includes('stair')) return 'stair_railing';
  if (text.includes('railing')) return 'balcony_railing';
  if (text.includes('boundary') || text.includes('fence') || text.includes('spike')) return 'boundary_grill';
  if (text.includes('window')) return 'window_grill';
  if (text.includes('grill')) return 'boundary_grill';
  if (text.includes('louver') || text.includes('trellis') || text.includes('cage')) return 'louvers';
  if (text.includes('shed') || text.includes('canop') || text.includes('pergola') || text.includes('porch') || text.includes('structure')) return 'pergola_shed';
  if (text.includes('door')) return 'steel_door';
  return 'front_gate';
}

export function inferPricingMethod(product: Partial<Product> | null | undefined): PricingMethod {
  if (product?.pricingMethod) return product.pricingMethod;
  const text = `${product?.item || ''} ${product?.name || ''}`.toLowerCase();
  if (text.includes('motor') || text.includes('planter') || text.includes('cage') || text.includes('duct')) return 'per_unit';
  if (text.includes('railing') || text.includes('spike')) return 'running_ft';
  return 'sqft';
}

export function inferDefaultHeightFt(modelType: Fabrication3DModelType, product?: Partial<Product> | null): number {
  if (product?.defaultHeightFt && product.defaultHeightFt > 0) return product.defaultHeightFt;
  switch (modelType) {
    case 'front_gate': return 7.5;
    case 'balcony_railing':
    case 'glass_railing':
    case 'stair_railing': return 3.5;
    case 'boundary_grill': return 3.0;
    case 'window_grill': return 4.5;
    case 'spiral_staircase': return 11.0;
    case 'steel_door': return 7.0;
    case 'louvers': return 8.0;
    case 'pergola_shed': return 9.5;
    default: return 6.0;
  }
}

export function formatFeetAndInches(feet: number): string {
  const safe = Math.max(0, Number.isFinite(feet) ? feet : 0);
  const wholeFeet = Math.floor(safe);
  const inches = Math.round((safe - wholeFeet) * 12);
  if (inches === 12) return `${wholeFeet + 1}' 0"`;
  return `${wholeFeet}' ${inches}"`;
}

export function distance3D(a: Point3D, b: Point3D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function getMaterialOption(nameOrId: string): StudioMaterialOption {
  return STUDIO_MATERIALS.find((m) => m.id === nameOrId || m.name.toLowerCase() === nameOrId.toLowerCase()) || STUDIO_MATERIALS[0];
}

export function getGaugeOption(label: string): GaugeOption {
  return STUDIO_GAUGES.find((g) => g.label === label || g.shortLabel.toLowerCase() === label.toLowerCase()) || STUDIO_GAUGES[0];
}

export function computeStudioLine(params: {
  id?: string;
  start: Point3D;
  end: Point3D;
  buildingSide: BuildingSide;
  surfaceName: string;
  product: Product;
  materialName: string;
  gaugeLabel: string;
  coating: string;
  heightFt?: number;
  quantity?: number;
  calibration: BuildingCalibration;
  pricingMethodOverride?: PricingMethod;
  model3DTypeOverride?: Fabrication3DModelType;
}): Studio3DLine {
  const {
    id, start, end, buildingSide, surfaceName, product, materialName, gaugeLabel, coating,
    quantity = 1, calibration, pricingMethodOverride, model3DTypeOverride,
  } = params;

  const model3DType = model3DTypeOverride || inferModel3DType(product);
  const pricingMethod = pricingMethodOverride || inferPricingMethod(product);
  const material = getMaterialOption(materialName);
  const gauge = getGaugeOption(gaugeLabel);

  const calibratedLengthFt = Math.max(1, parseFloat(distance3D(start, end).toFixed(2)));
  const heightFt = Math.max(1, parseFloat((params.heightFt ?? inferDefaultHeightFt(model3DType, product)).toFixed(2)));
  const areaSqFt = parseFloat((calibratedLengthFt * heightFt).toFixed(2));
  const safeQty = Math.max(1, Math.round(quantity));

  const baseSqFtRate = Number(product.pricePerSqFt) || Number(product.price) || 2500;
  const multiplier = material.multiplier * gauge.multiplier;

  let unitRate = Math.round(baseSqFtRate * multiplier);
  let estimatedPrice = 0;

  if (pricingMethod === 'running_ft') {
    const baseRunning = Number(product.runningFtRate) || baseSqFtRate;
    unitRate = Math.round(baseRunning * multiplier);
    estimatedPrice = Math.round(calibratedLengthFt * unitRate * safeQty);
  } else if (pricingMethod === 'per_unit') {
    const baseUnit = Number(product.unitPrice) || (Number(product.price) && Number(product.price) > baseSqFtRate * 2 ? Number(product.price) : Math.round(baseSqFtRate * Math.max(12, areaSqFt)));
    unitRate = Math.round(baseUnit * multiplier);
    estimatedPrice = Math.round(unitRate * safeQty);
  } else {
    unitRate = Math.round(baseSqFtRate * multiplier);
    estimatedPrice = Math.round(areaSqFt * unitRate * safeQty);
  }

  return {
    id: id || `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    start, end, buildingSide, surfaceName, calibratedLengthFt, heightFt, areaSqFt, pricingMethod,
    productId: product.id,
    productCode: product.productCode,
    productName: product.name,
    productCategory: String(product.category || 'Modern Home'),
    productItem: String(product.item || 'Front Gates'),
    productImage: product.frontImage || product.images?.[0] || '',
    model3DType,
    material: material.name,
    materialColor: material.color,
    gauge: gauge.shortLabel,
    coating,
    quantity: safeQty,
    unitRate,
    estimatedPrice,
    isCalibrated: calibration.referenceMode !== 'estimated_preview',
  };
}

export function recalculateStudioLine(
  line: Studio3DLine,
  products: Product[],
  calibration: BuildingCalibration,
  patch: Partial<Studio3DLine> = {}
): Studio3DLine {
  const merged = { ...line, ...patch };
  const matchedProduct =
    products.find((p) => p.id === merged.productId || p.productCode === merged.productCode) ||
    ({
      id: merged.productId,
      productCode: merged.productCode,
      name: merged.productName,
      slug: merged.productCode.toLowerCase(),
      category: merged.productCategory,
      item: merged.productItem,
      description: '',
      pricePerSqFt: merged.unitRate,
      images: [merged.productImage],
      materials: [merged.material],
      finishes: [merged.coating],
    } as Product);

  return computeStudioLine({
    id: merged.id,
    start: merged.start,
    end: merged.end,
    buildingSide: merged.buildingSide,
    surfaceName: merged.surfaceName,
    product: matchedProduct,
    materialName: merged.material,
    gaugeLabel: merged.gauge,
    coating: merged.coating,
    heightFt: merged.heightFt,
    quantity: merged.quantity,
    calibration,
    pricingMethodOverride: merged.pricingMethod,
    model3DTypeOverride: merged.model3DType,
  });
}

export function summarizeStudioLines(lines: Studio3DLine[]) {
  const totalLines = lines.length;
  const totalItems = lines.reduce((sum, l) => sum + l.quantity, 0);
  const totalSqFt = parseFloat(lines.filter((l) => l.pricingMethod === 'sqft').reduce((sum, l) => sum + l.areaSqFt * l.quantity, 0).toFixed(2));
  const totalRunningFt = parseFloat(lines.filter((l) => l.pricingMethod === 'running_ft').reduce((sum, l) => sum + l.calibratedLengthFt * l.quantity, 0).toFixed(2));
  const estimatedTotalPKR = lines.reduce((sum, l) => sum + l.estimatedPrice, 0);
  return { totalLines, totalItems, totalSqFt, totalRunningFt, estimatedTotalPKR };
}
