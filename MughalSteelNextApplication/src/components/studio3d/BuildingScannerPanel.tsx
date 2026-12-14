'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Camera, Upload, RotateCcw, CheckCircle2, Sparkles, Eye, Trash2,
  Ruler, Layers, AlertTriangle, Video, VideoOff, SwitchCamera, Box, Plus, Building2, X,
} from 'lucide-react';
import type { BuildingCalibration, BuildingScanImages, BuildingSide } from '../../types';

interface BuildingScannerPanelProps {
  scanImages: BuildingScanImages;
  setScanImages: React.Dispatch<React.SetStateAction<BuildingScanImages>>;
  calibration: BuildingCalibration;
  setCalibration: React.Dispatch<React.SetStateAction<BuildingCalibration>>;
  onBuild3DModel: () => void;
}

const FOUR_MAIN_SIDES: { id: Exclude<BuildingSide, 'roof'>; label: string; angle: string; hint: string }[] = [
  { id: 'front', label: 'Front View', angle: '0Â°', hint: 'Main gate, porch & front elevation' },
  { id: 'right', label: 'Right View', angle: '90Â°', hint: 'Right boundary wall, side balconies & windows' },
  { id: 'rear', label: 'Rear View', angle: '180Â°', hint: 'Backyard facade, spiral stairs & service doors' },
  { id: 'left', label: 'Left View', angle: '270Â°', hint: 'Left side elevation, louvers & window grills' },
];

const SAMPLE_BUILDINGS = [
  {
    id: 'modern-1kanal',
    title: 'Modern 1-Kanal Villa',
    subtitle: '50ft Ã— 45ft â€¢ 2 Stories',
    calibration: { buildingWidthFt: 50, buildingDepthFt: 45, floorCount: 2, floorHeightFt: 11, referenceMode: 'known_reference' as const, referenceNote: 'Standard 1-Kanal (50ft front) calibrated reference' },
    images: {
      front: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      right: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80',
      rear: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      left: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
    },
  },
  {
    id: 'contemporary-10marla',
    title: '10-Marla Urban Residence',
    subtitle: '35ft Ã— 40ft â€¢ 2 Stories',
    calibration: { buildingWidthFt: 35, buildingDepthFt: 40, floorCount: 2, floorHeightFt: 10.5, referenceMode: 'known_reference' as const, referenceNote: 'Standard 10-Marla (35ft front) calibrated reference' },
    images: {
      front: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      right: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80',
      rear: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      left: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
    },
  },
  {
    id: 'classical-farmhouse',
    title: 'Classical Estate / Farmhouse',
    subtitle: '60ft Ã— 50ft â€¢ 2 Stories',
    calibration: { buildingWidthFt: 60, buildingDepthFt: 50, floorCount: 2, floorHeightFt: 12, referenceMode: 'known_reference' as const, referenceNote: 'Estate facade (60ft front) calibrated reference' },
    images: {
      front: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
      right: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80',
      rear: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      left: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80',
    },
  },
];

