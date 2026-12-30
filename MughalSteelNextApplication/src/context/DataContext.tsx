'use client';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { 
  Product, Quote, Order, CustomDesign, Review,
  Discount, ContactMessage, ActivityLog, Testimonial, WebsiteSettings, BlogPost,
  ServiceItem, ProjectShowcase, TeamMember, ProjectShowcaseItem, WhatIsYourProjectItem, ProjectDesignItem, ProjectSubcategoryItem,
  Studio3DDesign, AdminPricingAndCmsConfig, AdminFabricationItem
} from '../types';
import { MATERIAL_SPEC_TIERS } from '../utils/bilingualCatalog';
import { STUDIO_COATINGS, STUDIO_GAUGES, STUDIO_MATERIALS } from '../utils/studio3DEngine';
import { SEED_PRODUCTS, SEED_TESTIMONIALS, SEED_BLOGS, SEED_SERVICES, SEED_PROJECTS, SEED_TEAM_MEMBERS, SEED_PROJECT_SHOWCASES, SEED_WHAT_IS_YOUR_PROJECT, PROJECT_CATEGORIES_DATA, type CategoryInfo } from '../data/seedData';
import { dbService, type DbStats } from '../services/indexedDb';
import {
  readLocalCollection,
  saveLocalCollection,
  writeLocalCollection,
  writeLocalObject,
  writeContentSnapshot,
  pruneOversizedLocalStorage,
  readLocalObject,
  saveLocalObject,
  hasLocalSnapshot,
  hasIdbSnapshot,
  markIdbSnapshot,
  markLocalChange,
  markLocalSynced,
  isLocalDirty,
  readContentSnapshots,
  getCollectionMeta
} from '../services/contentPersistence';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';
import {
  HEAVY_CLOUD_KEYS,
  pullRemoteMeta,
  pullRemoteKeys,
  pullRemoteKey,
  pushRemoteState,
  isKeyPushInFlight,
  hasPendingRetry,
  flushPendingRetries,
  flushRemotePushes,
  subscribeToRemoteChanges,
} from '../services/remoteStore';

const LIVE_SYNC_CHANNEL = 'mfg_live_sync';

/**
 * Merge locally stored customer records with backend records.
 * Records that exist on either side are preserved; `primary` wins on id conflict.
 */
const mergeCustomerRecords = <T extends { id: string; createdAt?: string }>(
  primary: T[],
  secondary: T[]
): T[] => {
  const map = new Map<string, T>();
  for (const record of secondary) {
    if (record && record.id) map.set(record.id, record);
  }
  for (const record of primary) {
    if (record && record.id) map.set(record.id, record);
  }
  return Array.from(map.values()).sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
};

interface DataContextType {
  products: Product[];
  quotes: Quote[];
  orders: Order[];
  savedDesigns: CustomDesign[];
  studio3DDesigns: Studio3DDesign[];
  addStudio3DDesign: (design: Omit<Studio3DDesign, 'id' | 'designCode' | 'createdAt' | 'updatedAt'> & { id?: string; designCode?: string }) => Promise<Studio3DDesign>;
  updateStudio3DDesign: (design: Studio3DDesign) => Promise<void>;
  deleteStudio3DDesign: (id: string) => Promise<void>;
  pricingConfig: AdminPricingAndCmsConfig;
  updatePricingConfig: (config: AdminPricingAndCmsConfig) => Promise<void>;
  resetPricingConfig: () => Promise<void>;
  reviews: Review[];
  settings: WebsiteSettings;
  updateSettings: (settings: WebsiteSettings) => Promise<void>;
  discounts: Discount[];
  addDiscount: (discount: Omit<Discount, 'id'>) => Promise<Discount>;
  updateDiscount: (discount: Discount) => Promise<void>;
  deleteDiscount: (id: string) => Promise<void>;
  blogs: BlogPost[];
  addBlogPost: (post: Omit<BlogPost, 'id' | 'date'>) => Promise<BlogPost>;
  updateBlogPost: (post: BlogPost) => Promise<void>;
  deleteBlogPost: (id: string) => Promise<void>;
  testimonials: Testimonial[];
  addTestimonial: (test: Omit<Testimonial, 'id'>) => Promise<Testimonial>;
  updateTestimonial: (test: Testimonial) => Promise<void>;
  deleteTestimonial: (id: string) => Promise<void>;
  services: ServiceItem[];
  addService: (service: Omit<ServiceItem, 'id'>) => Promise<ServiceItem>;
  updateService: (service: ServiceItem) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  projects: ProjectShowcase[];
  addProject: (project: Omit<ProjectShowcase, 'id'>) => Promise<ProjectShowcase>;
  updateProject: (project: ProjectShowcase) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  categories: CategoryInfo[];
  addCategory: (category: Omit<CategoryInfo, 'id'>) => Promise<CategoryInfo>;
  updateCategory: (category: CategoryInfo) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  teamMembers: TeamMember[];
  addTeamMember: (member: Omit<TeamMember, 'id'>) => Promise<TeamMember>;
  updateTeamMember: (member: TeamMember) => Promise<void>;
  deleteTeamMember: (id: string) => Promise<void>;
  projectShowcases: ProjectShowcaseItem[];
  addProjectShowcase: (item: Omit<ProjectShowcaseItem, 'id'>) => Promise<ProjectShowcaseItem>;
  updateProjectShowcase: (item: ProjectShowcaseItem) => Promise<void>;
  deleteProjectShowcase: (id: string) => Promise<void>;
  whatIsYourProject: WhatIsYourProjectItem[];
  replaceWhatIsYourProject: (items: WhatIsYourProjectItem[]) => Promise<void>;
  addWhatIsYourProjectItem: (item: Omit<WhatIsYourProjectItem, 'id'> | WhatIsYourProjectItem) => Promise<WhatIsYourProjectItem>;
  updateWhatIsYourProjectItem: (item: WhatIsYourProjectItem) => Promise<void>;
  deleteWhatIsYourProjectItem: (id: string) => Promise<void>;
  addSubcategory: (categoryIdOrName: string, subcategory: Omit<ProjectSubcategoryItem, 'id'> | ProjectSubcategoryItem) => Promise<ProjectSubcategoryItem>;
  updateSubcategory: (categoryIdOrName: string, subcategory: ProjectSubcategoryItem) => Promise<void>;
  deleteSubcategory: (categoryIdOrName: string, subcategoryId: string) => Promise<void>;
  addProjectDesign: (categoryIdOrName: string, designOrSubcategoryId: any, maybeDesign?: any) => Promise<ProjectDesignItem>;
  updateProjectDesign: (categoryIdOrName: string, designOrSubcategoryId: any, maybeDesign?: any) => Promise<void>;
  deleteProjectDesign: (categoryIdOrName: string, designIdOrSubcategoryId: string, maybeDesignId?: string) => Promise<void>;
  contactMessages: ContactMessage[];
  addContactMessage: (msg: Omit<ContactMessage, 'id' | 'createdAt' | 'status'>) => Promise<ContactMessage>;
  updateContactMessageStatus: (id: string, status: ContactMessage['status']) => Promise<void>;
  deleteContactMessage: (id: string) => Promise<void>;
  activityLogs: ActivityLog[];
  addActivityLog: (action: string, details?: string) => Promise<void>;
  addProduct: (product: Omit<Product, 'id' | 'createdAt' | 'reviews' | 'rating'>) => Promise<Product>;
  updateProduct: (product: Product) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addQuote: (quote: Omit<Quote, 'id' | 'createdAt' | 'status'>) => Promise<Quote>;
  updateQuoteStatus: (id: string, status: Quote['status'], estimatedPrice?: number) => Promise<void>;
  addOrder: (order: Omit<Order, 'id' | 'createdAt'>) => Promise<Order>;
  updateOrderStatus: (id: string, status: Order['orderStatus']) => Promise<void>;
  addCustomDesign: (design: Omit<CustomDesign, 'id' | 'createdAt'>) => Promise<CustomDesign>;
  deleteCustomDesign: (id: string) => Promise<void>;
  addReview: (review: Omit<Review, 'id' | 'date'>) => Promise<void>;
  getWhatsAppUrl: (message: string) => string;
  refreshFromApi: () => Promise<void>;
  fetchQuotes: () => Promise<void>;
  fetchOrders: () => Promise<void>;
  fetchContactMessages: () => Promise<void>;
  dbStats: DbStats | null;
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncError: string | null;
  lastSyncAt: number | null;
  clearSyncError: () => void;
  getLastSyncError: () => string | null;
  setBackgroundSyncPaused: (paused: boolean) => void;
  exportDatabase: () => Promise<string>;
}


const DEFAULT_SETTINGS: WebsiteSettings = {
  companyName: 'Mughal Steel Fabrication',
  tagline: 'Premium Architectural Steel Fabrication & CNC Laser Works',
  phone: '03232082089',
  whatsappNumber: '03232082089',
  email: 'mughalsteelfabrication51@gmail.com',
  supportEmail: 'mughalsteelfabrication51@gmail.com',

  streetAddress: '2 High Court Road, opposite zaildaar house, Gulraiz-2 Phase 3 Gulraiz Housing Scheme',
  suite: 'Mughal Steel Fabrication Workshop & Yard',
  city: 'Rawalpindi',
  state: 'Punjab',
  zipCode: '46000',
  country: 'Pakistan',
  businessHours: 'Monday - Saturday: 8:30 AM - 8:30 PM, Sunday: On-Call Survey',
  googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=2+High+Court+Road+opposite+zaildaar+house+Gulraiz+Rawalpindi+Pakistan',
  shippingCharge: 5000,
  freeShippingThreshold: 500000,
  taxRate: 0.0,
  socialLinks: {
    facebook: 'https://www.facebook.com/101947381864652?ref=PROFILE_EDIT_xav_ig_profile_page_web',
    instagram: 'https://www.instagram.com/mughalsteelfabrication/',
    tiktok: 'https://www.tiktok.com/@mughalsteelfabrication?_r=1&_t=ZS-99t2eFpg3zs',
    linkedin: 'https://linkedin.com/company/mughalsteelfabrication',
    pinterest: 'https://pinterest.com/mughalsteelfabrication',
    twitter: 'https://twitter.com/mughalsteel',
    youtube: 'https://youtube.com/playlist?list=PLIY_NugRLGiBoPBJd6qhjl3Ra5QqTCb-f&si=rJY9tie1xTRH59SU'
  },
  logoUrl: '/mughal-steel-logo.png',
  footerLogoUrl: '/mughal-steel-logo.png',
  faviconUrl: '/favicon.svg',
  currency: 'PKR',
  formspreeEndpoint: process.env.NEXT_PUBLIC_FORMSPREE_ENDPOINT || 'https://formspree.io/f/mppzrorn',

  // Brand identity defaults (all editable from Admin -> Global Settings -> Brand & Theme)
  brandShortName: 'MUGHAL STEEL',
  brandSubName: 'FABRICATION',
  brandGold: '#c5a880',
  brandGoldDark: '#a68a62',
  brandGoldLight: '#e2d5c3',
  brandGoldMetallic: '#d4af37',
  brandDark: '#070b12',
  brandNavy: '#0c1322',
  brandMedium: '#111a2e',
  brandLight: '#1e293b',
  headingFont: 'Plus Jakarta Sans',
  bodyFont: 'Inter',
  heroBadge: 'Mughal Steel Workshop — High Court Road Yard',
  heroTitle: 'Specializing in Heavy Fabrication & Custom Solutions',
  heroDescription: 'Delivering high-tensile architectural CNC laser gates, luxury balustrades, and certified structural steel engineering across Islamabad & Rawalpindi.',
  heroCtaText: 'Get A Quote',
  heroCtaLink: '/quote',
  heroSecondaryText: 'Explore Products',
  heroSecondaryLink: '/items',
  heroBackgroundUrl: '',
  videoUrl: '/videos/video1.mp4',
  footerTagline: 'Premium architectural steel fabrication, CNC laser works and structural engineering since 1994.',
  copyrightText: '',
  metaTitle: 'Mughal Steel Fabrication | Steel Doors, Gates & Custom Fabrication',
  metaDescription: 'Premier architectural steel fabrication in Islamabad & Rawalpindi. Modern CNC laser-cut main gates, luxury wrought iron, safety grills, and stainless stairs.',
  showChatbot: true,
  showEmergencyBanner: false,
  emergencyBannerText: 'Nationwide delivery & free site survey — call 0323 208 2089'
};

