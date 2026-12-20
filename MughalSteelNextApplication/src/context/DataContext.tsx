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
import { apiRequest } from '../utils/api';
import { dbService, type DbStats } from '../services/indexedDb';
import {
  readLocalCollection,
  saveLocalCollection,
  writeLocalCollection,
  readLocalObject,
  saveLocalObject,
  hasLocalSnapshot,
  hasIdbSnapshot,
  markIdbSnapshot,
  markLocalChange,
  markLocalSynced,
  isLocalDirty,
  canAdoptFromBackend,
  readContentSnapshots,
  getCollectionMeta
} from '../services/contentPersistence';
import {
  pullRemoteState,
  pullRemoteKey,
  pushRemoteState,
  scheduleRemotePush,
  getLocalCloudTimestamp,
  markCloudLocalChange,
  flushRemotePushes,
} from '../services/remoteStore';

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isGuid = (value: string | undefined | null): boolean =>
  !!value && GUID_PATTERN.test(value);
const extractRemoteId = (res: any): string | undefined => {
  const candidate = res?.id || res?.data?.id || res?.value?.id || res?.post?.id || res?.product?.id;
  return typeof candidate === 'string' && isGuid(candidate) ? candidate : undefined;
};

/**
 * Merge locally stored customer records with backend records.
 * Local copies win (they include the latest status changes made in admin), and
 * records that only exist on either side are preserved.
 */
const mergeCustomerRecords = <T extends { id: string; createdAt?: string }>(
  local: T[],
  remote: T[]
): T[] => {
  const map = new Map<string, T>();
  for (const record of remote) {
    if (record && record.id) map.set(record.id, record);
  }
  for (const record of local) {
    if (record && record.id) map.set(record.id, record);
  }
  return Array.from(map.values()).sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
};

/**
 * Push one admin-managed section to Supabase whenever its value changes.
 * `seedKeys` tells the first sync which keys must be uploaded from this browser
 * (new keys, local-only data, or edits newer than the cloud copy).
 */
function useCloudSection(
  key: string,
  value: unknown,
  ready: boolean,
  seedKeys: React.MutableRefObject<Set<string>>
) {
  const initialised = useRef(false);
  const initialValueRef = useRef<unknown>(value);
  useEffect(() => {
    if (!ready) {
      // Record edits made before the initial pull finishes so the merge step
      // can prefer this browser's newer copy instead of overwriting it.
      let changedBeforeReady = false;
      try {
        changedBeforeReady = JSON.stringify(value) !== JSON.stringify(initialValueRef.current);
      } catch {
        changedBeforeReady = true;
      }
      if (changedBeforeReady) markCloudLocalChange(key);
      return;
    }
    if (!initialised.current) {
      initialised.current = true;
      if (seedKeys.current.has(key)) {
        scheduleRemotePush(key, value, 120);
        return;
      }
      // The user may have edited this section while the initial Supabase
      // pull was still in flight. In that case the value differs from the
      // locally cached snapshot we started with, so push it now instead of
      // silently keeping the edit only in this browser.
      let changedBeforeReady = false;
      try {
        changedBeforeReady = JSON.stringify(value) !== JSON.stringify(initialValueRef.current);
      } catch {
        changedBeforeReady = true;
      }
      initialValueRef.current = value;
      if (changedBeforeReady) {
        scheduleRemotePush(key, value, 120);
      }
      return;
    }
    scheduleRemotePush(key, value);
  }, [key, ready, seedKeys, value]);
}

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

