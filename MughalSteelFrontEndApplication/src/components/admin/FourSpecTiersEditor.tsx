import React, { useState, useEffect } from 'react';
import { Layers, Plus, Trash2, Save, CheckCircle2 } from 'lucide-react';
import { useData } from '../../context/DataContext';

/**
 * Editable 4-Section Product Category Rate & Specifications Manager
 * Edits pricingConfig.materialSpecTiers live across Product Detail & What Is Your Project calculators.
 */
export const FourSpecTiersEditor: React.FC<{ title?: string }> = ({
  title = '4 Product Category Rate & Specification Sections (Editable)',
}) => {
  const { pricingConfig, updatePricingConfig } = useData();
  const [tiers, setTiers] = useState(pricingConfig.materialSpecTiers);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setTiers(pricingConfig.materialSpecTiers);
  }, [pricingConfig.materialSpecTiers]);

  const handleSave = async () => {
    await updatePricingConfig({
      ...pricingConfig,
      materialSpecTiers: tiers,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2600);
  };

  return (
    <div className="bg-[#070C15] border border-brand-gold/40 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-light/30 pb-3">
        <div>
          <h4 className="font-heading font-black text-xs sm:text-sm uppercase text-brand-gold flex items-center gap-2">
            <Layers className="w-4 h-4" />
            <span>{title} ({tiers.length})</span>
          </h4>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Edit the 4 separate material rate &amp; specification sections shown on product pages and calculators. Changes apply live immediately.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setTiers((prev) => [
                ...prev,
                {
                  id: `tier-${Date.now()}`,
                  title: 'New Steel Specification Section',
                  urdu: '',
                  gauge: '14-Gauge MS',
                  finishing: 'Electrostatic Powder Coat',
                  referenceRatePerSqFt: 1650,
                  badge: 'Custom Tier',
                },
              ])
            }
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-brand-light/50 text-stone-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-brand-gold" />
            <span>Add Section</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg bg-brand-gold hover:brightness-110 text-brand-dark text-[11px] font-heading font-black uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Rates &amp; Specs</span>
          </button>
        </div>
      </div>

      {savedToast && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>All 4 Rate &amp; Specification sections saved live across the website!</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {tiers.map((tier, idx) => (
          <div
            key={tier.id}
            className="p-3.5 rounded-xl bg-[#0C1322] border border-brand-light/40 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase text-brand-gold bg-brand-gold/10 border border-brand-gold/30 px-2 py-0.5 rounded">
                Section {idx + 1}
              </span>
              {tiers.length > 1 && (
                <button
                  type="button"
                  onClick={() => setTiers((prev) => prev.filter((t) => t.id !== tier.id))}
                  className="p-1 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25 cursor-pointer"
                  title="Delete section"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">
                  Section Title / Material Name
                </label>
                <input
                  type="text"
                  value={tier.title}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, title: e.target.value };
                    setTiers(next);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#070C15] border border-slate-700 text-white text-xs focus:border-brand-gold focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">
                  Gauge / Structural Spec
                </label>
                <input
                  type="text"
                  value={tier.gauge}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, gauge: e.target.value };
                    setTiers(next);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#070C15] border border-slate-700 text-white text-xs focus:border-brand-gold focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">
                  Rate (Rs. / sq.ft)
                </label>
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={tier.referenceRatePerSqFt}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, referenceRatePerSqFt: Math.max(0, Number(e.target.value) || 0) };
                    setTiers(next);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#070C15] border border-slate-700 text-brand-gold font-mono font-bold text-xs focus:border-brand-gold focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">
                  Finishing Specification
                </label>
                <input
                  type="text"
                  value={tier.finishing}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, finishing: e.target.value };
                    setTiers(next);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#070C15] border border-slate-700 text-white text-xs focus:border-brand-gold focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">
                  Badge Tag
                </label>
                <input
                  type="text"
                  value={tier.badge || ''}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, badge: e.target.value };
                    setTiers(next);
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#070C15] border border-slate-700 text-white text-xs focus:border-brand-gold focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