// Older builds shipped 0323-9898317. Upgrade any saved snapshot that still
// contains that number so the public site and admin panel show the current
// workshop line (0323-2082089) everywhere. Numbers typed by the admin are kept.
const LEGACY_PHONE_DIGITS = new Set(['03239898317', '923239898317']);

function normalizeLegacyPhone(value?: string): string | undefined {
  if (!value) return value;
  const digits = value.replace(/\D/g, '');
  return LEGACY_PHONE_DIGITS.has(digits) ? '03232082089' : value;
}

function withCurrentPhone(s: WebsiteSettings): WebsiteSettings {
  return {
    ...s,
    phone: normalizeLegacyPhone(s.phone) || s.phone,
    whatsappNumber: normalizeLegacyPhone(s.whatsappNumber) || s.whatsappNumber,
  };
}

const isDataImageUrl = (val?: string | null): boolean =>
  typeof val === 'string' && val.startsWith('data:image/');

const buildFabricationItemsFromWip = (wipList: WhatIsYourProjectItem[]): AdminFabricationItem[] => {
  const items: AdminFabricationItem[] = [];
  wipList.forEach((cat) => {
    (cat.subcategories || [])
      .filter((s) => s.active !== false)
      .forEach((sub) => {
        // Never duplicate large base64 data URLs into pricing_cms_config;
        // What Is Your Project already stores category/subcategory photography.
        const rawImg = sub.image || cat.image || '';
        items.push({
          id: sub.id,
          title: sub.title,
          urdu: '',
          category: cat.category,
          description: sub.description || `Custom fabricated ${sub.title} designs for ${cat.category}.`,
          shopItemQuery: sub.title,
          image: isDataImageUrl(rawImg) ? '' : rawImg,
        });
      });
  });
  return items;
};

/**
 * Losslessly remove duplicate base64 image copies before saving to Supabase / IDB:
 * 1. If a subcategory's image is identical to its parent category's base64 image,
 *    store `image: ''` on the subcategory and restore it on read in `normalizeSavedWipItems`.
 * 2. When `subcategories` exist, do not duplicate the full `designs` array at the top level
 *    (it is reconstructed on read in `normalizeSavedWipItems`).
 */
const compactWipForStorage = (items: WhatIsYourProjectItem[]): WhatIsYourProjectItem[] =>
  items.map((cat) => {
    const catImg = cat.image || '';
    const hasSubs = Array.isArray(cat.subcategories);
    const compactedSubs = hasSubs
      ? cat.subcategories!.map((sub) => {
          const subImg = sub.image || '';
          const sameBase64AsCat = isDataImageUrl(subImg) && subImg === catImg;
          return {
            ...sub,
            image: sameBase64AsCat ? '' : subImg,
          };
        })
      : undefined;

    const totalDesigns = hasSubs
      ? compactedSubs!.reduce((acc, sc) => acc + (sc.designs?.length || 0), 0)
      : (cat.designs?.length || 0);

    return {
      ...cat,
      ...(hasSubs ? { subcategories: compactedSubs, designs: [] } : {}),
      itemsCount: totalDesigns,
    };
  });

/**
 * Deduplicate product images before saving to Supabase so a base64 photo is
 * never stored 3x inside `images[]`, `frontImage/backImage/...`, and `galleryViews`.
 * `hydrateProducts` restores every convenience field in memory on read.
 */
const compactProductForStorage = (p: Product): Product => {
  const ordered = [
    p.frontImage || p.galleryViews?.front || p.images?.[0] || '',
    p.backImage || p.galleryViews?.back || p.images?.[1] || '',
    p.leftSideImage || p.galleryViews?.leftSide || p.sideImage || p.galleryViews?.side || p.images?.[2] || '',
    p.rightSideImage || p.galleryViews?.rightSide || p.detailImage || p.images?.[3] || '',
    ...(p.images || []).slice(4),
  ];
  const dedupedImages: string[] = [];
  for (const img of ordered) {
    const clean = (img || '').trim();
    if (clean && !dedupedImages.includes(clean)) {
      dedupedImages.push(clean);
    }
  }
  const hasBase64 = dedupedImages.some((u) => isDataImageUrl(u));
  if (!hasBase64) return { ...p, images: dedupedImages.length ? dedupedImages : p.images };

  const stripIfInImages = (val?: string): string | undefined => {
    if (!val) return undefined;
    if (isDataImageUrl(val) && dedupedImages.includes(val)) return undefined;
    return val;
  };

  return {
    ...p,
    images: dedupedImages,
    frontImage: stripIfInImages(p.frontImage),
    backImage: stripIfInImages(p.backImage),
    leftSideImage: stripIfInImages(p.leftSideImage),
    rightSideImage: stripIfInImages(p.rightSideImage),
    sideImage: stripIfInImages(p.sideImage),
    detailImage: stripIfInImages(p.detailImage),
    installationImage: stripIfInImages(p.installationImage),
    galleryViews: undefined,
  };
};

const compactProductsForStorage = (list: Product[]): Product[] =>
  list.map(compactProductForStorage);

const hydrateProduct = (p: Product): Product => {
  const imgs = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
  const front = p.frontImage || p.galleryViews?.front || imgs[0] || '';
  const back = p.backImage || p.galleryViews?.back || imgs[1] || undefined;
  const left = p.leftSideImage || p.galleryViews?.leftSide || p.sideImage || p.galleryViews?.side || imgs[2] || undefined;
  const right = p.rightSideImage || p.galleryViews?.rightSide || p.detailImage || imgs[3] || undefined;
  return {
    ...p,
    images: imgs.length > 0 ? imgs : (front ? [front] : []),
    frontImage: front || undefined,
    backImage: back,
    leftSideImage: left,
    rightSideImage: right,
    sideImage: p.sideImage || left || right,
    galleryViews: p.galleryViews || {
      front: front || undefined,
      back,
      leftSide: left,
      rightSide: right,
      side: left || right,
    },
  };
};

const hydrateProducts = (list: Product[]): Product[] => list.map(hydrateProduct);

