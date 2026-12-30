'use client';
import React, { useState, useMemo, useEffect } from 'react';
import { Link } from '@/lib/router';
import {
  Camera, PenTool, ShoppingCart, MessageCircle, Save, CheckCircle2, Sliders,
  Trash2, Calculator, AlertTriangle, ExternalLink, Search, Layers, ShieldCheck,
  ChevronDown, Sparkles, Ruler,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import type {
  BuildingCalibration, BuildingScanImages, BuildingSide, Fabrication3DModelType,
  Point3D, PricingMethod, Product, Studio3DLine,
} from '../../types';
import {
  QUICK_FABRICATION_CATEGORIES, STUDIO_COATINGS, STUDIO_GAUGES, STUDIO_MATERIALS,
  computeStudioLine, formatFeetAndInches, inferDefaultHeightFt, inferModel3DType,
  recalculateStudioLine, summarizeStudioLines,
} from '../../utils/studio3DEngine';
import { BuildingScannerPanel } from './BuildingScannerPanel';
import { Building3DViewer, type StudioToolMode } from './Building3DViewer';
import { CameraTo3DAgentPanel, type AIReconstructedZone } from './CameraTo3DAgentPanel';
import { ARRulerStudio } from './ARRulerStudio';
import type { Photo3DBlueprint } from '../../utils/photoTo3DReconstructor';
import {
  formatArea,
  formatLength,
  formatVolume,
  measurementToFabricationDimsFt,
  type ARMeasurement,
} from '../../utils/arRulerEngine';

interface Studio3DWorkspaceProps {
  initialProduct?: Product | null;
}

export const Studio3DWorkspace: React.FC<Studio3DWorkspaceProps> = ({ initialProduct }) => {
  const { products, pricingConfig, addStudio3DDesign, getWhatsAppUrl } = useData();
  const studioMaterialsList = pricingConfig.studioMaterials;
  const studioGaugesList = pricingConfig.studioGauges;
  const studioCoatingsList = pricingConfig.studioCoatings;
  const { addStudio3DDesignToCart, setCartOpen } = useCart();
  const { user } = useAuth();
  const { formatPrice } = useCurrency();

  const [activeStep, setActiveStep] = useState<'aruler' | 'scan' | 'viewer'>('aruler');
  const [toolMode, setToolMode] = useState<StudioToolMode>('draw');

  const [scanImages, setScanImages] = useState<BuildingScanImages>({
    front: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
    right: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80',
    rear: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
    left: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
  });

  const [calibration, setCalibration] = useState<BuildingCalibration>({
    buildingWidthFt: 44, buildingDepthFt: 40, floorCount: 2, floorHeightFt: 11,
    referenceMode: 'known_reference', referenceNote: 'Standard 44ft front elevation calibration',
  });
  const [reconstructedBlueprint, setReconstructedBlueprint] = useState<Photo3DBlueprint | null>(null);
  const [hasCustomUploadedModel, setHasCustomUploadedModel] = useState<boolean>(false);

  const [activeCategoryId, setActiveCategoryId] = useState<string>('front_gate');
  const [openCategoryDropdownId, setOpenCategoryDropdownId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>(initialProduct?.id || products[0]?.id || '');
  const [activeMaterial, setActiveMaterial] = useState<string>(STUDIO_MATERIALS[0].name);
  const [activeGauge, setActiveGauge] = useState<string>(STUDIO_GAUGES[0].shortLabel);
  const [activeCoating, setActiveCoating] = useState<string>(STUDIO_COATINGS[0]);
  const [customHeightFt, setCustomHeightFt] = useState<number>(7.5);
  const [siteInstallation, setSiteInstallation] = useState<boolean>(true);

  const [customerName, setCustomerName] = useState(user ? user.displayName || `${user.firstName} ${user.lastName || ''}`.trim() : '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerCity, setCustomerCity] = useState(user?.addresses?.[0]?.city || 'Rawalpindi / Islamabad');
  const [designTitle, setDesignTitle] = useState('My 360° Building Fabrication Project');

  const [lines, setLines] = useState<Studio3DLine[]>([]);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [savedDesignCode, setSavedDesignCode] = useState<string | null>(null);
  const [savedDesignId, setSavedDesignId] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast((curr) => (curr === msg ? null : curr)), 3800);
  };

  const filteredCatalogProducts = useMemo(() => {
    const cat = QUICK_FABRICATION_CATEGORIES.find((c) => c.id === activeCategoryId);
    if (!cat) return products;
    const matches = products.filter((p) => {
      const hay = `${p.item} ${p.name} ${p.category} ${p.subcategory || ''}`.toLowerCase();
      return cat.matchKeywords.some((kw) => hay.includes(kw));
    });
    return matches.length > 0 ? matches : products;
  }, [products, activeCategoryId]);

  const activeProduct: Product = useMemo(
    () => products.find((p) => p.id === selectedProductId) || filteredCatalogProducts[0] || products[0],
    [products, selectedProductId, filteredCatalogProducts]
  );

  useEffect(() => {
    const modelType = (activeCategoryId as Fabrication3DModelType) || inferModel3DType(activeProduct);
    setCustomHeightFt(inferDefaultHeightFt(modelType, activeProduct));
  }, [activeCategoryId, activeProduct?.id]);

  useEffect(() => {
    if (hasCustomUploadedModel || lines.length > 0 || products.length === 0) return;
    const gateProduct = products.find((p) => `${p.item} ${p.name}`.toLowerCase().includes('gate')) || products[0];
    const railingProduct = products.find((p) => `${p.item} ${p.name}`.toLowerCase().includes('railing')) || products[1] || products[0];
    const halfD = calibration.buildingDepthFt / 2;
    const initialRailing = computeStudioLine({
      id: 'starter-balcony-railing',
      start: { x: -19, y: calibration.floorHeightFt + 0.35, z: halfD + 3.6 },
      end: { x: 19, y: calibration.floorHeightFt + 0.35, z: halfD + 3.6 },
      buildingSide: 'front', surfaceName: 'Floor 1 Front Balcony Slab',
      product: railingProduct, materialName: 'Matte Charcoal MS', gaugeLabel: '14-Gauge',
      coating: 'Electrostatic Powder Coat', heightFt: 3.5, calibration, model3DTypeOverride: 'balcony_railing',
    });
    const initialGate = computeStudioLine({
      id: 'starter-front-gate',
      start: { x: -7, y: 0, z: halfD + 10 },
      end: { x: 7, y: 0, z: halfD + 10 },
      buildingSide: 'front', surfaceName: 'Ground Courtyard / Entrance Line',
      product: gateProduct, materialName: 'Wrought Bronze Heritage', gaugeLabel: '14-Gauge',
      coating: 'Electrostatic Powder Coat', heightFt: 7.5, calibration, model3DTypeOverride: 'front_gate',
    });
    setLines([initialRailing, initialGate]);
    setSelectedLineId(initialGate.id);
  }, [products]);

  useEffect(() => {
    setLines((prev) => prev.map((l) => ({ ...l, isCalibrated: calibration.referenceMode !== 'estimated_preview' })));
  }, [calibration.referenceMode]);

  const getProductsForCategory = (catId: string): Product[] => {
    const cat = QUICK_FABRICATION_CATEGORIES.find((c) => c.id === catId);
    if (!cat) return products;
    const matches = products.filter((p) => {
      const hay = `${p.item} ${p.name} ${p.category} ${p.subcategory || ''}`.toLowerCase();
      return cat.matchKeywords.some((kw) => hay.includes(kw));
    });
    return matches.length > 0 ? matches : products.slice(0, 6);
  };

  const handleCategorySelect = (catId: string) => {
    setActiveCategoryId(catId);
    setOpenCategoryDropdownId((prev) => (prev === catId ? null : catId));
    const matches = getProductsForCategory(catId);
    if (matches[0]) setSelectedProductId(matches[0].id);
    setToolMode('draw');
  };

  const handleSelectItemFromCategoryDropdown = (catId: string, prod: Product) => {
    setActiveCategoryId(catId);
    setSelectedProductId(prod.id);
    setOpenCategoryDropdownId(null);
    setToolMode('draw');
    showToast(`Selected ${prod.productCode} — ${prod.name}. Draw on the 3D building to place it!`);
  };

  const handleAIPlaceZone = (zone: AIReconstructedZone, preferredMaterial?: string) => {
    const matches = getProductsForCategory(zone.modelType);
    const chosenProduct = matches[0] || activeProduct || products[0];
    if (!chosenProduct) return;

    const halfW = zone.defaultWidthFt / 2;
    const centerX = zone.xOffsetFt || 0;
    const newLine = computeStudioLine({
      start: { x: centerX - halfW, y: zone.yOffsetFt, z: zone.zOffsetFt },
      end: { x: centerX + halfW, y: zone.yOffsetFt, z: zone.zOffsetFt },
      buildingSide: zone.buildingSide,
      surfaceName: zone.label,
      product: chosenProduct,
      materialName: preferredMaterial || activeMaterial,
      gaugeLabel: activeGauge,
      coating: activeCoating,
      heightFt: zone.defaultHeightFt,
      quantity: 1,
      calibration,
      model3DTypeOverride: zone.modelType,
    });
    setLines((prev) => [...prev, newLine]);
    setSelectedLineId(newLine.id);
    setActiveCategoryId(zone.modelType);
    setSelectedProductId(chosenProduct.id);
    showToast(`AI Agent placed ${zone.label} (${zone.defaultWidthFt}ft × ${zone.defaultHeightFt}ft) — ${formatPrice(newLine.estimatedPrice, true)}`);
  };

  const handleAIAgentCommand = (commandText: string): string => {
    const q = commandText.toLowerCase();
    const halfD = calibration.buildingDepthFt / 2;
    const preferGold = q.includes('gold') || q.includes('brass') || q.includes('luxury');
    const chosenMat = preferGold ? 'Royal Gold PVD SS-304' : activeMaterial;

    if (q.includes('1 kanal') || q.includes('50ft')) {
      setCalibration((c) => ({ ...c, buildingWidthFt: 50, buildingDepthFt: 50, floorCount: 2, referenceNote: 'AI Agent 1-Kanal (50ft) Calibration' }));
      return 'Updated your 3D building scale to 1-Kanal (50ft × 50ft, 2 Floors).';
    }
    if (q.includes('10 marla') || q.includes('35ft')) {
      setCalibration((c) => ({ ...c, buildingWidthFt: 35, buildingDepthFt: 45, floorCount: 2, referenceNote: 'AI Agent 10-Marla (35ft) Calibration' }));
      return 'Updated your 3D building scale to 10-Marla (35ft × 45ft, 2 Floors).';
    }
    if (q.includes('clear') || q.includes('reset')) {
      setLines([]);
      setSelectedLineId(null);
      return 'Cleared all placed items from your 3D model. Ready to add fresh steelwork!';
    }
    if (q.includes('glass')) {
      handleAIPlaceZone({ id: `ai-glass-${Date.now()}`, label: 'Frameless Glass Balcony Railing', modelType: 'glass_railing', description: '', defaultWidthFt: 24, defaultHeightFt: 3.5, buildingSide: 'front', yOffsetFt: calibration.floorHeightFt + 0.35, zOffsetFt: halfD + 3.6 }, 'Tempered Glass + SS 304');
      return 'Added Frameless Tempered Glass Balcony Railing onto Floor 1 of your 3D model!';
    }
    if (q.includes('balcony') || q.includes('railing')) {
      handleAIPlaceZone({ id: `ai-balc-${Date.now()}`, label: 'Front Balcony Railing', modelType: 'balcony_railing', description: '', defaultWidthFt: Math.round(calibration.buildingWidthFt * 0.7), defaultHeightFt: 3.5, buildingSide: 'front', yOffsetFt: calibration.floorHeightFt + 0.35, zOffsetFt: halfD + 3.6 }, chosenMat);
      return 'Placed Front Balcony Railing on Floor 1 of your 3D model with live PKR calculation.';
    }
    if (q.includes('pergola') || q.includes('porch') || q.includes('shed')) {
      handleAIPlaceZone({ id: `ai-perg-${Date.now()}`, label: 'Car Porch Steel Pergola', modelType: 'pergola_shed', description: '', defaultWidthFt: 16, defaultHeightFt: 10, buildingSide: 'front', yOffsetFt: 0, zOffsetFt: halfD + 5.5 }, chosenMat);
      return 'Added Car Porch Steel Pergola canopy over your courtyard in 3D!';
    }
    if (q.includes('window')) {
      handleAIPlaceZone({ id: `ai-win-${Date.now()}`, label: 'Window Security Grill', modelType: 'window_grill', description: '', defaultWidthFt: 6, defaultHeightFt: 5, buildingSide: 'front', yOffsetFt: 3.5, zOffsetFt: halfD + 0.25 }, chosenMat);
      return 'Added Window Security Grill onto the front elevation of your 3D model!';
    }
    if (q.includes('boundary') || q.includes('wall')) {
      handleAIPlaceZone({ id: `ai-wall-${Date.now()}`, label: 'Boundary Wall Grill', modelType: 'boundary_grill', description: '', defaultWidthFt: 22, defaultHeightFt: 3, buildingSide: 'front', yOffsetFt: 6.2, zOffsetFt: halfD + 10 }, chosenMat);
      return 'Added Boundary Wall Security Grill along your front perimeter!';
    }
    if (q.includes('door')) {
      handleAIPlaceZone({ id: `ai-door-${Date.now()}`, label: 'Pivot Steel Entry Door', modelType: 'steel_door', description: '', defaultWidthFt: 5, defaultHeightFt: 8, buildingSide: 'front', yOffsetFt: 0, zOffsetFt: halfD + 0.3 }, chosenMat);
      return 'Placed Architectural Pivot Steel Entry Door on the front entrance!';
    }
    if (q.includes('spiral') || q.includes('stair')) {
      handleAIPlaceZone({ id: `ai-stair-${Date.now()}`, label: 'Spiral Steel Staircase', modelType: 'spiral_staircase', description: '', defaultWidthFt: 6, defaultHeightFt: 11, buildingSide: 'right', yOffsetFt: 0, zOffsetFt: halfD + 2 }, chosenMat);
      return 'Added Spiral Steel Staircase to your 3D model!';
    }
    handleAIPlaceZone({ id: `ai-gate-${Date.now()}`, label: 'Main CNC Front Gate', modelType: 'front_gate', description: '', defaultWidthFt: 14, defaultHeightFt: 7.5, buildingSide: 'front', yOffsetFt: 0, zOffsetFt: halfD + 10 }, chosenMat);
    return 'Placed a 14ft × 7.5ft CNC Front Gate on your 3D model! You can rotate, customize material, or add more items.';
  };

  const handleAddLine = (start: Point3D, end: Point3D, buildingSide: BuildingSide, surfaceName: string) => {
    if (!activeProduct) return;
    const newLine = computeStudioLine({
      start, end, buildingSide, surfaceName, product: activeProduct,
      materialName: activeMaterial, gaugeLabel: activeGauge, coating: activeCoating,
      heightFt: customHeightFt, quantity: 1, calibration,
      model3DTypeOverride: (activeCategoryId as Fabrication3DModelType) || inferModel3DType(activeProduct),
    });
    setLines((prev) => [...prev, newLine]);
    setSelectedLineId(newLine.id);
    showToast(`Placed ${newLine.productCode} (${formatFeetAndInches(newLine.calibratedLengthFt)}) — ${formatPrice(newLine.estimatedPrice, true)}`);
  };

  const handleApplyARulerMeasurement = (measurement: ARMeasurement) => {
    if (!activeProduct) return;
    const dims = measurementToFabricationDimsFt(measurement);
    const widthFt = Math.max(0.1, Number(dims.widthFt.toFixed(2)));
    const heightFt = Math.max(0.1, Number((measurement.mode === 'line' ? customHeightFt : dims.heightFt).toFixed(2)));
    const halfD = calibration.buildingDepthFt / 2;
    const halfW = widthFt / 2;

    const newLine = computeStudioLine({
      start: { x: -halfW, y: 0, z: halfD + 10 },
      end: { x: halfW, y: 0, z: halfD + 10 },
      buildingSide: 'front',
      surfaceName: `ARuler ${measurement.label} (${widthFt}ft × ${heightFt}ft • ${measurement.plane.toUpperCase()})`,
      product: activeProduct,
      materialName: activeMaterial,
      gaugeLabel: activeGauge,
      coating: activeCoating,
      heightFt,
      quantity: 1,
      calibration,
      model3DTypeOverride: (activeCategoryId as Fabrication3DModelType) || inferModel3DType(activeProduct),
    });

    setLines((prev) => [...prev, newLine]);
    setSelectedLineId(newLine.id);
    showToast(
      `ARuler added ${newLine.productCode} (${formatFeetAndInches(newLine.calibratedLengthFt)} × ${newLine.heightFt}ft = ${newLine.areaSqFt} sq.ft) — ${formatPrice(newLine.estimatedPrice, true)}`
    );
  };

  const handleARulerWhatsApp = (measurement: ARMeasurement) => {
    const dims = measurementToFabricationDimsFt(measurement);
    const areaSqFt = Math.max(0.1, Number(dims.sqFt.toFixed(2)));
    const rate = activeProduct?.pricePerSqFt || 2500;
    const estPKR = Math.round(areaSqFt * rate);

    let msg = `*MUGHAL STEEL — ARULER PRO 3D PRECISION QUOTE*\n\n`;
    msg += `*Measurement Mode:* ${measurement.label} (${measurement.plane.toUpperCase()} Plane)\n`;
    msg += `*Exact Dimensions (ft):* ${dims.widthFt.toFixed(2)}ft × ${dims.heightFt.toFixed(2)}ft`;
    if (measurement.mode === 'box_3d') {
      msg += ` × Depth ${dims.depthFt.toFixed(2)}ft`;
    }
    msg += `\n`;
    if (measurement.mode === 'area_2d') {
      msg += `*2D Perimeter (P):* ${formatLength(measurement.perimeterM, 'cm')} (${formatLength(measurement.perimeterM, 'mm')})\n`;
      msg += `*2D Surface Area (S):* ${formatArea(measurement.surfaceAreaM2, 'cm')} (${areaSqFt} sq.ft)\n`;
      msg += `*Squareness Diagonal:* ${formatLength(measurement.diagonalM, 'cm')}\n`;
    } else if (measurement.mode === 'box_3d') {
      msg += `*3D Box Perimeter (P):* ${formatLength(measurement.perimeterM, 'cm')}\n`;
      msg += `*3D Surface Area (S):* ${formatArea(measurement.surfaceAreaM2, 'cm')}\n`;
      msg += `*3D Height/Depth (H):* ${formatLength(measurement.heightM, 'cm')}\n`;
      msg += `*3D Volume (V):* ${formatVolume(measurement.volumeM3, 'cm')}\n`;
    } else if (measurement.mode === 'height') {
      msg += `*Vertical Height:* ${formatLength(measurement.heightM, 'm')} (${dims.heightFt.toFixed(2)}ft)\n`;
    } else {
      msg += `*Measured Length:* ${formatLength(measurement.widthM, 'cm')} (${dims.widthFt.toFixed(2)}ft)\n`;
    }
    if (activeProduct) {
      msg += `\n*Selected Product:* ${activeProduct.productCode} — ${activeProduct.name}\n`;
      msg += `*Material:* ${activeMaterial} | *Gauge:* ${activeGauge} | *Coating:* ${activeCoating}\n`;
      msg += `*Est. Fabrication Cost:* Rs. ${estPKR.toLocaleString()} (${areaSqFt} sq.ft @ Rs. ${rate.toLocaleString()}/sq.ft)\n`;
    }
    msg += `\n*Customer:* ${customerName || 'Client'} | ${customerPhone || 'To be confirmed'} (${customerCity})\n`;
    msg += `Measured via Mughal Steel ARuler Pro 3D: ${window.location.origin}/try-at-home`;
    window.open(getWhatsAppUrl(msg), '_blank');
  };

  const updateSelectedLine = (patch: Partial<Studio3DLine>) => {
    if (!selectedLineId) return;
    setLines((prev) => prev.map((l) => (l.id === selectedLineId ? recalculateStudioLine(l, products, calibration, patch) : l)));
  };

  const selectedLine = useMemo(() => lines.find((l) => l.id === selectedLineId) || null, [lines, selectedLineId]);
  const summary = useMemo(() => summarizeStudioLines(lines), [lines]);

  const handleSaveDesign = async () => {
    const saved = await addStudio3DDesign({
      id: savedDesignId || undefined, designCode: savedDesignCode || undefined,
      title: designTitle.trim() || '360° Building Fabrication Project',
      customerName: customerName.trim() || 'Walk-in Studio Client',
      customerPhone: customerPhone.trim() || 'Not Provided',
      customerEmail: user?.email || '', customerCity: customerCity.trim() || 'Pakistan',
      projectCategory: activeProduct?.category ? String(activeProduct.category) : 'Modern Home',
      calibration, scanImages, lines, totalItems: summary.totalItems, totalLines: summary.totalLines,
      totalSqFt: summary.totalSqFt, totalRunningFt: summary.totalRunningFt,
      estimatedTotalPKR: summary.estimatedTotalPKR, siteInstallation, status: 'saved',
    });
    setSavedDesignId(saved.id); setSavedDesignCode(saved.designCode);
    showToast(`3D Design saved (${saved.designCode}) — synced with Admin Panel!`);
    return { id: saved.id, code: saved.designCode };
  };

  const handleAddDesignToCart = async () => {
    if (lines.length === 0) { showToast('Draw at least one fabrication line on the 3D building first.'); return; }
    const { id, code } = await handleSaveDesign();
    const { addedCount, updatedCount } = addStudio3DDesignToCart(lines, code, id);
    showToast(`Synced to Cart (${code}): ${addedCount} added, ${updatedCount} updated — no duplicates!`);
    setCartOpen(true);
  };

  const handleSendWhatsAppQuotation = async () => {
    if (lines.length === 0) { showToast('Draw at least one fabrication line before requesting a quotation.'); return; }
    const { code } = await handleSaveDesign();
    let msg = `*MUGHAL STEEL FABRICATION — 360° 3D BUILDING STUDIO QUOTATION*\n\n`;
    msg += `*Saved 3D Design Ref:* ${code}\n*Project:* ${designTitle}\n*Customer:* ${customerName || 'Client'} | ${customerPhone || 'To be confirmed'} (${customerCity})\n`;
    msg += `*Scale:* ${calibration.referenceMode === 'estimated_preview' ? 'Approximate Visual Estimate' : `Calibrated (${calibration.buildingWidthFt}ft × ${calibration.buildingDepthFt}ft, ${calibration.floorCount} Floors)`}\n\n`;
    lines.forEach((line, idx) => {
      msg += `${idx + 1}. *${line.productCode}* — ${line.productName} (${line.buildingSide.toUpperCase()})\n`;
      msg += `   ${formatFeetAndInches(line.calibratedLengthFt)} × ${line.heightFt}ft | ${line.material} | ${line.gauge} | Est: *Rs. ${line.estimatedPrice.toLocaleString()}*\n`;
    });
    msg += `\n*Estimated Overall Project Cost: Rs. ${summary.estimatedTotalPKR.toLocaleString()}*\n`;
    msg += `3D Studio Link: ${window.location.origin}/try-at-home?design=${code}`;
    window.open(getWhatsAppUrl(msg), '_blank');
  };

  const capturedSidesCount = (['front', 'right', 'rear', 'left'] as const).filter((s) => Boolean(scanImages[s])).length;

  return (
    <div className="space-y-5">
      <div className="bg-[#0B1324] border border-slate-700/80 rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#F5C542] text-[#070C15] flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/20"><Camera className="w-6 h-6" /></div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">Try at Home — Live Camera 360° Building Scanner &amp; 3D Fabrication Studio</h2>
              <p className="text-xs text-slate-400 mt-0.5">Scan around your building in 360°, rotate 3D view, draw calibrated lines &amp; place Mughal Steel gates, railings, grills &amp; staircases with live PKR pricing.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setActiveStep('aruler')} className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeStep === 'aruler' ? 'bg-[#F5C542] text-[#070C15] shadow-lg shadow-amber-500/20' : 'bg-[#121D33] text-slate-200 border border-slate-700 hover:border-[#F5C542]/50'}`}>
              <Ruler className="w-4 h-4" /><span>ARuler Live 3D Measure</span>
            </button>
            <button type="button" onClick={() => setActiveStep('scan')} className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeStep === 'scan' ? 'bg-[#F5C542] text-[#070C15] shadow-lg' : 'bg-[#121D33] text-slate-200 border border-slate-700 hover:border-[#F5C542]/50'}`}>
              <Camera className="w-4 h-4" /><span>Step A: 360° Camera Scan ({capturedSidesCount}/4)</span>
            </button>
            <button type="button" onClick={() => setActiveStep('viewer')} className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeStep === 'viewer' ? 'bg-[#F5C542] text-[#070C15] shadow-lg' : 'bg-[#121D33] text-slate-200 border border-slate-700 hover:border-[#F5C542]/50'}`}>
              <PenTool className="w-4 h-4" /><span>Step B &amp; C: 360° View &amp; Draw Lines</span>
            </button>
          </div>
        </div>
      </div>

      {statusToast && (
        <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /><span>{statusToast}</span>
        </div>
      )}

      {activeStep === 'scan' ? (
        <BuildingScannerPanel
          scanImages={scanImages}
          setScanImages={(updater) => {
            setReconstructedBlueprint(null);
            setHasCustomUploadedModel(true);
            setScanImages(updater);
          }}
          calibration={calibration}
          setCalibration={setCalibration}
          onBuild3DModel={() => {
            setReconstructedBlueprint(null);
            setHasCustomUploadedModel(true);
            setLines([]);
            setSelectedLineId(null);
            setToolMode('rotate');
            setActiveStep('viewer');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 space-y-4">
            {activeStep === 'aruler' ? (
              <ARRulerStudio
                activeProductLabel={
                  activeProduct
                    ? `${activeProduct.productCode} — ${activeProduct.name}`
                    : QUICK_FABRICATION_CATEGORIES.find((c) => c.id === activeCategoryId)?.label || 'Fabrication Item'
                }
                activeRatePerSqFt={activeProduct?.pricePerSqFt || 2500}
                onApplyMeasurement={handleApplyARulerMeasurement}
                onSendSnapshotWhatsApp={handleARulerWhatsApp}
              />
            ) : (
              <>
                <CameraTo3DAgentPanel
                  products={products}
                  calibration={calibration}
                  onModelReady={(newImages, newCal, _zones, msg, newBlueprint) => {
                    setHasCustomUploadedModel(true);
                    setReconstructedBlueprint(newBlueprint);
                    setScanImages(newImages);
                    setCalibration(newCal);
                    setLines([]);
                    setSelectedLineId(null);
                    setToolMode('rotate');
                    setActiveStep('viewer');
                    showToast(msg);
                  }}
                  onQuickPlaceZone={handleAIPlaceZone}
                  onRunAgentCommand={handleAIAgentCommand}
                />

                <Building3DViewer
                  scanImages={scanImages}
                  calibration={calibration}
                  blueprint={reconstructedBlueprint}
                  onBlueprintReady={setReconstructedBlueprint}
                  lines={lines}
                  selectedLineId={selectedLineId}
                  onSelectLine={setSelectedLineId}
                  toolMode={toolMode}
                  setToolMode={setToolMode}
                  activeProductLabel={QUICK_FABRICATION_CATEGORIES.find((c) => c.id === activeCategoryId)?.label || activeProduct?.item || 'Fabrication Item'}
                  onAddLine={handleAddLine}
                  onUndoLine={() => setLines((p) => p.slice(0, -1))}
                  onDeleteSelectedLine={() => { if (selectedLineId) { setLines((p) => p.filter((l) => l.id !== selectedLineId)); setSelectedLineId(null); } }}
                  onClearAllLines={() => { setLines([]); setSelectedLineId(null); }}
                />
              </>
            )}

            <div className="bg-[#0B1324] border border-slate-700/80 rounded-2xl p-4 space-y-3.5 shadow-xl">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">1. Select Category &amp; Pick Item from Dropdown</span>
                  <span className="text-[10px] font-mono text-[#F5C542]">Active: {activeProduct?.productCode} • Rs. {(activeProduct?.pricePerSqFt || 0).toLocaleString()}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 relative">
                  {QUICK_FABRICATION_CATEGORIES.map((cat) => {
                    const catItems = getProductsForCategory(cat.id);
                    const isOpen = openCategoryDropdownId === cat.id;
                    const isSelected = activeCategoryId === cat.id;
                    return (
                      <div key={cat.id} className="relative">
                        <button
                          type="button"
                          onClick={() => handleCategorySelect(cat.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? 'bg-[#F5C542] text-[#070C15] shadow-md'
                              : 'bg-[#121D33] text-slate-300 border border-slate-700/80 hover:border-[#F5C542]/50'
                          }`}
                        >
                          <span>{cat.label}</span>
                          <span className={`text-[9px] font-mono px-1 rounded ${isSelected ? 'bg-black/20 text-[#070C15]' : 'bg-black/50 text-[#F5C542]'}`}>
                            {catItems.length}
                          </span>
                          <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {isOpen && (
                          <div className="absolute left-0 top-full mt-1.5 z-40 w-72 sm:w-80 bg-[#080F1E] border border-[#F5C542]/60 rounded-xl shadow-2xl p-2 space-y-1 max-h-64 overflow-y-auto">
                            <div className="px-2 py-1 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-[#F5C542] uppercase font-bold">
                              <span className="flex items-center gap-1">
                                <Sparkles className="w-3 h-3" />
                                <span>{cat.label} Items ({catItems.length})</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setOpenCategoryDropdownId(null); }}
                                className="text-slate-400 hover:text-white cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                            {catItems.map((prod) => {
                              const isProdActive = activeProduct?.id === prod.id && isSelected;
                              return (
                                <button
                                  key={prod.id}
                                  type="button"
                                  onClick={() => handleSelectItemFromCategoryDropdown(cat.id, prod)}
                                  className={`w-full p-2 rounded-lg text-left flex items-center gap-2.5 transition cursor-pointer ${
                                    isProdActive
                                      ? 'bg-[#F5C542]/15 border border-[#F5C542]/60'
                                      : 'hover:bg-[#121D33] border border-transparent'
                                  }`}
                                >
                                  <img
                                    src={prod.frontImage || prod.images?.[0] || ''}
                                    alt={prod.name}
                                    className="w-10 h-8 rounded object-cover border border-slate-700 shrink-0 bg-black"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[11px] font-bold text-white truncate">{prod.name}</div>
                                    <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between">
                                      <span>{prod.productCode}</span>
                                      <span className="text-[#F5C542] font-bold">Rs. {(prod.pricePerSqFt || 0).toLocaleString()}/sq.ft</span>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-800">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">2. Select Material &amp; Finish</span>
                <div className="flex flex-wrap gap-2">
                  {studioMaterialsList.map((mat) => (
                    <button key={mat.id} type="button" onClick={() => { setActiveMaterial(mat.name); if (selectedLineId) updateSelectedLine({ material: mat.name }); }} className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 border transition-all ${activeMaterial === mat.name ? 'bg-[#F5C542]/15 border-[#F5C542] text-[#F5C542]' : 'bg-[#121D33] border-slate-700/80 text-slate-300'}`}>
                      <span className="w-2.5 h-2.5 rounded-full border border-white/30" style={{ backgroundColor: mat.color }} /><span>{mat.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-slate-800">
                <div className="md:col-span-5">
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Catalogue Design (Real MFG IDs &amp; Rates)</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                    <select value={activeProduct?.id || ''} onChange={(e) => setSelectedProductId(e.target.value)} className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white">
                      {filteredCatalogProducts.map((p) => <option key={p.id} value={p.id}>{p.productCode} — {p.name} (Rs. {(p.pricePerSqFt || 0).toLocaleString()})</option>)}
                    </select>
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Height (ft)</label>
                  <input type="number" min={1} max={30} step={0.5} value={customHeightFt} onChange={(e) => setCustomHeightFt(Math.max(1, Number(e.target.value) || 3.5))} className="w-full px-2.5 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs font-mono text-white" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Steel Gauge</label>
                  <select value={activeGauge} onChange={(e) => { setActiveGauge(e.target.value); if (selectedLineId) updateSelectedLine({ gauge: e.target.value }); }} className="w-full px-2 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white">
                    {studioGaugesList.map((g) => <option key={g.id} value={g.shortLabel}>{g.shortLabel}</option>)}
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Protective Coating</label>
                  <select value={activeCoating} onChange={(e) => { setActiveCoating(e.target.value); if (selectedLineId) updateSelectedLine({ coating: e.target.value }); }} className="w-full px-2 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white">
                    {studioCoatingsList.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="xl:col-span-4 space-y-4">
            <div className="bg-[#0B1324] border border-slate-700/80 rounded-2xl p-4 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-2"><Calculator className="w-4 h-4 text-[#F5C542]" /><span>Live 3D Measurement &amp; Estimate</span></h3>
                {savedDesignCode && <span className="px-2 py-0.5 rounded bg-[#F5C542]/15 border border-[#F5C542]/40 text-[#F5C542] text-[10px] font-mono font-bold">{savedDesignCode}</span>}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-[#070D19] border border-slate-800">
                  <div className="text-[10px] font-mono uppercase text-slate-400">Drawn Lines / Items</div>
                  <div className="text-sm font-extrabold text-white mt-0.5">{summary.totalLines} Lines • {summary.totalItems} Qty</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#070D19] border border-slate-800">
                  <div className="text-[10px] font-mono uppercase text-slate-400">Total Measured</div>
                  <div className="text-sm font-extrabold text-[#F5C542] mt-0.5">
                    {summary.totalSqFt > 0 ? `${summary.totalSqFt} sq.ft` : ''}{summary.totalSqFt > 0 && summary.totalRunningFt > 0 ? ' + ' : ''}{summary.totalRunningFt > 0 ? `${summary.totalRunningFt} r.ft` : ''}{summary.totalSqFt === 0 && summary.totalRunningFt === 0 ? '0 ft' : ''}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-gradient-to-br from-[#131F38] to-[#0B1324] border border-[#F5C542]/40">
                <div className="flex items-center justify-between text-[11px] text-slate-300"><span>Estimated Overall Project Cost</span><span className="text-[10px] font-mono text-[#F5C542]">PKR</span></div>
                <div className="text-2xl font-extrabold text-[#F5C542] font-mono mt-1">{formatPrice(summary.estimatedTotalPKR, true)}</div>
                {calibration.referenceMode === 'estimated_preview' ? (
                  <div className="mt-2 flex items-start gap-1.5 text-[10px] text-amber-300"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span>Approximate visual estimate. Request site verification before confirming order.</span></div>
                ) : (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-emerald-400"><ShieldCheck className="w-3.5 h-3.5 shrink-0" /><span>Calibrated to {calibration.buildingWidthFt}ft × {calibration.buildingDepthFt}ft building reference.</span></div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5"><Layers className="w-3.5 h-3.5 text-[#F5C542]" /><span>Placed Fabrication Lines ({lines.length})</span></div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {lines.map((line, idx) => (
                    <div key={line.id} onClick={() => setSelectedLineId(line.id)} className={`p-2.5 rounded-xl border cursor-pointer transition-all ${line.id === selectedLineId ? 'bg-[#F5C542]/10 border-[#F5C542]' : 'bg-[#070D19] border-slate-800 hover:border-slate-600'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-white truncate">#{idx + 1} {line.productCode} — {line.productName}</div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">{line.buildingSide.toUpperCase()} • {formatFeetAndInches(line.calibratedLengthFt)} ({line.calibratedLengthFt}ft) × {line.heightFt}ft • {line.material}</div>
                        </div>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setLines((p) => p.filter((l) => l.id !== line.id)); if (selectedLineId === line.id) setSelectedLineId(null); }} className="p-1 text-slate-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-800/80 text-[10px] font-mono">
                        <span className="text-slate-400">{line.pricingMethod === 'running_ft' ? `${line.calibratedLengthFt} r.ft × Rs.${line.unitRate.toLocaleString()}` : `${line.areaSqFt} sq.ft × Rs.${line.unitRate.toLocaleString()}`}</span>
                        <span className="text-[#F5C542] font-bold">{formatPrice(line.estimatedPrice, true)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {selectedLine && (
                <div className="p-3 rounded-xl bg-[#070D19] border border-[#F5C542]/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase text-[#F5C542] flex items-center gap-1"><Sliders className="w-3 h-3" /><span>Edit Line ({selectedLine.productCode})</span></span>
                    <Link to={`/product/${products.find((p) => p.id === selectedLine.productId)?.slug || selectedLine.productCode}?w=${selectedLine.calibratedLengthFt}&h=${selectedLine.heightFt}&qty=${selectedLine.quantity}&from3d=1`} className="text-[10px] font-bold text-sky-400 hover:underline flex items-center gap-1">
                      <span>Open in Calculator</span><ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[9px] font-mono uppercase text-slate-400">Height (ft)</label>
                      <input type="number" min={1} max={30} step={0.5} value={selectedLine.heightFt} onChange={(e) => updateSelectedLine({ heightFt: Math.max(1, Number(e.target.value) || 3.5) })} className="w-full px-2 py-1 rounded bg-[#0E172A] border border-slate-700 text-xs font-mono text-white" />
                    </div>
                    <div>
                      <label className="block text-[9px] font-mono uppercase text-slate-400">Quantity</label>
                      <input type="number" min={1} max={50} value={selectedLine.quantity} onChange={(e) => updateSelectedLine({ quantity: Math.max(1, Number(e.target.value) || 1) })} className="w-full px-2 py-1 rounded bg-[#0E172A] border border-slate-700 text-xs font-mono text-white" />
                    </div>
                    <div>
                      <label className="block text-[9px] font-mono uppercase text-slate-400">Pricing</label>
                      <select value={selectedLine.pricingMethod} onChange={(e) => updateSelectedLine({ pricingMethod: e.target.value as PricingMethod })} className="w-full px-1.5 py-1 rounded bg-[#0E172A] border border-slate-700 text-[11px] text-white">
                        <option value="sqft">Sq.Ft</option><option value="running_ft">Running Ft</option><option value="per_unit">Per Unit</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="Your Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="px-2.5 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white" />
                  <input type="text" placeholder="WhatsApp / Phone" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="px-2.5 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="Project Title" value={designTitle} onChange={(e) => setDesignTitle(e.target.value)} className="px-2.5 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white" />
                  <input type="text" placeholder="City / Location" value={customerCity} onChange={(e) => setCustomerCity(e.target.value)} className="px-2.5 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-xs text-white" />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                  <input type="checkbox" checked={siteInstallation} onChange={(e) => setSiteInstallation(e.target.checked)} className="rounded border-slate-600 bg-slate-900 text-[#F5C542]" />
                  <span>Include On-Site Laser Measurement &amp; Installation</span>
                </label>
              </div>

              <div className="space-y-2 pt-1">
                <button type="button" onClick={handleAddDesignToCart} className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#F5C542] to-amber-500 text-[#070C15] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 transition-all shadow-lg">
                  <ShoppingCart className="w-4 h-4" /><span>ADD 3D FABRICATION DESIGN TO CART</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={handleSaveDesign} className="py-2.5 px-3 rounded-xl bg-[#121D33] border border-slate-700 hover:border-[#F5C542] text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5"><Save className="w-3.5 h-3.5 text-[#F5C542]" /><span>Save Design</span></button>
                  <button type="button" onClick={handleSendWhatsAppQuotation} className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" /><span>WhatsApp Quote</span></button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
