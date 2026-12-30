'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Paintbrush, Wand2, Check, X, RotateCcw } from 'lucide-react';

interface BackgroundRemoverModalProps {
  sourceImageUrl: string;
  onApplyTransparentPng: (transparentPngDataUrl: string) => void;
  onClose: () => void;
}

/**
 * Preserves existing PNG transparency and provides automatic border flood-fill
 * background removal + manual Erase/Restore cleanup brush for opaque product photos.
 */
export const BackgroundRemoverModal: React.FC<BackgroundRemoverModalProps> = ({
  sourceImageUrl,
  onApplyTransparentPng,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const origDataRef = useRef<ImageData | null>(null);
  const [tolerance, setTolerance] = useState<number>(36);
  const [tool, setTool] = useState<'erase' | 'restore'>('erase');
  const [brushSize, setBrushSize] = useState<number>(18);
  const [isDrawing, setIsDrawing] = useState(false);

  const loadOriginal = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      canvas.width = Math.max(64, Math.round((img.naturalWidth || 400) * scale));
      canvas.height = Math.max(64, Math.round((img.naturalHeight || 400) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      origDataRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    };
    img.src = sourceImageUrl;
  };

  useEffect(() => {
    loadOriginal();
  }, [sourceImageUrl]);

  const runAutoBackgroundRemove = () => {
    const canvas = canvasRef.current;
    if (!canvas || !origDataRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const imgData = new ImageData(new Uint8ClampedArray(origDataRef.current.data), w, h);
    const d = imgData.data;

    // Sample corner background color
    const corners = [0, (w - 1) * 4, (h - 1) * w * 4, (w * h - 1) * 4];
    let bgR = 0, bgG = 0, bgB = 0;
    corners.forEach((ci) => {
      bgR += d[ci];
      bgG += d[ci + 1];
      bgB += d[ci + 2];
    });
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;

    const visited = new Uint8Array(w * h);
    const stack: number[] = [];
    for (let x = 0; x < w; x++) {
      stack.push(x, (h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      stack.push(y * w, y * w + (w - 1));
    }

    const thresh = tolerance * 2.4;
    while (stack.length > 0) {
      const idx = stack.pop()!;
      if (visited[idx]) continue;
      visited[idx] = 1;
      const pi = idx * 4;
      if (d[pi + 3] === 0) continue;
      const dist = Math.hypot(d[pi] - bgR, d[pi + 1] - bgG, d[pi + 2] - bgB);
      if (dist <= thresh) {
        d[pi + 3] = 0;
        const x = idx % w;
        const y = Math.floor(idx / w);
        if (x > 0) stack.push(idx - 1);
        if (x < w - 1) stack.push(idx + 1);
        if (y > 0) stack.push(idx - w);
        if (y < h - 1) stack.push(idx + w);
      }
    }

    ctx.putImageData(imgData, 0, 0);
  };

  const applyBrushAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !origDataRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const cx = Math.round(((clientX - rect.left) / rect.width) * canvas.width);
    const cy = Math.round(((clientY - rect.top) / rect.height) * canvas.height);

    const w = canvas.width;
    const h = canvas.height;
    const cur = ctx.getImageData(0, 0, w, h);
    const orig = origDataRef.current.data;
    const r = brushSize;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const pi = (ny * w + nx) * 4;
        if (tool === 'erase') {
          cur.data[pi + 3] = 0;
        } else {
          cur.data[pi] = orig[pi];
          cur.data[pi + 1] = orig[pi + 1];
          cur.data[pi + 2] = orig[pi + 2];
          cur.data[pi + 3] = orig[pi + 3];
        }
      }
    }
    ctx.putImageData(cur, 0, 0);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-[#0B1324] border border-[#F5C542]/50 rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="text-xs font-extrabold text-[#F5C542] uppercase tracking-wider flex items-center gap-2">
            <Wand2 className="w-4 h-4" />
            <span>Transparent PNG Background Removal &amp; Manual Cleanup</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runAutoBackgroundRemove}
                className="px-3 py-1.5 rounded-lg bg-[#F5C542] text-[#070D19] font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Auto Remove BG</span>
              </button>
              <label className="flex items-center gap-1.5 text-slate-300 font-mono text-[11px]">
                <span>Tol: {tolerance}</span>
                <input
                  type="range"
                  min={10}
                  max={80}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="w-20 accent-[#F5C542]"
                />
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTool('erase')}
                className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 border cursor-pointer ${
                  tool === 'erase' ? 'bg-blue-600 border-blue-400 text-white' : 'bg-[#121D33] border-slate-700 text-slate-300'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Erase</span>
              </button>
              <button
                type="button"
                onClick={() => setTool('restore')}
                className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 border cursor-pointer ${
                  tool === 'restore' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-[#121D33] border-slate-700 text-slate-300'
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
              <input
                type="range"
                min={6}
                max={40}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-16 accent-[#F5C542]"
                title="Brush Size"
              />
              <button
                type="button"
                onClick={loadOriginal}
                className="p-1.5 rounded-lg bg-[#121D33] border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                title="Reset"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className="w-full h-[320px] rounded-xl border border-slate-700 overflow-hidden flex items-center justify-center"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              backgroundColor: '#0f172a',
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                setIsDrawing(true);
                applyBrushAt(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (isDrawing) applyBrushAt(e.clientX, e.clientY);
              }}
              onPointerUp={() => setIsDrawing(false)}
              onPointerLeave={() => setIsDrawing(false)}
              className="max-w-full max-h-full cursor-crosshair touch-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const png = canvasRef.current?.toDataURL('image/png');
                if (png) onApplyTransparentPng(png);
              }}
              className="px-4 py-2 rounded-lg bg-[#F5C542] text-[#070D19] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Save Transparent PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