const buildCategoriesFromWip = (
  wipList: WhatIsYourProjectItem[],
  existingCats: CategoryInfo[] = []
): CategoryInfo[] => {
  return wipList.map((w, idx) => {
    const normName = (w.category || w.title || '').trim().toLowerCase();
    const matchedExisting = existingCats.find(
      (c) => c.name.trim().toLowerCase() === normName
    );
    const matchedSeed = PROJECT_CATEGORIES_DATA.find(
      (c) => c.name.trim().toLowerCase() === normName
    );
    const slug =
      w.slug ||
      matchedExisting?.slug ||
      matchedSeed?.slug ||
      (w.category || `category-${idx + 1}`)
        .toLowerCase()
        .replace(/[\s&]+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');

    const subItems = (w.subcategories || [])
      .filter((s) => s.active !== false && s.title)
      .map((s) => s.title);
    const delivItems = Array.isArray(w.deliverables)
      ? w.deliverables
      : typeof w.deliverables === 'string'
        ? w.deliverables.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    const items =
      subItems.length > 0
        ? subItems
        : delivItems.length > 0
          ? delivItems
          : matchedExisting?.items?.length
            ? matchedExisting.items
            : matchedSeed?.items || ['Front Gates', 'Balcony Railing', 'Stair Railing'];

    return {
      id: matchedExisting?.id || matchedSeed?.id || `cat-${w.id || idx + 1}`,
      name: (w.category || w.title || matchedExisting?.name || 'Project Category') as any,
      slug,
      tagline: w.tagline || matchedExisting?.tagline || matchedSeed?.tagline || 'Custom architectural steel fabrication',
      description: w.description || w.tagline || matchedExisting?.description || matchedSeed?.description || '',
      heroImage: w.image || matchedExisting?.heroImage || matchedSeed?.heroImage || '',
      items: items as any,
      popularProducts: matchedExisting?.popularProducts || matchedSeed?.popularProducts || [],
    };
  });
};

const normalizeSavedWipItems = (saved: WhatIsYourProjectItem[]): WhatIsYourProjectItem[] =>
  saved.map((item) => {
    const seedMatch = SEED_WHAT_IS_YOUR_PROJECT.find(
      s => s.id === item.id || s.category.toLowerCase() === item.category.toLowerCase()
    );

    const hasExplicitSubcats = Array.isArray(item.subcategories);
    let subcats = hasExplicitSubcats ? item.subcategories! : [];
    let designs = Array.isArray(item.designs) ? item.designs : [];

    // Only migrate truly legacy entries that predate the subcategories field.
    // Never resurrect seed data when subcategories was explicitly saved (even if []).
    if (!hasExplicitSubcats && designs.length === 0 && Number(item.itemsCount) > 0) {
      if (seedMatch?.subcategories?.length) {
        subcats = seedMatch.subcategories;
      } else if (seedMatch?.designs?.length) {
        designs = seedMatch.designs;
      }
    }

    // Restore parent category image on compacted subcategories in memory
    const hydratedSubcats = subcats.map((sc) => ({
      ...sc,
      image: sc.image || item.image || '',
    }));

    const flatDesigns = hasExplicitSubcats
      ? hydratedSubcats.flatMap(sc => sc.designs || [])
      : (designs.length > 0 ? designs : hydratedSubcats.flatMap(sc => sc.designs || []));

    return {
      ...item,
      subcategories: hydratedSubcats,
      designs: flatDesigns,
      itemsCount: flatDesigns.length
    };
  });

const DEFAULT_PRICING_CONFIG: AdminPricingAndCmsConfig = {
  motorAutomationPercent: 45,
  antiClimbSpikesPerSqFt: 250,
  materialSpecTiers: MATERIAL_SPEC_TIERS.map((t) => ({ ...t })),
  fabricationItems: buildFabricationItemsFromWip(SEED_WHAT_IS_YOUR_PROJECT),
  studioMaterials: STUDIO_MATERIALS.map((m) => ({ id: m.id, name: m.name, color: m.color, multiplier: m.multiplier, isGlass: m.isGlass })),
  studioGauges: STUDIO_GAUGES.map((g, idx) => ({ id: 'gauge-' + idx, label: g.label, shortLabel: g.shortLabel, multiplier: g.multiplier })),
  studioCoatings: [...STUDIO_COATINGS],
  siteTexts: {
    projectStepBadge: 'PROJECT ARCHITECTURE SELECTION',
    projectHeadingEn: 'WHAT IS YOUR PROJECT?',
    projectHeadingUr: '',
    fabricationHeadingEn: 'SELECT FABRICATION ITEM',
    fabricationHeadingUr: '',
    studioHeadingEn: 'MUGHAL STEEL — LIVE 360° BUILDING SCANNER & 3D FABRICATION STUDIO',
    studioHeadingUr: '',
    sideFrameSpec: 'Side Depth: 3.5-inch Heavy Gauge Structural Frame',
    cartDisclaimer: '*Final price confirmed after site measurement',
  },
};

function sanitizePricingConfig(
  raw?: Partial<AdminPricingAndCmsConfig> | null
): AdminPricingAndCmsConfig {
  const mergedSiteTexts = {
    ...DEFAULT_PRICING_CONFIG.siteTexts,
    ...(raw?.siteTexts || {}),
  };
  const cleanedBadge = (mergedSiteTexts.projectStepBadge || '')
    .replace(/^step\s*\d+\s*[—\-:|]+\s*/i, '')
    .trim() || DEFAULT_PRICING_CONFIG.siteTexts.projectStepBadge;

  const tiers =
    Array.isArray(raw?.materialSpecTiers) && raw.materialSpecTiers.length > 0
      ? raw.materialSpecTiers.map((t) => ({ ...t, urdu: '' }))
      : DEFAULT_PRICING_CONFIG.materialSpecTiers;

  const fabItems =
    Array.isArray(raw?.fabricationItems)
      ? raw.fabricationItems.map((f) => ({
          ...f,
          urdu: '',
          image: isDataImageUrl(f.image) ? '' : f.image,
        }))
      : DEFAULT_PRICING_CONFIG.fabricationItems;

  return {
    ...DEFAULT_PRICING_CONFIG,
    ...(raw || {}),
    materialSpecTiers: tiers,
    fabricationItems: fabItems,
    siteTexts: {
      ...mergedSiteTexts,
      projectStepBadge: cleanedBadge,
      projectHeadingUr: '',
      fabricationHeadingUr: '',
      studioHeadingUr: '',
    },
  };
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>(() => hydrateProducts(readLocalCollection('products', SEED_PRODUCTS)));
  const [quotes, setQuotes] = useState<Quote[]>(() => readLocalCollection<Quote>('quotes', []));
  const [orders, setOrders] = useState<Order[]>(() => readLocalCollection<Order>('orders', []));
  const [savedDesigns, setSavedDesigns] = useState<CustomDesign[]>(() =>
    readLocalCollection<CustomDesign>('saved_designs', [])
  );
  const [studio3DDesigns, setStudio3DDesigns] = useState<Studio3DDesign[]>(() =>
    readLocalCollection<Studio3DDesign>('studio_3d_designs', [])
  );
  const [pricingConfig, setPricingConfig] = useState<AdminPricingAndCmsConfig>(() => {
    try {
      const saved = readLocalObject<Partial<AdminPricingAndCmsConfig> | null>('pricing_cms_config', null);
      if (saved) return sanitizePricingConfig(saved);
    } catch {}
    return DEFAULT_PRICING_CONFIG;
  });
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<WebsiteSettings>(() => {
    try {
      const saved = readLocalObject<WebsiteSettings | null>('settings', null);
      if (saved) {
        return withCurrentPhone({ ...DEFAULT_SETTINGS, ...saved });
      }
    } catch {}
    return DEFAULT_SETTINGS;
  });
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [blogs, setBlogs] = useState<BlogPost[]>(() => readLocalCollection('blogs', SEED_BLOGS));
  const [testimonials, setTestimonials] = useState<Testimonial[]>(() => readLocalCollection('testimonials', SEED_TESTIMONIALS));
  const [services, setServices] = useState<ServiceItem[]>(() => readLocalCollection('services', SEED_SERVICES));
  const [projects, setProjects] = useState<ProjectShowcase[]>(() => readLocalCollection('projects', SEED_PROJECTS));
  const [categories, setCategories] = useState<CategoryInfo[]>(() => readLocalCollection('categories', PROJECT_CATEGORIES_DATA));
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => readLocalCollection('team_members', SEED_TEAM_MEMBERS));
  const [projectShowcases, setProjectShowcases] = useState<ProjectShowcaseItem[]>(() => readLocalCollection('project_showcases', SEED_PROJECT_SHOWCASES));

  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;
  const quotesRef = useRef<Quote[]>(quotes);
  quotesRef.current = quotes;
  const ordersRef = useRef<Order[]>(orders);
  ordersRef.current = orders;
  const savedDesignsRef = useRef<CustomDesign[]>(savedDesigns);
  savedDesignsRef.current = savedDesigns;
  const studio3DDesignsRef = useRef<Studio3DDesign[]>(studio3DDesigns);
  studio3DDesignsRef.current = studio3DDesigns;
  const reviewsRef = useRef<Review[]>(reviews);
  reviewsRef.current = reviews;
  const discountsRef = useRef<Discount[]>(discounts);
  discountsRef.current = discounts;
  const blogsRef = useRef<BlogPost[]>(blogs);
  blogsRef.current = blogs;
  const categoriesRef = useRef<CategoryInfo[]>(categories);
  categoriesRef.current = categories;
  const servicesRef = useRef<ServiceItem[]>(services);
  servicesRef.current = services;
  const projectsRef = useRef<ProjectShowcase[]>(projects);
  projectsRef.current = projects;
  const teamMembersRef = useRef<TeamMember[]>(teamMembers);
  teamMembersRef.current = teamMembers;
  const projectShowcasesRef = useRef<ProjectShowcaseItem[]>(projectShowcases);
  projectShowcasesRef.current = projectShowcases;
  const testimonialsRef = useRef<Testimonial[]>(testimonials);
  testimonialsRef.current = testimonials;

  const [whatIsYourProject, setWhatIsYourProject] = useState<WhatIsYourProjectItem[]>(() => {
    const saved = readLocalCollection<WhatIsYourProjectItem>('what_is_your_project', []);
    if (saved.length > 0 || hasLocalSnapshot('what_is_your_project')) {
      return normalizeSavedWipItems(saved);
    }
    return SEED_WHAT_IS_YOUR_PROJECT;
  });
  const whatIsYourProjectRef = useRef<WhatIsYourProjectItem[]>(whatIsYourProject);
  whatIsYourProjectRef.current = whatIsYourProject;
  const pricingConfigRef = useRef<AdminPricingAndCmsConfig>(pricingConfig);
  pricingConfigRef.current = pricingConfig;
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>(() =>
    readLocalCollection<ContactMessage>('contact_messages', [])
  );
  const contactMessagesRef = useRef<ContactMessage[]>(contactMessages);
  contactMessagesRef.current = contactMessages;

  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const activityLogsRef = useRef<ActivityLog[]>(activityLogs);
  activityLogsRef.current = activityLogs;
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const lastSyncErrorRef = useRef<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const clearSyncError = useCallback(() => {
    lastSyncErrorRef.current = null;
    setLastSyncError(null);
  }, []);
  const getLastSyncError = useCallback(() => lastSyncErrorRef.current, []);
  const syncPausedRef = useRef<boolean>(false);
  const lastFocusSyncAtRef = useRef<number>(0);
  const setBackgroundSyncPaused = useCallback((paused: boolean) => {
    syncPausedRef.current = paused;
  }, []);
  const lastSyncedAtRef = useRef<Record<string, number>>({});
  const cloudHydratedKeysRef = useRef<Set<string>>(new Set());
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const syncRetryRef = useRef(0);
  const isCheckingRef = useRef(false);

  // Persist customer submissions locally so admin actions and new inquiries
  // survive a refresh even when the remote API is offline.
  useEffect(() => {
    writeLocalCollection('quotes', quotes);
  }, [quotes]);

  useEffect(() => {
    writeLocalCollection('orders', orders);
  }, [orders]);

  useEffect(() => {
    writeLocalCollection('contact_messages', contactMessages);
  }, [contactMessages]);

  useEffect(() => {
    writeLocalCollection('saved_designs', savedDesigns);
  }, [savedDesigns]);

  // Flush any pending offline admin retries before closing the tab.
  useEffect(() => {
    const handleBeforeUnload = () => flushRemotePushes();
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Helper for WhatsApp Link with accurate Pakistan country code 92 normalization
  const getWhatsAppUrl = (message: string): string => {
    let rawNumber = (settings.whatsappNumber || settings.phone || '03232082089').replace(/[^0-9]/g, '');
    
    // Convert 03232082089 -> 923232082089 or 0092... -> 92...
    if (rawNumber.startsWith('0092')) {
      rawNumber = rawNumber.substring(2);
    } else if (rawNumber.startsWith('0')) {
      rawNumber = '92' + rawNumber.substring(1);
    } else if (!rawNumber.startsWith('92') && rawNumber.length === 10) {
      rawNumber = '92' + rawNumber;
    }
    
    // Sanitize message: Remove any base64 image strings (data:image/...;base64,...) to prevent URL truncation or errors
    const sanitizedMessage = message
      .replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g, '')
      .replace(/\n\s*🖼️\s*\*PRODUCT DESIGN PHOTO LINK:\*\s*\n(?=\n|$)/g, '')
      .replace(/\n\s*🖼️\s*\*Design Photo Link:\*\s*\n(?=\n|$)/g, '');

    const encoded = encodeURIComponent(sanitizedMessage);
    return `https://wa.me/${rawNumber}?text=${encoded}`;
  };

  const updateStats = async () => {
    try {
      const stats = await dbService.getStats();
      setDbStats(stats);
    } catch (_) {}
  };

  // 1. Initial Load from IndexedDB (Instant local state recovery)
  const loadFromIndexedDB = async () => {
    try {
      const [
        cachedProducts,
        cachedReviews,
        cachedBlogs,
        cachedTestimonials,
        cachedSettings,
        cachedLogs
      ] = await Promise.all([
        dbService.getProducts(),
        dbService.getReviews(),
        dbService.getBlogs(),
        dbService.getTestimonials(),
        dbService.getSettings(),
        dbService.getActivityLogs()
      ]);

      // Products -------------------------------------------------
      // Never overwrite data already hydrated from Supabase during this mount.
      if (!cloudHydratedKeysRef.current.has('products')) {
        if (cachedProducts.length > 0) {
          const hydrated = hydrateProducts(cachedProducts);
          productsRef.current = hydrated;
          setProducts(hydrated);
          markIdbSnapshot('products');
        } else if (hasIdbSnapshot('products') || isLocalDirty('products')) {
          productsRef.current = [];
          setProducts([]);
          markIdbSnapshot('products');
        }
      }

      if (!cloudHydratedKeysRef.current.has('quotes')) {
        const localQuotes = readLocalCollection<Quote>('quotes', []);
        quotesRef.current = localQuotes;
        setQuotes(localQuotes);
      }
      if (!cloudHydratedKeysRef.current.has('orders')) {
        const localOrders = readLocalCollection<Order>('orders', []);
        ordersRef.current = localOrders;
        setOrders(localOrders);
      }
      if (!cloudHydratedKeysRef.current.has('saved_designs')) {
        const localDesigns = readLocalCollection<CustomDesign>('saved_designs', []);
        savedDesignsRef.current = localDesigns;
        setSavedDesigns(localDesigns);
      }
      if (!cloudHydratedKeysRef.current.has('contact_messages')) {
        const localMsgs = readLocalCollection<ContactMessage>('contact_messages', []);
        contactMessagesRef.current = localMsgs;
        setContactMessages(localMsgs);
      }

      if (!cloudHydratedKeysRef.current.has('reviews') && cachedReviews.length > 0) {
        reviewsRef.current = cachedReviews;
        setReviews(cachedReviews);
      }

      // Blogs ----------------------------------------------------
      if (!cloudHydratedKeysRef.current.has('blogs')) {
        if (cachedBlogs.length > 0) {
          blogsRef.current = cachedBlogs;
          setBlogs(cachedBlogs);
          markIdbSnapshot('blogs');
        } else if (hasIdbSnapshot('blogs') || isLocalDirty('blogs')) {
          blogsRef.current = [];
          setBlogs([]);
          markIdbSnapshot('blogs');
        }
      }

      // Testimonials ---------------------------------------------
      if (!cloudHydratedKeysRef.current.has('testimonials')) {
        if (cachedTestimonials.length > 0) {
          testimonialsRef.current = cachedTestimonials;
          setTestimonials(cachedTestimonials);
          markIdbSnapshot('testimonials');
        } else if (hasIdbSnapshot('testimonials') || isLocalDirty('testimonials')) {
          testimonialsRef.current = [];
          setTestimonials([]);
          markIdbSnapshot('testimonials');
        }
      }

      // Settings: a locally saved snapshot always wins over an older IDB copy.
      if (!cloudHydratedKeysRef.current.has('settings')) {
        if (!hasLocalSnapshot('settings') && cachedSettings) {
          const merged = withCurrentPhone({ ...DEFAULT_SETTINGS, ...cachedSettings });
          setSettings(merged);
          writeLocalObject('settings', merged);
          await dbService.saveSettings(merged);
        } else if (!hasLocalSnapshot('settings')) {
          await dbService.saveSettings(DEFAULT_SETTINGS);
        }
      }

      // Content collections are normally restored synchronously from
      // localStorage by the useState initialisers. If a large upload made
      // localStorage reject the write, recover the newer IndexedDB mirror.
      const contentKeys = [
        'services',
        'projects',
        'categories',
        'team_members',
        'project_showcases',
        'what_is_your_project',
        'pricing_cms_config'
      ];
      const snapshots = await readContentSnapshots(contentKeys);
      const preferSnapshot = (key: string): boolean => {
        const snap = snapshots[key];
        if (!snap || !Array.isArray(snap.items)) return false;
        if (!hasLocalSnapshot(key)) return true;
        const meta = getCollectionMeta(key);
        return !meta || snap.savedAt >= meta.updatedAt;
      };
      const preferObjectSnapshot = (key: string): boolean => {
        const snap = snapshots[key];
        if (!snap || !snap.items || typeof snap.items !== 'object' || Array.isArray(snap.items)) return false;
        if (!hasLocalSnapshot(key)) return true;
        const meta = getCollectionMeta(key);
        return !meta || snap.savedAt >= meta.updatedAt;
      };

      if (!cloudHydratedKeysRef.current.has('services') && preferSnapshot('services')) {
        const nextServices = snapshots.services.items as ServiceItem[];
        servicesRef.current = nextServices;
        setServices(nextServices);
      }
      if (!cloudHydratedKeysRef.current.has('projects') && preferSnapshot('projects')) {
        const nextProjects = snapshots.projects.items as ProjectShowcase[];
        projectsRef.current = nextProjects;
        setProjects(nextProjects);
      }
      if (!cloudHydratedKeysRef.current.has('categories') && preferSnapshot('categories')) {
        const nextCats = snapshots.categories.items as CategoryInfo[];
        categoriesRef.current = nextCats;
        setCategories(nextCats);
      }
      if (!cloudHydratedKeysRef.current.has('team_members') && preferSnapshot('team_members')) {
        const nextTeam = snapshots.team_members.items as TeamMember[];
        teamMembersRef.current = nextTeam;
        setTeamMembers(nextTeam);
      }
      if (!cloudHydratedKeysRef.current.has('project_showcases') && preferSnapshot('project_showcases')) {
        const nextShowcases = snapshots.project_showcases.items as ProjectShowcaseItem[];
        projectShowcasesRef.current = nextShowcases;
        setProjectShowcases(nextShowcases);
      }
      if (!cloudHydratedKeysRef.current.has('what_is_your_project') && preferSnapshot('what_is_your_project')) {
        const saved = snapshots.what_is_your_project.items as WhatIsYourProjectItem[];
        const normalized = normalizeSavedWipItems(saved);
        whatIsYourProjectRef.current = normalized;
        setWhatIsYourProject(normalized);
      }
      if (!cloudHydratedKeysRef.current.has('pricing_cms_config') && preferObjectSnapshot('pricing_cms_config')) {
        const savedCfg = snapshots.pricing_cms_config.items as Partial<AdminPricingAndCmsConfig>;
        const sanitizedCfg = sanitizePricingConfig(savedCfg);
        pricingConfigRef.current = sanitizedCfg;
        setPricingConfig(sanitizedCfg);
      }

      if (!cloudHydratedKeysRef.current.has('activity_logs') && cachedLogs.length > 0) {
        activityLogsRef.current = cachedLogs;
        setActivityLogs(cachedLogs);
      }

      await updateStats();
    } catch (err) {
      console.warn('Error reading from IndexedDB:', err);
    }
  };

  // Apply one section received from Supabase (or BroadcastChannel) into React
  // state + silent local cache. NEVER triggers a remote push back to Supabase.
  const applyRemoteKey = useCallback((key: string, data: any, serverUpdatedAt?: number, force = false) => {
    if (!force && syncPausedRef.current) return;
    if (isKeyPushInFlight(key) || hasPendingRetry(key)) return;
    if (!force && serverUpdatedAt && (lastSyncedAtRef.current[key] || 0) >= serverUpdatedAt) return;
    cloudHydratedKeysRef.current.add(key);
    if (serverUpdatedAt) {
      lastSyncedAtRef.current[key] = serverUpdatedAt;
    }

    const writeSilentCollection = <T,>(k: string, items: T[]) => {
      writeLocalCollection(k, items);
      markLocalSynced(k);
      void writeContentSnapshot(k, items, serverUpdatedAt || Date.now()).catch(() => {});
    };

    switch (key) {
      case 'settings': {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const merged: WebsiteSettings = withCurrentPhone({
            ...DEFAULT_SETTINGS,
            ...data,
            socialLinks: {
              ...DEFAULT_SETTINGS.socialLinks,
              ...(data.socialLinks || {}),
            },
          });
          setSettings(merged);
          writeLocalObject('settings', merged);
          markLocalSynced('settings');
          void writeContentSnapshot('settings', merged, serverUpdatedAt || Date.now()).catch(() => {});
          void dbService.saveSettings(merged).catch(() => {});
        }
        break;
      }
      case 'products': {
        if (Array.isArray(data)) {
          const list = hydrateProducts(data as Product[]);
          productsRef.current = list;
          setProducts(list);
          writeLocalCollection('products', compactProductsForStorage(list));
          void dbService.saveProducts(list).catch(() => {});
          markIdbSnapshot('products');
          markLocalSynced('products');
        }
        break;
      }
      case 'reviews': {
        if (Array.isArray(data)) {
          const list = data as Review[];
          reviewsRef.current = list;
          setReviews(list);
          void dbService.saveReviews(list).catch(() => {});
        }
        break;
      }
      case 'blogs': {
        if (Array.isArray(data)) {
          const list = data as BlogPost[];
          blogsRef.current = list;
          setBlogs(list);
          writeLocalCollection('blogs', list);
          void dbService.saveBlogs(list).catch(() => {});
          markIdbSnapshot('blogs');
          markLocalSynced('blogs');
        }
        break;
      }
      case 'testimonials': {
        if (Array.isArray(data)) {
          const list = data as Testimonial[];
          testimonialsRef.current = list;
          setTestimonials(list);
          writeLocalCollection('testimonials', list);
          void dbService.saveTestimonials(list).catch(() => {});
          markIdbSnapshot('testimonials');
          markLocalSynced('testimonials');
        }
        break;
      }
      case 'services': {
        if (Array.isArray(data)) {
          const list = data as ServiceItem[];
          servicesRef.current = list;
          setServices(list);
          writeSilentCollection('services', list);
        }
        break;
      }
      case 'projects': {
        if (Array.isArray(data)) {
          const list = data as ProjectShowcase[];
          projectsRef.current = list;
          setProjects(list);
          writeSilentCollection('projects', list);
        }
        break;
      }
      case 'categories': {
        if (Array.isArray(data)) {
          const rawList = data as CategoryInfo[];
          // If Supabase categories row is empty while What Is Your Project has categories,
          // derive live categories from What Is Your Project so MegaMenu / CategoriesPage / Shop never go blank.
          const list =
            rawList.length > 0
              ? rawList
              : whatIsYourProjectRef.current.length > 0
                ? buildCategoriesFromWip(whatIsYourProjectRef.current, PROJECT_CATEGORIES_DATA)
                : rawList;
          categoriesRef.current = list;
          setCategories(list);
          writeSilentCollection('categories', list);
        }
        break;
      }
      case 'team_members': {
        if (Array.isArray(data)) {
          const list = data as TeamMember[];
          teamMembersRef.current = list;
          setTeamMembers(list);
          writeSilentCollection('team_members', list);
        }
        break;
      }
      case 'project_showcases': {
        if (Array.isArray(data)) {
          const list = data as ProjectShowcaseItem[];
          projectShowcasesRef.current = list;
          setProjectShowcases(list);
          writeSilentCollection('project_showcases', list);
        }
        break;
      }
      case 'what_is_your_project': {
        if (Array.isArray(data)) {
          const normalized = normalizeSavedWipItems(data as WhatIsYourProjectItem[]);
          whatIsYourProjectRef.current = normalized;
          setWhatIsYourProject(normalized);
          writeSilentCollection('what_is_your_project', normalized);
          if (normalized.length > 0 && categoriesRef.current.length === 0) {
            const derivedCats = buildCategoriesFromWip(normalized, PROJECT_CATEGORIES_DATA);
            categoriesRef.current = derivedCats;
            setCategories(derivedCats);
            writeSilentCollection('categories', derivedCats);
          }
        }
        break;
      }
      case 'discounts': {
        if (Array.isArray(data)) {
          const list = data as Discount[];
          discountsRef.current = list;
          setDiscounts(list);
          writeSilentCollection('discounts', list);
        }
        break;
      }
      case 'studio_3d_designs': {
        if (Array.isArray(data)) {
          const list = data as Studio3DDesign[];
          studio3DDesignsRef.current = list;
          setStudio3DDesigns(list);
          writeSilentCollection('studio_3d_designs', list);
        }
        break;
      }
      case 'pricing_cms_config': {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const sanitized = sanitizePricingConfig(data as Partial<AdminPricingAndCmsConfig>);
          pricingConfigRef.current = sanitized;
          setPricingConfig(sanitized);
          writeLocalObject('pricing_cms_config', sanitized);
          markLocalSynced('pricing_cms_config');
          void writeContentSnapshot('pricing_cms_config', sanitized, serverUpdatedAt || Date.now()).catch(() => {});
        }
        break;
      }
      case 'activity_logs': {
        if (Array.isArray(data)) {
          const list = data as ActivityLog[];
          activityLogsRef.current = list;
          setActivityLogs(list);
        }
        break;
      }
      case 'quotes': {
        if (Array.isArray(data)) {
          const list = data as Quote[];
          quotesRef.current = list;
          setQuotes(list);
          writeLocalCollection('quotes', list);
        }
        break;
      }
      case 'orders': {
        if (Array.isArray(data)) {
          const list = data as Order[];
          ordersRef.current = list;
          setOrders(list);
          writeLocalCollection('orders', list);
        }
        break;
      }
      case 'saved_designs': {
        if (Array.isArray(data)) {
          const list = data as CustomDesign[];
          savedDesignsRef.current = list;
          setSavedDesigns(list);
          writeLocalCollection('saved_designs', list);
        }
        break;
      }
      case 'contact_messages': {
        if (Array.isArray(data)) {
          const list = data as ContactMessage[];
          contactMessagesRef.current = list;
          setContactMessages(list);
          writeLocalCollection('contact_messages', list);
        }
        break;
      }
      default:
        break;
    }
  }, []);

  // Explicitly push an admin or customer mutation to Supabase and notify sibling tabs.
  const commitRemoteKey = useCallback(async (key: string, payload: any): Promise<boolean> => {
    // Notify sibling tabs immediately WITHOUT passing client Date.now() as a
    // server timestamp so client clock skew can never block future Supabase updates.
    try {
      broadcastChannelRef.current?.postMessage({
        key,
        data: payload,
      });
    } catch {}

    const res = await pushRemoteState(key, payload);
    if (res.ok) {
      if (res.updatedAt) {
        lastSyncedAtRef.current[key] = res.updatedAt;
      }
      setLastSyncAt(res.updatedAt || Date.now());
      lastSyncErrorRef.current = null;
      setLastSyncError(null);
      setIsOnline(true);
      return true;
    }
    const errMsg = res.error || `Could not save "${key}" to Supabase database.`;
    lastSyncErrorRef.current = errMsg;
    setLastSyncError(errMsg);
    return false;
  }, []);

  // Supabase Cloud Sync (single source of truth).
  // Uses lightweight metadata (~1 KB) first, then staged parallel pulls so
  // fast storefront keys render in <300ms while heavy keys load right behind.
  const syncWithSupabase = useCallback(async (forceAll = false) => {
    if (!forceAll && syncPausedRef.current) return;
    if (isCheckingRef.current) return;
    isCheckingRef.current = true;
    let showedSyncing = false;
    if (forceAll) {
      showedSyncing = true;
      setIsSyncing(true);
    }
    try {
      // Flush any offline admin edits that previously failed to upload
      const retried = await flushPendingRetries();
      for (const item of retried) {
        lastSyncedAtRef.current[item.key] = item.updatedAt;
      }

      const meta = await pullRemoteMeta();
      if (!meta) {
        setIsOnline(false);
        if (syncRetryRef.current < 3) {
          syncRetryRef.current += 1;
          setTimeout(() => void syncWithSupabase(forceAll), 5000 * syncRetryRef.current);
        }
        return;
      }

      syncRetryRef.current = 0;
      setIsOnline(true);

      const isAdminOrAccountRoute =
        typeof window !== 'undefined' &&
        (window.location.pathname.startsWith('/admin') || window.location.pathname.startsWith('/account'));
      const ADMIN_ONLY_KEYS = new Set([
        'orders',
        'quotes',
        'contact_messages',
        'studio_3d_designs',
        'saved_designs',
        'activity_logs',
      ]);

      const keysToFetch = Object.keys(meta).filter((key) => {
        if (!isAdminOrAccountRoute && ADMIN_ONLY_KEYS.has(key)) return false;
        if (isKeyPushInFlight(key) || hasPendingRetry(key)) return false;
        if (forceAll) return true;
        return (meta[key] || 0) > (lastSyncedAtRef.current[key] || 0);
      });

      if (keysToFetch.length === 0) return;

      // Only toggle isSyncing state when actual data is being fetched, so idle
      // 5-second metadata checks cause ZERO React re-renders on Admin pages.
      if (!showedSyncing) {
        showedSyncing = true;
        setIsSyncing(true);
      }

      const fastKeys = keysToFetch.filter((k) => !HEAVY_CLOUD_KEYS.has(k));
      const heavyKeys = keysToFetch.filter((k) => HEAVY_CLOUD_KEYS.has(k));

      // Stage 1: Fetch all lightweight keys in one fast query (<300ms)
      if (fastKeys.length > 0) {
        const fastSnapshot = await pullRemoteKeys(fastKeys);
        if (fastSnapshot) {
          for (const [k, entry] of Object.entries(fastSnapshot)) {
            applyRemoteKey(k, entry.data, entry.updatedAt || meta[k], forceAll);
          }
        }
      }

      // Stage 2: Fetch heavy keys in parallel so one large key never blocks another
      if (heavyKeys.length > 0) {
        await Promise.all(
          heavyKeys.map(async (k) => {
            const entry = await pullRemoteKey(k);
            if (entry) {
              applyRemoteKey(k, entry.data, entry.updatedAt || meta[k], forceAll);
            }
          })
        );
      }

      await updateStats();
    } catch (err) {
      console.warn('Supabase sync notice:', err);
      setIsOnline(false);
    } finally {
      isCheckingRef.current = false;
      if (showedSyncing) {
        setIsSyncing(false);
      }
    }
  }, [applyRemoteKey]);

  const fetchQuotes = useCallback(async () => {
    try {
      const remote = await pullRemoteKey('quotes');
      if (remote && Array.isArray(remote.data)) {
        applyRemoteKey('quotes', remote.data, remote.updatedAt);
      }
    } catch (err) {
      console.warn('Failed to refresh quotes from Supabase:', err);
    }
  }, [applyRemoteKey]);

  const fetchOrders = useCallback(async () => {
    try {
      const remote = await pullRemoteKey('orders');
      if (remote && Array.isArray(remote.data)) {
        applyRemoteKey('orders', remote.data, remote.updatedAt);
      }
    } catch (err) {
      console.warn('Failed to refresh orders from Supabase:', err);
    }
  }, [applyRemoteKey]);

  const fetchContactMessages = useCallback(async () => {
    try {
      const remote = await pullRemoteKey('contact_messages');
      if (remote && Array.isArray(remote.data)) {
        applyRemoteKey('contact_messages', remote.data, remote.updatedAt);
      }
    } catch (err) {
      console.warn('Failed to refresh contact messages from Supabase:', err);
    }
  }, [applyRemoteKey]);

  useEffect(() => {
    let active = true;

    // 0. Evict oversized legacy keys (>180 KB) from localStorage immediately so
    // QuotaExceededError never corrupts Supabase Auth or settings across roles.
    pruneOversizedLocalStorage();

    // 1. Start local cache hydration + Supabase cloud sync.
    // On Admin/Account routes, hydrate immediately. On public storefront routes,
    // defer the multi-MB Supabase snapshot pull until the browser is idle after initial paint
    // so Hero LCP, FCP, and Slow-4G Mobile bandwidth stay 100% unblocked.
    const isAdminOrAccount =
      typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/admin') || window.location.pathname.startsWith('/account'));

    let startupSyncTimer: ReturnType<typeof setTimeout> | null = null;
    let triggered = false;
    const triggerInitialCloudHydration = () => {
      if (!active || triggered) return;
      triggered = true;
      void loadFromIndexedDB();
      void syncWithSupabase(true);
    };

    const onFirstInteraction = () => {
      triggerInitialCloudHydration();
      window.removeEventListener('scroll', onFirstInteraction);
      window.removeEventListener('pointerdown', onFirstInteraction);
    };

    if (isAdminOrAccount) {
      triggerInitialCloudHydration();
    } else {
      window.addEventListener('scroll', onFirstInteraction, { passive: true, once: true });
      window.addEventListener('pointerdown', onFirstInteraction, { passive: true, once: true });
      startupSyncTimer = setTimeout(triggerInitialCloudHydration, 6500);
    }

    // 1b. Re-verify cloud state whenever a user logs in (Customer or Admin) or logs out
    // so Public, Customer, and Admin views ALWAYS show identical live data.
    const authSub = isSupabaseConfigured
      ? supabase.auth.onAuthStateChange((event) => {
          if (active && (event === 'SIGNED_IN' || event === 'SIGNED_OUT')) {
            void syncWithSupabase(false);
          }
        })
      : null;

    // 2. Supabase Realtime subscription (instant push when Realtime is enabled)
    const unsubscribeRealtime = subscribeToRemoteChanges((key, data, updatedAt) => {
      if (active) applyRemoteKey(key, data, updatedAt);
    });

    // 3. Same-browser BroadcastChannel for instant (<5ms) Admin -> Public tab sync
    let channel: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        channel = new BroadcastChannel(LIVE_SYNC_CHANNEL);
        broadcastChannelRef.current = channel;
        channel.onmessage = (event: MessageEvent) => {
          const msg = event.data;
          if (msg && typeof msg.key === 'string') {
            applyRemoteKey(msg.key, msg.data, undefined, true);
          }
        };
      } catch {}
    }

    // 4. Lightweight metadata poll (~1 KB) while tab is visible so
    // live admin changes appear in EVERY public browser/device even without
    // manual refresh or Supabase Realtime replication. Skipped while an admin
    // modal is open so editing is never interrupted.
    const pollTimer = setInterval(() => {
      if (
        active &&
        !syncPausedRef.current &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        void syncWithSupabase(false);
      }
    }, 8000);

    const handleOnline = () => {
      setIsOnline(true);
      if (!syncPausedRef.current) void syncWithSupabase(false);
    };
    const handleOffline = () => setIsOnline(false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !syncPausedRef.current) {
        const now = Date.now();
        if (now - lastFocusSyncAtRef.current >= 15000) {
          lastFocusSyncAtRef.current = now;
          void syncWithSupabase(false);
        }
      }
    };
    const handleFocus = () => {
      if (syncPausedRef.current) return;
      const now = Date.now();
      if (now - lastFocusSyncAtRef.current < 15000) return;
      lastFocusSyncAtRef.current = now;
      void syncWithSupabase(false);
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key || !e.newValue) return;
      try {
        if (e.key === 'mfg_settings') {
          applyRemoteKey('settings', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_what_is_your_project') {
          applyRemoteKey('what_is_your_project', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_services') {
          applyRemoteKey('services', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_project_showcases') {
          applyRemoteKey('project_showcases', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_projects') {
          applyRemoteKey('projects', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_categories') {
          applyRemoteKey('categories', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_team_members') {
          applyRemoteKey('team_members', JSON.parse(e.newValue));
        } else if (e.key === 'mfg_pricing_cms_config') {
          applyRemoteKey('pricing_cms_config', JSON.parse(e.newValue));
        }
      } catch {}
    };

    const handleCustomSettingsUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail) {
        setSettings((prev) => ({ ...prev, ...customEvent.detail }));
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('mfg_settings_updated', handleCustomSettingsUpdate);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      if (startupSyncTimer) clearTimeout(startupSyncTimer);
      window.removeEventListener('scroll', onFirstInteraction);
      window.removeEventListener('pointerdown', onFirstInteraction);
      clearInterval(pollTimer);
      unsubscribeRealtime();
      authSub?.data?.subscription?.unsubscribe();
      if (channel) {
        try {
          channel.close();
        } catch {}
        if (broadcastChannelRef.current === channel) {
          broadcastChannelRef.current = null;
        }
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('mfg_settings_updated', handleCustomSettingsUpdate);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [applyRemoteKey, syncWithSupabase]);

  const updateSettings = async (s: WebsiteSettings) => {
    const merged: WebsiteSettings = withCurrentPhone({ ...DEFAULT_SETTINGS, ...s });
    setSettings(merged);
    try {
      await saveLocalObject('settings', merged);
      window.dispatchEvent(new CustomEvent('mfg_settings_updated', { detail: merged }));
    } catch (e) {
      console.warn('localStorage settings save notice:', e);
    }
    await dbService.saveSettings(merged);
    await updateStats();

    // Supabase is the only remote store. Push the complete settings object so
    // every branding/theme/content field survives refresh and device changes.
    await commitRemoteKey('settings', merged);
  };

  const addDiscount = async (d: Omit<Discount, 'id'>): Promise<Discount> => {
    const newDisc: Discount = { ...d, id: `disc-${Date.now()}` };
    const updated = [...discountsRef.current, newDisc];
    discountsRef.current = updated;
    setDiscounts(updated);
    await Promise.all([
      saveLocalCollection('discounts', updated),
      commitRemoteKey('discounts', updated),
    ]);
    return newDisc;
  };

  const updateDiscount = async (discount: Discount) => {
    const updated = discountsRef.current.map((d) => (d.id === discount.id ? discount : d));
    discountsRef.current = updated;
    setDiscounts(updated);
    await Promise.all([
      saveLocalCollection('discounts', updated),
      commitRemoteKey('discounts', updated),
    ]);
  };

  const deleteDiscount = async (id: string) => {
    const updated = discountsRef.current.filter((d) => d.id !== id);
    discountsRef.current = updated;
    setDiscounts(updated);
    await Promise.all([
      saveLocalCollection('discounts', updated),
      commitRemoteKey('discounts', updated),
    ]);
  };

  const addBlogPost = async (post: Omit<BlogPost, 'id' | 'date'>): Promise<BlogPost> => {
    const newPost: BlogPost = {
      ...post,
      id: `blog-${Date.now()}`,
      date: new Date().toISOString().split('T')[0]
    };
    const updated = [newPost, ...blogsRef.current];
    blogsRef.current = updated;
    setBlogs(updated);
    writeLocalCollection('blogs', updated);
    await dbService.saveBlog(newPost);
    markIdbSnapshot('blogs');
    markLocalChange('blogs');
    await commitRemoteKey('blogs', updated);
    await updateStats();
    return newPost;
  };

  const updateBlogPost = async (post: BlogPost) => {
    const updated = blogsRef.current.map((b) => (b.id === post.id ? post : b));
    blogsRef.current = updated;
    setBlogs(updated);
    writeLocalCollection('blogs', updated);
    await dbService.saveBlog(post);
    markIdbSnapshot('blogs');
    markLocalChange('blogs');
    await commitRemoteKey('blogs', updated);
  };

  const deleteBlogPost = async (id: string) => {
    const updated = blogsRef.current.filter((b) => b.id !== id);
    blogsRef.current = updated;
    setBlogs(updated);
    writeLocalCollection('blogs', updated);
    await dbService.deleteBlog(id);
    markIdbSnapshot('blogs');
    markLocalChange('blogs');
    await commitRemoteKey('blogs', updated);
    await updateStats();
  };

  const addTestimonial = async (test: Omit<Testimonial, 'id'>): Promise<Testimonial> => {
    const newTest: Testimonial = { ...test, id: `test-${Date.now()}` };
    const updated = [newTest, ...testimonialsRef.current];
    testimonialsRef.current = updated;
    setTestimonials(updated);
    writeLocalCollection('testimonials', updated);
    await dbService.saveTestimonial(newTest);
    markIdbSnapshot('testimonials');
    markLocalChange('testimonials');
    await commitRemoteKey('testimonials', updated);
    await updateStats();
    return newTest;
  };

  const updateTestimonial = async (test: Testimonial) => {
    const updated = testimonialsRef.current.map((t) => (t.id === test.id ? test : t));
    testimonialsRef.current = updated;
    setTestimonials(updated);
    writeLocalCollection('testimonials', updated);
    await dbService.saveTestimonial(test);
    markIdbSnapshot('testimonials');
    markLocalChange('testimonials');
    await commitRemoteKey('testimonials', updated);
  };

  const deleteTestimonial = async (id: string) => {
    const updated = testimonialsRef.current.filter((t) => t.id !== id);
    testimonialsRef.current = updated;
    setTestimonials(updated);
    writeLocalCollection('testimonials', updated);
    await dbService.deleteTestimonial(id);
    markIdbSnapshot('testimonials');
    markLocalChange('testimonials');
    await commitRemoteKey('testimonials', updated);
    await updateStats();
  };

  const addContactMessage = async (msg: Omit<ContactMessage, 'id' | 'createdAt' | 'status'>): Promise<ContactMessage> => {
    const newMsg: ContactMessage = {
      ...msg,
      id: `msg-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'unread'
    };
    const optimistic = [newMsg, ...contactMessagesRef.current];
    contactMessagesRef.current = optimistic;
    setContactMessages(optimistic);
    const remote = await pullRemoteKey('contact_messages');
    const merged = mergeCustomerRecords([newMsg], Array.isArray(remote?.data) ? (remote!.data as ContactMessage[]) : contactMessagesRef.current);
    contactMessagesRef.current = merged;
    setContactMessages(merged);
    await commitRemoteKey('contact_messages', merged);
    return newMsg;
  };

  const updateContactMessageStatus = async (id: string, status: ContactMessage['status']) => {
    const updated = contactMessagesRef.current.map((m) => (m.id === id ? { ...m, status } : m));
    contactMessagesRef.current = updated;
    setContactMessages(updated);
    await commitRemoteKey('contact_messages', updated);
  };

  const deleteContactMessage = async (id: string) => {
    const updated = contactMessagesRef.current.filter((m) => m.id !== id);
    contactMessagesRef.current = updated;
    setContactMessages(updated);
    await commitRemoteKey('contact_messages', updated);
  };

  const addActivityLog = async (action: string, details?: string) => {
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      action,
      details,
      timestamp: new Date().toISOString(),
      user: 'Admin'
    };
    const updated = [newLog, ...activityLogsRef.current].slice(0, 100);
    activityLogsRef.current = updated;
    setActivityLogs(updated);
    await dbService.saveActivityLog(newLog);
    void commitRemoteKey('activity_logs', updated);
    await updateStats();
  };

  const addProduct = async (p: Omit<Product, 'id' | 'createdAt' | 'reviews' | 'rating'>): Promise<Product> => {
    const imgList = (p.images && p.images.length > 0)
      ? p.images.filter(Boolean)
      : [p.frontImage || 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800&auto=format&fit=crop&q=80'];

    const newProd: Product = {
      ...p,
      id: `prod-${Date.now()}`,
      images: imgList,
      frontImage: p.frontImage || imgList[0],
      backImage: p.backImage || (imgList.length > 1 ? imgList[1] : undefined),
      sideImage: p.sideImage || (imgList.length > 2 ? imgList[2] : undefined),
      detailImage: p.detailImage || (imgList.length > 3 ? imgList[3] : undefined),
      installationImage: p.installationImage || (imgList.length > 4 ? imgList[4] : undefined),
      rating: 5,
      reviews: []
    };
    const updated = [newProd, ...productsRef.current];
    productsRef.current = updated;
    setProducts(updated);
    const compact = compactProductsForStorage(updated);
    writeLocalCollection('products', compact);
    await dbService.saveProduct(newProd);
    markIdbSnapshot('products');
    markLocalChange('products');
    await commitRemoteKey('products', compact);
    await updateStats();
    return newProd;
  };

  const updateProduct = async (product: Product) => {
    const hydrated = hydrateProduct(product);
    const updated = productsRef.current.map((p) => (p.id === hydrated.id ? hydrated : p));
    productsRef.current = updated;
    setProducts(updated);
    const compact = compactProductsForStorage(updated);
    writeLocalCollection('products', compact);
    await dbService.saveProduct(hydrated);
    markIdbSnapshot('products');
    markLocalChange('products');
    await commitRemoteKey('products', compact);
  };

  const deleteProduct = async (id: string) => {
    const updated = productsRef.current.filter((p) => p.id !== id);
    productsRef.current = updated;
    setProducts(updated);
    const compact = compactProductsForStorage(updated);
    writeLocalCollection('products', compact);
    await dbService.deleteProduct(id);
    markIdbSnapshot('products');
    markLocalChange('products');
    await commitRemoteKey('products', compact);
    await updateStats();
  };

  const addQuote = async (quote: Omit<Quote, 'id' | 'createdAt' | 'status'>): Promise<Quote> => {
    const newQuote: Quote = {
      ...quote,
      id: `quote-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'pending'
    };
    const optimistic = [newQuote, ...quotesRef.current];
    quotesRef.current = optimistic;
    setQuotes(optimistic);
    const remote = await pullRemoteKey('quotes');
    const merged = mergeCustomerRecords([newQuote], Array.isArray(remote?.data) ? (remote!.data as Quote[]) : quotesRef.current);
    quotesRef.current = merged;
    setQuotes(merged);
    await commitRemoteKey('quotes', merged);
    return newQuote;
  };

  const updateQuoteStatus = async (id: string, status: Quote['status'], estimatedPrice?: number) => {
    const updated = quotesRef.current.map((q) =>
      q.id === id ? { ...q, status, estimatedPrice: estimatedPrice || q.estimatedPrice } : q
    );
    quotesRef.current = updated;
    setQuotes(updated);
    await commitRemoteKey('quotes', updated);
  };

  const addOrder = async (order: Omit<Order, 'id' | 'createdAt'>): Promise<Order> => {
    const newOrder: Order = {
      ...order,
      id: `order-${Date.now()}`,
      orderNumber: order.orderNumber || `MSF-${Math.floor(100000 + Math.random() * 900000)}`,
      createdAt: new Date().toISOString()
    };
    const optimistic = [newOrder, ...ordersRef.current];
    ordersRef.current = optimistic;
    setOrders(optimistic);
    const remote = await pullRemoteKey('orders');
    const merged = mergeCustomerRecords([newOrder], Array.isArray(remote?.data) ? (remote!.data as Order[]) : ordersRef.current);
    ordersRef.current = merged;
    setOrders(merged);
    await commitRemoteKey('orders', merged);
    return newOrder;
  };

  const updateOrderStatus = async (id: string, status: Order['orderStatus']) => {
    const updated = ordersRef.current.map((o) =>
      o.id === id ? { ...o, orderStatus: status, status: status || o.status } : o
    );
    ordersRef.current = updated;
    setOrders(updated);
    await commitRemoteKey('orders', updated);
  };

  const addCustomDesign = async (design: Omit<CustomDesign, 'id' | 'createdAt'>): Promise<CustomDesign> => {
    const newDesign: CustomDesign = {
      ...design,
      id: `design-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    const optimistic = [newDesign, ...savedDesignsRef.current];
    savedDesignsRef.current = optimistic;
    setSavedDesigns(optimistic);
    const remote = await pullRemoteKey('saved_designs');
    const merged = mergeCustomerRecords([newDesign], Array.isArray(remote?.data) ? (remote!.data as CustomDesign[]) : savedDesignsRef.current);
    savedDesignsRef.current = merged;
    setSavedDesigns(merged);
    await commitRemoteKey('saved_designs', merged);
    return newDesign;
  };

  const deleteCustomDesign = async (id: string) => {
    const updated = savedDesignsRef.current.filter((d) => d.id !== id);
    savedDesignsRef.current = updated;
    setSavedDesigns(updated);
    await commitRemoteKey('saved_designs', updated);
  };

  const addStudio3DDesign = async (design: Omit<Studio3DDesign, 'id' | 'designCode' | 'createdAt' | 'updatedAt'> & { id?: string; designCode?: string }): Promise<Studio3DDesign> => {
    const now = new Date().toISOString();
    const id = design.id || 's3d-' + Date.now();
    const designCode = design.designCode || 'MSF-3D-' + String(Date.now()).slice(-6);
    const record: Studio3DDesign = { ...design, id, designCode, createdAt: now, updatedAt: now };
    const existsIdx = studio3DDesignsRef.current.findIndex((d) => d.id === id);
    const updated = existsIdx >= 0
      ? studio3DDesignsRef.current.map((d, i) => (i === existsIdx ? { ...record, createdAt: d.createdAt } : d))
      : [record, ...studio3DDesignsRef.current];
    studio3DDesignsRef.current = updated;
    setStudio3DDesigns(updated);
    await Promise.all([
      saveLocalCollection('studio_3d_designs', updated),
      commitRemoteKey('studio_3d_designs', updated),
    ]);
    return record;
  };

  const updateStudio3DDesign = async (design: Studio3DDesign): Promise<void> => {
    const updatedRecord: Studio3DDesign = { ...design, updatedAt: new Date().toISOString() };
    const updated = studio3DDesignsRef.current.map((d) => (d.id === design.id ? updatedRecord : d));
    studio3DDesignsRef.current = updated;
    setStudio3DDesigns(updated);
    await Promise.all([
      saveLocalCollection('studio_3d_designs', updated),
      commitRemoteKey('studio_3d_designs', updated),
    ]);
  };

  const deleteStudio3DDesign = async (id: string): Promise<void> => {
    const updated = studio3DDesignsRef.current.filter((d) => d.id !== id);
    studio3DDesignsRef.current = updated;
    setStudio3DDesigns(updated);
    await Promise.all([
      saveLocalCollection('studio_3d_designs', updated),
      commitRemoteKey('studio_3d_designs', updated),
    ]);
  };

  const updatePricingConfig = async (config: AdminPricingAndCmsConfig): Promise<void> => {
    const clean = sanitizePricingConfig(config);
    pricingConfigRef.current = clean;
    setPricingConfig(clean);
    await Promise.all([
      saveLocalObject('pricing_cms_config', clean),
      commitRemoteKey('pricing_cms_config', clean),
    ]);
  };

  const resetPricingConfig = async (): Promise<void> => {
    pricingConfigRef.current = DEFAULT_PRICING_CONFIG;
    setPricingConfig(DEFAULT_PRICING_CONFIG);
    await Promise.all([
      saveLocalObject('pricing_cms_config', DEFAULT_PRICING_CONFIG),
      commitRemoteKey('pricing_cms_config', DEFAULT_PRICING_CONFIG),
    ]);
  };

  const addReview = async (review: Omit<Review, 'id' | 'date'>) => {
    const newRev: Review = {
      ...review,
      id: `rev-${Date.now()}`,
      date: new Date().toISOString().split('T')[0]
    };
    const updated = [newRev, ...reviewsRef.current];
    reviewsRef.current = updated;
    setReviews(updated);
    await dbService.saveReview(newRev);
    await commitRemoteKey('reviews', updated);
    await updateStats();
  };

  const addService = async (service: Omit<ServiceItem, 'id'>): Promise<ServiceItem> => {
    const newServ: ServiceItem = {
      ...service,
      id: `serv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
    const updated = [newServ, ...servicesRef.current];
    servicesRef.current = updated;
    setServices(updated);
    await Promise.all([
      saveLocalCollection('services', updated),
      commitRemoteKey('services', updated),
    ]);
    return newServ;
  };

  const updateService = async (service: ServiceItem) => {
    const updated = servicesRef.current.map((s) => (s.id === service.id ? service : s));
    servicesRef.current = updated;
    setServices(updated);
    await Promise.all([
      saveLocalCollection('services', updated),
      commitRemoteKey('services', updated),
    ]);
  };

  const deleteService = async (id: string) => {
    const updated = servicesRef.current.filter((s) => s.id !== id);
    servicesRef.current = updated;
    setServices(updated);
    await Promise.all([
      saveLocalCollection('services', updated),
      commitRemoteKey('services', updated),
    ]);
  };

  const addProject = async (project: Omit<ProjectShowcase, 'id'>): Promise<ProjectShowcase> => {
    const slug = (project.title || 'project')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-');

    const newProj: ProjectShowcase = {
      ...project,
      id: `proj-${Date.now()}`,
      slug: project.slug || slug
    };
    const updated = [newProj, ...projectsRef.current];
    projectsRef.current = updated;
    setProjects(updated);
    await Promise.all([
      saveLocalCollection('projects', updated),
      commitRemoteKey('projects', updated),
    ]);
    return newProj;
  };

  const updateProject = async (project: ProjectShowcase) => {
    const updated = projectsRef.current.map((p) => (p.id === project.id ? project : p));
    projectsRef.current = updated;
    setProjects(updated);
    await Promise.all([
      saveLocalCollection('projects', updated),
      commitRemoteKey('projects', updated),
    ]);
  };

  const deleteProject = async (id: string) => {
    const updated = projectsRef.current.filter((p) => p.id !== id);
    projectsRef.current = updated;
    setProjects(updated);
    await Promise.all([
      saveLocalCollection('projects', updated),
      commitRemoteKey('projects', updated),
    ]);
  };

  const addCategory = async (category: Omit<CategoryInfo, 'id'>): Promise<CategoryInfo> => {
    const newCat: CategoryInfo = {
      ...category,
      id: `cat-${Date.now()}`
    };
    const updated = [...categoriesRef.current, newCat];
    categoriesRef.current = updated;
    setCategories(updated);
    await Promise.all([
      saveLocalCollection('categories', updated),
      commitRemoteKey('categories', updated),
    ]);
    return newCat;
  };

  const updateCategory = async (category: CategoryInfo) => {
    const updated = categoriesRef.current.map((c) => (c.id === category.id ? category : c));
    categoriesRef.current = updated;
    setCategories(updated);
    await Promise.all([
      saveLocalCollection('categories', updated),
      commitRemoteKey('categories', updated),
    ]);
  };

  const deleteCategory = async (id: string) => {
    const updated = categoriesRef.current.filter((c) => c.id !== id);
    categoriesRef.current = updated;
    setCategories(updated);
    await Promise.all([
      saveLocalCollection('categories', updated),
      commitRemoteKey('categories', updated),
    ]);
  };

  const addTeamMember = async (member: Omit<TeamMember, 'id'>): Promise<TeamMember> => {
    const newMember: TeamMember = {
      ...member,
      id: `team-${Date.now()}`
    };
    const updated = [...teamMembersRef.current, newMember];
    teamMembersRef.current = updated;
    setTeamMembers(updated);
    await Promise.all([
      saveLocalCollection('team_members', updated),
      commitRemoteKey('team_members', updated),
    ]);
    return newMember;
  };

  const updateTeamMember = async (member: TeamMember) => {
    const updated = teamMembersRef.current.map((m) => (m.id === member.id ? member : m));
    teamMembersRef.current = updated;
    setTeamMembers(updated);
    await Promise.all([
      saveLocalCollection('team_members', updated),
      commitRemoteKey('team_members', updated),
    ]);
  };

  const deleteTeamMember = async (id: string) => {
    const updated = teamMembersRef.current.filter((m) => m.id !== id);
    teamMembersRef.current = updated;
    setTeamMembers(updated);
    await Promise.all([
      saveLocalCollection('team_members', updated),
      commitRemoteKey('team_members', updated),
    ]);
  };

  const addProjectShowcase = async (item: Omit<ProjectShowcaseItem, 'id'>): Promise<ProjectShowcaseItem> => {
    const newItem: ProjectShowcaseItem = {
      ...item,
      id: `proj-showcase-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
    const updated = [newItem, ...projectShowcasesRef.current];
    projectShowcasesRef.current = updated;
    setProjectShowcases(updated);
    await Promise.all([
      saveLocalCollection('project_showcases', updated),
      commitRemoteKey('project_showcases', updated),
    ]);
    return newItem;
  };

  const updateProjectShowcase = async (item: ProjectShowcaseItem) => {
    const updated = projectShowcasesRef.current.map((p) => (p.id === item.id ? item : p));
    projectShowcasesRef.current = updated;
    setProjectShowcases(updated);
    await Promise.all([
      saveLocalCollection('project_showcases', updated),
      commitRemoteKey('project_showcases', updated),
    ]);
  };

  const deleteProjectShowcase = async (id: string) => {
    const updated = projectShowcasesRef.current.filter((p) => p.id !== id);
    projectShowcasesRef.current = updated;
    setProjectShowcases(updated);
    await Promise.all([
      saveLocalCollection('project_showcases', updated),
      commitRemoteKey('project_showcases', updated),
    ]);
  };

  const commitWhatIsYourProject = async (
    updated: WhatIsYourProjectItem[],
    syncFabricationItems = true
  ): Promise<void> => {
    const hydrated = normalizeSavedWipItems(updated);
    const compacted = compactWipForStorage(hydrated);
    whatIsYourProjectRef.current = hydrated;
    setWhatIsYourProject(hydrated);

    await saveLocalCollection('what_is_your_project', compacted);
    await commitRemoteKey('what_is_your_project', compacted);

    if (syncFabricationItems) {
      const nextFabItems = buildFabricationItemsFromWip(hydrated);
      const nextConfig: AdminPricingAndCmsConfig = sanitizePricingConfig({
        ...pricingConfigRef.current,
        fabricationItems: nextFabItems,
      });
      pricingConfigRef.current = nextConfig;
      setPricingConfig(nextConfig);
      await saveLocalObject('pricing_cms_config', nextConfig);
      await commitRemoteKey('pricing_cms_config', nextConfig);

      // Keep public categories (MegaMenu, Header, /categories, Shop filter) in sync with What Is Your Project
      const syncedCategories = buildCategoriesFromWip(hydrated, categoriesRef.current);
      categoriesRef.current = syncedCategories;
      setCategories(syncedCategories);
      await saveLocalCollection('categories', syncedCategories);
      await commitRemoteKey('categories', syncedCategories);
    }
  };

  const replaceWhatIsYourProject = async (items: WhatIsYourProjectItem[]): Promise<void> => {
    await commitWhatIsYourProject(items, true);
  };

  const addWhatIsYourProjectItem = async (item: Omit<WhatIsYourProjectItem, 'id'> | WhatIsYourProjectItem): Promise<WhatIsYourProjectItem> => {
    const newItem: WhatIsYourProjectItem = {
      ...item,
      id: (item as any).id || `wip-${Date.now()}`,
      subcategories: Array.isArray(item.subcategories) ? item.subcategories : []
    };
    const updated = [newItem, ...whatIsYourProjectRef.current];
    await commitWhatIsYourProject(updated, true);
    return newItem;
  };

  const updateWhatIsYourProjectItem = async (item: WhatIsYourProjectItem) => {
    const updated = whatIsYourProjectRef.current.map(w => 
      (w.id === item.id || w.category.toLowerCase() === item.category.toLowerCase()) ? item : w
    );
    await commitWhatIsYourProject(updated, true);
  };

  const deleteWhatIsYourProjectItem = async (id: string) => {
    const updated = whatIsYourProjectRef.current.filter(w => w.id !== id && w.category !== id);
    await commitWhatIsYourProject(updated, true);
  };

  const addSubcategory = async (
    categoryIdOrName: string, 
    subcategory: Omit<ProjectSubcategoryItem, 'id'> | ProjectSubcategoryItem
  ): Promise<ProjectSubcategoryItem> => {
    const newSub: ProjectSubcategoryItem = {
      ...subcategory,
      id: (subcategory as any).id || `sub-${Date.now()}`,
      designs: (subcategory as any).designs || [],
      active: subcategory.active !== false
    };

    const updated = whatIsYourProjectRef.current.map(cat => {
      if (cat.id === categoryIdOrName || cat.category.toLowerCase() === categoryIdOrName.toLowerCase()) {
        const currentSubs = cat.subcategories || [];
        const nextSubs = [...currentSubs, newSub];
        const nextDesigns = nextSubs.flatMap(s => s.designs || []);
        return {
          ...cat,
          subcategories: nextSubs,
          designs: nextDesigns,
          itemsCount: nextDesigns.length,
          deliverables: nextSubs.map(s => s.title).join(', '),
          updatedAt: new Date().toISOString()
        };
      }
      return cat;
    });

    await commitWhatIsYourProject(updated, true);
    return newSub;
  };

  const updateSubcategory = async (categoryIdOrName: string, subcategory: ProjectSubcategoryItem) => {
    const updated = whatIsYourProjectRef.current.map(cat => {
      if (cat.id === categoryIdOrName || cat.category.toLowerCase() === categoryIdOrName.toLowerCase()) {
        const currentSubs = cat.subcategories || [];
        const nextSubs = currentSubs.map(s => s.id === subcategory.id ? { ...s, ...subcategory } : s);
        const nextDesigns = nextSubs.flatMap(s => s.designs || []);
        return {
          ...cat,
          subcategories: nextSubs,
          designs: nextDesigns,
          itemsCount: nextDesigns.length,
          deliverables: nextSubs.map(s => s.title).join(', '),
          updatedAt: new Date().toISOString()
        };
      }
      return cat;
    });

    await commitWhatIsYourProject(updated, true);
  };

  const deleteSubcategory = async (categoryIdOrName: string, subcategoryId: string) => {
    const updated = whatIsYourProjectRef.current.map(cat => {
      if (cat.id === categoryIdOrName || cat.category.toLowerCase() === categoryIdOrName.toLowerCase()) {
        const nextSubs = (cat.subcategories || []).filter(s => s.id !== subcategoryId);
        const nextDesigns = nextSubs.flatMap(s => s.designs || []);
        return {
          ...cat,
          subcategories: nextSubs,
          designs: nextDesigns,
          itemsCount: nextDesigns.length,
          deliverables: nextSubs.map(s => s.title).join(', '),
          updatedAt: new Date().toISOString()
        };
      }
      return cat;
    });

    await commitWhatIsYourProject(updated, true);
  };

  const addProjectDesign = async (
    categoryIdOrName: string, 
    designOrSubcategoryId: any, 
    maybeDesign?: any
  ): Promise<ProjectDesignItem> => {
    let subcategoryId =
      typeof designOrSubcategoryId === 'string'
        ? designOrSubcategoryId
        : typeof maybeDesign === 'string'
          ? maybeDesign
          : undefined;
    let designData: any = typeof designOrSubcategoryId === 'object' ? designOrSubcategoryId : maybeDesign;

    if (!subcategoryId && designData?.subcategoryId) {
      subcategoryId = designData.subcategoryId;
    }

    const newDesign: ProjectDesignItem = {
      ...designData,
      id: designData?.id || `des-${Date.now()}`,
      subcategoryId: subcategoryId || designData?.subcategoryId,
      active: designData?.active !== false
    };

    const updated = whatIsYourProjectRef.current.map(cat => {
      if (cat.id === categoryIdOrName || cat.category.toLowerCase() === categoryIdOrName.toLowerCase()) {
        let currentSubs = cat.subcategories || [];
        
        // If category has no subcategories, create a default subcategory
        if (currentSubs.length === 0) {
          const defaultSub: ProjectSubcategoryItem = {
            id: `sub-${cat.id || 'gen'}-default`,
            title: cat.primaryItem || 'General Designs',
            image: cat.image,
            active: true,
            designs: [newDesign]
          };
          currentSubs = [defaultSub];
          newDesign.subcategoryId = defaultSub.id;
        } else {
          // Add to target subcategory or the first subcategory if not specified
          let targetSubFound = false;
          currentSubs = currentSubs.map(sub => {
            if (
              (subcategoryId && (sub.id === subcategoryId || sub.title.toLowerCase() === subcategoryId.toLowerCase())) ||
              (!subcategoryId && !targetSubFound)
            ) {
              targetSubFound = true;
              newDesign.subcategoryId = sub.id;
              newDesign.subcategory = sub.title;
              const subDesigns = [newDesign, ...(sub.designs || [])];
              return { ...sub, designs: subDesigns };
            }
            return sub;
          });

          if (!targetSubFound && currentSubs.length > 0) {
            newDesign.subcategoryId = currentSubs[0].id;
            newDesign.subcategory = currentSubs[0].title;
            currentSubs[0] = {
              ...currentSubs[0],
              designs: [newDesign, ...(currentSubs[0].designs || [])]
            };
          }
        }

        const nextDesigns = currentSubs.flatMap(s => s.designs || []);
        return {
          ...cat,
          subcategories: currentSubs,
          designs: nextDesigns,
          itemsCount: nextDesigns.length,
          updatedAt: new Date().toISOString()
        };
      }
      return cat;
    });

    await commitWhatIsYourProject(updated, false);
    return newDesign;
  };

  const updateProjectDesign = async (
    categoryIdOrName: string, 
    designOrSubcategoryId: any, 
    maybeDesign?: any
  ) => {
    let subcategoryId =
      typeof designOrSubcategoryId === 'string'
        ? designOrSubcategoryId
        : typeof maybeDesign === 'string'
          ? maybeDesign
          : undefined;
    let design: ProjectDesignItem = typeof designOrSubcategoryId === 'object' ? designOrSubcategoryId : maybeDesign;

    if (!subcategoryId && design?.subcategoryId) {
      subcategoryId = design.subcategoryId;
    }

    const updated = whatIsYourProjectRef.current.map(cat => {
      if (cat.id === categoryIdOrName || cat.category.toLowerCase() === categoryIdOrName.toLowerCase()) {
        const nextSubs = (cat.subcategories || []).map(sub => {
          if (!subcategoryId || sub.id === subcategoryId || sub.designs?.some(d => d.id === design.id)) {
            const updatedDesigns = (sub.designs || []).map(d => d.id === design.id ? { ...d, ...design } : d);
            return { ...sub, designs: updatedDesigns };
          }
          return sub;
        });

        const nextFlatDesigns = (cat.designs || []).map(d => d.id === design.id ? { ...d, ...design } : d);
        return {
          ...cat,
          subcategories: nextSubs,
          designs: nextSubs.length > 0 ? nextSubs.flatMap(s => s.designs || []) : nextFlatDesigns,
          updatedAt: new Date().toISOString()
        };
      }
      return cat;
    });

    await commitWhatIsYourProject(updated, false);
  };

  const deleteProjectDesign = async (
    categoryIdOrName: string, 
    designIdOrSubcategoryId: string, 
    maybeDesignId?: string
  ) => {
    const targetDesignId = maybeDesignId || designIdOrSubcategoryId;
    const targetSubId = maybeDesignId ? designIdOrSubcategoryId : undefined;

    const updated = whatIsYourProjectRef.current.map(cat => {
      if (cat.id === categoryIdOrName || cat.category.toLowerCase() === categoryIdOrName.toLowerCase()) {
        const nextSubs = (cat.subcategories || []).map(sub => {
          if (!targetSubId || sub.id === targetSubId || sub.designs?.some(d => d.id === targetDesignId)) {
            const filteredDesigns = (sub.designs || []).filter(d => d.id !== targetDesignId);
            return { ...sub, designs: filteredDesigns };
          }
          return sub;
        });

        const nextDesigns = nextSubs.length > 0
          ? nextSubs.flatMap(s => s.designs || [])
          : (cat.designs || []).filter(d => d.id !== targetDesignId);

        return {
          ...cat,
          subcategories: nextSubs,
          designs: nextDesigns,
          itemsCount: nextDesigns.length,
          updatedAt: new Date().toISOString()
        };
      }
      return cat;
    });

    await commitWhatIsYourProject(updated, false);
  };

  const exportDatabase = async (): Promise<string> => {
    return dbService.exportDatabase();
  };

  return (
    <DataContext.Provider value={{
      products,
      quotes,
      orders,
      savedDesigns,
      studio3DDesigns,
      addStudio3DDesign,
      updateStudio3DDesign,
      deleteStudio3DDesign,
      pricingConfig,
      updatePricingConfig,
      resetPricingConfig,
      reviews,
      settings,
      updateSettings,
      discounts,
      addDiscount,
      updateDiscount,
      deleteDiscount,
      blogs,
      addBlogPost,
      updateBlogPost,
      deleteBlogPost,
      testimonials,
      addTestimonial,
      updateTestimonial,
      deleteTestimonial,
      services,
      addService,
      updateService,
      deleteService,
      projects,
      addProject,
      updateProject,
      deleteProject,
      categories,
      addCategory,
      updateCategory,
      deleteCategory,
      teamMembers,
      addTeamMember,
      updateTeamMember,
      deleteTeamMember,
      projectShowcases,
      addProjectShowcase,
      updateProjectShowcase,
      deleteProjectShowcase,
      whatIsYourProject,
      replaceWhatIsYourProject,
      addWhatIsYourProjectItem,
      updateWhatIsYourProjectItem,
      deleteWhatIsYourProjectItem,
      addSubcategory,
      updateSubcategory,
      deleteSubcategory,
      addProjectDesign,
      updateProjectDesign,
      deleteProjectDesign,
      contactMessages,

      addContactMessage,
      updateContactMessageStatus,
      deleteContactMessage,
      activityLogs,
      addActivityLog,
      addProduct,
      updateProduct,
      deleteProduct,
      addQuote,
      updateQuoteStatus,
      addOrder,
      updateOrderStatus,
      addCustomDesign,
      deleteCustomDesign,
      addReview,
      getWhatsAppUrl,
      refreshFromApi: () => syncWithSupabase(true),
      fetchQuotes,
      fetchOrders,
      fetchContactMessages,
      dbStats,
      isOnline,
      isSyncing,
      lastSyncError,
      lastSyncAt,
      clearSyncError,
      getLastSyncError,
      setBackgroundSyncPaused,
      exportDatabase
    }}>
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
