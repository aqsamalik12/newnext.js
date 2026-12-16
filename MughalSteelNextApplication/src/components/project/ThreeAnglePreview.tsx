'use client';
import React, { useState, useEffect } from 'react';
import { Link } from '@/lib/router';
import { Eye, Maximize2, Layers, ShieldCheck, Ruler } from 'lucide-react';
import { handleImageError, FALLBACK_IMAGE_URL } from '../../utils/imageFallback';

export type InspectionAngle = 'front' | 'back' | 'side';

interface ThreeAnglePreviewProps {
  title: string;
  productCode: string;
  subcategoryLabel?: string;
  frontImage?: string;
  backImage?: string;
  sideImage?: string;
  overrideImage?: string;
  frameSpec?: string;
  onFullscreen?: (imgUrl: string) => void;
  tryAtHomeUrl?: string;
}

export const ThreeAnglePreview: React.FC<ThreeAnglePreviewProps> = ({
  title,
  productCode,
  subcategoryLabel,
  frontImage,
  backImage,
  sideImage,
  overrideImage,
  frameSpec = 'Side Depth: 3.5-inch Heavy Gauge Structural Frame',
  onFullscreen,
  tryAtHomeUrl,
}) => {
  const [angle, setAngle] = useState<InspectionAngle>('front');

  useEffect(() => {
    if (overrideImage) {
      setAngle('front');
    }
  }, [overrideImage]);

  const activePhoto =
    angle === 'back'
      ? backImage || overrideImage || frontImage || FALLBACK_IMAGE_URL
      : angle === 'side'
      ? sideImage || overrideImage || frontImage || FALLBACK_IMAGE_URL
      : overrideImage || frontImage || FALLBACK_IMAGE_URL;

  return (
    <div className="space-y-3">
      {/* Three-Angle Inspection Buttons */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { id: 'front', label: 'FRONT VIEW', sub: '0° Elevation' },
            { id: 'back', label: 'BACK VIEW', sub: '180° Rear Frame' },
            { id: 'side', label: 'SIDE VIEW', sub: 'Section & Depth' },
          ] as const
        ).map((tab) => {
          const isActive = angle === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAngle(tab.id)}
              className={`py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer ${
                isActive
                  ? 'bg-brand-gold text-brand-dark border-brand-gold font-black shadow-lg shadow-brand-gold/20'
                  : 'bg-[#0A111F] text-slate-300 border-brand-light/50 hover:border-brand-gold/60 hover:text-white'
              }`}
            >
              <span className="block text-[11px] font-heading font-black tracking-wider">
                {tab.label}
              </span>
              <span
                className={`block text-[9px] font-mono mt-0.5 ${
                  isActive ? 'text-brand-dark/80 font-bold' : 'text-slate-400'
                }`}
              >
                {tab.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Visual Inspection Stage */}
      <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#060B14] border border-brand-gold/40 shadow-2xl group select-none">
        {angle === 'side' ? (
          /* Sharp Side Section & Structural Frame Depth Technical Drawing + Reference Thumbnail */
          <div className="w-full h-full flex flex-col items-center justify-center p-5 bg-gradient-to-b from-[#08101E] to-[#040811] relative">
            <svg
              viewBox="0 0 420 260"
              className="w-full max-w-md h-auto drop-shadow-[0_0_24px_rgba(245,197,66,0.18)]"
              role="img"
              aria-label={`${title} Side View Structural Section`}
            >
              {/* Blueprint grid lines */}
              <defs>
                <pattern id="sideGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1E293B" strokeWidth="0.7" />
                </pattern>
              </defs>
              <rect width="420" height="260" fill="url(#sideGrid)" rx="10" />

              {/* Heavy Structural Gate Pillar */}
              <rect x="65" y="28" width="44" height="204" fill="#1E293B" stroke="#EAB308" strokeWidth="2" />
              <line x1="87" y1="28" x2="87" y2="232" stroke="#EAB308" strokeDasharray="5,4" strokeWidth="1" />

              {/* Side Section of Gate Frame (3.5-inch Heavy Gauge Structural Frame) */}
              <rect x="135" y="42" width="52" height="178" fill="#0F172A" stroke="#F5C542" strokeWidth="2.5" />
              <rect x="145" y="54" width="32" height="154" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />

              {/* Heavy Ball-Bearing Hinges */}
              <rect x="109" y="64" width="26" height="14" rx="2" fill="#EAB308" />
              <rect x="109" y="182" width="26" height="14" rx="2" fill="#EAB308" />

              {/* Depth Dimension Callout */}
              <line x1="135" y1="24" x2="187" y2="24" stroke="#F5C542" strokeWidth="1.8" />
              <line x1="135" y1="18" x2="135" y2="30" stroke="#F5C542" strokeWidth="1.8" />
              <line x1="187" y1="18" x2="187" y2="30" stroke="#F5C542" strokeWidth="1.8" />
              <text x="161" y="15" textAnchor="middle" fill="#F5C542" fontSize="11" fontFamily="monospace" fontWeight="bold">
                3.5&quot; DEPTH
              </text>

              {/* Spec Labels */}
              <text x="215" y="75" fill="#F8FAFC" fontSize="12" fontFamily="sans-serif" fontWeight="bold">
                Heavy Gauge Structural Box Frame
              </text>
              <text x="215" y="96" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                • Outer Tube: 3.5&quot; × 2.0&quot; Solid MS
              </text>
              <text x="215" y="116" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                • CNC Sheet Core: 14G / 16G Laser
              </text>
              <text x="215" y="136" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                • Hinges: Dual Heavy Ball-Bearing
              </text>
              <text x="215" y="156" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                • Welding: Full CO2 MIG Continuous
              </text>
              <text x="215" y="176" fill="#34D399" fontSize="10.5" fontFamily="monospace" fontWeight="bold">
                • Coat: Zinc Primer + 200°C Powder
              </text>
            </svg>

            <div className="mt-2 px-3.5 py-1.5 rounded-lg bg-brand-gold/15 border border-brand-gold/50 text-brand-gold text-xs font-mono font-bold flex items-center gap-2">
              <Ruler className="w-3.5 h-3.5 shrink-0" />
              <span>{frameSpec}</span>
            </div>
          </div>
        ) : (
          <>
            <img
              src={activePhoto}
              alt={`${title} - ${angle.toUpperCase()} View`}
              onError={handleImageError}
              className={`w-full h-full object-cover transition-transform duration-500 ${
                angle === 'back' ? 'scale-x-[-1] brightness-90 contrast-105' : 'group-hover:scale-105'
              }`}
            />
            {angle === 'back' && (
              <div className="absolute bottom-14 left-3 right-3 bg-black/80 backdrop-blur-md border border-brand-gold/40 rounded-lg px-3 py-2 text-[11px] text-slate-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-mono">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-gold shrink-0" />
                  <span>Rear View: Internal Stiffener Channels, Flush Drop-Bolts &amp; Mortise Lock Box</span>
                </span>
              </div>
            )}
          </>
        )}

        {/* Top Left Product Code Badge */}
        <div className="absolute top-3 left-3 bg-black/85 backdrop-blur-md px-3 py-1.5 rounded-lg border border-brand-gold/50 text-xs font-mono text-brand-gold font-bold flex items-center gap-2 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-brand-gold animate-pulse" />
          <span>{productCode}</span>
        </div>

        {/* Top Right Active View Tag */}
        <div className="absolute top-3 right-3 bg-black/85 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-white/20 text-[10px] font-mono text-slate-200 flex items-center gap-1.5">
          <Layers className="w-3 h-3 text-brand-gold" />
          <span>
            {angle === 'front' ? 'FRONT VIEW' : angle === 'back' ? 'BACK VIEW' : 'SIDE VIEW'}
            {subcategoryLabel ? ` • ${subcategoryLabel}` : ''}
          </span>
        </div>

        {/* Bottom Left Fullscreen Trigger */}
        {onFullscreen && angle !== 'side' && (
          <button
            type="button"
            onClick={() => onFullscreen(activePhoto)}
            className="absolute bottom-3 left-3 p-2 rounded-lg bg-black/75 hover:bg-brand-gold hover:text-brand-dark text-white border border-stone-700 transition cursor-pointer shadow-lg"
            title="View full resolution"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        )}

        {/* Bottom Right Try at Home Trigger */}
        {tryAtHomeUrl && (
          <Link
            to={tryAtHomeUrl}
            className="absolute bottom-3 right-3 bg-gradient-to-r from-amber-500 to-brand-gold text-brand-dark hover:brightness-110 text-xs font-heading font-black px-3.5 py-2 rounded-lg shadow-xl transition flex items-center gap-1.5 uppercase tracking-wider"
          >
            <Eye className="w-4 h-4" />
            <span>Try at Home →</span>
          </Link>
        )}
      </div>
    </div>
  );
};