export const BuildingScannerPanel: React.FC<BuildingScannerPanelProps> = ({
  scanImages, setScanImages, calibration, setCalibration, onBuild3DModel,
}) => {
  const [captureMode, setCaptureMode] = useState<'camera' | 'upload'>('camera');
  const [activeSide, setActiveSide] = useState<Exclude<BuildingSide, 'roof'>>('front');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewLightbox, setPreviewLightbox] = useState<{ label: string; url: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sideFileInputRef = useRef<HTMLInputElement>(null);
  const roofFileInputRef = useRef<HTMLInputElement>(null);
  const cornerFileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetSideRef = useRef<Exclude<BuildingSide, 'roof'>>('front');

  const capturedCount = FOUR_MAIN_SIDES.filter((s) => Boolean(scanImages[s.id])).length;
  const progressPercent = Math.round((capturedCount / 4) * 100);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async (requestedFacing: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is not available in this browser or context. Use "Upload Existing Building Photos" below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: requestedFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err: any) {
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access in browser settings or upload building photos directly.'
          : 'Unable to access live camera. You can upload photos for all 4 building sides instead.'
      );
      setCameraActive(false);
    }
  };

  const captureCurrentSideFromCamera = (side: Exclude<BuildingSide, 'roof'>) => {
    const video = videoRef.current;
    if (!video || !cameraActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setScanImages((prev) => ({ ...prev, [side]: canvas.toDataURL('image/jpeg', 0.88) }));
    const idx = FOUR_MAIN_SIDES.findIndex((s) => s.id === side);
    setActiveSide(FOUR_MAIN_SIDES[(idx + 1) % 4].id);
  };

  const triggerSideUpload = (side: Exclude<BuildingSide, 'roof'>) => {
    uploadTargetSideRef.current = side;
    sideFileInputRef.current?.click();
  };

  const handleSideFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const side = uploadTargetSideRef.current;
    const reader = new FileReader();
    reader.onload = () => setScanImages((prev) => ({ ...prev, [side]: reader.result as string }));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRoofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setScanImages((prev) => ({ ...prev, roof: reader.result as string }));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCornerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/')).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => setScanImages((prev) => ({ ...prev, corners: [...(prev.corners || []), reader.result as string].slice(0, 8) }));
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const applyPlotPreset = (widthFt: number, depthFt: number, floors: number, note: string) => {
    setCalibration((prev) => ({ ...prev, buildingWidthFt: widthFt, buildingDepthFt: depthFt, floorCount: floors, referenceMode: 'known_reference', referenceNote: note }));
  };

  return (
    <div className="space-y-6">
      <input ref={sideFileInputRef} type="file" accept="image/*" className="hidden" onChange={handleSideFileChange} />
      <input ref={roofFileInputRef} type="file" accept="image/*" className="hidden" onChange={handleRoofUpload} />
      <input ref={cornerFileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleCornerUpload} />

      <div className="bg-[#0B1324] border border-slate-700/70 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => setCaptureMode('camera')} className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all ${captureMode === 'camera' ? 'bg-[#F5C542] text-[#070C15] shadow-lg shadow-amber-500/20' : 'bg-[#121D33] text-slate-300 border border-slate-700 hover:border-amber-400/50'}`}>
            <Camera className="w-4 h-4" />
            <span>B. Scan Building Using Live Camera</span>
          </button>
          <button type="button" onClick={() => { stopCamera(); setCaptureMode('upload'); }} className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all ${captureMode === 'upload' ? 'bg-[#F5C542] text-[#070C15] shadow-lg shadow-amber-500/20' : 'bg-[#121D33] text-slate-300 border border-slate-700 hover:border-amber-400/50'}`}>
            <Upload className="w-4 h-4" />
            <span>A. Upload Existing Building Photos</span>
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="min-w-[170px]">
            <div className="flex items-center justify-between text-[11px] font-mono mb-1">
              <span className="text-slate-400 uppercase">Scan Progress</span>
              <span className="text-[#F5C542] font-bold">{capturedCount}/4 Sides</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-amber-500 to-[#F5C542] transition-all duration-500" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          <button type="button" onClick={() => { stopCamera(); onBuild3DModel(); }} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F5C542] to-amber-500 text-[#070C15] font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 hover:brightness-110 transition-all shadow-lg shadow-amber-500/25 shrink-0">
            <Box className="w-4 h-4" />
            <span>Build 3D Model</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-5">
          {captureMode === 'camera' && (
            <div className="bg-[#0B1324] border border-slate-700/70 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 bg-[#0F192E] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${cameraActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                  <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                    Live Building Scanner â€” Active Target: {FOUR_MAIN_SIDES.find((s) => s.id === activeSide)?.label} ({FOUR_MAIN_SIDES.find((s) => s.id === activeSide)?.angle})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {!cameraActive ? (
                    <button type="button" onClick={() => startCamera()} className="px-3.5 py-1.5 rounded-lg bg-[#F5C542] text-[#070C15] text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 hover:brightness-110">
                      <Video className="w-3.5 h-3.5" /><span>Start Live Camera</span>
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={() => { const next = facingMode === 'environment' ? 'user' : 'environment'; setFacingMode(next); startCamera(next); }} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 hover:bg-slate-700">
                        <SwitchCamera className="w-3.5 h-3.5" /><span>Flip</span>
                      </button>
                      <button type="button" onClick={stopCamera} className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 text-[11px] font-semibold flex items-center gap-1.5 hover:bg-red-500/30">
                        <VideoOff className="w-3.5 h-3.5" /><span>Stop Camera</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="relative aspect-video bg-[#060B15] flex items-center justify-center overflow-hidden">
                {cameraActive ? (
                  <>
                    <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                    <div className="pointer-events-none absolute inset-6 border border-[#F5C542]/45 rounded-xl">
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/65 text-[#F5C542] text-[11px] font-mono font-bold">
                        {FOUR_MAIN_SIDES.find((s) => s.id === activeSide)?.label} â€¢ {FOUR_MAIN_SIDES.find((s) => s.id === activeSide)?.angle}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-6 max-w-md space-y-3">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5C542]/10 border border-[#F5C542]/30 flex items-center justify-center text-[#F5C542]">
                      <Camera className="w-7 h-7" />
                    </div>
                    <h3 className="text-sm font-bold text-white">Capture All 4 Sides of Your Building</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Capture Front (0Â°), Right (90Â°), Rear (180Â°), and Left (270Â°) elevations using your phone or laptop camera â€” or upload existing photos below.
                    </p>
                    {cameraError && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-xs flex items-start gap-2 text-left">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                        <span>{cameraError}</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button type="button" onClick={() => startCamera()} className="px-4 py-2.5 rounded-xl bg-[#F5C542] text-[#070C15] text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 hover:brightness-110">
                        <Camera className="w-4 h-4" /><span>Start Live Camera</span>
                      </button>
                      <button type="button" onClick={() => triggerSideUpload(activeSide)} className="px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-700">
                        <Upload className="w-4 h-4" /><span>Upload {activeSide} Photo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-[#0F192E] border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {FOUR_MAIN_SIDES.map((side) => {
                  const hasImg = Boolean(scanImages[side.id]);
                  const isActive = activeSide === side.id;
                  return (
                    <button key={side.id} type="button" onClick={() => { setActiveSide(side.id); if (cameraActive) captureCurrentSideFromCamera(side.id); else triggerSideUpload(side.id); }} className={`px-3 py-2.5 rounded-xl text-left border transition-all ${isActive ? 'bg-[#F5C542]/15 border-[#F5C542] text-white' : hasImg ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200' : 'bg-[#121D33] border-slate-700/80 text-slate-300 hover:border-amber-400/50'}`}>
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>Capture {side.id.charAt(0).toUpperCase() + side.id.slice(1)} Side</span>
                        {hasImg && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{side.angle}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-[#0B1324] border border-slate-700/70 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#F5C542]" />
                  <span>Captured Building Elevations ({capturedCount}/4)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Each photo maps onto its matching 3D building facade.</p>
              </div>
              <button type="button" onClick={() => roofFileInputRef.current?.click()} className="px-3 py-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:border-[#F5C542]/50 text-[11px] font-semibold flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-[#F5C542]" />
                <span>{scanImages.roof ? 'Replace Roof Photo' : 'Optional: Roof Photo'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {FOUR_MAIN_SIDES.map((side) => {
                const imgUrl = scanImages[side.id];
                return (
                  <div key={side.id} className={`rounded-xl overflow-hidden border transition-all flex flex-col ${imgUrl ? 'bg-[#0E172A] border-emerald-500/40' : 'bg-[#09101E] border-slate-700/70 border-dashed'}`}>
                    <div className="relative h-32 bg-[#060B15] flex items-center justify-center overflow-hidden">
                      {imgUrl ? (
                        <>
                          <img src={imgUrl} alt={side.label} className="w-full h-full object-cover" />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[#F5C542] text-[10px] font-mono font-bold">{side.angle}</span>
                          <button type="button" onClick={() => setPreviewLightbox({ label: `${side.label} (${side.angle})`, url: imgUrl })} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/70 text-white hover:text-[#F5C542]" title="Preview Captured Image">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <div className="text-center p-3">
                          <Building2 className="w-6 h-6 text-slate-600 mx-auto mb-1" />
                          <span className="text-[11px] font-mono text-slate-500">{side.angle} Empty</span>
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-white flex items-center justify-between">
                          <span>{side.label}</span>
                          {imgUrl && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug mt-0.5">{side.hint}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => triggerSideUpload(side.id)} className="flex-1 px-2 py-1.5 rounded-lg bg-[#16233C] hover:bg-[#1E2F4F] text-slate-200 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1">
                          {imgUrl ? <RotateCcw className="w-3 h-3" /> : <Upload className="w-3 h-3" />}
                          <span>{imgUrl ? 'Retake' : 'Upload'}</span>
                        </button>
                        {imgUrl && (
                          <button type="button" onClick={() => setScanImages((prev) => { const next = { ...prev }; delete next[side.id]; return next; })} className="p-1.5 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-300">Corner &amp; Overlapping Photos ({scanImages.corners?.length || 0}):</span>
              {(scanImages.corners || []).map((url, idx) => (
                <div key={idx} className="relative w-10 h-10 rounded-lg overflow-hidden border border-slate-700 group">
                  <img src={url} alt={`Corner ${idx + 1}`} className="w-full h-full object-cover" />
                  <button type="button" onClick={() => setScanImages((prev) => ({ ...prev, corners: (prev.corners || []).filter((_, i) => i !== idx) }))} className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => cornerFileInputRef.current?.click()} className="px-2.5 py-1.5 rounded-lg bg-[#121D33] border border-dashed border-slate-600 text-slate-300 hover:border-[#F5C542] text-[11px] font-semibold flex items-center gap-1">
                <Plus className="w-3.5 h-3.5 text-[#F5C542]" /><span>Add Corner Photos</span>
              </button>
            </div>
          </div>
        </div>

        <div className="xl:col-span-4 space-y-5">
          <div className="bg-[#0B1324] border border-slate-700/70 rounded-2xl p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Ruler className="w-4 h-4 text-[#F5C542]" /><span>Real-World Scale Calibration</span>
            </h3>
            <div className="grid grid-cols-3 gap-1.5">
              {([{ id: 'known_reference', label: 'Known Ref' }, { id: 'site_verified', label: 'Site Verified' }, { id: 'estimated_preview', label: 'Approx Preview' }] as const).map((m) => (
                <button key={m.id} type="button" onClick={() => setCalibration((prev) => ({ ...prev, referenceMode: m.id }))} className={`py-2 px-2 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${calibration.referenceMode === m.id ? 'bg-[#F5C542]/15 border-[#F5C542] text-[#F5C542]' : 'bg-[#121D33] border-slate-700 text-slate-400'}`}>
                  {m.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => applyPlotPreset(25, 38, 2, '5 Marla 25ft')} className="px-2.5 py-1 rounded-md bg-[#121D33] border border-slate-700 text-[10px] text-slate-300 hover:border-[#F5C542]">5 Marla (25ft)</button>
              <button type="button" onClick={() => applyPlotPreset(35, 45, 2, '10 Marla 35ft')} className="px-2.5 py-1 rounded-md bg-[#121D33] border border-slate-700 text-[10px] text-slate-300 hover:border-[#F5C542]">10 Marla (35ft)</button>
              <button type="button" onClick={() => applyPlotPreset(50, 50, 2, '1 Kanal 50ft')} className="px-2.5 py-1 rounded-md bg-[#121D33] border border-slate-700 text-[10px] text-slate-300 hover:border-[#F5C542]">1 Kanal (50ft)</button>
              <button type="button" onClick={() => applyPlotPreset(65, 55, 3, 'Plaza 65ft')} className="px-2.5 py-1 rounded-md bg-[#121D33] border border-slate-700 text-[10px] text-slate-300 hover:border-[#F5C542]">Plaza (65ft)</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Front Width (ft)</label>
                <input type="number" min={12} max={200} value={calibration.buildingWidthFt} onChange={(e) => setCalibration((p) => ({ ...p, buildingWidthFt: Math.max(12, Number(e.target.value) || 40) }))} className="w-full px-3 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-white text-xs font-mono" />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Side Depth (ft)</label>
                <input type="number" min={12} max={200} value={calibration.buildingDepthFt} onChange={(e) => setCalibration((p) => ({ ...p, buildingDepthFt: Math.max(12, Number(e.target.value) || 40) }))} className="w-full px-3 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-white text-xs font-mono" />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Stories</label>
                <select value={calibration.floorCount} onChange={(e) => setCalibration((p) => ({ ...p, floorCount: Number(e.target.value) || 2 }))} className="w-full px-3 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-white text-xs font-mono">
                  <option value={1}>1 Floor</option><option value={2}>2 Floors (G+1)</option><option value={3}>3 Floors (G+2)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Floor Height (ft)</label>
                <input type="number" min={8} max={18} step={0.5} value={calibration.floorHeightFt} onChange={(e) => setCalibration((p) => ({ ...p, floorHeightFt: Math.max(8, Number(e.target.value) || 11) }))} className="w-full px-3 py-2 rounded-lg bg-[#070D19] border border-slate-700 text-white text-xs font-mono" />
              </div>
            </div>
          </div>

          <div className="bg-[#0B1324] border border-slate-700/70 rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F5C542]" /><span>Load Sample 4-Side Building</span>
            </h3>
            <div className="space-y-2">
              {SAMPLE_BUILDINGS.map((sample) => (
                <button key={sample.id} type="button" onClick={() => { setScanImages(sample.images); setCalibration(sample.calibration); stopCamera(); onBuild3DModel(); }} className="w-full p-2.5 rounded-xl bg-[#101A30] hover:bg-[#162340] border border-slate-700/80 hover:border-[#F5C542]/60 flex items-center gap-3 text-left transition-all">
                  <img src={sample.images.front} alt={sample.title} className="w-14 h-11 rounded-lg object-cover shrink-0 border border-slate-700" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">{sample.title}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{sample.subtitle}</div>
                  </div>
                  <span className="text-[10px] font-bold text-[#F5C542] uppercase shrink-0">Load 3D â†’</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {previewLightbox && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setPreviewLightbox(null)}>
          <div className="max-w-3xl w-full bg-[#0B1324] border border-slate-700 rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-[#F5C542] uppercase">{previewLightbox.label}</span>
              <button type="button" onClick={() => setPreviewLightbox(null)} className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <img src={previewLightbox.url} alt={previewLightbox.label} className="w-full max-h-[75vh] object-contain bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};