const buildFabricationItemsFromWip = (wipList: WhatIsYourProjectItem[]): AdminFabricationItem[] => {
  const items: AdminFabricationItem[] = [];
  wipList.forEach((cat) => {
    (cat.subcategories || [])
      .filter((s) => s.active !== false)
      .forEach((sub) => {
        items.push({
          id: sub.id,
          title: sub.title,
          urdu: '',
          category: cat.category,
          description: sub.description || `Custom fabricated ${sub.title} designs for ${cat.category}.`,
          shopItemQuery: sub.title,
          image: sub.image || cat.image,
        });
      });
  });
  return items;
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

    const flatDesigns = hasExplicitSubcats
      ? subcats.flatMap(sc => sc.designs || [])
      : (designs.length > 0 ? designs : subcats.flatMap(sc => sc.designs || []));

    return {
      ...item,
      subcategories: subcats,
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
      ? raw.fabricationItems.map((f) => ({ ...f, urdu: '' }))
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
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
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
  const [blogs, setBlogs] = useState<BlogPost[]>(SEED_BLOGS);
  const [testimonials, setTestimonials] = useState<Testimonial[]>(SEED_TESTIMONIALS);
  const [services, setServices] = useState<ServiceItem[]>(() => readLocalCollection('services', SEED_SERVICES));
  const [projects, setProjects] = useState<ProjectShowcase[]>(() => readLocalCollection('projects', SEED_PROJECTS));
  const [categories, setCategories] = useState<CategoryInfo[]>(() => readLocalCollection('categories', PROJECT_CATEGORIES_DATA));
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => readLocalCollection('team_members', SEED_TEAM_MEMBERS));
  const [projectShowcases, setProjectShowcases] = useState<ProjectShowcaseItem[]>(() => readLocalCollection('project_showcases', SEED_PROJECT_SHOWCASES));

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

  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const seedKeysRef = useRef<Set<string>>(new Set());
  const syncRetryRef = useRef(0);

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

  // Supabase is the single remote backend. Each section is pushed separately
  // and debounced, so editing one field never re-uploads the whole catalogue.
  useCloudSection('settings', settings, cloudReady, seedKeysRef);
  useCloudSection('products', products, cloudReady, seedKeysRef);
  useCloudSection('quotes', quotes, cloudReady, seedKeysRef);
  useCloudSection('orders', orders, cloudReady, seedKeysRef);
  useCloudSection('saved_designs', savedDesigns, cloudReady, seedKeysRef);
  useCloudSection('studio_3d_designs', studio3DDesigns, cloudReady, seedKeysRef);
  useCloudSection('pricing_cms_config', pricingConfig, cloudReady, seedKeysRef);
  useCloudSection('reviews', reviews, cloudReady, seedKeysRef);
  useCloudSection('discounts', discounts, cloudReady, seedKeysRef);
  useCloudSection('blogs', blogs, cloudReady, seedKeysRef);
  useCloudSection('testimonials', testimonials, cloudReady, seedKeysRef);
  useCloudSection('services', services, cloudReady, seedKeysRef);
  useCloudSection('projects', projects, cloudReady, seedKeysRef);
  useCloudSection('categories', categories, cloudReady, seedKeysRef);
  useCloudSection('team_members', teamMembers, cloudReady, seedKeysRef);
  useCloudSection('project_showcases', projectShowcases, cloudReady, seedKeysRef);
  useCloudSection('what_is_your_project', whatIsYourProject, cloudReady, seedKeysRef);
  useCloudSection('contact_messages', contactMessages, cloudReady, seedKeysRef);
  useCloudSection('activity_logs', activityLogs, cloudReady, seedKeysRef);

  // Flush pending Supabase writes before closing the tab.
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
      // A saved IDB snapshot is authoritative. An empty store is only seeded
      // when this browser has never stored products before.
      if (cachedProducts.length > 0) {
        setProducts(cachedProducts);
        markIdbSnapshot('products');
      } else if (hasIdbSnapshot('products') || isLocalDirty('products')) {
        // The admin intentionally deleted every product.
        setProducts([]);
        markIdbSnapshot('products');
      }
      // else: first visit - keep the in-memory seed until sync decides whether
      // to adopt backend data or persist the seed fallback.

      // Customer submissions (quotes, orders, messages) are kept in this
      // browser's localStorage so the admin panel remains fully usable even
      // when the backend is unreachable. Backend rows are merged later.
      setQuotes(readLocalCollection<Quote>('quotes', []));
      setOrders(readLocalCollection<Order>('orders', []));
      setSavedDesigns(readLocalCollection<CustomDesign>('saved_designs', []));
      setContactMessages(readLocalCollection<ContactMessage>('contact_messages', []));

      if (cachedReviews.length > 0) setReviews(cachedReviews);

      // Blogs ----------------------------------------------------
      if (cachedBlogs.length > 0) {
        setBlogs(cachedBlogs);
        markIdbSnapshot('blogs');
      } else if (hasIdbSnapshot('blogs') || isLocalDirty('blogs')) {
        setBlogs([]);
        markIdbSnapshot('blogs');
      }

      // Testimonials ---------------------------------------------
      if (cachedTestimonials.length > 0) {
        setTestimonials(cachedTestimonials);
        markIdbSnapshot('testimonials');
      } else if (hasIdbSnapshot('testimonials') || isLocalDirty('testimonials')) {
        setTestimonials([]);
        markIdbSnapshot('testimonials');
      }

      // Settings: a locally saved snapshot always wins over an older IDB copy.
      if (!hasLocalSnapshot('settings') && cachedSettings) {
        const merged = withCurrentPhone({ ...DEFAULT_SETTINGS, ...cachedSettings });
        setSettings(merged);
        try {
          localStorage.setItem('mfg_settings', JSON.stringify(merged));
        } catch {}
        await dbService.saveSettings(merged);
      } else if (!hasLocalSnapshot('settings')) {
        await dbService.saveSettings(DEFAULT_SETTINGS);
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

      if (preferSnapshot('services')) {
        const nextServices = snapshots.services.items as ServiceItem[];
        servicesRef.current = nextServices;
        setServices(nextServices);
      }
      if (preferSnapshot('projects')) {
        const nextProjects = snapshots.projects.items as ProjectShowcase[];
        projectsRef.current = nextProjects;
        setProjects(nextProjects);
      }
      if (preferSnapshot('categories')) {
        setCategories(snapshots.categories.items as CategoryInfo[]);
      }
      if (preferSnapshot('team_members')) {
        const nextTeam = snapshots.team_members.items as TeamMember[];
        teamMembersRef.current = nextTeam;
        setTeamMembers(nextTeam);
      }
      if (preferSnapshot('project_showcases')) {
        const nextShowcases = snapshots.project_showcases.items as ProjectShowcaseItem[];
        projectShowcasesRef.current = nextShowcases;
        setProjectShowcases(nextShowcases);
      }
      if (preferSnapshot('what_is_your_project')) {
        const saved = snapshots.what_is_your_project.items as WhatIsYourProjectItem[];
        const normalized = normalizeSavedWipItems(saved);
        whatIsYourProjectRef.current = normalized;
        setWhatIsYourProject(normalized);
      }
      if (preferObjectSnapshot('pricing_cms_config')) {
        const savedCfg = snapshots.pricing_cms_config.items as Partial<AdminPricingAndCmsConfig>;
        const sanitizedCfg = sanitizePricingConfig(savedCfg);
        pricingConfigRef.current = sanitizedCfg;
        setPricingConfig(sanitizedCfg);
      }

      if (cachedLogs.length > 0) setActivityLogs(cachedLogs);

      await updateStats();
    } catch (err) {
      console.warn('Error reading from IndexedDB:', err);
    }
  };

  // 2. Fetch fresh data from Backend API & sync into IndexedDB
  const syncWithBackend = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [
        settingsRes,
        productsRes,
        reviewsRes,
        categoriesRes,
        blogsRes,
        testimonialsRes,
        portfolioRes
      ] = await Promise.allSettled([
        apiRequest('/api/settings'),
        apiRequest('/api/product'),
        apiRequest('/api/review'),
        apiRequest('/api/category'),
        apiRequest('/api/blog'),
        apiRequest('/api/testimonials'),
        apiRequest('/api/portfolio')
      ]);

      // 1. Live Settings - only used when this browser has no saved settings yet.
      if (canAdoptFromBackend('settings') && settingsRes.status === 'fulfilled' && settingsRes.value) {
        const s = settingsRes.value;
        const liveSettings = s.data || s;
        if (liveSettings && (liveSettings.companyName || liveSettings.phone || liveSettings.streetAddress)) {
          const socialLinks = {
            ...DEFAULT_SETTINGS.socialLinks,
            facebook: liveSettings.facebook || liveSettings.socialLinks?.facebook || DEFAULT_SETTINGS.socialLinks?.facebook,
            instagram: liveSettings.instagram || liveSettings.socialLinks?.instagram || DEFAULT_SETTINGS.socialLinks?.instagram,
            linkedin: liveSettings.linkedin || liveSettings.socialLinks?.linkedin || DEFAULT_SETTINGS.socialLinks?.linkedin,
            pinterest: liveSettings.pinterest || liveSettings.socialLinks?.pinterest || DEFAULT_SETTINGS.socialLinks?.pinterest,
            twitter: liveSettings.twitter || liveSettings.socialLinks?.twitter || DEFAULT_SETTINGS.socialLinks?.twitter,
            youtube: liveSettings.youtubeUrl || liveSettings.socialLinks?.youtube || DEFAULT_SETTINGS.socialLinks?.youtube,
            tiktok: liveSettings.socialLinks?.tiktok || DEFAULT_SETTINGS.socialLinks?.tiktok
          };

          const mergedSettings: WebsiteSettings = withCurrentPhone({
            ...DEFAULT_SETTINGS,
            ...liveSettings,
            streetAddress: liveSettings.streetAddress || DEFAULT_SETTINGS.streetAddress,
            city: liveSettings.city || DEFAULT_SETTINGS.city,
            state: liveSettings.state || DEFAULT_SETTINGS.state,
            zipCode: liveSettings.zipCode || DEFAULT_SETTINGS.zipCode,
            googleMapsUrl: liveSettings.googleMapsUrl || DEFAULT_SETTINGS.googleMapsUrl,
            whatsappNumber: liveSettings.whatsappNumber || DEFAULT_SETTINGS.whatsappNumber,
            socialLinks
          });
          setSettings(mergedSettings);
          try {
            localStorage.setItem('mfg_settings', JSON.stringify(mergedSettings));
          } catch {}
          dbService.saveSettings(mergedSettings).catch(() => {});
        }
      } else if (settingsRes.status === 'rejected' && !hasLocalSnapshot('settings')) {
        // First visit while the API is unavailable: keep the defaults stable.
        try {
          localStorage.setItem('mfg_settings', JSON.stringify(DEFAULT_SETTINGS));
        } catch {}
        dbService.saveSettings(DEFAULT_SETTINGS).catch(() => {});
      }

      // 2. Live Products - never overwrite an existing local catalog.
      if (!hasIdbSnapshot('products') && !isLocalDirty('products')) {
        const raw = productsRes.status === 'fulfilled' ? productsRes.value : null;
        const prods = raw ? (Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : null)) : null;
        const cached = await dbService.getProducts();
        if (cached.length === 0) {
          const nextProducts = prods && prods.length > 0 ? prods : SEED_PRODUCTS;
          setProducts(nextProducts);
          await dbService.saveProducts(nextProducts);
          markIdbSnapshot('products');
        }
      }

      // 3. Live Reviews (public submissions - merge only when local is empty)
      if (reviewsRes.status === 'fulfilled' && reviewsRes.value) {
        const raw = reviewsRes.value;
        const revs = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : null);
        if (revs && revs.length > 0) {
          setReviews(revs);
          dbService.saveReviews(revs).catch(() => {});
        }
      }

      // 4. Live Categories - only on the first visit for this browser.
      if (categoriesRes.status === 'fulfilled' && categoriesRes.value && canAdoptFromBackend('categories')) {
        const raw = categoriesRes.value;
        const cats = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : null);
        if (cats && cats.length > 0) {
          setCategories(cats);
          writeLocalCollection('categories', cats);
          markLocalSynced('categories');
        }
      }

      // 5. Live Blogs - never overwrite locally saved posts.
      if (!hasIdbSnapshot('blogs') && !isLocalDirty('blogs')) {
        const raw = blogsRes.status === 'fulfilled' ? blogsRes.value : null;
        const blogsList = raw ? (Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : null)) : null;
        const cachedBlogs = await dbService.getBlogs();
        if (cachedBlogs.length === 0) {
          const mappedBlogs: BlogPost[] = blogsList && blogsList.length > 0
            ? blogsList.map((b: any) => ({
                id: b.id || `blog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                title: b.title || '',
                slug: b.slug || (b.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                excerpt: b.summary || b.excerpt || '',
                content: b.content || '',
                coverImage: b.imageUrl || b.image || b.coverImage || '',
                image: b.imageUrl || b.image || b.coverImage || '',
                author: b.author || 'Mughal Steel',
                category: b.category || 'Steel Fabrication',
                date: (b.date || '').split('T')[0] || new Date().toISOString().split('T')[0],
                publishedAt: b.date,
                tags: Array.isArray(b.tags) ? b.tags : (typeof b.tags === 'string' && b.tags ? b.tags.split(',').map((t: string) => t.trim()) : [])
              }))
            : SEED_BLOGS;
          setBlogs(mappedBlogs);
          await dbService.saveBlogs(mappedBlogs);
          markIdbSnapshot('blogs');
        }
      }

      // 6. Live Testimonials - never overwrite locally saved testimonials.
      if (!hasIdbSnapshot('testimonials') && !isLocalDirty('testimonials')) {
        const raw = testimonialsRes.status === 'fulfilled' ? testimonialsRes.value : null;
        const testsList = raw ? (Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : null)) : null;
        const cachedTests = await dbService.getTestimonials();
        if (cachedTests.length === 0) {
          const mappedTests: Testimonial[] = testsList && testsList.length > 0
            ? testsList.map((t: any) => ({
                id: t.id || `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                name: t.name || '',
                location: t.city || t.location || 'Pakistan',
                projectType: t.projectType || '',
                rating: Number(t.rating) || 5,
                text: t.comment || t.text || '',
                featured: t.featured !== false,
                published: t.active !== false && t.published !== false
              }))
            : SEED_TESTIMONIALS;
          setTestimonials(mappedTests);
          await dbService.saveTestimonials(mappedTests);
          markIdbSnapshot('testimonials');
        }
      }

      // 7. Live Portfolio Projects - only on the first visit for this browser.
      if (portfolioRes.status === 'fulfilled' && portfolioRes.value && canAdoptFromBackend('projects')) {
        const raw = portfolioRes.value;
        const portList = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : null);
        if (portList && portList.length > 0) {
          const mapped = portList.map((p: any) => {
            let parsedSpecs = p.specs;
            if (p.specsJson && typeof p.specsJson === 'string') {
              try { parsedSpecs = JSON.parse(p.specsJson); } catch {}
            }
            let parsedGallery = p.galleryImages;
            if (p.imagesList && typeof p.imagesList === 'string') {
              try { parsedGallery = JSON.parse(p.imagesList); } catch {
                parsedGallery = p.imagesList.split(',').map((s: string) => s.trim()).filter(Boolean);
              }
            }
            let parsedDeliverables = p.deliverables;
            if (p.deliverablesJson && typeof p.deliverablesJson === 'string') {
              try { parsedDeliverables = JSON.parse(p.deliverablesJson); } catch {}
            }

            return {
              id: p.id,
              title: p.title,
              slug: p.slug || p.id,
              category: p.category || 'Main Gates',
              shortDescription: p.shortDescription || '',
              image: p.coverImage || p.image || p.mainImageUrl || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
              coverImage: p.coverImage || p.image || p.mainImageUrl,
              mainImageUrl: p.mainImageUrl || p.coverImage || p.image,
              galleryImages: parsedGallery || [p.coverImage || p.image || p.mainImageUrl],
              description: p.description,
              location: p.location || 'Islamabad, Pakistan',
              projectType: p.projectType || 'Residential Project',
              clientType: p.clientType || 'Private Residence',
              duration: p.duration || '',
              materials: p.materials || '',
              services: p.services || '',
              completedDate: p.completedDate || '2026',
              featured: Boolean(p.featured),
              displayOrder: Number(p.displayOrder || 0),
              status: p.status || 'Published',
              specs: parsedSpecs,
              deliverables: parsedDeliverables
            };
          });
          setProjects(mapped);
          writeLocalCollection('projects', mapped);
          markLocalSynced('projects');
        }
      }

      setIsOnline(true);
      await updateStats();
    } catch (err) {
      console.warn('Backend API sync notice:', err);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Supabase Cloud Sync (single backend).
  // Local browser state is instant and offline-safe; on load we merge the cloud
  // copy using per-section timestamps. Newer local edits stay local and are
  // uploaded, everything else adopts the cloud value.
  const syncWithSupabase = useCallback(async () => {
    setIsSyncing(true);
    try {
      const remote = await pullRemoteState();

      if (!remote) {
        setIsOnline(false);
        setCloudReady(true);
        if (syncRetryRef.current < 3) {
          syncRetryRef.current += 1;
          setTimeout(() => void syncWithSupabase(), 8000 * syncRetryRef.current);
        }
        return;
      }

      syncRetryRef.current = 0;
      setIsOnline(true);
      const seed = new Set<string>();

      const adopt = (key: string): any | undefined => {
        const entry = remote[key];
        if (!entry) {
          seed.add(key);
          return undefined;
        }
        if (getLocalCloudTimestamp(key) > (entry.updatedAt || 0)) {
          // This browser has an edit newer than the cloud copy.
          seed.add(key);
          return undefined;
        }
        return entry.data;
      };

      // ---- Settings / branding / theme / homepage copy --------------------
      const settingsData = adopt('settings');
      if (settingsData && typeof settingsData === 'object') {
        const merged: WebsiteSettings = withCurrentPhone({
          ...DEFAULT_SETTINGS,
          ...settingsData,
          socialLinks: {
            ...DEFAULT_SETTINGS.socialLinks,
            ...(settingsData.socialLinks || {}),
          },
        });
        setSettings(merged);
        try {
          localStorage.setItem('mfg_settings', JSON.stringify(merged));
        } catch {}
        void dbService.saveSettings(merged).catch(() => {});
      }

      // ---- Product catalogue (IndexedDB mirror) ---------------------------
      const productsData = adopt('products');
      if (Array.isArray(productsData)) {
        setProducts(productsData as Product[]);
        void dbService.saveProducts(productsData as Product[]).catch(() => {});
        markIdbSnapshot('products');
      }

      // ---- Reviews, blog and testimonials (IndexedDB mirrors) -------------
      const reviewsData = adopt('reviews');
      if (Array.isArray(reviewsData)) {
        setReviews(reviewsData as Review[]);
        void dbService.saveReviews(reviewsData as Review[]).catch(() => {});
      }

      const blogsData = adopt('blogs');
      if (Array.isArray(blogsData)) {
        setBlogs(blogsData as BlogPost[]);
        void dbService.saveBlogs(blogsData as BlogPost[]).catch(() => {});
        markIdbSnapshot('blogs');
      }

      const testimonialsData = adopt('testimonials');
      if (Array.isArray(testimonialsData)) {
        testimonialsRef.current = testimonialsData as Testimonial[];
        setTestimonials(testimonialsData as Testimonial[]);
        void dbService.saveTestimonials(testimonialsData as Testimonial[]).catch(() => {});
        markIdbSnapshot('testimonials');
      }

      // ---- Admin-managed content collections ------------------------------
      const adoptCollection = <T,>(key: string, apply: (items: T[]) => void) => {
        const value = adopt(key);
        if (Array.isArray(value)) {
          apply(value as T[]);
          void saveLocalCollection(key, value).catch(() => {});
          markLocalSynced(key);
        }
      };

      adoptCollection<ServiceItem>('services', (items) => {
        servicesRef.current = items;
        setServices(items);
      });
      adoptCollection<ProjectShowcase>('projects', (items) => {
        projectsRef.current = items;
        setProjects(items);
      });
      adoptCollection<CategoryInfo>('categories', setCategories);
      adoptCollection<TeamMember>('team_members', (items) => {
        teamMembersRef.current = items;
        setTeamMembers(items);
      });
      adoptCollection<ProjectShowcaseItem>('project_showcases', (items) => {
        projectShowcasesRef.current = items;
        setProjectShowcases(items);
      });
      adoptCollection<WhatIsYourProjectItem>('what_is_your_project', (items) => {
        const normalized = normalizeSavedWipItems(items);
        whatIsYourProjectRef.current = normalized;
        setWhatIsYourProject(normalized);
      });
      adoptCollection<Discount>('discounts', setDiscounts);
      adoptCollection<Studio3DDesign>('studio_3d_designs', setStudio3DDesigns);

      const pricingData = adopt('pricing_cms_config');
      if (pricingData && typeof pricingData === 'object') {
        const sanitized = sanitizePricingConfig(pricingData as Partial<AdminPricingAndCmsConfig>);
        pricingConfigRef.current = sanitized;
        setPricingConfig(sanitized);
        await saveLocalObject('pricing_cms_config', sanitized);
      }

      const activityData = adopt('activity_logs');
      if (Array.isArray(activityData)) {
        setActivityLogs(activityData as ActivityLog[]);
      }

      // ---- Customer submissions: merge cloud + local, keep local status -----
      const mergeCustomer = <T extends { id: string; createdAt?: string }>(
        key: string,
        apply: React.Dispatch<React.SetStateAction<T[]>>
      ) => {
        const entry = remote[key];
        if (!entry || !Array.isArray(entry.data)) {
          seed.add(key);
          return;
        }
        apply((previous) => mergeCustomerRecords(previous, entry.data as T[]));
        // Always upload the merged list so submissions created while offline
        // reach Supabase as soon as the connection returns.
        seed.add(key);
      };

      mergeCustomer<Quote>('quotes', setQuotes);
      mergeCustomer<Order>('orders', setOrders);
      mergeCustomer<CustomDesign>('saved_designs', setSavedDesigns);
      mergeCustomer<ContactMessage>('contact_messages', setContactMessages);

      seedKeysRef.current = seed;
      setCloudReady(true);
      await updateStats();
    } catch (err) {
      console.warn('Supabase sync notice:', err);
      setIsOnline(false);
      setCloudReady(true);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const fetchQuotes = useCallback(async () => {
    try {
      const remote = await pullRemoteKey('quotes');
      if (remote && Array.isArray(remote.data)) {
        setQuotes((prev) => mergeCustomerRecords(prev, remote.data as Quote[]));
      }
    } catch (err) {
      console.warn('Failed to refresh quotes from Supabase:', err);
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      const remote = await pullRemoteKey('orders');
      if (remote && Array.isArray(remote.data)) {
        setOrders((prev) => mergeCustomerRecords(prev, remote.data as Order[]));
      }
    } catch (err) {
      console.warn('Failed to refresh orders from Supabase:', err);
    }
  }, []);

  const fetchContactMessages = useCallback(async () => {
    try {
      const remote = await pullRemoteKey('contact_messages');
      if (remote && Array.isArray(remote.data)) {
        setContactMessages((prev) => mergeCustomerRecords(prev, remote.data as ContactMessage[]));
      }
    } catch (err) {
      console.warn('Failed to refresh contact messages from Supabase:', err);
    }
  }, []);


  useEffect(() => {
    // Local browser storage is authoritative for admin-managed content. There
    // are deliberately no "auto repair" rules here: they used to overwrite
    // valid admin-saved values (addresses/phones) on every reload.

    // 1. Instant local IndexedDB load
    loadFromIndexedDB().then(() => {
      // 2. Pull the cloud snapshot from Supabase
      syncWithSupabase();
    });

    const handleOnline = () => {
      setIsOnline(true);
      syncWithSupabase();
    };
    const handleOffline = () => setIsOnline(false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncWithSupabase();
    };

    // Cross-tab and instant live settings / items / categories update synchronization
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'mfg_settings' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setSettings(prev => ({ ...prev, ...parsed }));
        } catch {}
      } else if (e.key === 'mfg_what_is_your_project' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            const normalized = normalizeSavedWipItems(parsed);
            whatIsYourProjectRef.current = normalized;
            setWhatIsYourProject(normalized);
          }
        } catch {}
      } else if (e.key === 'mfg_services' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            servicesRef.current = parsed;
            setServices(parsed);
          }
        } catch {}
      } else if (e.key === 'mfg_project_showcases' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            projectShowcasesRef.current = parsed;
            setProjectShowcases(parsed);
          }
        } catch {}
      } else if (e.key === 'mfg_projects' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            projectsRef.current = parsed;
            setProjects(parsed);
          }
        } catch {}
      } else if (e.key === 'mfg_team_members' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            teamMembersRef.current = parsed;
            setTeamMembers(parsed);
          }
        } catch {}
      } else if (e.key === 'mfg_pricing_cms_config' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const sanitized = sanitizePricingConfig(parsed as Partial<AdminPricingAndCmsConfig>);
            pricingConfigRef.current = sanitized;
            setPricingConfig(sanitized);
          }
        } catch {}
      }
    };

    const handleCustomSettingsUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail) {
        setSettings(prev => ({ ...prev, ...customEvent.detail }));
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('mfg_settings_updated', handleCustomSettingsUpdate);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('mfg_settings_updated', handleCustomSettingsUpdate);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncWithSupabase]);

  const updateSettings = async (s: WebsiteSettings) => {
    const merged: WebsiteSettings = withCurrentPhone({ ...DEFAULT_SETTINGS, ...s });
    setSettings(merged);
    try {
      saveLocalObject('settings', merged);
      window.dispatchEvent(new CustomEvent('mfg_settings_updated', { detail: merged }));
    } catch (e) {
      console.warn('localStorage settings save notice:', e);
    }
    await dbService.saveSettings(merged);
    await updateStats();

    // Supabase is the only remote store. Push the complete settings object so
    // every branding/theme/content field survives refresh and device changes.
    markCloudLocalChange('settings');
    const saved = await pushRemoteState('settings', merged);
    if (saved) setIsOnline(true);
  };

  const addDiscount = async (d: Omit<Discount, 'id'>): Promise<Discount> => {
    const newDisc: Discount = { ...d, id: `disc-${Date.now()}` };
    setDiscounts(prev => [...prev, newDisc]);
    return newDisc;
  };

  const updateDiscount = async (discount: Discount) => {
    setDiscounts(prev => prev.map(d => d.id === discount.id ? discount : d));
  };

  const deleteDiscount = async (id: string) => {
    setDiscounts(prev => prev.filter(d => d.id !== id));
  };

  const addBlogPost = async (post: Omit<BlogPost, 'id' | 'date'>): Promise<BlogPost> => {
    const newPost: BlogPost = {
      ...post,
      id: `blog-${Date.now()}`,
      date: new Date().toISOString().split('T')[0]
    };
    setBlogs(prev => [newPost, ...prev]);
    await dbService.saveBlog(newPost);
    markIdbSnapshot('blogs');
    markLocalChange('blogs');
    await updateStats();
    try {
      const res = await apiRequest('/api/admin/blog', {
        method: 'POST',
        body: JSON.stringify({
          title: post.title,
          slug: post.slug || (post.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          summary: post.excerpt || '',
          content: post.content || post.excerpt || '',
          author: post.author || 'Mughal Steel',
          imageUrl: post.coverImage || post.image || post.featuredImage || '',
          category: post.category || 'Steel Fabrication',
          tags: Array.isArray(post.tags) ? post.tags.join(',') : '',
          status: 'Published'
        })
      });
      const remoteId = extractRemoteId(res);
      if (remoteId) {
        newPost.remoteId = remoteId;
        setBlogs(prev => prev.map(item => item.id === newPost.id ? { ...item, remoteId } : item));
        await dbService.saveBlog(newPost);
      }
    } catch (_) {
      await dbService.enqueueSync('/api/admin/blog', 'POST', post);
    }
    return newPost;
  };

  const updateBlogPost = async (post: BlogPost) => {
    setBlogs(prev => prev.map(b => b.id === post.id ? post : b));
    await dbService.saveBlog(post);
    markIdbSnapshot('blogs');
    markLocalChange('blogs');
    const targetId = post.remoteId || post.id;
    if (!isGuid(targetId)) return;
    try {
      await apiRequest(`/api/admin/blog/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: post.title,
          slug: post.slug,
          summary: post.excerpt || '',
          content: post.content || '',
          author: post.author || 'Mughal Steel',
          imageUrl: post.coverImage || post.image || post.featuredImage || '',
          category: post.category || 'Steel Fabrication',
          tags: Array.isArray(post.tags) ? post.tags.join(',') : '',
          status: 'Published'
        })
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/admin/blog/${targetId}`, 'PUT', post);
    }
  };

  const deleteBlogPost = async (id: string) => {
    const existing = blogs.find(b => b.id === id);
    const targetId = existing?.remoteId || id;
    setBlogs(prev => prev.filter(b => b.id !== id));
    await dbService.deleteBlog(id);
    markIdbSnapshot('blogs');
    markLocalChange('blogs');
    await updateStats();
    if (!isGuid(targetId)) return;
    try {
      await apiRequest(`/api/admin/blog/${targetId}`, {
        method: 'DELETE'
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/admin/blog/${targetId}`, 'DELETE');
    }
  };

  const addTestimonial = async (test: Omit<Testimonial, 'id'>): Promise<Testimonial> => {
    const newTest: Testimonial = { ...test, id: `test-${Date.now()}` };
    const updated = [newTest, ...testimonialsRef.current];
    testimonialsRef.current = updated;
    setTestimonials(updated);
    markCloudLocalChange('testimonials');
    await dbService.saveTestimonial(newTest);
    markIdbSnapshot('testimonials');
    markLocalChange('testimonials');
    void pushRemoteState('testimonials', updated).catch(() => {});
    await updateStats();
    try {
      const res = await apiRequest('/api/admin/testimonials', {
        method: 'POST',
        body: JSON.stringify({
          name: test.name,
          city: test.location || '',
          rating: test.rating,
          comment: test.text || '',
          active: test.published !== false
        })
      });
      const remoteId = extractRemoteId(res);
      if (remoteId) {
        newTest.remoteId = remoteId;
        const withRemote = testimonialsRef.current.map(item => item.id === newTest.id ? { ...item, remoteId } : item);
        testimonialsRef.current = withRemote;
        setTestimonials(withRemote);
        await dbService.saveTestimonial(newTest);
      }
    } catch (_) {
      await dbService.enqueueSync('/api/admin/testimonials', 'POST', test);
    }
    return newTest;
  };

  const updateTestimonial = async (test: Testimonial) => {
    const updated = testimonialsRef.current.map(t => t.id === test.id ? test : t);
    testimonialsRef.current = updated;
    setTestimonials(updated);
    markCloudLocalChange('testimonials');
    await dbService.saveTestimonial(test);
    markIdbSnapshot('testimonials');
    markLocalChange('testimonials');
    void pushRemoteState('testimonials', updated).catch(() => {});
    const targetId = test.remoteId || test.id;
    if (!isGuid(targetId)) return;
    try {
      await apiRequest(`/api/admin/testimonials/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: test.name,
          city: test.location || '',
          rating: test.rating,
          comment: test.text || '',
          active: test.published !== false
        })
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/admin/testimonials/${targetId}`, 'PUT', test);
    }
  };

  const deleteTestimonial = async (id: string) => {
    const existing = testimonialsRef.current.find(t => t.id === id);
    const targetId = existing?.remoteId || id;
    const updated = testimonialsRef.current.filter(t => t.id !== id);
    testimonialsRef.current = updated;
    setTestimonials(updated);
    markCloudLocalChange('testimonials');
    await dbService.deleteTestimonial(id);
    markIdbSnapshot('testimonials');
    markLocalChange('testimonials');
    void pushRemoteState('testimonials', updated).catch(() => {});
    await updateStats();
    if (!isGuid(targetId)) return;
    try {
      await apiRequest(`/api/admin/testimonials/${targetId}`, {
        method: 'DELETE'
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/admin/testimonials/${targetId}`, 'DELETE');
    }
  };

  const addContactMessage = async (msg: Omit<ContactMessage, 'id' | 'createdAt' | 'status'>): Promise<ContactMessage> => {
    const newMsg: ContactMessage = {
      ...msg,
      id: `msg-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'unread'
    };
    setContactMessages(prev => [newMsg, ...prev]);
    markCloudLocalChange('contact_messages');
    void pushRemoteState('contact_messages', [newMsg, ...contactMessages]);
    return newMsg;
  };

  const updateContactMessageStatus = async (id: string, status: ContactMessage['status']) => {
    setContactMessages(prev => prev.map(m => m.id === id ? { ...m, status } : m));
  };

  const deleteContactMessage = async (id: string) => {
    const updated = contactMessages.filter(m => m.id !== id);
    setContactMessages(updated);
    markCloudLocalChange('contact_messages');
    void pushRemoteState('contact_messages', updated);
  };

  const addActivityLog = async (action: string, details?: string) => {
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      action,
      details,
      timestamp: new Date().toISOString(),
      user: 'Admin'
    };
    setActivityLogs(prev => [newLog, ...prev]);
    await dbService.saveActivityLog(newLog);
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
    setProducts(prev => [newProd, ...prev]);
    await dbService.saveProduct(newProd);
    markIdbSnapshot('products');
    markLocalChange('products');
    await updateStats();

    try {
      // Local id stays stable. Adopting the server id here used to cause a
      // duplicate row in IndexedDB (old local id + new server id).
      const res = await apiRequest('/api/product', {
        method: 'POST',
        body: JSON.stringify({
          name: p.name,
          productCode: p.productCode,
          slug: p.slug,
          category: p.category,
          item: p.item,
          description: p.description,
          price: p.price,
          pricePerSqFt: p.pricePerSqFt,
          frontImage: newProd.frontImage,
          backImage: newProd.backImage || '',
          sideImage: newProd.sideImage || '',
          detailImage: newProd.detailImage || '',
          installationImage: newProd.installationImage || '',
          materials: p.materials || [],
          finishes: p.finishes || []
        })
      });
      const remoteId = extractRemoteId(res);
      if (remoteId) {
        newProd.remoteId = remoteId;
        setProducts(prev => prev.map(item => item.id === newProd.id ? { ...item, remoteId } : item));
        await dbService.saveProduct(newProd);
      }
    } catch (_) {
      await dbService.enqueueSync('/api/product', 'POST', p);
    }
    return newProd;
  };

  const updateProduct = async (product: Product) => {
    setProducts(prev => prev.map(p => p.id === product.id ? product : p));
    await dbService.saveProduct(product);
    markIdbSnapshot('products');
    markLocalChange('products');
    const targetId = product.remoteId || product.id;
    if (!isGuid(targetId)) return;
    try {
      await apiRequest(`/api/product/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify(product)
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/product/${targetId}`, 'PUT', product);
    }
  };

  const deleteProduct = async (id: string) => {
    const existing = products.find(p => p.id === id);
    const targetId = existing?.remoteId || id;
    setProducts(prev => prev.filter(p => p.id !== id));
    await dbService.deleteProduct(id);
    markIdbSnapshot('products');
    markLocalChange('products');
    await updateStats();
    if (!isGuid(targetId)) return;
    try {
      await apiRequest(`/api/product/${targetId}`, {
        method: 'DELETE'
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/product/${targetId}`, 'DELETE');
    }
  };

  const addQuote = async (quote: Omit<Quote, 'id' | 'createdAt' | 'status'>): Promise<Quote> => {
    const newQuote: Quote = {
      ...quote,
      id: `quote-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'pending'
    };
    setQuotes(prev => [newQuote, ...prev]);
    markCloudLocalChange('quotes');
    void pushRemoteState('quotes', [newQuote, ...quotes]);
    return newQuote;
  };

  const updateQuoteStatus = async (id: string, status: Quote['status'], estimatedPrice?: number) => {
    setQuotes(prev => prev.map(q => q.id === id ? { ...q, status, estimatedPrice: estimatedPrice || q.estimatedPrice } : q));
  };

  const addOrder = async (order: Omit<Order, 'id' | 'createdAt'>): Promise<Order> => {
    const newOrder: Order = {
      ...order,
      id: `order-${Date.now()}`,
      orderNumber: order.orderNumber || `MSF-${Math.floor(100000 + Math.random() * 900000)}`,
      createdAt: new Date().toISOString()
    };
    setOrders(prev => [newOrder, ...prev]);
    markCloudLocalChange('orders');
    void pushRemoteState('orders', [newOrder, ...orders]);
    return newOrder;
  };

  const updateOrderStatus = async (id: string, status: Order['orderStatus']) => {
    setOrders(prev => prev.map(o => o.id === id ? { ...o, orderStatus: status, status: status || o.status } : o));
  };

  const addCustomDesign = async (design: Omit<CustomDesign, 'id' | 'createdAt'>): Promise<CustomDesign> => {
    const newDesign: CustomDesign = {
      ...design,
      id: `design-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    setSavedDesigns(prev => [newDesign, ...prev]);
    markCloudLocalChange('saved_designs');
    void pushRemoteState('saved_designs', [newDesign, ...savedDesigns]);
    return newDesign;
  };

  const deleteCustomDesign = async (id: string) => {
    setSavedDesigns(prev => prev.filter(d => d.id !== id));
  };

  const addStudio3DDesign = async (design: Omit<Studio3DDesign, 'id' | 'designCode' | 'createdAt' | 'updatedAt'> & { id?: string; designCode?: string }): Promise<Studio3DDesign> => {
    const now = new Date().toISOString();
    const id = design.id || 's3d-' + Date.now();
    const designCode = design.designCode || 'MSF-3D-' + String(Date.now()).slice(-6);
    const record: Studio3DDesign = { ...design, id, designCode, createdAt: now, updatedAt: now };
    setStudio3DDesigns(prev => {
      const existsIdx = prev.findIndex(d => d.id === id);
      const updated = existsIdx >= 0 ? prev.map((d, i) => (i === existsIdx ? { ...record, createdAt: d.createdAt } : d)) : [record, ...prev];
      saveLocalCollection('studio_3d_designs', updated);
      markCloudLocalChange('studio_3d_designs');
      void pushRemoteState('studio_3d_designs', updated);
      return updated;
    });
    return record;
  };

  const updateStudio3DDesign = async (design: Studio3DDesign): Promise<void> => {
    const updatedRecord: Studio3DDesign = { ...design, updatedAt: new Date().toISOString() };
    setStudio3DDesigns(prev => {
      const updated = prev.map(d => (d.id === design.id ? updatedRecord : d));
      saveLocalCollection('studio_3d_designs', updated);
      markCloudLocalChange('studio_3d_designs');
      void pushRemoteState('studio_3d_designs', updated);
      return updated;
    });
  };

  const deleteStudio3DDesign = async (id: string): Promise<void> => {
    setStudio3DDesigns(prev => {
      const updated = prev.filter(d => d.id !== id);
      saveLocalCollection('studio_3d_designs', updated);
      markCloudLocalChange('studio_3d_designs');
      void pushRemoteState('studio_3d_designs', updated);
      return updated;
    });
  };

  const updatePricingConfig = async (config: AdminPricingAndCmsConfig): Promise<void> => {
    const clean = sanitizePricingConfig(config);
    pricingConfigRef.current = clean;
    setPricingConfig(clean);
    markCloudLocalChange('pricing_cms_config');
    await saveLocalObject('pricing_cms_config', clean);
    void pushRemoteState('pricing_cms_config', clean);
  };

  const resetPricingConfig = async (): Promise<void> => {
    pricingConfigRef.current = DEFAULT_PRICING_CONFIG;
    setPricingConfig(DEFAULT_PRICING_CONFIG);
    markCloudLocalChange('pricing_cms_config');
    await saveLocalObject('pricing_cms_config', DEFAULT_PRICING_CONFIG);
    void pushRemoteState('pricing_cms_config', DEFAULT_PRICING_CONFIG);
  };

  const addReview = async (review: Omit<Review, 'id' | 'date'>) => {
    const newRev: Review = {
      ...review,
      id: `rev-${Date.now()}`,
      date: new Date().toISOString().split('T')[0]
    };
    setReviews(prev => [newRev, ...prev]);
    await dbService.saveReview(newRev);
    await updateStats();

    try {
      await apiRequest('/api/review', {
        method: 'POST',
        body: JSON.stringify({
          productId: review.productId,
          customerName: review.userName,
          email: `${review.userName.toLowerCase().replace(/\s+/g, '')}@gmail.com`,
          rating: review.rating,
          comment: review.comment
        })
      });
    } catch (_) {
      await dbService.enqueueSync('/api/review', 'POST', review);
    }
  };

  const addService = async (service: Omit<ServiceItem, 'id'>): Promise<ServiceItem> => {
    const newServ: ServiceItem = {
      ...service,
      id: `serv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
    const updated = [newServ, ...servicesRef.current];
    servicesRef.current = updated;
    setServices(updated);
    markCloudLocalChange('services');
    await Promise.all([
      saveLocalCollection('services', updated),
      pushRemoteState('services', updated).catch(() => {}),
    ]);
    return newServ;
  };

  const updateService = async (service: ServiceItem) => {
    const updated = servicesRef.current.map(s => s.id === service.id ? service : s);
    servicesRef.current = updated;
    setServices(updated);
    markCloudLocalChange('services');
    await Promise.all([
      saveLocalCollection('services', updated),
      pushRemoteState('services', updated).catch(() => {}),
    ]);
  };

  const deleteService = async (id: string) => {
    const updated = servicesRef.current.filter(s => s.id !== id);
    servicesRef.current = updated;
    setServices(updated);
    markCloudLocalChange('services');
    await Promise.all([
      saveLocalCollection('services', updated),
      pushRemoteState('services', updated).catch(() => {}),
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
    markCloudLocalChange('projects');
    await Promise.all([
      saveLocalCollection('projects', updated),
      pushRemoteState('projects', updated).catch(() => {}),
    ]);

    try {
      // Keep the stable local id. Previously the API id replaced it and the
      // old record was left behind, producing duplicate cards after reload.
      const res = await apiRequest('/api/admin/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: newProj.title,
          slug: newProj.slug,
          category: newProj.category,
          shortDescription: newProj.shortDescription || '',
          description: newProj.description,
          location: newProj.location,
          projectType: newProj.projectType || 'Residential Project',
          clientType: newProj.clientType || 'Private Residence',
          duration: newProj.duration || '',
          materials: newProj.materials || '',
          services: newProj.services || '',
          coverImage: newProj.coverImage || newProj.image || newProj.mainImageUrl,
          mainImageUrl: newProj.mainImageUrl || newProj.coverImage || newProj.image,
          imagesList: JSON.stringify(newProj.galleryImages || []),
          specsJson: JSON.stringify(newProj.specs || {}),
          deliverablesJson: JSON.stringify(newProj.deliverables || []),
          completedDate: newProj.completedDate,
          featured: newProj.featured,
          displayOrder: newProj.displayOrder,
          status: newProj.status || 'Completed'
        })
      });
      const remoteId = extractRemoteId(res);
      if (remoteId) {
        newProj.remoteId = remoteId;
        const withRemote = [newProj, ...projects];
        setProjects(withRemote);
        saveLocalCollection('projects', withRemote);
      }
    } catch (_) {
      await dbService.enqueueSync('/api/admin/projects', 'POST', newProj);
    }

    return newProj;
  };

  const updateProject = async (project: ProjectShowcase) => {
    const updated = projectsRef.current.map(p => p.id === project.id ? project : p);
    projectsRef.current = updated;
    setProjects(updated);
    markCloudLocalChange('projects');
    await Promise.all([
      saveLocalCollection('projects', updated),
      pushRemoteState('projects', updated).catch(() => {}),
    ]);
    const targetId = project.remoteId || project.id;
    if (!isGuid(targetId)) return;

    try {
      await apiRequest(`/api/admin/projects/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: project.title,
          slug: project.slug,
          category: project.category,
          shortDescription: project.shortDescription || '',
          description: project.description,
          location: project.location,
          projectType: project.projectType,
          clientType: project.clientType,
          duration: project.duration,
          materials: project.materials,
          services: project.services,
          coverImage: project.coverImage || project.image || project.mainImageUrl,
          mainImageUrl: project.mainImageUrl || project.coverImage || project.image,
          imagesList: JSON.stringify(project.galleryImages || []),
          specsJson: JSON.stringify(project.specs || {}),
          deliverablesJson: JSON.stringify(project.deliverables || []),
          completedDate: project.completedDate,
          featured: project.featured,
          displayOrder: project.displayOrder,
          status: project.status || 'Completed'
        })
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/admin/projects/${targetId}`, 'PUT', project);
    }
  };

  const deleteProject = async (id: string) => {
    const existing = projectsRef.current.find(p => p.id === id);
    const targetId = existing?.remoteId || id;
    const updated = projectsRef.current.filter(p => p.id !== id);
    projectsRef.current = updated;
    setProjects(updated);
    markCloudLocalChange('projects');
    await Promise.all([
      saveLocalCollection('projects', updated),
      pushRemoteState('projects', updated).catch(() => {}),
    ]);
    if (!isGuid(targetId)) return;

    try {
      await apiRequest(`/api/admin/projects/${targetId}`, {
        method: 'DELETE'
      });
    } catch (_) {
      await dbService.enqueueSync(`/api/admin/projects/${targetId}`, 'DELETE', { id: targetId });
    }
  };

  const addCategory = async (category: Omit<CategoryInfo, 'id'>): Promise<CategoryInfo> => {
    const newCat: CategoryInfo = {
      ...category,
      id: `cat-${Date.now()}`
    };
    const updated = [...categories, newCat];
    setCategories(updated);
    saveLocalCollection('categories', updated);
    return newCat;
  };

  const updateCategory = async (category: CategoryInfo) => {
    const updated = categories.map(c => c.id === category.id ? category : c);
    setCategories(updated);
    saveLocalCollection('categories', updated);
  };

  const deleteCategory = async (id: string) => {
    const updated = categories.filter(c => c.id !== id);
    setCategories(updated);
    saveLocalCollection('categories', updated);
  };

  const addTeamMember = async (member: Omit<TeamMember, 'id'>): Promise<TeamMember> => {
    const newMember: TeamMember = {
      ...member,
      id: `team-${Date.now()}`
    };
    const updated = [...teamMembersRef.current, newMember];
    teamMembersRef.current = updated;
    setTeamMembers(updated);
    markCloudLocalChange('team_members');
    await Promise.all([
      saveLocalCollection('team_members', updated),
      pushRemoteState('team_members', updated).catch(() => {}),
    ]);
    return newMember;
  };

  const updateTeamMember = async (member: TeamMember) => {
    const updated = teamMembersRef.current.map(m => m.id === member.id ? member : m);
    teamMembersRef.current = updated;
    setTeamMembers(updated);
    markCloudLocalChange('team_members');
    await Promise.all([
      saveLocalCollection('team_members', updated),
      pushRemoteState('team_members', updated).catch(() => {}),
    ]);
  };

  const deleteTeamMember = async (id: string) => {
    const updated = teamMembersRef.current.filter(m => m.id !== id);
    teamMembersRef.current = updated;
    setTeamMembers(updated);
    markCloudLocalChange('team_members');
    await Promise.all([
      saveLocalCollection('team_members', updated),
      pushRemoteState('team_members', updated).catch(() => {}),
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
    markCloudLocalChange('project_showcases');
    await Promise.all([
      saveLocalCollection('project_showcases', updated),
      pushRemoteState('project_showcases', updated).catch(() => {}),
    ]);
    return newItem;
  };

  const updateProjectShowcase = async (item: ProjectShowcaseItem) => {
    const updated = projectShowcasesRef.current.map(p => p.id === item.id ? item : p);
    projectShowcasesRef.current = updated;
    setProjectShowcases(updated);
    markCloudLocalChange('project_showcases');
    await Promise.all([
      saveLocalCollection('project_showcases', updated),
      pushRemoteState('project_showcases', updated).catch(() => {}),
    ]);
  };

  const deleteProjectShowcase = async (id: string) => {
    const updated = projectShowcasesRef.current.filter(p => p.id !== id);
    projectShowcasesRef.current = updated;
    setProjectShowcases(updated);
    markCloudLocalChange('project_showcases');
    await Promise.all([
      saveLocalCollection('project_showcases', updated),
      pushRemoteState('project_showcases', updated).catch(() => {}),
    ]);
  };

  const commitWhatIsYourProject = async (
    updated: WhatIsYourProjectItem[],
    syncFabricationItems = true
  ): Promise<void> => {
    whatIsYourProjectRef.current = updated;
    setWhatIsYourProject(updated);
    markCloudLocalChange('what_is_your_project');
    const writes: Promise<unknown>[] = [
      saveLocalCollection('what_is_your_project', updated),
      pushRemoteState('what_is_your_project', updated).catch(() => {}),
    ];

    if (syncFabricationItems) {
      const nextFabItems = buildFabricationItemsFromWip(updated);
      const nextConfig: AdminPricingAndCmsConfig = {
        ...pricingConfigRef.current,
        fabricationItems: nextFabItems,
      };
      pricingConfigRef.current = nextConfig;
      setPricingConfig(nextConfig);
      markCloudLocalChange('pricing_cms_config');
      writes.push(
        saveLocalObject('pricing_cms_config', nextConfig),
        pushRemoteState('pricing_cms_config', nextConfig).catch(() => {})
      );
    }

    await Promise.all(writes);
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
    let subcategoryId = typeof designOrSubcategoryId === 'string' ? designOrSubcategoryId : undefined;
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
    let subcategoryId = typeof designOrSubcategoryId === 'string' ? designOrSubcategoryId : undefined;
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
      refreshFromApi: syncWithSupabase,
      fetchQuotes,
      fetchOrders,
      fetchContactMessages,
      dbStats,
      isOnline,
      isSyncing,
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
