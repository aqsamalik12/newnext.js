'use client';
import React, { useState, useEffect } from 'react';
import {
  Plus, Trash2, Save, RotateCcw, CheckCircle2, DollarSign, Layers,
  Sliders, Type, Search, Upload, Sparkles,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import type { AdminPricingAndCmsConfig, Product, ProjectSubcategoryItem, WhatIsYourProjectItem } from '../../types';
import { FALLBACK_IMAGE_URL } from '../../utils/imageFallback';

export const AdminPricingCmsPanel: React.FC = () => {
  const {
    pricingConfig,
    updatePricingConfig,
    resetPricingConfig,
    whatIsYourProject,
    replaceWhatIsYourProject,
    products,
    updateProduct,
    deleteProduct,
  } = useData();

  const [draft, setDraftState] = useState<AdminPricingAndCmsConfig>(pricingConfig);
  const draftDirtyRef = React.useRef(false);
  const setDraft: React.Dispatch<React.SetStateAction<AdminPricingAndCmsConfig>> = (updater) => {
    draftDirtyRef.current = true;
    setDraftState(updater);
  };
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [newCoating, setNewCoating] = useState('');
  const [prodQuery, setProdQuery] = useState('');

  useEffect(() => {
    if (!draftDirtyRef.current) {
      setDraftState(pricingConfig);
    }
  }, [pricingConfig]);

  const notify = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice((c) => (c === msg ? null : c)), 3200);
  };

  const handleSaveAll = async () => {
    await updatePricingConfig(draft);

    // Also keep whatIsYourProject subcategories synchronized with any item additions/deletions made here
    const normalizedItems = (draft.fabricationItems || [])
      .map((it) => ({
        ...it,
        title: (it.title || '').trim(),
        category: (it.category || whatIsYourProject[0]?.category || 'Modern Home').trim(),
      }))
      .filter((it) => it.title.length > 0);

    const existingSubById = new Map<string, ProjectSubcategoryItem>();
    const existingSubByCatTitle = new Map<string, ProjectSubcategoryItem>();
    whatIsYourProject.forEach((wip) => {
      const catKey = wip.category.toLowerCase().trim();
      (wip.subcategories || []).forEach((sub) => {
        existingSubById.set(sub.id, sub);
        existingSubByCatTitle.set(`${catKey}::${sub.title.toLowerCase().trim()}`, sub);
      });
    });

    const nextWip: WhatIsYourProjectItem[] = whatIsYourProject.map((wip) => {
      const catNorm = wip.category.toLowerCase().trim();
      const assigned = normalizedItems.filter((it) => {
        const ic = (it.category || '').toLowerCase().trim();
        return ic === catNorm || ic === 'all categories';
      });
      const seenTitles = new Set<string>();
      const nextSubs: ProjectSubcategoryItem[] = [];
      assigned.forEach((it) => {
        const titleNorm = it.title.toLowerCase().trim();
        if (seenTitles.has(titleNorm)) return;
        seenTitles.add(titleNorm);
        const matched =
          existingSubByCatTitle.get(`${catNorm}::${titleNorm}`) || existingSubById.get(it.id);
        nextSubs.push({
          id: matched?.id || it.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: it.title,
          slug: it.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
          description: it.description || matched?.description || `Custom fabricated ${it.title} designs for ${wip.category}.`,
          image: it.image || matched?.image || wip.image || FALLBACK_IMAGE_URL,
          displayOrder: nextSubs.length + 1,
          active: true,
          designs: matched?.designs || [],
        });
      });
      const nextDesigns = nextSubs.flatMap((s) => s.designs || []);
      return {
        ...wip,
        subcategories: nextSubs,
        designs: nextDesigns,
        itemsCount: nextDesigns.length,
        primaryItem: nextSubs[0]?.title || '',
        deliverables: nextSubs.map((s) => s.title).join(', '),
        updatedAt: new Date().toISOString(),
      };
    });
    await replaceWhatIsYourProject(nextWip);
    draftDirtyRef.current = false;

    notify('All pricing rules, material tiers, fabrication items, 3D materials, and website texts saved live!');
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all pricing tiers, 3D materials, and CMS texts to defaults?')) return;
    await resetPricingConfig();
    window.location.reload();
  };

  const handleProductPhotoUpload = (product: Product, file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      updateProduct({
        ...product,
        frontImage: url,
        images: [url, ...(product.images || []).slice(1)],
      });
      notify(`Updated photo for ${product.productCode}`);
    };
    reader.readAsDataURL(file);
  };

  const filteredProducts = products.filter((p) => {
    const q = prodQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.productCode.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      String(p.category).toLowerCase().includes(q) ||
      String(p.item).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8 text-xs text-stone-200 animate-fade-in">
      {/* Top Action Bar */}
      <div className="bg-[#0C1322] border border-brand-gold/40 p-5 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-brand-gold" />
            <span>Master Pricing, Materials, Fabrication Items &amp; Live Website CMS</span>
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Add, edit, or remove every price, material tier, surcharge, fabrication card, 3D studio finish, product rate/image, and website heading text across the entire website.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className="px-5 py-2 rounded-lg bg-brand-gold text-brand-dark font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg hover:brightness-110"
          >
            <Save className="w-4 h-4" />
            <span>Save All Live</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* 1. Engineering Surcharges */}
      <div className="bg-[#0C1322] border border-brand-light/60 p-5 rounded-xl space-y-4">
        <h3 className="font-heading font-bold text-sm uppercase text-brand-gold flex items-center gap-2">
          <Sliders className="w-4 h-4" />
          <span>1. Engineering &amp; Automation Surcharges</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Motor Automation Surcharge (%)
            </label>
            <input
              type="number"
              min={0}
              max={200}
              value={draft.motorAutomationPercent}
              onChange={(e) =>
                setDraft((d) => ({ ...d, motorAutomationPercent: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2 rounded-lg bg-[#070C15] border border-slate-700 text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Anti-Climb Spikes Rate (Rs. / sq.ft)
            </label>
            <input
              type="number"
              min={0}
              step={25}
              value={draft.antiClimbSpikesPerSqFt}
              onChange={(e) =>
                setDraft((d) => ({ ...d, antiClimbSpikesPerSqFt: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2 rounded-lg bg-[#070C15] border border-slate-700 text-white font-mono"
            />
          </div>
        </div>
      </div>

      {/* 2. Material Specification Tiers (Full CRUD) */}
      <div className="bg-[#0C1322] border border-brand-light/60 p-5 rounded-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-heading font-bold text-sm uppercase text-brand-gold flex items-center gap-2">
            <Layers className="w-4 h-4" />
            <span>2. Material Specification Tiers ({draft.materialSpecTiers.length})</span>
          </h3>
          <button
            type="button"
            onClick={() =>
              setDraft((d) => ({
                ...d,
                materialSpecTiers: [
                  ...d.materialSpecTiers,
                  {
                    id: `tier-${Date.now()}`,
                    title: 'New Custom Steel Material',
                    urdu: '',
                    gauge: '14-Gauge',
                    finishing: 'Powder Coat',
                    referenceRatePerSqFt: 1600,
                    badge: 'Custom',
                  },
                ],
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-brand-gold text-brand-dark font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Material Tier</span>
          </button>
        </div>

        <div className="space-y-3">
          {draft.materialSpecTiers.map((tier, idx) => (
            <div key={tier.id} className="p-3.5 rounded-xl bg-[#070C15] border border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-4">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Material Tier Title</label>
                <input
                  type="text"
                  value={tier.title}
                  onChange={(e) => {
                    const next = [...draft.materialSpecTiers];
                    next[idx] = { ...tier, title: e.target.value };
                    setDraft((d) => ({ ...d, materialSpecTiers: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Badge Label</label>
                <input
                  type="text"
                  value={tier.badge || ''}
                  onChange={(e) => {
                    const next = [...draft.materialSpecTiers];
                    next[idx] = { ...tier, badge: e.target.value };
                    setDraft((d) => ({ ...d, materialSpecTiers: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Gauge</label>
                <input
                  type="text"
                  value={tier.gauge}
                  onChange={(e) => {
                    const next = [...draft.materialSpecTiers];
                    next[idx] = { ...tier, gauge: e.target.value };
                    setDraft((d) => ({ ...d, materialSpecTiers: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Finishing</label>
                <input
                  type="text"
                  value={tier.finishing}
                  onChange={(e) => {
                    const next = [...draft.materialSpecTiers];
                    next[idx] = { ...tier, finishing: e.target.value };
                    setDraft((d) => ({ ...d, materialSpecTiers: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Rs./sq.ft</label>
                <input
                  type="number"
                  min={100}
                  value={tier.referenceRatePerSqFt}
                  onChange={(e) => {
                    const next = [...draft.materialSpecTiers];
                    next[idx] = { ...tier, referenceRatePerSqFt: Math.max(0, Number(e.target.value) || 0) };
                    setDraft((d) => ({ ...d, materialSpecTiers: next }));
                  }}
                  className="w-full px-2 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-brand-gold font-mono font-bold"
                />
              </div>
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      materialSpecTiers: d.materialSpecTiers.filter((t) => t.id !== tier.id),
                    }))
                  }
                  className="p-2 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25"
                  title="Remove tier"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Fabrication Item Selection Cards (Full CRUD) */}
      <div className="bg-[#0C1322] border border-brand-light/60 p-5 rounded-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-heading font-bold text-sm uppercase text-brand-gold flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            <span>3. Fabrication Item Selection Cards ({draft.fabricationItems.length})</span>
          </h3>
          <button
            type="button"
            onClick={() =>
              setDraft((d) => ({
                ...d,
                fabricationItems: [
                  ...d.fabricationItems,
                  {
                    id: `sub-${Date.now()}`,
                    title: 'New Fabrication Item',
                    urdu: '',
                    category: whatIsYourProject[0]?.category || 'Modern Home',
                    description: 'Custom steel fabrication work.',
                    shopItemQuery: 'New Fabrication Item',
                  },
                ],
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-brand-gold text-brand-dark font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item Card</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {draft.fabricationItems.map((item, idx) => (
            <div key={item.id} className="p-3 rounded-xl bg-[#070C15] border border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Item Title</label>
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => {
                    const next = [...draft.fabricationItems];
                    next[idx] = { ...item, title: e.target.value, shopItemQuery: e.target.value };
                    setDraft((d) => ({ ...d, fabricationItems: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[9px] font-mono text-brand-gold uppercase mb-1">Category</label>
                <select
                  value={item.category || whatIsYourProject[0]?.category || 'Modern Home'}
                  onChange={(e) => {
                    const next = [...draft.fabricationItems];
                    next[idx] = { ...item, category: e.target.value };
                    setDraft((d) => ({ ...d, fabricationItems: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                >
                  {whatIsYourProject.map((w) => (
                    <option key={w.id || w.category} value={w.category}>{w.category}</option>
                  ))}
                  <option value="All Categories">All Categories</option>
                </select>
              </div>
              <div className="md:col-span-5">
                <label className="block text-[9px] font-mono text-slate-400 uppercase mb-1">Description</label>
                <input
                  type="text"
                  value={item.description}
                  onChange={(e) => {
                    const next = [...draft.fabricationItems];
                    next[idx] = { ...item, description: e.target.value };
                    setDraft((d) => ({ ...d, fabricationItems: next }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      fabricationItems: d.fabricationItems.filter((f) => f.id !== item.id),
                    }))
                  }
                  className="p-2 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. 3D Studio Materials, Gauges & Coatings (Full CRUD) */}
      <div className="bg-[#0C1322] border border-brand-light/60 p-5 rounded-xl space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="font-heading font-bold text-sm uppercase text-brand-gold">
            4. 3D Studio Materials, Steel Gauges &amp; Protective Coatings
          </h3>
          <button
            type="button"
            onClick={() =>
              setDraft((d) => ({
                ...d,
                studioMaterials: [
                  ...d.studioMaterials,
                  { id: `smat-${Date.now()}`, name: 'New Finish Material', color: '#D4AF37', multiplier: 1.1 },
                ],
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-brand-gold text-brand-dark font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add 3D Material</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {draft.studioMaterials.map((mat, idx) => (
            <div key={mat.id} className="p-3 rounded-xl bg-[#070C15] border border-slate-800 flex items-center gap-2.5">
              <input
                type="color"
                value={mat.color}
                onChange={(e) => {
                  const next = [...draft.studioMaterials];
                  next[idx] = { ...mat, color: e.target.value };
                  setDraft((d) => ({ ...d, studioMaterials: next }));
                }}
                className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
              />
              <input
                type="text"
                value={mat.name}
                onChange={(e) => {
                  const next = [...draft.studioMaterials];
                  next[idx] = { ...mat, name: e.target.value };
                  setDraft((d) => ({ ...d, studioMaterials: next }));
                }}
                className="flex-1 px-2.5 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-white"
              />
              <input
                type="number"
                step={0.05}
                min={0.5}
                max={3}
                value={mat.multiplier}
                onChange={(e) => {
                  const next = [...draft.studioMaterials];
                  next[idx] = { ...mat, multiplier: Number(e.target.value) || 1 };
                  setDraft((d) => ({ ...d, studioMaterials: next }));
                }}
                className="w-16 px-2 py-1.5 rounded bg-[#0C1322] border border-slate-700 text-brand-gold font-mono"
                title="Price Multiplier"
              />
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    studioMaterials: d.studioMaterials.filter((m) => m.id !== mat.id),
                  }))
                }
                className="p-1.5 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Coatings Tag Editor */}
        <div className="pt-3 border-t border-slate-800 space-y-2">
          <span className="text-[11px] font-bold text-slate-300 uppercase">Protective Coatings:</span>
          <div className="flex flex-wrap gap-2">
            {draft.studioCoatings.map((c) => (
              <span key={c} className="px-2.5 py-1 rounded-lg bg-[#070C15] border border-slate-700 text-slate-200 flex items-center gap-1.5">
                <span>{c}</span>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, studioCoatings: d.studioCoatings.filter((x) => x !== c) }))}
                  className="text-red-400 hover:text-red-300"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2 max-w-md">
            <input
              type="text"
              placeholder="Add new protective coating..."
              value={newCoating}
              onChange={(e) => setNewCoating(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded bg-[#070C15] border border-slate-700 text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!newCoating.trim()) return;
                setDraft((d) => ({ ...d, studioCoatings: [...d.studioCoatings, newCoating.trim()] }));
                setNewCoating('');
              }}
              className="px-3 py-1.5 rounded bg-brand-gold text-brand-dark font-bold"
            >
              Add
            </button>
          </div>
        </div>
      </div>

      {/* 5. Live Website Headings & Texts CMS */}
      <div className="bg-[#0C1322] border border-brand-light/60 p-5 rounded-xl space-y-4">
        <h3 className="font-heading font-bold text-sm uppercase text-brand-gold flex items-center gap-2">
          <Type className="w-4 h-4" />
          <span>5. Editable Website Headings &amp; Spec Texts</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(Object.keys(draft.siteTexts) as Array<keyof AdminPricingAndCmsConfig['siteTexts']>)
            .filter((key) => !key.endsWith('Ur'))
            .map((key) => (
            <div key={key}>
              <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">{key}</label>
              <input
                type="text"
                value={draft.siteTexts[key]}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    siteTexts: { ...d.siteTexts, [key]: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070C15] border border-slate-700 text-white"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 6. Master Product Rates, Photos & Pricing Formulas Inline Editor */}
      <div className="bg-[#0C1322] border border-brand-light/60 p-5 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading font-bold text-sm uppercase text-brand-gold">
              6. Every Product — Inline Rate, Photo, Formula &amp; Delete Manager ({products.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              Edit any product&apos;s rate/sq.ft, running-ft rate, unit price, name, or upload a new photo directly — updates instantly across Shop, Calculators &amp; 3D Studio.
            </p>
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search code or product..."
              value={prodQuery}
              onChange={(e) => setProdQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#070C15] border border-slate-700 text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto border border-slate-800 rounded-xl">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[#070C15] text-[10px] text-slate-400 font-mono uppercase sticky top-0 z-10">
              <tr>
                <th className="p-2.5">Photo</th>
                <th className="p-2.5">Code</th>
                <th className="p-2.5">Product Name</th>
                <th className="p-2.5">Rs./Sq.Ft</th>
                <th className="p-2.5">Formula</th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 bg-[#070C15]/50">
              {filteredProducts.map((p) => (
                <tr key={p.id}>
                  <td className="p-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={p.frontImage || p.images?.[0] || ''}
                        alt={p.name}
                        className="w-10 h-10 rounded object-cover border border-slate-700 bg-black"
                      />
                      <label className="p-1.5 rounded bg-slate-800 hover:bg-brand-gold hover:text-brand-dark text-slate-300 cursor-pointer" title="Upload new photo">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleProductPhotoUpload(p, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </td>
                  <td className="p-2 font-mono font-bold text-brand-gold">{p.productCode}</td>
                  <td className="p-2">
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) => updateProduct({ ...p, name: e.target.value })}
                      className="w-full min-w-[180px] px-2 py-1 rounded bg-[#0C1322] border border-slate-700 text-white"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min={100}
                      value={p.pricePerSqFt}
                      onChange={(e) => updateProduct({ ...p, pricePerSqFt: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-24 px-2 py-1 rounded bg-[#0C1322] border border-slate-700 text-brand-gold font-mono font-bold"
                    />
                  </td>
                  <td className="p-2">
                    <select
                      value={p.pricingMethod || 'sqft'}
                      onChange={(e) => updateProduct({ ...p, pricingMethod: e.target.value as Product['pricingMethod'] })}
                      className="px-2 py-1 rounded bg-[#0C1322] border border-slate-700 text-white"
                    >
                      <option value="sqft">Sq.Ft</option>
                      <option value="running_ft">Running Ft</option>
                      <option value="per_unit">Per Unit</option>
                    </select>
                  </td>
                  <td className="p-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete product ${p.productCode} (${p.name})?`)) {
                          deleteProduct(p.id);
                        }
                      }}
                      className="p-1.5 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25"
                      title="Delete product"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
