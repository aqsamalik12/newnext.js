'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from '@/lib/router';
import type { Product, Quote, Order, CustomDesign, Testimonial, ContactMessage, ActivityLog, ProjectShowcase, ServiceItem, TeamMember, ProjectShowcaseItem, WhatIsYourProjectItem, ProjectDesignItem, ProjectSubcategoryItem, BlogPost, AdminMaterialTier, AdminFabricationItem } from '../types';
import { type CategoryInfo } from '../data/seedData';
import { 
  BarChart3, Box, ClipboardList, ShoppingCart, Users, 
  Plus, Edit, Trash2, Check, X, ArrowLeft, ArrowRight, Save,
  BookOpen, MessageSquare, Settings, History, MessageCircle,
  Database, RefreshCw, Download, HardDrive, Cloud, CloudOff, CheckCircle2, Globe, LogOut, 
  Image, ImagePlus, Eye, EyeOff, Layers, Phone, Mail, MapPin, Search, Filter, Shield, Calendar,
  DollarSign, CheckCircle, Clock, AlertCircle, Sparkles, SlidersHorizontal, ArrowUpRight,
  Hammer, Factory, Wrench, ShieldCheck, Maximize2, Upload, FolderUp, Camera, RotateCw, Building2
} from 'lucide-react';
import { handleImageError, FALLBACK_IMAGE_URL } from '../utils/imageFallback';
import { getGoogleMapsEmbedUrl, getGoogleMapsDirectionsUrl } from '../utils/mapsHelper';
import { MATERIAL_SPEC_TIERS } from '../utils/bilingualCatalog';

const compressAdminImageFile = (file: File, maxWidth = 960, quality = 0.72): Promise<string> =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl || file.type === 'image/svg+xml') {
        resolve(rawDataUrl);
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        try {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          let compressed = canvas.toDataURL('image/jpeg', quality);
          // Keep individual uploaded images compact (<140 KB) so Supabase sync stays instant
          if (compressed.length > 140_000) {
            compressed = canvas.toDataURL('image/jpeg', 0.56);
          }
          resolve(compressed || rawDataUrl);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });

/**
 * Prevent pressing Enter inside an input/select from accidentally submitting
 * and closing a half-filled Admin modal form. Textareas still allow Enter.
 */
const preventEnterSubmit = (e: React.KeyboardEvent<HTMLFormElement>) => {
  if (e.key !== 'Enter') return;
  const target = e.target as HTMLElement | null;
  if (!target) return;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT') {
    e.preventDefault();
  }
};

const readImageAsDataUrl = (file: File, maxKb = 350): Promise<string> =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    if (file.size > maxKb * 1024) {
      reject(new Error(`Image is too large. Maximum ${maxKb} KB allowed.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.readAsDataURL(file);
  });

const THEME_PRESETS = [
  { name: 'Royal Gold', brandGold: '#c5a880', brandGoldDark: '#a68a62', brandDark: '#070b12', brandNavy: '#0c1322', brandMedium: '#111a2e', brandLight: '#1e293b' },
  { name: 'Emerald Steel', brandGold: '#4ade80', brandGoldDark: '#16a34a', brandDark: '#06110d', brandNavy: '#081a14', brandMedium: '#0d241c', brandLight: '#1b3a2f' },
  { name: 'Copper Forge', brandGold: '#d98b5f', brandGoldDark: '#b86b3f', brandDark: '#120a07', brandNavy: '#1d100b', brandMedium: '#2a1710', brandLight: '#3a241a' },
  { name: 'Sapphire', brandGold: '#7aa7ff', brandGoldDark: '#4f7ae0', brandDark: '#060b18', brandNavy: '#0a1226', brandMedium: '#111c38', brandLight: '#1e2c4f' },
  { name: 'Crimson', brandGold: '#f87171', brandGoldDark: '#dc2626', brandDark: '#120607', brandNavy: '#1d0a0d', brandMedium: '#2a1015', brandLight: '#3d1a22' },
];

const HEADING_FONTS = ['Plus Jakarta Sans', 'Playfair Display', 'Cinzel', 'Montserrat', 'Poppins', 'Raleway', 'Oswald', 'Lora', 'DM Serif Display'];
const BODY_FONTS = ['Inter', 'DM Sans', 'Poppins', 'Montserrat', 'Roboto', 'Open Sans', 'Lato', 'Nunito Sans', 'Manrope'];

function BrandColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
}) {
  const safe = /^#[0-9a-f]{6}$/i.test(value || '') ? (value as string) : '#000000';
  return (
    <label className="block">
      <span className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">{label}</span>
      <div className="flex items-center gap-2 bg-brand-dark border border-stone-700 rounded-lg px-2 py-1.5">
        <input
          type="color"
          value={safe}
          onChange={(e) => onChange(e.target.value)}
          className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
          aria-label={`${label} color picker`}
        />
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#c5a880"
          className="w-full bg-transparent text-stone-200 font-mono text-[11px] focus:outline-none"
        />
      </div>
    </label>
  );
}

export const AdminPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAdmin, logout, user, resetPasswordDirectly } = useAuth();
  const { 
    products, quotes, orders, savedDesigns, deleteCustomDesign, studio3DDesigns, updateStudio3DDesign, deleteStudio3DDesign, addProduct, updateProduct, deleteProduct, 
    updateQuoteStatus, updateOrderStatus,
    settings, updateSettings,
    testimonials, addTestimonial, updateTestimonial, deleteTestimonial,
    blogs, addBlogPost, updateBlogPost, deleteBlogPost,
    services, addService, updateService, deleteService,
    projects, addProject, updateProject, deleteProject,
    categories, addCategory, updateCategory, deleteCategory,
    teamMembers, addTeamMember, updateTeamMember, deleteTeamMember,
    projectShowcases, addProjectShowcase, updateProjectShowcase, deleteProjectShowcase,
    whatIsYourProject, replaceWhatIsYourProject, addWhatIsYourProjectItem, updateWhatIsYourProjectItem, deleteWhatIsYourProjectItem,
    addProjectDesign, updateProjectDesign, deleteProjectDesign,
    addSubcategory, updateSubcategory, deleteSubcategory,
    pricingConfig, updatePricingConfig,
    contactMessages, updateContactMessageStatus, deleteContactMessage,
    activityLogs, addActivityLog,
    fetchQuotes, fetchOrders, fetchContactMessages,
    isOnline, isSyncing, lastSyncError, lastSyncAt, clearSyncError, getLastSyncError, setBackgroundSyncPaused, refreshFromApi
  } = useData();

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  useEffect(() => { window.scrollTo(0, 0); }, []);

  // Strict Redirect if not admin
  useEffect(() => {
    if (!isAdmin) {
      navigate('/admin/login');
    }
  }, [isAdmin, navigate]);

  // Tab State (1: What Is Your Project, 2: Items, 3: Products, 4: Services, 5: Complete Projects, 6: Client Service Feedback, 7: Portfolio, 8: Our Team, + others)
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'showcase' | 'items' | 'products' | 'services' | 'completed_projects' | 'testimonials' | 'projects' | 'team' |
    'categories' | 'quotes' | 'orders' | 'designs' | 'customers' | 'blog' | 'messages' | 'settings' | 'logs'
  >('dashboard');
  const [wipItemsInput, setWipItemsInput] = useState('');

  const buildLiveAdminItems = (wipList: WhatIsYourProjectItem[]): AdminFabricationItem[] => {
    const list: AdminFabricationItem[] = [];
    wipList.forEach((cat) => {
      (cat.subcategories || [])
        .filter((s) => s.active !== false)
        .forEach((sub) => {
          list.push({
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
    return list;
  };

  const [adminItemsDraft, setAdminItemsDraft] = useState<AdminFabricationItem[]>(() =>
    buildLiveAdminItems(whatIsYourProject)
  );
  const [adminItemsDirty, setAdminItemsDirty] = useState(false);
  const [adminItemsCategoryFilter, setAdminItemsCategoryFilter] = useState<string>('All');
  const [adminItemsSaved, setAdminItemsSaved] = useState(false);
  const [adminItemsNotice, setAdminItemsNotice] = useState<string>('');

  const liveAdminItemsCount = useMemo(
    () =>
      whatIsYourProject.reduce(
        (acc, cat) => acc + (cat.subcategories || []).filter((s) => s.active !== false).length,
        0
      ),
    [whatIsYourProject]
  );

  useEffect(() => {
    if (!adminItemsDirty) {
      setAdminItemsDraft(buildLiveAdminItems(whatIsYourProject));
    }
  }, [whatIsYourProject, adminItemsDirty]);

  // Fetch live quotes, orders, and messages on demand
  useEffect(() => {
    if (isAdmin) {
      fetchQuotes();
      fetchOrders();
      fetchContactMessages();
    }
  }, [isAdmin, fetchQuotes, fetchOrders, fetchContactMessages]);

  // Search & Filter state for catalog products
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('All');

  // -------------------------------------------------------------
  // REAL METRICS COMPUTATIONS
  // -------------------------------------------------------------
  const totalProductsCount = products.length;
  const totalOrdersCount = orders.length;
  const pendingOrdersCount = orders.filter(o => o.orderStatus === 'processing' || (o.orderStatus as string) === 'pending').length;
  const pendingQuotesCount = quotes.filter(q => q.status === 'Pending' || (q.status as string) === 'pending' || q.status === 'Reviewing').length;
  
  const totalSalesRevenue = orders.reduce((sum: number, ord: Order) => sum + (ord.total || 0), 0);
  const totalQuotationValue = quotes.reduce((sum: number, q: Quote) => sum + (q.estimatedPrice || 0), 0);
  const grossBusinessValue = totalSalesRevenue + totalQuotationValue;

  // Exact 10 Categories List defined by Mughal Steel
  const CATEGORY_NAMES_10 = [
    'Housing Society',
    'Modern Home',
    'Classical Home',
    'Commercial',
    'Modern Farmhouse',
    'Classical Farmhouse',
    'Village House',
    'Farm',
    'Small Villa',
    'Aluminum & Glass'
  ];

  interface CustomerEntry {
    id: string;
    name: string;
    email: string;
    phone: string;
    city: string;
    address: string;
    ordersCount: number;
    quotesCount: number;
    totalSpent: number;
    lastActive: string;
    orderHistory: Order[];
    quoteHistory: Quote[];
  }

  // Aggregate Customer Database dynamically from Registered Users + Orders + Quotes
  const customerList = useMemo(() => {
    const map = new Map<string, CustomerEntry>();

    // 1. Registered users in local storage
    try {
      const reg = JSON.parse(localStorage.getItem('registered_users') || '[]');
      reg.forEach((u: any) => {
        const emailKey = (u.email || '').toLowerCase().trim();
        if (emailKey && !emailKey.startsWith('admin')) {
          map.set(emailKey, {
            id: u.id || `cust-${Math.random()}`,
            name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Registered Client',
            email: u.email,
            phone: u.phone || '+92 300 0000000',
            city: u.city || 'Islamabad',
            address: u.address || 'Capital Territory',
            ordersCount: 0,
            quotesCount: 0,
            totalSpent: 0,
            lastActive: 'Registered Account',
            orderHistory: [],
            quoteHistory: []
          });
        }
      });
    } catch {}

    // 2. Orders customers
    orders.forEach(o => {
      const emailKey = (o.customerEmail || '').toLowerCase().trim() || `${(o.customerName || 'client').toLowerCase().replace(/\s+/g, '')}@lead.com`;
      const existing: CustomerEntry = map.get(emailKey) || {
        id: `cust-ord-${o.id}`,
        name: o.customerName || 'Client Order Lead',
        email: o.customerEmail || 'N/A',
        phone: o.customerPhone || o.customer?.phone || '+92 300 0000000',
        city: o.shippingAddress?.city || 'Pakistan',
        address: `${o.shippingAddress?.street || ''}, ${o.shippingAddress?.city || ''}`,
        ordersCount: 0,
        quotesCount: 0,
        totalSpent: 0,
        lastActive: o.createdAt || 'Recent',
        orderHistory: [],
        quoteHistory: []
      };
      existing.ordersCount += 1;
      existing.totalSpent += (o.total || 0);
      existing.orderHistory.push(o);
      map.set(emailKey, existing);
    });

    // 3. Quotes customers
    quotes.forEach(q => {
      const emailKey = (q.customer?.email || '').toLowerCase().trim() || `${(q.customer?.firstName || 'lead').toLowerCase().replace(/\s+/g, '')}@quote.com`;
      const existing: CustomerEntry = map.get(emailKey) || {
        id: `cust-q-${q.id}`,
        name: `${q.customer?.firstName || ''} ${q.customer?.lastName || ''}`.trim() || 'Quote Inquirer',
        email: q.customer?.email || 'N/A',
        phone: q.customer?.phone || '+92 300 0000000',
        city: q.customer?.city || 'Pakistan',
        address: q.customer?.address || `${q.customer?.city || ''}`,
        ordersCount: 0,
        quotesCount: 0,
        totalSpent: 0,
        lastActive: q.createdAt || 'Recent',
        orderHistory: [],
        quoteHistory: []
      };
      existing.quotesCount += 1;
      existing.quoteHistory.push(q);
      map.set(emailKey, existing);
    });

    return Array.from(map.values());
  }, [orders, quotes]);

  // -------------------------------------------------------------
  // MODALS STATE
  // -------------------------------------------------------------
  // Product modal
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    category: 'Housing Society',
    subcategory: 'Front Gates',
    sku: '',
    price: 2800,
    description: '',
    frontImage: '',
    backImage: '',
    leftSideImage: '',
    rightSideImage: '',
    sideImage: '',
    detailImage: '',
    installationImage: '',
    additionalImages: [] as string[],
    materialSpecTiers: [] as AdminMaterialTier[]
  });

  // Category modal
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryInfo | null>(null);
  const [categoryForm, setCategoryForm] = useState({
    name: 'Housing Society',
    slug: 'housing-society',
    tagline: '',
    description: '',
    heroImage: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
    itemsString: 'Main Gates, Boundary Wall Grills, Steel Structures, Sheds & Canopies, Railing'
  });

  // Project management states
  const [portfolioSearch, setPortfolioSearch] = useState('');
  const [portfolioCategoryFilter, setPortfolioCategoryFilter] = useState('All');
  const [portfolioStatusFilter, setPortfolioStatusFilter] = useState('All');

  // Complete Projects & Upload states
  const [completedProjectStatusFilter, setCompletedProjectStatusFilter] = useState<'all' | 'completed' | 'ongoing'>('all');
  const [serviceNotice, setServiceNotice] = useState('');
  const [isSavingService, setIsSavingService] = useState(false);
  const [showcaseNotice, setShowcaseNotice] = useState('');
  const [isSavingShowcase, setIsSavingShowcase] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectShowcase | null>(null);
  const [projectForm, setProjectForm] = useState({
    title: '',
    slug: '',
    category: 'Housing Society',
    shortDescription: '',
    projectType: 'Residential Luxury Villa',
    clientType: 'Private Residence',
    duration: '14 Days',
    materials: 'Grade A Mild Steel, CNC Laser Cut Sheet, Electrostatic Powder Coat',
    services: 'CAD Custom Design, CNC Laser Cutting, Structural Welding, On-Site Installation',
    location: 'Islamabad, Pakistan',
    completedDate: '2026',
    featured: true,
    displayOrder: 0,
    status: 'Completed' as string,
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
    galleryImages: [
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80'
    ],
    description: '',
    steelGrade: 'Grade A Structural Mild Carbon Steel',
    gauge: '14-Gauge (2.0mm) & 12-Gauge (2.5mm)',
    finish: 'Matte Black Electrostatic Powder Coating',
    automation: 'Italian Heavy-Duty 800KG Sliding Motor',
    span: '14ft Width × 7.5ft Height',
    deliverablesString: 'Main Grand Entrance Gate, Matching Boundary Wall Grills, Balcony Safety Railings, Laser Foundation Anchoring'
  });

  // Service modal
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    icon: 'DoorClosed',
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
    description: '',
    featuresString: 'CNC Laser Cut Precision, Automation Motor Ready, Anti-Corrosion Zinc Undercoat, 10-Year Structural Integrity'
  });

  // Testimonial modal
  const [showTestimonialModal, setShowTestimonialModal] = useState(false);
  const [testimonialForm, setTestimonialForm] = useState({ name: '', location: '', rating: 5, text: '', featured: true, published: true });

  // Blog / editorial modal
  const [showBlogModal, setShowBlogModal] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogPost | null>(null);
  const [blogForm, setBlogForm] = useState({
    title: '',
    slug: '',
    category: 'Design Trends',
    excerpt: '',
    content: '',
    author: 'Mughal Steel',
    featuredImage: '',
    readTime: '5 min read',
    date: new Date().toISOString().split('T')[0]
  });

  // Team modal state
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [editingTeamMember, setEditingTeamMember] = useState<TeamMember | null>(null);
  const [teamForm, setTeamForm] = useState<{
    name: string;
    role: string;
    image: string;
    bio: string;
    displayOrder: number;
    published: boolean;
  }>({
    name: '',
    role: '',
    image: '',
    bio: '',
    displayOrder: 1,
    published: true
  });

  // Showcase ("What's Your Project") modal state
  const [showShowcaseModal, setShowShowcaseModal] = useState(false);
  const [editingShowcase, setEditingShowcase] = useState<ProjectShowcaseItem | null>(null);
  const [showcaseForm, setShowcaseForm] = useState<{
    title: string;
    category?: string;
    location: string;
    clientType: string;
    gaugeSpec: string;
    finishSpec: string;
    deliverables: string;
    status: 'completed' | 'ongoing';
    statusLabel: string;
    image: string;
    link: string;
    displayOrder: number;
  }>({
    title: '',
    category: 'Housing Society',
    location: '',
    clientType: '',
    gaugeSpec: '',
    finishSpec: '',
    deliverables: '',
    status: 'completed',
    statusLabel: 'Completed & Handed Over',
    image: '',
    link: '/portfolio',
    displayOrder: 1
  });

  // What Is Your Project Category CMS modal state
  const [showWipModal, setShowWipModal] = useState(false);
  const [editingWipItem, setEditingWipItem] = useState<WhatIsYourProjectItem | null>(null);
  const [wipForm, setWipForm] = useState<WhatIsYourProjectItem>({
    id: '',
    category: 'Housing Society',
    title: '',
    tagline: '',
    description: '',
    image: '',
    itemsCount: 5,
    primaryItem: 'Main Gates',
    gaugeSpec: '',
    finishSpec: '',
    deliverables: '',
    location: '',
    status: 'completed',
    statusLabel: 'Completed & Handed Over'
  });

  // What Is Your Project - Category Designs & Subcategory Management State
  const [managingDesignsCategory, setManagingDesignsCategory] = useState<WhatIsYourProjectItem | null>(null);
  const [managingSubcategory, setManagingSubcategory] = useState<ProjectSubcategoryItem | null>(null);

  // Keep the subcategory/design manager in sync with the latest catalogue so
  // newly added items appear immediately instead of after reopening the tab.
  useEffect(() => {
    if (!managingDesignsCategory) return;
    const currentCategory = whatIsYourProject.find(
      (w) =>
        w.id === managingDesignsCategory.id ||
        w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase()
    );
    if (!currentCategory) return;
    if (currentCategory !== managingDesignsCategory) {
      setManagingDesignsCategory(currentCategory);
    }
    if (managingSubcategory) {
      const currentSub = (currentCategory.subcategories || []).find(
        (s) =>
          s.id === managingSubcategory.id ||
          s.title.toLowerCase() === managingSubcategory.title.toLowerCase()
      );
      if (currentSub && currentSub !== managingSubcategory) {
        setManagingSubcategory(currentSub);
      }
    }
  }, [whatIsYourProject, managingDesignsCategory, managingSubcategory]);
  const [showSubcategoryModal, setShowSubcategoryModal] = useState(false);
  const [editingSubcategoryItem, setEditingSubcategoryItem] = useState<ProjectSubcategoryItem | null>(null);
  const [subcategoryForm, setSubcategoryForm] = useState<{
    id?: string;
    title: string;
    description: string;
    image: string;
    displayOrder: number;
    active: boolean;
  }>({
    title: '',
    description: '',
    image: '',
    displayOrder: 1,
    active: true
  });
  const [showDesignModal, setShowDesignModal] = useState(false);
  const [editingDesignItem, setEditingDesignItem] = useState<ProjectDesignItem | null>(null);
  const [designForm, setDesignForm] = useState<ProjectDesignItem>({
    id: '',
    title: '',
    description: '',
    image: '',
    itemType: 'Front Gates',
    associatedProductId: '',
    associatedProductCode: '',
    productCode: '',
    pricePerSqFt: 2500,
    gaugeSpec: '',
    finishSpec: '',
    customizationOptions: []
  });

  // Detail inspection modals
  const [viewingQuote, setViewingQuote] = useState<Quote | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<any | null>(null);

  // Pause background Supabase polling/focus-sync while ANY modal is open so
  // nothing can interrupt, re-render, or reset half-filled admin forms.
  const isAnyModalOpen =
    showProductModal ||
    showCategoryModal ||
    showProjectModal ||
    showServiceModal ||
    showTestimonialModal ||
    showBlogModal ||
    showTeamModal ||
    showShowcaseModal ||
    showWipModal ||
    showSubcategoryModal ||
    showDesignModal ||
    Boolean(viewingQuote) ||
    Boolean(viewingOrder) ||
    Boolean(viewingCustomer);

  useEffect(() => {
    setBackgroundSyncPaused(isAnyModalOpen);
    return () => setBackgroundSyncPaused(false);
  }, [isAnyModalOpen, setBackgroundSyncPaused]);

  const [isSavingModal, setIsSavingModal] = useState(false);
  const [modalSaveError, setModalSaveError] = useState<string | null>(null);

  // Quote Edit states
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [quoteStatusInput, setQuoteStatusInput] = useState<any>('Pending');
  const [quotePriceInput, setQuotePriceInput] = useState<number>(0);

  // Global Settings form state (auto-hydrates from Supabase until admin starts editing)
  const [settingsForm, setSettingsFormState] = useState<any>(null);
  const settingsEditedRef = React.useRef(false);
  const setSettingsForm = (updater: any) => {
    settingsEditedRef.current = true;
    setSettingsFormState(updater);
  };
  const [editingTestimonial, setEditingTestimonial] = useState<Testimonial | null>(null);

  // Admin Password Management State
  const [adminNewPass, setAdminNewPass] = useState('');
  const [adminConfirmPass, setAdminConfirmPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminPassStatus, setAdminPassStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [adminPassLoading, setAdminPassLoading] = useState(false);

  useEffect(() => {
    if (settings && !settingsEditedRef.current) {
      setSettingsFormState(settings);
    }
  }, [settings]);

  const handleAdminPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPassStatus(null);
    const cleanPass = adminNewPass.trim();
    const cleanConfirm = adminConfirmPass.trim();

    if (cleanPass.length < 6) {
      setAdminPassStatus({ type: 'error', message: 'New password must be at least 6 characters in length.' });
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setAdminPassStatus({ type: 'error', message: 'Passwords do not match. Please verify both fields.' });
      return;
    }

    setAdminPassLoading(true);
    try {
      const emailTarget = user?.email || 'mughalsteelfabrication51@gmail.com';
      await resetPasswordDirectly(emailTarget, cleanPass);
      addActivityLog('SECURITY_PASSWORD_CHANGED', `Administrator password updated for ${emailTarget}`);
      setAdminPassStatus({ 
        type: 'success', 
        message: `Admin password successfully updated to "${cleanPass}"! This password is active immediately for all future logins.` 
      });
      setAdminNewPass('');
      setAdminConfirmPass('');
    } catch {
      setAdminPassStatus({ type: 'error', message: 'Failed to update admin password. Please try again.' });
    } finally {
      setAdminPassLoading(false);
    }
  };

  const handleResetToDefaultAdminPassword = async () => {
    if (!window.confirm('Reset Master Admin password back to default "Qasim@123"?')) return;
    setAdminPassLoading(true);
    try {
      const emailTarget = user?.email || 'mughalsteelfabrication51@gmail.com';
      await resetPasswordDirectly(emailTarget, 'Qasim@123');
      addActivityLog('SECURITY_PASSWORD_RESET_DEFAULT', `Admin password reset to default Qasim@123 for ${emailTarget}`);
      setAdminPassStatus({
        type: 'success',
        message: 'Master Admin password reset to default "Qasim@123".'
      });
    } catch {
      setAdminPassStatus({ type: 'error', message: 'Failed to reset password.' });
    } finally {
      setAdminPassLoading(false);
    }
  };

  // -------------------------------------------------------------
  // HANDLERS
  // -------------------------------------------------------------

  // Helper for single side image file upload
  const handleSingleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>, 
    field: 'frontImage' | 'backImage' | 'leftSideImage' | 'rightSideImage'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    void compressAdminImageFile(file)
      .then((dataUrl) => {
        if (dataUrl) {
          setProductForm(prev => ({
            ...prev,
            [field]: dataUrl
          }));
        }
      })
      .catch(() => {});
  };

  // Helper for batch uploading up to 4 images at once
  const handleBatch4SidesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const targetFields: ('frontImage' | 'backImage' | 'leftSideImage' | 'rightSideImage')[] = [
      'frontImage', 'backImage', 'leftSideImage', 'rightSideImage'
    ];

    Array.from(files).slice(0, 4).forEach((file, index) => {
      const targetField = targetFields[index];
      void compressAdminImageFile(file)
        .then((dataUrl) => {
          if (dataUrl) {
            setProductForm(prev => ({
              ...prev,
              [targetField]: dataUrl
            }));
          }
        })
        .catch(() => {});
    });
  };

  const allProjectCategoryNames = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    const pushName = (name?: string) => {
      const clean = (name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    };
    whatIsYourProject.forEach((w) => pushName(w.category));
    categories.forEach((c) => pushName(c.name));
    return list.length > 0 ? list : ['Modern Home', 'Housing Society'];
  }, [whatIsYourProject, categories]);

  const getItemsForCategory = (categoryName: string): string[] => {
    const list: string[] = [];
    const seen = new Set<string>();
    const pushItem = (val?: string) => {
      const clean = (val || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    };
    const normCat = (categoryName || '').toLowerCase().trim();
    if (!normCat) return list;

    const matchedWip = whatIsYourProject.find((w) => w.category.toLowerCase().trim() === normCat);
    if (matchedWip?.subcategories?.length) {
      matchedWip.subcategories
        .filter((s) => s.active !== false)
        .forEach((s) => pushItem(s.title));
    }

    adminItemsDraft.forEach((it) => {
      const itemCat = (it.category || '').toLowerCase().trim();
      if (itemCat === normCat || itemCat === 'all categories') {
        pushItem(it.title);
      }
    });

    return list;
  };

  const persistAdminItems = async (nextDraftItems: AdminFabricationItem[], noticeText?: string) => {
    const normalizedItems: AdminFabricationItem[] = nextDraftItems
      .map((it) => ({
        ...it,
        urdu: '',
        title: (it.title || '').trim(),
        category: (it.category || allProjectCategoryNames[0] || 'Modern Home').trim(),
        description: (it.description || '').trim(),
        shopItemQuery: (it.title || it.shopItemQuery || '').trim(),
      }))
      .filter((it) => it.title.length > 0);

    // Index existing subcategories by id and by (category::title) to preserve their designs & uploaded images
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
      const assignedToThisCat = normalizedItems.filter((it) => {
        const ic = (it.category || '').toLowerCase().trim();
        return ic === catNorm || ic === 'all categories';
      });

      const seenTitles = new Set<string>();
      const nextSubs: ProjectSubcategoryItem[] = [];

      assignedToThisCat.forEach((it) => {
        const titleNorm = it.title.toLowerCase().trim();
        if (seenTitles.has(titleNorm)) return;
        seenTitles.add(titleNorm);

        const isAllCat = (it.category || '').toLowerCase().trim() === 'all categories';
        const matched =
          existingSubByCatTitle.get(`${catNorm}::${titleNorm}`) ||
          (!isAllCat ? existingSubById.get(it.id) : undefined);

        const nextId = matched
          ? matched.id
          : isAllCat
            ? `sub-${catNorm.replace(/[^a-z0-9]+/g, '-')}-${titleNorm.replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
            : it.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        const rawSubImg = it.image || matched?.image || '';
        const keepSubImg =
          rawSubImg && !(rawSubImg.startsWith('data:image/') && rawSubImg === wip.image)
            ? rawSubImg
            : '';

        nextSubs.push({
          id: nextId,
          title: it.title,
          slug: it.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
          description: it.description || matched?.description || `Custom fabricated ${it.title} designs for ${wip.category}.`,
          image: keepSubImg,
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
    setAdminItemsDirty(false);
    setAdminItemsDraft(buildLiveAdminItems(nextWip));
    setAdminItemsNotice(
      noticeText || 'Items saved & synced live across all Project Categories and Product forms!'
    );
    setAdminItemsSaved(true);
    addActivityLog('ITEMS_UPDATED', `Saved ${normalizedItems.length} fabrication items and synced live to website`);
    setTimeout(() => setAdminItemsSaved(false), 3000);
  };

  const getDefaultFourTiers = (): AdminMaterialTier[] => {
    const source =
      pricingConfig.materialSpecTiers && pricingConfig.materialSpecTiers.length >= 4
        ? pricingConfig.materialSpecTiers
        : MATERIAL_SPEC_TIERS;
    return source.slice(0, 4).map((t, idx) => ({
      id: t.id || `tier-${idx + 1}`,
      title: t.title,
      urdu: '',
      gauge: t.gauge,
      finishing: t.finishing,
      referenceRatePerSqFt: t.referenceRatePerSqFt,
      badge: t.badge || `Option ${idx + 1}`,
    }));
  };

  const handleOpenNewProduct = (presetCategory?: string, presetItem?: string) => {
    setEditingProduct(null);
    const chosenCat = presetCategory || allProjectCategoryNames[0] || 'Modern Home';
    const catItems = getItemsForCategory(chosenCat);
    const chosenItem = presetItem || catItems[0] || '';
    setProductForm({
      name: '',
      category: chosenCat,
      subcategory: chosenItem,
      sku: `MFG-${Math.floor(100 + Math.random() * 900)}`,
      price: 2800,
      description: 'Solid 14-gauge structural mild steel fabrication with CNC laser precision cutting and rust-proof powder coat finish.',
      frontImage: '',
      backImage: '',
      leftSideImage: '',
      rightSideImage: '',
      sideImage: '',
      detailImage: '',
      installationImage: '',
      additionalImages: [],
      materialSpecTiers: getDefaultFourTiers()
    });
    setShowProductModal(true);
  };

  const handleOpenEditProduct = (p: any) => {
    setEditingProduct(p);
    const imgs = p.images || [];
    const existingTiers =
      Array.isArray(p.materialSpecTiers) && p.materialSpecTiers.length > 0
        ? p.materialSpecTiers.map((t: any, idx: number) => ({
            id: t.id || `tier-${idx + 1}`,
            title: t.title || '',
            urdu: '',
            gauge: t.gauge || '',
            finishing: t.finishing || '',
            referenceRatePerSqFt: Number(t.referenceRatePerSqFt) || 1500,
            badge: t.badge || ''
          }))
        : getDefaultFourTiers();
    setProductForm({
      name: p.name,
      category: p.category,
      subcategory: p.subcategory || p.item || 'Front Gate',
      sku: p.sku || p.productCode,
      price: p.pricePerSqFt || p.price || 2800,
      description: p.description || '',
      frontImage: p.frontImage || p.galleryViews?.front || imgs[0] || '',
      backImage: p.backImage || p.galleryViews?.back || (imgs.length > 1 ? imgs[1] : ''),
      leftSideImage: p.leftSideImage || p.galleryViews?.leftSide || p.sideImage || p.galleryViews?.side || (imgs.length > 2 ? imgs[2] : ''),
      rightSideImage: p.rightSideImage || p.galleryViews?.rightSide || p.detailImage || (imgs.length > 3 ? imgs[3] : ''),
      sideImage: p.sideImage || (imgs.length > 2 ? imgs[2] : ''),
      detailImage: p.detailImage || (imgs.length > 3 ? imgs[3] : ''),
      installationImage: p.installationImage || (imgs.length > 4 ? imgs[4] : ''),
      additionalImages: imgs.slice(4),
      materialSpecTiers: existingTiers
    });
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const front = (productForm.frontImage || '').trim();
    const back = (productForm.backImage || '').trim();
    const left = (productForm.leftSideImage || '').trim();
    const right = (productForm.rightSideImage || '').trim();

    const allImages = [
      front,
      back,
      left,
      right,
      productForm.installationImage?.trim(),
      ...(productForm.additionalImages || []).map(img => img.trim())
    ].filter(Boolean);

    if (allImages.length === 0) {
      allImages.push('https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80');
    }

    const cleanTiers: AdminMaterialTier[] = (
      productForm.materialSpecTiers && productForm.materialSpecTiers.length > 0
        ? productForm.materialSpecTiers
        : getDefaultFourTiers()
    ).map((t, idx) => ({
      id: t.id || `tier-${idx + 1}`,
      title: (t.title || `Material Option ${idx + 1}`).trim(),
      urdu: '',
      gauge: (t.gauge || '14-Gauge MS').trim(),
      finishing: (t.finishing || 'Electrostatic Powder Coat').trim(),
      referenceRatePerSqFt: Math.max(0, Number(t.referenceRatePerSqFt) || 0),
      badge: (t.badge || '').trim()
    }));

    const itemName = (productForm.subcategory || '').trim();
    if (!itemName) {
      window.alert(`Please select a Subcategory / Item Type for "${productForm.category}" (or add an item for this category in 2. Items first).`);
      return;
    }

    const payload = {
      name: productForm.name,
      slug: productForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      productCode: productForm.sku || `MFG-${Math.floor(100 + Math.random() * 900)}`,
      sku: productForm.sku,
      category: productForm.category,
      item: itemName,
      subcategory: itemName,
      description: productForm.description,
      pricePerSqFt: productForm.price || 2800,
      price: productForm.price || 2800,
      images: allImages,
      frontImage: front || allImages[0],
      backImage: back || (allImages.length > 1 ? allImages[1] : undefined),
      leftSideImage: left || (allImages.length > 2 ? allImages[2] : undefined),
      rightSideImage: right || (allImages.length > 3 ? allImages[3] : undefined),
      sideImage: left || right || allImages[2] || undefined,
      galleryViews: {
        front: front || allImages[0],
        back: back || undefined,
        leftSide: left || undefined,
        rightSide: right || undefined,
        side: left || right || undefined
      },
      materialSpecTiers: cleanTiers,
      sizes: ['12ft x 7.5ft', '14ft x 8ft'],
      width: [12, 14],
      height: [7.5, 8],
      materials: ['14-Gauge MS Tube', 'Cold Rolled Steel Sheet', '8mm CNC Laser Plate'],
      finishes: ['Matte Charcoal Powder Coat', 'Metallic Gold Patina', 'Gloss Black'],
      glassOptions: ['Clear Low-E', 'Frosted Privacy'],
      hardwareOptions: ['Architectural Pull Handle', 'Heavy Duty Hinges'],
      availability: 'in-stock',
      featured: true,
      newArrival: true
    };

    if (isSavingModal) return;
    setModalSaveError(null);
    setIsSavingModal(true);
    try {
      if (editingProduct) {
        await updateProduct({ ...editingProduct, ...payload });
        addActivityLog('PRODUCT_UPDATED', `Updated product: ${payload.name} (${payload.productCode})`);
      } else {
        await addProduct(payload);
        addActivityLog('PRODUCT_CREATED', `Added new catalog product: ${payload.name} (${payload.productCode})`);
      }

      // Ensure the chosen item exists as a subcategory inside the selected "What Is Your Project" category
      const targetWip = whatIsYourProject.find(
        (w) => w.category.toLowerCase().trim() === (productForm.category || '').toLowerCase().trim()
      );
      if (targetWip && itemName) {
        const existingSubs = targetWip.subcategories || [];
        const hasSub = existingSubs.some(
          (s) => s.title.toLowerCase().trim() === itemName.toLowerCase().trim()
        );
        if (!hasSub) {
          const newSub: ProjectSubcategoryItem = {
            id: `sub-${Date.now()}`,
            title: itemName,
            slug: itemName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
            description: `Custom fabricated ${itemName} designs for ${targetWip.category}.`,
            image: '',
            displayOrder: existingSubs.length + 1,
            active: true,
            designs: []
          };
          await updateWhatIsYourProjectItem({
            ...targetWip,
            subcategories: [...existingSubs, newSub],
            updatedAt: new Date().toISOString()
          });
        }
      }

      setShowProductModal(false);
    } catch (err: any) {
      setModalSaveError(err?.message || getLastSyncError() || 'Failed to save product. Please try again.');
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingModal) return;
    setModalSaveError(null);
    setIsSavingModal(true);
    try {
      const items = categoryForm.itemsString.split(',').map(s => s.trim()).filter(Boolean);
      if (editingCategory) {
        await updateCategory({
          ...editingCategory,
          name: categoryForm.name as any,
          slug: categoryForm.slug,
          tagline: categoryForm.tagline,
          description: categoryForm.description,
          heroImage: categoryForm.heroImage,
          items: items as any
        });
        addActivityLog('CATEGORY_UPDATED', `Updated category: ${categoryForm.name}`);
      } else {
        await addCategory({
          name: categoryForm.name as any,
          slug: categoryForm.slug || categoryForm.name.toLowerCase().replace(/\s+/g, '-'),
          tagline: categoryForm.tagline,
          description: categoryForm.description,
          heroImage: categoryForm.heroImage,
          items: items as any,
          popularProducts: []
        });
        addActivityLog('CATEGORY_CREATED', `Created new category: ${categoryForm.name}`);
      }
      setShowCategoryModal(false);
    } catch (err: any) {
      setModalSaveError(err?.message || getLastSyncError() || 'Failed to save category. Please try again.');
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this category?')) {
      await deleteCategory(id);
      addActivityLog('CATEGORY_DELETED', `Deleted category ID: ${id}`);
    }
  };

  const handlePortfolioImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    index?: number
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingImage(true);
    try {
      const dataUrl = await compressAdminImageFile(file);
      if (dataUrl) {
        if (index !== undefined) {
          setProjectForm(prev => {
            const nextGallery = [...prev.galleryImages];
            nextGallery[index] = dataUrl;
            return {
              ...prev,
              galleryImages: nextGallery,
              image: index === 0 ? dataUrl : prev.image
            };
          });
        } else {
          setProjectForm(prev => ({
            ...prev,
            image: dataUrl,
            galleryImages: prev.galleryImages.length > 0
              ? [dataUrl, ...prev.galleryImages.slice(1)]
              : [dataUrl]
          }));
        }
      }
    } catch {
      // ignore invalid file
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const deliverables = projectForm.deliverablesString.split(',').map(s => s.trim()).filter(Boolean);
    const slug = projectForm.slug || projectForm.title.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');

    const projectPayload: any = {
      title: projectForm.title,
      slug,
      category: projectForm.category,
      shortDescription: projectForm.shortDescription,
      description: projectForm.description,
      projectType: projectForm.projectType,
      clientType: projectForm.clientType,
      duration: projectForm.duration,
      materials: projectForm.materials,
      services: projectForm.services,
      location: projectForm.location,
      completedDate: projectForm.completedDate,
      image: projectForm.image || projectForm.galleryImages[0] || '',
      coverImage: projectForm.image || projectForm.galleryImages[0] || '',
      mainImageUrl: projectForm.image || projectForm.galleryImages[0] || '',
      galleryImages: projectForm.galleryImages.filter(Boolean),
      featured: Boolean(projectForm.featured),
      displayOrder: Number(projectForm.displayOrder || 0),
      status: projectForm.status || 'Completed',
      specs: {
        steelGrade: projectForm.steelGrade,
        gauge: projectForm.gauge,
        finish: projectForm.finish,
        automation: projectForm.automation,
        span: projectForm.span
      },
      deliverables
    };

    if (isSavingModal) return;
    setModalSaveError(null);
    setIsSavingModal(true);
    try {
      if (editingProject) {
        await updateProject({
          ...editingProject,
          ...projectPayload
        });
        addActivityLog('PORTFOLIO_UPDATED', `Updated portfolio project: ${projectForm.title}`);
      } else {
        await addProject(projectPayload);
        addActivityLog('PORTFOLIO_CREATED', `Added new portfolio project: ${projectForm.title}`);
      }
      setShowProjectModal(false);
    } catch (err: any) {
      setModalSaveError(err?.message || getLastSyncError() || 'Failed to save portfolio project.');
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleDeleteProject = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this portfolio project from database?')) {
      await deleteProject(id);
      addActivityLog('PORTFOLIO_DELETED', `Deleted portfolio project ID: ${id}`);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = serviceForm.title.trim();
    const cleanDescription = serviceForm.description.trim();
    if (!cleanTitle || !cleanDescription) {
      setServiceNotice('Please enter both a Service Title and Service Overview.');
      return;
    }
    const cleanImage = serviceForm.image.trim() || FALLBACK_IMAGE_URL;
    const feats = serviceForm.featuresString.split(',').map(s => s.trim()).filter(Boolean);
    setIsSavingService(true);
    try {
      if (editingService) {
        await updateService({
          ...editingService,
          title: cleanTitle,
          icon: serviceForm.icon || 'DoorClosed',
          image: cleanImage,
          description: cleanDescription,
          features: feats
        });
        addActivityLog('SERVICE_UPDATED', `Updated service: ${cleanTitle}`);
        setServiceNotice(`Service "${cleanTitle}" updated and published live on Website & /services.`);
      } else {
        await addService({
          title: cleanTitle,
          icon: serviceForm.icon || 'DoorClosed',
          image: cleanImage,
          description: cleanDescription,
          features: feats
        });
        addActivityLog('SERVICE_CREATED', `Added new service: ${cleanTitle}`);
        setServiceNotice(`Service "${cleanTitle}" added and published live on Website & /services.`);
      }
      setShowServiceModal(false);
      setEditingService(null);
      setTimeout(() => setServiceNotice(''), 5000);
    } finally {
      setIsSavingService(false);
    }
  };

  const handleDeleteService = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this fabrication service? It will also be removed from the live website.')) {
      await deleteService(id);
      addActivityLog('SERVICE_DELETED', `Deleted service ID: ${id}`);
      setServiceNotice('Service deleted and removed from live Website & /services.');
      setTimeout(() => setServiceNotice(''), 5000);
    }
  };

  const handleSaveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = testimonialForm.name.trim();
    const cleanText = testimonialForm.text.trim();
    if (!cleanName || !cleanText) return;
    if (editingTestimonial) {
      await updateTestimonial({
        ...editingTestimonial,
        name: cleanName,
        location: testimonialForm.location.trim() || 'Pakistan',
        rating: testimonialForm.rating,
        text: cleanText,
        featured: testimonialForm.featured,
        published: testimonialForm.published
      });
      addActivityLog('TESTIMONIAL_UPDATED', `Updated client feedback from: ${cleanName}`);
    } else {
      await addTestimonial({
        name: cleanName,
        location: testimonialForm.location.trim() || 'Pakistan',
        projectType: 'Architectural Fabrication',
        rating: testimonialForm.rating,
        text: cleanText,
        featured: testimonialForm.featured,
        published: testimonialForm.published
      });
      addActivityLog('TESTIMONIAL_CREATED', `Added client feedback from: ${cleanName}`);
    }
    setEditingTestimonial(null);
    setShowTestimonialModal(false);
  };

  const handleOpenAddBlog = () => {
    setEditingBlog(null);
    setBlogForm({
      title: '',
      slug: '',
      category: 'Design Trends',
      excerpt: '',
      content: '',
      author: 'Mughal Steel',
      featuredImage: '',
      readTime: '5 min read',
      date: new Date().toISOString().split('T')[0]
    });
    setShowBlogModal(true);
  };

  const handleOpenEditBlog = (post: BlogPost) => {
    setEditingBlog(post);
    setBlogForm({
      title: post.title,
      slug: post.slug,
      category: post.category || 'Design Trends',
      excerpt: post.excerpt || '',
      content: post.content || '',
      author: post.author || 'Mughal Steel',
      featuredImage: post.featuredImage || post.coverImage || post.image || '',
      readTime: post.readTime || '5 min read',
      date: post.date || post.publishedAt || new Date().toISOString().split('T')[0]
    });
    setShowBlogModal(true);
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = blogForm.title.trim();
    if (!title) return;
    const slug = (blogForm.slug || title)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (editingBlog) {
      await updateBlogPost({
        ...editingBlog,
        title,
        slug,
        category: blogForm.category,
        excerpt: blogForm.excerpt,
        content: blogForm.content || blogForm.excerpt,
        author: blogForm.author,
        readTime: blogForm.readTime,
        featuredImage: blogForm.featuredImage,
        coverImage: blogForm.featuredImage,
        date: blogForm.date
      });
      addActivityLog('BLOG_UPDATED', `Updated blog article: ${title}`);
    } else {
      await addBlogPost({
        title,
        slug,
        category: blogForm.category,
        excerpt: blogForm.excerpt,
        content: blogForm.content || blogForm.excerpt,
        author: blogForm.author,
        readTime: blogForm.readTime,
        featuredImage: blogForm.featuredImage,
        coverImage: blogForm.featuredImage
      });
      addActivityLog('BLOG_CREATED', `Published blog article: ${title}`);
    }
    setShowBlogModal(false);
  };

  const handleDeleteBlog = async (post: BlogPost) => {
    if (window.confirm(`Delete blog article "${post.title}"?`)) {
      await deleteBlogPost(post.id);
      addActivityLog('BLOG_DELETED', `Deleted blog article: ${post.title}`);
    }
  };

  const handleOpenEditQuote = (q: any) => {
    setEditingQuoteId(q.id);
    setQuoteStatusInput(q.status);
    setQuotePriceInput(q.estimatedPrice || 0);
  };

  const handleSaveQuoteStatus = async (id: string) => {
    await updateQuoteStatus(id, quoteStatusInput, quotePriceInput);
    addActivityLog('QUOTE_STATUS_UPDATED', `Updated quote #${id.slice(-6)} status to ${quoteStatusInput}`);
    setEditingQuoteId(null);
  };

  const handleOpenAddTeam = () => {
    setEditingTeamMember(null);
    setTeamForm({
      name: '',
      role: '',
      image: '',
      bio: '',
      displayOrder: (teamMembers?.length || 0) + 1,
      published: true
    });
    setShowTeamModal(true);
  };

  const handleOpenEditTeam = (member: TeamMember) => {
    setEditingTeamMember(member);
    setTeamForm({
      name: member.name,
      role: member.role,
      image: member.image || '',
      bio: member.bio || '',
      displayOrder: member.displayOrder || 1,
      published: member.published !== false
    });
    setShowTeamModal(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTeamMember) {
      await updateTeamMember({
        ...editingTeamMember,
        ...teamForm
      });
      addActivityLog('TEAM_UPDATED', `Updated team member: ${teamForm.name}`);
    } else {
      await addTeamMember(teamForm);
      addActivityLog('TEAM_CREATED', `Added new team member: ${teamForm.name}`);
    }
    setShowTeamModal(false);
  };

  const handleDeleteTeam = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this team member?')) {
      await deleteTeamMember(id);
      addActivityLog('TEAM_DELETED', `Deleted team member ID: ${id}`);
    }
  };

  const handleOpenAddShowcase = () => {
    setEditingShowcase(null);
    setShowcaseForm({
      title: '',
      category: 'Housing Society',
      location: 'Islamabad / Rawalpindi',
      clientType: 'Private Luxury Villa',
      gaugeSpec: '14-Gauge MS & ±0.1mm CNC Fiber Laser',
      finishSpec: 'Matte Jet-Black Electrostatic Powder Coat (200°C)',
      deliverables: 'Main Driveway Gate, Boundary Wall Grills, Balcony Railings',
      status: 'completed',
      statusLabel: 'Completed & Handed Over',
      image: '',
      link: '/portfolio',
      displayOrder: (projectShowcases?.length || 0) + 1
    });
    setShowShowcaseModal(true);
  };

  const handleOpenEditShowcase = (item: ProjectShowcaseItem) => {
    setEditingShowcase(item);
    setShowcaseForm({
      title: item.title,
      category: item.category || 'Housing Society',
      location: item.location,
      clientType: item.clientType,
      gaugeSpec: item.gaugeSpec,
      finishSpec: item.finishSpec,
      deliverables: item.deliverables,
      status: item.status,
      statusLabel: item.statusLabel || (item.status === 'ongoing' ? 'Active On-Site Erection' : 'Completed & Handed Over'),
      image: item.image,
      link: item.link || '/portfolio',
      displayOrder: item.displayOrder || 1
    });
    setShowShowcaseModal(true);
  };

  const handleSaveShowcase = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = showcaseForm.title.trim();
    if (!cleanTitle) return;
    const payload = {
      ...showcaseForm,
      title: cleanTitle,
      location: showcaseForm.location.trim() || 'Islamabad / Rawalpindi',
      clientType: showcaseForm.clientType.trim() || 'Private Luxury Villa',
      deliverables: showcaseForm.deliverables.trim() || 'Main Driveway Gate, Boundary Wall Grills',
      statusLabel: showcaseForm.statusLabel.trim() || (showcaseForm.status === 'completed' ? 'Completed & Handed Over' : 'Active On-Site Erection'),
      image: showcaseForm.image.trim() || FALLBACK_IMAGE_URL,
    };
    setIsSavingShowcase(true);
    try {
      if (editingShowcase) {
        await updateProjectShowcase({
          ...editingShowcase,
          ...payload
        });
        addActivityLog('SHOWCASE_UPDATED', `Updated complete project: ${cleanTitle}`);
        setShowcaseNotice(`Complete Project "${cleanTitle}" updated live on Homepage.`);
      } else {
        await addProjectShowcase(payload);
        addActivityLog('SHOWCASE_CREATED', `Added complete project: ${cleanTitle}`);
        setShowcaseNotice(`Complete Project "${cleanTitle}" added and published live on Homepage.`);
      }
      setShowShowcaseModal(false);
      setEditingShowcase(null);
      setTimeout(() => setShowcaseNotice(''), 5000);
    } finally {
      setIsSavingShowcase(false);
    }
  };

  const handleDeleteShowcase = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this Complete Project from the website?')) {
      await deleteProjectShowcase(id);
      addActivityLog('SHOWCASE_DELETED', `Deleted complete project ID: ${id}`);
      setShowcaseNotice('Complete Project removed from Homepage.');
      setTimeout(() => setShowcaseNotice(''), 5000);
    }
  };

  // What Is Your Project Category CMS Handlers (Title, Short Description, Items)
  const handleOpenAddWip = () => {
    setEditingWipItem(null);
    setWipItemsInput('Front Gate, Balcony Railing, Stair Railing');
    setWipForm({
      id: `wip-${Date.now()}`,
      category: '',
      title: '',
      tagline: '',
      description: '',
      image: '',
      itemsCount: 3,
      primaryItem: 'Front Gate',
      status: 'completed',
      statusLabel: 'Fabricated & Installed'
    } as any);
    setShowWipModal(true);
  };

  const handleOpenEditWip = (item: WhatIsYourProjectItem) => {
    setEditingWipItem(item);
    const existingItemNames = (item.subcategories && item.subcategories.length > 0)
      ? item.subcategories.map((s) => s.title).join(', ')
      : (Array.isArray(item.deliverables) ? item.deliverables.join(', ') : (item.deliverables || item.primaryItem || ''));
    setWipItemsInput(existingItemNames);
    setWipForm({ ...item });
    setShowWipModal(true);
  };

  const handleSaveWip = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedItems = wipItemsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existingSubs = editingWipItem?.subcategories || [];
    const syncedSubcategories: ProjectSubcategoryItem[] = parsedItems.map((itemTitle, idx) => {
      const matched = existingSubs.find((s) => s.title.toLowerCase() === itemTitle.toLowerCase());
      if (matched) return { ...matched, displayOrder: idx + 1 };
      return {
        id: `sub-${Date.now()}-${idx}`,
        title: itemTitle,
        slug: itemTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
        description: `Custom fabricated ${itemTitle} designs.`,
        // Leave empty so subcategories inherit parent category image without duplicating base64 in Supabase
        image: '',
        displayOrder: idx + 1,
        active: true,
        designs: [],
      };
    });

    const cleanTitle = (wipForm.title || wipForm.category || 'New Project Category').trim();
    const cleanShortDesc = (wipForm.description || wipForm.tagline || '').trim();

    if (isSavingModal) return;
    setModalSaveError(null);
    setIsSavingModal(true);
    try {
      if (editingWipItem) {
        const nextDesigns = syncedSubcategories.flatMap((s) => s.designs || []);
        await updateWhatIsYourProjectItem({
          ...editingWipItem,
          ...wipForm,
          category: cleanTitle,
          title: cleanTitle,
          tagline: cleanShortDesc,
          description: cleanShortDesc,
          itemsCount: nextDesigns.length,
          primaryItem: parsedItems[0] || '',
          deliverables: parsedItems,
          subcategories: syncedSubcategories,
          designs: nextDesigns,
          updatedAt: new Date().toISOString()
        });
        addActivityLog('WIP_UPDATED', `Updated What Is Your Project: ${cleanTitle}`);
      } else {
        const newItem: WhatIsYourProjectItem = {
          id: `wip-${Date.now()}`,
          category: cleanTitle,
          title: cleanTitle,
          tagline: cleanShortDesc,
          description: cleanShortDesc,
          image: wipForm.image || FALLBACK_IMAGE_URL,
          itemsCount: 0,
          primaryItem: parsedItems[0] || '',
          deliverables: parsedItems,
          subcategories: syncedSubcategories,
          designs: [],
          status: 'completed',
          statusLabel: 'Fabricated & Installed',
          updatedAt: new Date().toISOString()
        };
        await addWhatIsYourProjectItem(newItem);
        addActivityLog('WIP_CREATED', `Added new project to What Is Your Project: ${newItem.category}`);
      }
      setShowWipModal(false);
      setEditingWipItem(null);
    } catch (err: any) {
      setModalSaveError(err?.message || getLastSyncError() || 'Failed to save project category.');
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleDeleteWip = async (item: WhatIsYourProjectItem) => {
    if (window.confirm(`Are you sure you want to remove "${item.category}" from What's Your Project?`)) {
      await deleteWhatIsYourProjectItem(item.id);
      addActivityLog('WIP_DELETED', `Deleted What Is Your Project category: ${item.category}`);
    }
  };

  const handleWipImageUpload = async (item: WhatIsYourProjectItem, file: File) => {
    try {
      const dataUrl = await compressAdminImageFile(file);
      if (dataUrl) {
        await updateWhatIsYourProjectItem({
          ...item,
          image: dataUrl,
          updatedAt: new Date().toISOString()
        });
        addActivityLog('WIP_IMAGE_UPDATED', `Uploaded image for What Is Your Project: ${item.category}`);
      }
    } catch {
      // ignore invalid file
    }
  };

  const handleWipImageRemove = async (item: WhatIsYourProjectItem) => {
    if (window.confirm(`Are you sure you want to remove the image for ${item.category}?`)) {
      await updateWhatIsYourProjectItem({
        ...item,
        image: '',
        updatedAt: new Date().toISOString()
      });
      addActivityLog('WIP_IMAGE_REMOVED', `Removed image for What Is Your Project: ${item.category}`);
    }
  };

  // What Is Your Project - Subcategory & Designs Management Handlers
  const handleOpenManageCategory = (category: WhatIsYourProjectItem) => {
    const current = whatIsYourProject.find(w => w.id === category.id || w.category.toLowerCase() === category.category.toLowerCase()) || category;
    setManagingDesignsCategory(current);
    setManagingSubcategory(null);
  };

  const handleOpenManageSubcategoryDesigns = (subcat: ProjectSubcategoryItem) => {
    setManagingSubcategory(subcat);
  };

  const handleOpenAddSubcategory = () => {
    setEditingSubcategoryItem(null);
    setSubcategoryForm({
      title: '',
      description: '',
      image: '',
      displayOrder: (managingDesignsCategory?.subcategories?.length || 0) + 1,
      active: true
    });
    setShowSubcategoryModal(true);
  };

  const handleOpenEditSubcategory = (subcat: ProjectSubcategoryItem) => {
    setEditingSubcategoryItem(subcat);
    setSubcategoryForm({
      id: subcat.id,
      title: subcat.title,
      description: subcat.description || '',
      image: subcat.image || '',
      displayOrder: subcat.displayOrder || 1,
      active: subcat.active !== false
    });
    setShowSubcategoryModal(true);
  };

  const handleSaveSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingDesignsCategory) return;

    if (editingSubcategoryItem) {
      await updateSubcategory(managingDesignsCategory.id, {
        ...editingSubcategoryItem,
        title: subcategoryForm.title,
        slug: subcategoryForm.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: subcategoryForm.description,
        image: subcategoryForm.image || editingSubcategoryItem.image || FALLBACK_IMAGE_URL,
        displayOrder: subcategoryForm.displayOrder,
        active: subcategoryForm.active
      });
      addActivityLog('WIP_SUBCATEGORY_UPDATED', `Updated subcategory: ${subcategoryForm.title}`);
    } else {
      const newSubcat: ProjectSubcategoryItem = {
        id: `subcat-${Date.now()}`,
        title: subcategoryForm.title,
        slug: subcategoryForm.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: subcategoryForm.description,
        image: subcategoryForm.image || FALLBACK_IMAGE_URL,
        displayOrder: subcategoryForm.displayOrder || 1,
        active: subcategoryForm.active,
        designs: []
      };
      await addSubcategory(managingDesignsCategory.id, newSubcat);
      addActivityLog('WIP_SUBCATEGORY_ADDED', `Added subcategory: ${newSubcat.title} to ${managingDesignsCategory.category}`);
    }

    const refreshed = whatIsYourProject.find(w => w.id === managingDesignsCategory.id || w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase());
    if (refreshed) {
      setManagingDesignsCategory(refreshed);
    }
    setShowSubcategoryModal(false);
    setEditingSubcategoryItem(null);
  };

  const handleDeleteSubcategory = async (subcatId: string, subcatTitle: string) => {
    if (!managingDesignsCategory) return;
    if (window.confirm(`Are you sure you want to remove subcategory "${subcatTitle}" and all its designs from ${managingDesignsCategory.category}?`)) {
      await deleteSubcategory(managingDesignsCategory.id, subcatId);
      addActivityLog('WIP_SUBCATEGORY_DELETED', `Deleted subcategory "${subcatTitle}"`);
      const refreshed = whatIsYourProject.find(w => w.id === managingDesignsCategory.id || w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase());
      if (refreshed) {
        setManagingDesignsCategory(refreshed);
      }
    }
  };

  const handleSubcategoryImageUpload = async (subcat: ProjectSubcategoryItem, file: File) => {
    if (!managingDesignsCategory) return;
    try {
      const dataUrl = await compressAdminImageFile(file);
      if (dataUrl) {
        await updateSubcategory(managingDesignsCategory.id, {
          ...subcat,
          image: dataUrl
        });
        addActivityLog('WIP_SUBCAT_IMAGE_UPDATED', `Updated image for ${subcat.title}`);
        const refreshed = whatIsYourProject.find(w => w.id === managingDesignsCategory.id || w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase());
        if (refreshed) {
          setManagingDesignsCategory(refreshed);
        }
      }
    } catch {
      // ignore invalid file
    }
  };

  const handleOpenAddDesign = () => {
    setEditingDesignItem(null);
    const defaultProduct = products[0];
    const subcatTitle = managingSubcategory?.title || 'Front Gate';
    setDesignForm({
      id: `wip-des-${Date.now()}`,
      subcategoryId: managingSubcategory?.id,
      subcategory: subcatTitle,
      title: '',
      description: '',
      image: '',
      itemType: subcatTitle,
      associatedProductId: defaultProduct?.id || '',
      associatedProductCode: defaultProduct?.productCode || '',
      productCode: `MSF-${Math.floor(100 + Math.random() * 900)}`,
      pricePerSqFt: defaultProduct?.pricePerSqFt || 2500,
      gaugeSpec: '14-Gauge (2.0mm) Cold-Rolled MS',
      finishSpec: 'Matte Electrostatic Powder Coat',
      customizationOptions: ['Custom Dimensions', 'Color Options', 'Motor Automation Ready', 'Heavy-Duty Hardware']
    });
    setShowDesignModal(true);
  };

  const handleOpenEditDesign = (design: ProjectDesignItem) => {
    setEditingDesignItem(design);
    setDesignForm({
      ...design,
      productCode: design.productCode || design.associatedProductCode || ''
    });
    setShowDesignModal(true);
  };

  const handleSelectAssociatedProduct = (prodIdOrCode: string) => {
    const prod = products.find(p => p.id === prodIdOrCode || p.productCode === prodIdOrCode);
    if (prod) {
      setDesignForm(prev => ({
        ...prev,
        associatedProductId: prod.id,
        associatedProductCode: prod.productCode,
        productCode: prod.productCode || prev.productCode,
        itemType: prod.item || prev.itemType,
        pricePerSqFt: prod.pricePerSqFt || prev.pricePerSqFt,
        title: prev.title || prod.name,
        image: prev.image || prod.images?.[0] || prod.frontImage || ''
      }));
    }
  };

  const handleSaveDesign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingDesignsCategory) return;
    const targetSubcatId = managingSubcategory ? managingSubcategory.id : undefined;

    if (editingDesignItem) {
      await updateProjectDesign(managingDesignsCategory.id, {
        ...designForm,
        title: designForm.title || editingDesignItem.title,
        productCode: designForm.productCode || designForm.associatedProductCode || 'MSF-001',
        image: designForm.image || editingDesignItem.image || FALLBACK_IMAGE_URL
      }, targetSubcatId);
      addActivityLog('WIP_DESIGN_UPDATED', `Updated design "${designForm.title}" in ${managingDesignsCategory.category}`);
    } else {
      const newDesign: ProjectDesignItem = {
        id: `wip-des-${Date.now()}`,
        subcategoryId: targetSubcatId,
        subcategory: managingSubcategory?.title,
        title: designForm.title || 'Custom Fabrication Design',
        description: designForm.description || '',
        image: designForm.image || FALLBACK_IMAGE_URL,
        itemType: designForm.itemType || managingSubcategory?.title || 'Front Gates',
        associatedProductId: designForm.associatedProductId || '',
        associatedProductCode: designForm.productCode || designForm.associatedProductCode || '',
        productCode: designForm.productCode || designForm.associatedProductCode || `MSF-${Math.floor(100 + Math.random() * 900)}`,
        pricePerSqFt: Number(designForm.pricePerSqFt) || 2500,
        gaugeSpec: designForm.gaugeSpec || '14-Gauge (2.0mm)',
        finishSpec: designForm.finishSpec || 'Electrostatic Powder Coat',
        customizationOptions: designForm.customizationOptions || ['Custom Size', 'Color Options', 'Motor Automation Ready']
      };
      await addProjectDesign(managingDesignsCategory.id, newDesign, targetSubcatId);
      addActivityLog('WIP_DESIGN_ADDED', `Added design "${newDesign.title}" to ${managingDesignsCategory.category}`);
    }

    const refreshed = whatIsYourProject.find(w => w.id === managingDesignsCategory.id || w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase());
    if (refreshed) {
      setManagingDesignsCategory(refreshed);
      if (managingSubcategory) {
        const refreshedSubcat = refreshed.subcategories?.find(s => s.id === managingSubcategory.id || s.title.toLowerCase() === managingSubcategory.title.toLowerCase());
        if (refreshedSubcat) {
          setManagingSubcategory(refreshedSubcat);
        }
      }
    }
    setShowDesignModal(false);
    setEditingDesignItem(null);
  };

  const handleDeleteDesign = async (designId: string, designTitle: string) => {
    if (!managingDesignsCategory) return;
    const targetSubcatId = managingSubcategory ? managingSubcategory.id : undefined;
    if (window.confirm(`Are you sure you want to remove design "${designTitle}" from ${managingDesignsCategory.category}?`)) {
      // deleteProjectDesign expects (category, subcategoryId, designId);
      // passing the design id as the subcategory made the delete a no-op.
      await deleteProjectDesign(
        managingDesignsCategory.id,
        targetSubcatId || designId,
        designId
      );
      addActivityLog('WIP_DESIGN_DELETED', `Deleted design "${designTitle}" from ${managingDesignsCategory.category}`);
      const refreshed = whatIsYourProject.find(w => w.id === managingDesignsCategory.id || w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase());
      if (refreshed) {
        setManagingDesignsCategory(refreshed);
        if (managingSubcategory) {
          const refreshedSubcat = refreshed.subcategories?.find(s => s.id === managingSubcategory.id || s.title.toLowerCase() === managingSubcategory.title.toLowerCase());
          if (refreshedSubcat) {
            setManagingSubcategory(refreshedSubcat);
          }
        }
      }
    }
  };

  const handleDesignImageUpload = (file: File) => {
    void compressAdminImageFile(file)
      .then((dataUrl) => {
        if (dataUrl) {
          setDesignForm(prev => ({ ...prev, image: dataUrl }));
        }
      })
      .catch(() => {});
  };

  // Filtered Products
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(productSearch.toLowerCase()) || 
                          p.productCode.toLowerCase().includes(productSearch.toLowerCase()) ||
                          (p.sku && p.sku.toLowerCase().includes(productSearch.toLowerCase()));
    const matchesCat = productCategoryFilter === 'All' || p.category === productCategoryFilter;
    return matchesSearch && matchesCat;
  });

  if (!isAdmin) return null;

  return (
    <div data-msf-no-motion="true" className="bg-brand-dark min-h-screen text-stone-200 font-sans flex">
      
      {/* ------------------------------------------------------------- */}
      {/* SIDEBAR NAVIGATION (MODERN, PROFESSIONAL SEQUENCE) */}
      {/* ------------------------------------------------------------- */}
      <aside className="w-64 bg-brand-navy border-r border-brand-light/60 flex flex-col justify-between p-5 shrink-0 min-h-screen">
        <div className="space-y-6">
          
          {/* Logo & Portal Branding */}
          <div className="border-b border-brand-light/50 pb-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-brand-gold/15 border border-brand-gold/60 flex items-center justify-center text-brand-gold font-heading font-black overflow-hidden">
              {settings?.logoUrl ? (
                <img src={settings.logoUrl} alt={settings?.companyName || 'Logo'} className="h-7 w-auto object-contain" onError={handleImageError} />
              ) : (
                'MS'
              )}
            </div>
            <div>
              <span className="font-heading font-black text-sm text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-brand-gold to-yellow-500 tracking-wider uppercase block">
                {settings?.brandShortName || 'MUGHAL STEEL'}
              </span>
              <p className="text-[9px] text-slate-400 uppercase tracking-widest font-mono font-bold">
                Admin Control Center
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col space-y-1 text-xs font-semibold text-stone-400">
            
            {/* 1. What Is Your Project */}
            <button 
              onClick={() => setActiveTab('showcase')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'showcase' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Sparkles className="w-4 h-4 text-brand-gold shrink-0" />
                <span>1. What Is Your Project</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {whatIsYourProject.length}
              </span>
            </button>

            {/* 2. Items */}
            <button 
              onClick={() => setActiveTab('items')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'items' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Layers className="w-4 h-4 text-brand-gold shrink-0" />
                <span>2. Items</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {liveAdminItemsCount}
              </span>
            </button>

            {/* 3. Products */}
            <button 
              onClick={() => setActiveTab('products')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'products' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Box className="w-4 h-4 text-brand-gold shrink-0" />
                <span>3. Products</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {products.length}
              </span>
            </button>

            {/* 4. Services */}
            <button 
              onClick={() => setActiveTab('services')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'services' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Wrench className="w-4 h-4 text-brand-gold shrink-0" />
                <span>4. Services</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {services.length}
              </span>
            </button>

            {/* 5. Complete Projects */}
            <button 
              onClick={() => setActiveTab('completed_projects')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'completed_projects' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <CheckCircle2 className="w-4 h-4 text-brand-gold shrink-0" />
                <span>5. Complete Projects</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {projectShowcases.length}
              </span>
            </button>

            {/* 6. Client Service Feedback */}
            <button 
              onClick={() => setActiveTab('testimonials')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'testimonials' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <MessageCircle className="w-4 h-4 text-brand-gold shrink-0" />
                <span>6. Client Service Feedback</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {testimonials.length}
              </span>
            </button>

            {/* 7. Portfolio */}
            <button 
              onClick={() => setActiveTab('projects')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'projects' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Building2 className="w-4 h-4 text-brand-gold shrink-0" />
                <span>7. Portfolio</span>
              </div>
              <span className="text-[10px] bg-white/5 text-stone-300 px-1.5 py-0.5 rounded font-mono">
                {projects.length}
              </span>
            </button>

            {/* 8. Our Team */}
            <button 
              onClick={() => setActiveTab('team')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'team' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <ShieldCheck className="w-4 h-4 text-brand-gold shrink-0" />
                <span>8. Our Team</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {teamMembers.length}
              </span>
            </button>

            <div className="pt-2 pb-1 px-2 text-[9px] font-mono uppercase tracking-widest text-slate-500 border-t border-brand-light/30 mt-2">
              Operations &amp; Tools
            </div>

            {/* Dashboard */}
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'dashboard' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <BarChart3 className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Dashboard Overview</span>
              </div>
            </button>

            {/* Product Categories */}
            <button 
              onClick={() => setActiveTab('categories')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'categories' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Layers className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Product Categories</span>
              </div>
              <span className="text-[10px] bg-white/5 text-stone-300 px-1.5 py-0.5 rounded font-mono">
                {categories.length}
              </span>
            </button>

            {/* Quote Requests */}
            <button 
              onClick={() => setActiveTab('quotes')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'quotes' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <ClipboardList className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Quote Requests</span>
              </div>
              {pendingQuotesCount > 0 && (
                <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded font-mono font-bold">
                  {pendingQuotesCount} new
                </span>
              )}
            </button>

            {/* Orders */}
            <button 
              onClick={() => setActiveTab('orders')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'orders' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <ShoppingCart className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Recent Orders</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {orders.length}
              </span>
            </button>

            {/* Customization Requests */}
            <button 
              onClick={() => setActiveTab('designs')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'designs' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <SlidersHorizontal className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Customization Requests</span>
              </div>
              <span className="text-[10px] bg-white/5 text-stone-300 px-1.5 py-0.5 rounded font-mono">
                {savedDesigns.length + studio3DDesigns.length}
              </span>
            </button>

            {/* Customers */}
            <button 
              onClick={() => setActiveTab('customers')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'customers' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <Users className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Customers</span>
              </div>
              <span className="text-[10px] bg-white/5 text-stone-300 px-1.5 py-0.5 rounded font-mono">
                {customerList.length}
              </span>
            </button>

            {/* Blog / Editorial */}
            <button 
              onClick={() => setActiveTab('blog')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'blog' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <BookOpen className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Blog &amp; Editorial</span>
              </div>
              <span className="text-[10px] bg-brand-gold/10 text-brand-gold px-1.5 py-0.5 rounded font-mono font-bold">
                {blogs.length}
              </span>
            </button>

            {/* Client Messages / Inquiries */}
            <button 
              onClick={() => setActiveTab('messages')}
              className={`py-2 px-3 text-left rounded-lg flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'messages' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                <MessageSquare className="w-4 h-4 text-brand-gold shrink-0" />
                <span>Client Messages</span>
              </div>
              {contactMessages.filter(m => m.status === 'unread').length > 0 && (
                <span className="text-[10px] bg-red-500/20 text-red-300 px-1.5 py-0.5 rounded font-mono font-bold">
                  {contactMessages.filter(m => m.status === 'unread').length} new
                </span>
              )}
            </button>

            {/* Global Settings */}
            <button 
              onClick={() => setActiveTab('settings')}
              className={`py-2 px-3 text-left rounded-lg flex items-center space-x-2.5 transition-all cursor-pointer ${
                activeTab === 'settings' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <Settings className="w-4 h-4 text-brand-gold shrink-0" />
              <span>Global Settings</span>
            </button>

            {/* Activity Audit */}
            <button 
              onClick={() => setActiveTab('logs')}
              className={`py-2 px-3 text-left rounded-lg flex items-center space-x-2.5 transition-all cursor-pointer ${
                activeTab === 'logs' ? 'bg-brand-gold/15 text-brand-gold font-bold border border-brand-gold/40' : 'hover:bg-white/5 hover:text-stone-100'
              }`}
            >
              <History className="w-4 h-4 text-brand-gold shrink-0" />
              <span>Activity Audit</span>
            </button>
          </nav>
        </div>

        {/* Bottom Actions */}
        <div className="pt-4 border-t border-brand-light/50 space-y-2">
          <Link 
            to="/" 
            className="text-stone-400 hover:text-brand-gold text-xs uppercase tracking-wider font-bold flex items-center space-x-2 transition-colors py-1 px-2 rounded hover:bg-white/5"
          >
            <Globe className="w-4 h-4" />
            <span>Public Website</span>
          </Link>
          <button 
            onClick={handleLogout}
            className="w-full text-left text-red-400 hover:text-red-300 text-xs uppercase tracking-wider font-bold flex items-center space-x-2 transition-colors py-1.5 px-2 rounded hover:bg-red-950/30 cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-red-400" />
            <span>Logout Admin</span>
          </button>
        </div>
      </aside>

      {/* ------------------------------------------------------------- */}
      {/* MAIN ADMIN CONTENT AREA */}
      {/* ------------------------------------------------------------- */}
      <main className="flex-1 p-8 space-y-6 overflow-y-auto max-h-screen">
        
        {/* Top Header Bar */}
        <div className="flex justify-between items-center border-b border-brand-light/60 pb-4">
          <div>
            <h1 className="text-xl font-heading font-black uppercase tracking-wider text-stone-100">
              {activeTab === 'dashboard' && 'Dashboard Overview'}
              {activeTab === 'showcase' && '1. What Is Your Project'}
              {activeTab === 'items' && '2. Fabrication Items Management'}
              {activeTab === 'products' && '3. Products Management'}
              {activeTab === 'services' && '4. Services Management'}
              {activeTab === 'completed_projects' && '5. Complete Projects Management'}
              {activeTab === 'testimonials' && '6. Client Service Feedback'}
              {activeTab === 'projects' && '7. Portfolio Management'}
              {activeTab === 'team' && '8. Our Team Management'}
              {activeTab === 'categories' && 'Product Categories'}
              {activeTab === 'quotes' && 'Quote Requests'}
              {activeTab === 'orders' && 'Recent Orders'}
              {activeTab === 'designs' && 'Customer Designs / 3D Building Scans'}
              {activeTab === 'customers' && 'Customers'}
              {activeTab === 'blog' && 'Blog / Editorial'}
              {activeTab === 'messages' && 'Client Messages / Inquiries'}
              {activeTab === 'settings' && 'Global Settings'}
              {activeTab === 'logs' && 'Activity Audit'}
            </h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {settings?.companyName || 'Mughal Steel Fabrication'} &bull; Local-First CMS &amp; Live Synchronization
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Supabase Cloud Sync Status Pill */}
            <button
              type="button"
              onClick={() => void refreshFromApi()}
              className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-mono font-bold transition cursor-pointer ${
                lastSyncError
                  ? 'bg-red-950/60 border-red-500/60 text-red-200 hover:bg-red-900/70'
                  : isSyncing
                    ? 'bg-amber-950/50 border-brand-gold/50 text-brand-gold'
                    : isOnline
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/70'
                      : 'bg-slate-900 border-slate-600 text-slate-300'
              }`}
              title={lastSyncAt ? `Last Supabase sync: ${new Date(lastSyncAt).toLocaleTimeString()}` : 'Click to sync with Supabase'}
            >
              {isSyncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : isOnline ? (
                <Cloud className="w-3.5 h-3.5" />
              ) : (
                <CloudOff className="w-3.5 h-3.5" />
              )}
              <span>
                {lastSyncError
                  ? 'DB Sync Error'
                  : isSyncing
                    ? 'Syncing DB...'
                    : isOnline
                      ? 'Supabase Live'
                      : 'Offline'}
              </span>
            </button>

            {/* Logged in Admin Email Display */}
            <div className="flex items-center gap-2.5 px-3.5 py-1.5 bg-brand-navy border border-brand-gold/40 rounded-lg shadow-sm">
              <div className="w-6 h-6 rounded-full bg-brand-gold/15 border border-brand-gold/60 flex items-center justify-center text-brand-gold text-[10px] font-bold">
                A
              </div>
              <div className="flex flex-col text-left">
                <span className="text-[9px] text-brand-gold font-mono font-bold uppercase tracking-wider">Authorized Admin</span>
                <span className="text-xs text-stone-200 font-mono font-semibold">{user?.email || 'Administrator'}</span>
              </div>
            </div>

            {/* Logout Button */}
            <button 
              onClick={handleLogout}
              className="px-3.5 py-2 bg-red-950/60 hover:bg-red-900/90 border border-red-500/50 hover:border-red-400 text-red-300 hover:text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow active:scale-95"
              title="Logout from Admin Dashboard"
            >
              <LogOut className="w-3.5 h-3.5 text-red-400" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Supabase Sync Error Alert Banner (only shown if a DB write fails) */}
        {lastSyncError && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-950/70 border border-red-500/60 text-red-100 text-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span><strong>Supabase Sync Error:</strong> {lastSyncError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void refreshFromApi()}
                className="px-2.5 py-1 rounded bg-red-800/80 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                Retry Sync
              </button>
              <button
                type="button"
                onClick={clearSyncError}
                className="p-1 text-red-300 hover:text-white cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 1: DASHBOARD METRICS OVERVIEW */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fade-in">
            
            {/* 6 Real Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              
              <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <span>Total Products</span>
                  <Box className="w-3.5 h-3.5 text-brand-gold" />
                </div>
                <span className="text-2xl font-heading font-black text-stone-100 block">{totalProductsCount}</span>
                <span className="text-[10px] text-slate-500 font-mono">Active catalog items</span>
              </div>

              <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <span>Total Orders</span>
                  <ShoppingCart className="w-3.5 h-3.5 text-brand-gold" />
                </div>
                <span className="text-2xl font-heading font-black text-stone-100 block">{totalOrdersCount}</span>
                <span className="text-[10px] text-slate-500 font-mono">Fabrication bookings</span>
              </div>

              <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <span>Pending Orders</span>
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <span className="text-2xl font-heading font-black text-amber-400 block">{pendingOrdersCount}</span>
                <span className="text-[10px] text-slate-500 font-mono">Processing in shop</span>
              </div>

              <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <span>Pending Quotes</span>
                  <ClipboardList className="w-3.5 h-3.5 text-brand-gold" />
                </div>
                <span className="text-2xl font-heading font-black text-brand-gold block">{pendingQuotesCount}</span>
                <span className="text-[10px] text-slate-500 font-mono">Requires site quote</span>
              </div>

              <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <span>Total Customers</span>
                  <Users className="w-3.5 h-3.5 text-brand-gold" />
                </div>
                <span className="text-2xl font-heading font-black text-stone-100 block">{customerList.length}</span>
                <span className="text-[10px] text-slate-500 font-mono">Verified client accounts</span>
              </div>

              <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <span>Quotation Value</span>
                  <DollarSign className="w-3.5 h-3.5 text-brand-gold" />
                </div>
                <span className="text-xl font-heading font-black text-brand-gold block truncate">Rs. {grossBusinessValue.toLocaleString()}</span>
                <span className="text-[10px] text-slate-500 font-mono">Cumulative pipeline</span>
              </div>

            </div>

            {/* Status Breakdown Bar */}
            <div className="bg-brand-navy border border-brand-light/60 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs">
              <span className="font-heading font-bold uppercase tracking-wider text-slate-300 text-xs flex items-center gap-2">
                <Shield className="w-4 h-4 text-brand-gold" />
                <span>Fabrication Workflow Statuses:</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded font-mono font-bold text-[11px]">
                  Pending Quotes ({pendingQuotesCount})
                </span>
                <span className="px-2.5 py-1 bg-blue-500/15 border border-blue-500/30 text-blue-300 rounded font-mono font-bold text-[11px]">
                  Processing Orders ({pendingOrdersCount})
                </span>
                <span className="px-2.5 py-1 bg-green-500/15 border border-green-500/30 text-green-400 rounded font-mono font-bold text-[11px]">
                  Dispatched / Delivered ({orders.filter(o => o.orderStatus === 'delivered' || o.orderStatus === 'shipped').length})
                </span>
              </div>
            </div>

            {/* Recent Tables (Quotes & Orders) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* 1. Recent Quote Requests */}
              <div className="bg-brand-navy border border-brand-light/60 rounded-xl p-5 space-y-4">
                <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
                  <h3 className="font-heading font-bold text-sm uppercase text-stone-100 tracking-wider flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-brand-gold" />
                    <span>Recent Quote Requests</span>
                  </h3>
                  <button onClick={() => setActiveTab('quotes')} className="text-brand-gold hover:underline text-xs font-semibold flex items-center gap-1">
                    <span>View All ({quotes.length})</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="divide-y divide-brand-light/30">
                  {quotes.slice(0, 4).map(q => (
                    <div key={q.id} className="py-3 flex justify-between items-center gap-4">
                      <div>
                        <p className="font-heading font-bold text-stone-100 text-xs">
                          {q.customer?.firstName} {q.customer?.lastName}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {q.doorStyle || q.projectType || q.productCategory} &bull; {q.dimensions.width}' × {q.dimensions.height}' (Qty: {q.dimensions.qty})
                        </p>
                        <span className="text-[10px] text-slate-500 font-mono">{q.customer?.phone || q.customer?.email}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-brand-gold text-xs block">
                          Rs. {(q.estimatedPrice || 0).toLocaleString()}
                        </span>
                        <span className={`inline-block px-2 py-0.5 mt-1 rounded text-[9px] font-bold uppercase border ${
                          q.status === 'Approved' ? 'bg-green-950/40 border-green-500/50 text-green-400' : 'bg-brand-gold/15 border-brand-gold/30 text-brand-gold'
                        }`}>
                          {q.status}
                        </span>
                      </div>
                    </div>
                  ))}
                  {quotes.length === 0 && (
                    <p className="text-center py-6 text-slate-500 text-xs italic">No quotation inquiries logged yet.</p>
                  )}
                </div>
              </div>

              {/* 2. Recent Orders */}
              <div className="bg-brand-navy border border-brand-light/60 rounded-xl p-5 space-y-4">
                <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
                  <h3 className="font-heading font-bold text-sm uppercase text-stone-100 tracking-wider flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-brand-gold" />
                    <span>Recent Orders</span>
                  </h3>
                  <button onClick={() => setActiveTab('orders')} className="text-brand-gold hover:underline text-xs font-semibold flex items-center gap-1">
                    <span>View All ({orders.length})</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="divide-y divide-brand-light/30">
                  {orders.slice(0, 4).map(o => (
                    <div key={o.id} className="py-3 flex justify-between items-center gap-4">
                      <div>
                        <p className="font-heading font-bold text-stone-100 text-xs">
                          Order #{o.id.slice(-6)} &bull; {o.customerName}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-xs">
                          {o.items?.map(i => i.productName).join(', ') || 'Custom Steel Gate'}
                        </p>
                        <span className="text-[10px] text-slate-500 font-mono">{o.customerPhone || o.customer?.phone || o.customerEmail}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-brand-gold text-xs block">
                          Rs. {(o.total || 0).toLocaleString()}
                        </span>
                        <span className={`inline-block px-2 py-0.5 mt-1 rounded text-[9px] font-bold uppercase border ${
                          o.orderStatus === 'delivered' || o.orderStatus === 'shipped' ? 'bg-green-950/40 border-green-500/50 text-green-400' : 'bg-brand-gold/15 border-brand-gold/30 text-brand-gold'
                        }`}>
                          {o.orderStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                  {orders.length === 0 && (
                    <p className="text-center py-6 text-slate-500 text-xs italic">No orders logged yet.</p>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 2: FABRICATION ITEMS MANAGEMENT                           */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'items' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-gold" />
                  <span>Fabrication Items ({adminItemsDraft.length})</span>
                  {adminItemsDirty && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">
                      Unsaved Changes
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Add, edit, or delete items under each Project Category. Deletions apply immediately across the website, and clicking Save syncs all additions &amp; edits live to the website and Product form.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetCat =
                      adminItemsCategoryFilter !== 'All'
                        ? adminItemsCategoryFilter
                        : allProjectCategoryNames[0] || 'Modern Home';
                    setAdminItemsDirty(true);
                    setAdminItemsDraft((prev) => [
                      {
                        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        title: '',
                        urdu: '',
                        category: targetCat,
                        description: 'Custom architectural steel fabrication work.',
                        shopItemQuery: '',
                      },
                      ...prev,
                    ]);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-brand-light/50 text-stone-100 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-brand-gold" />
                  <span>Add Item</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const hasEmpty = adminItemsDraft.some((it) => !(it.title || '').trim());
                    if (hasEmpty) {
                      window.alert('Please enter an Item Name for all newly added rows (or delete empty rows) before saving.');
                      return;
                    }
                    await persistAdminItems(adminItemsDraft);
                  }}
                  className="px-4 py-2 rounded-lg bg-brand-gold hover:brightness-110 text-brand-dark font-heading font-black uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Items Live</span>
                </button>
              </div>
            </div>

            {adminItemsSaved && (
              <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{adminItemsNotice || 'Items saved & synced live across the website!'}</span>
              </div>
            )}

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => setAdminItemsCategoryFilter('All')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  adminItemsCategoryFilter === 'All'
                    ? 'bg-brand-gold text-brand-dark font-black shadow'
                    : 'bg-brand-dark text-slate-300 border border-brand-light/40 hover:border-brand-gold/60'
                }`}
              >
                All Categories ({adminItemsDraft.length})
              </button>
              {allProjectCategoryNames.map((catName) => {
                const count = adminItemsDraft.filter(
                  (it) => (it.category || '').toLowerCase().trim() === catName.toLowerCase().trim()
                ).length;
                const isSelected = adminItemsCategoryFilter.toLowerCase() === catName.toLowerCase();
                return (
                  <button
                    key={`item-filter-${catName}`}
                    type="button"
                    onClick={() => setAdminItemsCategoryFilter(catName)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      isSelected
                        ? 'bg-brand-gold text-brand-dark font-black shadow'
                        : 'bg-brand-dark text-slate-300 border border-brand-light/40 hover:border-brand-gold/60'
                    }`}
                  >
                    {catName} ({count})
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              {adminItemsDraft
                .map((item, idx) => ({ item, idx }))
                .filter(({ item }) => {
                  if (adminItemsCategoryFilter === 'All') return true;
                  return (item.category || '').toLowerCase().trim() === adminItemsCategoryFilter.toLowerCase().trim();
                })
                .map(({ item, idx }) => {
                const chosenCat = item.category || allProjectCategoryNames[0] || 'Modern Home';
                const linkedProductCount = products.filter((p) => {
                  const catMatch =
                    chosenCat === 'All Categories' ||
                    (p.category || '').toLowerCase().trim() === chosenCat.toLowerCase().trim();
                  const pItem = `${p.subcategory || ''} ${p.item || ''}`.toLowerCase();
                  const titleKey = (item.title || '').toLowerCase().trim();
                  return catMatch && titleKey.length > 0 && pItem.includes(titleKey);
                }).length;

                return (
                  <div key={item.id} className="p-4 rounded-xl bg-brand-dark border border-brand-light/40 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-3">
                      <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">Item Name *</label>
                      <input
                        type="text"
                        value={item.title}
                        placeholder="e.g. Front Gate, Balcony, Spiral Stairs"
                        onChange={(e) => {
                          setAdminItemsDirty(true);
                          const next = [...adminItemsDraft];
                          next[idx] = { ...item, title: e.target.value, shopItemQuery: e.target.value };
                          setAdminItemsDraft(next);
                        }}
                        className="w-full px-2.5 py-2 rounded-lg bg-brand-navy border border-slate-700 text-white font-semibold focus:border-brand-gold focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[9px] font-mono uppercase text-brand-gold mb-1">Save Inside Category *</label>
                      <select
                        value={chosenCat}
                        onChange={(e) => {
                          setAdminItemsDirty(true);
                          const next = [...adminItemsDraft];
                          next[idx] = { ...item, category: e.target.value };
                          setAdminItemsDraft(next);
                        }}
                        className="w-full px-2.5 py-2 rounded-lg bg-brand-navy border border-brand-gold/50 text-stone-100 font-semibold focus:border-brand-gold focus:outline-none"
                      >
                        {allProjectCategoryNames.map((catName) => (
                          <option key={catName} value={catName}>{catName}</option>
                        ))}
                        <option value="All Categories">All Categories</option>
                      </select>
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-[9px] font-mono uppercase text-slate-400 mb-1">Short Description</label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => {
                          setAdminItemsDirty(true);
                          const next = [...adminItemsDraft];
                          next[idx] = { ...item, description: e.target.value };
                          setAdminItemsDraft(next);
                        }}
                        className="w-full px-2.5 py-2 rounded-lg bg-brand-navy border border-slate-700 text-white focus:border-brand-gold focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenNewProduct(
                            chosenCat === 'All Categories' ? allProjectCategoryNames[0] : chosenCat,
                            item.title
                          )
                        }
                        className="px-2.5 py-2 rounded-lg bg-brand-gold/15 hover:bg-brand-gold hover:text-brand-dark border border-brand-gold/50 text-brand-gold text-[10px] font-heading font-black uppercase tracking-wider flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                        title={`Add a new product inside ${chosenCat} → ${item.title} (${linkedProductCount} linked)`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Product ({linkedProductCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextDraft = adminItemsDraft.filter((x) => x.id !== item.id);
                          setAdminItemsDraft(nextDraft);
                          const existedLive = whatIsYourProject.some((w) =>
                            (w.subcategories || []).some((s) => s.id === item.id)
                          );
                          if (existedLive) {
                            await persistAdminItems(
                              nextDraft,
                              `Deleted "${item.title}" from ${chosenCat} & removed from live website!`
                            );
                          }
                        }}
                        className="p-2 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 cursor-pointer shrink-0"
                        title="Delete Item Permanently"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {adminItemsDraft.filter((item) =>
                adminItemsCategoryFilter === 'All'
                  ? true
                  : (item.category || '').toLowerCase().trim() === adminItemsCategoryFilter.toLowerCase().trim()
              ).length === 0 && (
                <div className="p-8 rounded-xl bg-brand-dark border border-brand-light/40 text-center space-y-2">
                  <p className="text-slate-300 font-bold">
                    No items found{adminItemsCategoryFilter !== 'All' ? ` under ${adminItemsCategoryFilter}` : ''}.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Click &quot;Add Item&quot; above to add a new item and click &quot;Save Items Live&quot;.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 3: CATALOG PRODUCTS MANAGEMENT                            */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'products' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            
            {/* Header / Controls */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-brand-light/40 pb-4">
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text"
                    placeholder="Search product or SKU..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-brand-dark border border-stone-700 rounded-lg text-xs text-stone-100 placeholder-slate-500 focus:outline-none focus:border-brand-gold"
                  />
                </div>
                <select 
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="bg-brand-dark border border-stone-700 rounded-lg px-3 py-1.5 text-xs text-stone-200 focus:outline-none focus:border-brand-gold"
                >
                  <option value="All">All Categories ({allProjectCategoryNames.length})</option>
                  {allProjectCategoryNames.map(catName => (
                    <option key={catName} value={catName}>{catName}</option>
                  ))}
                </select>
              </div>

              <button 
                onClick={() => handleOpenNewProduct()}
                className="px-4 py-2 bg-brand-gold hover:brightness-110 text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow transition"
              >
                <Plus className="w-4 h-4 text-brand-dark" />
                <span>Add New Product</span>
              </button>
            </div>

            {/* Products Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Product Name & Photo</th>
                    <th className="pb-3">Code / SKU</th>
                    <th className="pb-3">Category & Type</th>
                    <th className="pb-3">Rate / Price</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {filteredProducts.map((p: Product) => (
                    <tr key={p.id} className="hover:bg-white/5 transition">
                      <td className="py-3 flex items-center gap-3">
                        <img 
                          src={p.images?.[0] || p.frontImage || FALLBACK_IMAGE_URL} 
                          alt={p.name} 
                          onError={handleImageError}
                          className="w-12 h-12 object-cover rounded-lg border border-brand-light/50 shrink-0" 
                        />
                        <div>
                          <span className="font-heading font-bold text-stone-100 text-xs block">{p.name}</span>
                          <span className="text-[10px] text-slate-400 line-clamp-1 max-w-xs">{p.description}</span>
                        </div>
                      </td>
                      <td className="py-3 font-mono font-bold text-brand-gold">{p.productCode || p.sku}</td>
                      <td className="py-3">
                        <span className="text-[11px] text-stone-200 block font-semibold">{p.category}</span>
                        <span className="text-[10px] text-slate-400 uppercase font-mono">{p.subcategory || p.item}</span>
                      </td>
                      <td className="py-3 font-mono font-bold text-stone-100">
                        Rs. {(p.pricePerSqFt || p.price || 0).toLocaleString()} <span className="text-[10px] text-slate-400 font-normal">/ sq.ft</span>
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 bg-green-500/15 border border-green-500/30 text-green-400 rounded text-[10px] font-bold uppercase font-mono">
                          Active
                        </span>
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button 
                          onClick={() => handleOpenEditProduct(p)}
                          className="p-1.5 text-stone-400 hover:text-brand-gold inline-flex bg-white/5 rounded transition cursor-pointer"
                          title="Edit Product"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={async () => {
                            if (window.confirm(`Delete product "${p.name}"?`)) {
                              await deleteProduct(p.id);
                              addActivityLog('PRODUCT_DELETED', `Deleted product: ${p.name}`);
                            }
                          }}
                          className="p-1.5 text-stone-500 hover:text-red-400 inline-flex bg-white/5 rounded transition cursor-pointer"
                          title="Delete Product"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500 italic">No products match your search.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 3: 10 CATEGORIES DIRECTORY MANAGEMENT */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'categories' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">10 Architectural Categories</h3>
                <p className="text-slate-400 text-[11px]">Manage categories (Housing Society, Modern Home, Classical Home, Commercial, Farmhouse, etc.)</p>
              </div>
              <button 
                onClick={() => {
                  setEditingCategory(null);
                  setCategoryForm({
                    name: 'Housing Society',
                    slug: '',
                    tagline: '',
                    description: '',
                    heroImage: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
                    itemsString: 'Front Gates, Main Gates, Railing, Stair Railing, Doors'
                  });
                  setShowCategoryModal(true);
                }}
                className="px-3.5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow hover:brightness-110"
              >
                <Plus className="w-4 h-4 text-brand-dark" />
                <span>Add Category</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((cat, idx) => (
                <div key={cat.id || idx} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow flex flex-col justify-between">
                  <div>
                    <div className="h-36 relative overflow-hidden">
                      <img 
                        src={cat.heroImage || FALLBACK_IMAGE_URL} 
                        alt={cat.name} 
                        onError={handleImageError}
                        className="w-full h-full object-cover" 
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/40"></div>
                      <span className="absolute top-2 left-2 px-2 py-0.5 bg-brand-gold/90 text-brand-dark font-mono text-[9px] font-black uppercase rounded shadow">
                        #{idx + 1}
                      </span>
                      <span className="absolute bottom-2 left-3 font-heading font-black text-sm text-stone-100 uppercase">
                        {cat.name}
                      </span>
                    </div>
                    <div className="p-4 space-y-2">
                      <p className="text-[11px] text-brand-gold font-mono font-semibold">{cat.tagline}</p>
                      <p className="text-slate-400 text-[11px] line-clamp-2">{cat.description}</p>
                      <div className="pt-2 border-t border-brand-light/30 flex flex-wrap gap-1">
                        {cat.items?.map((it, i) => (
                          <span key={i} className="px-2 py-0.5 bg-white/5 border border-white/10 rounded text-[10px] text-stone-300">
                            {it}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="p-4 pt-0 border-t border-brand-light/20 flex justify-between items-center text-xs">
                    <span className="text-[10px] text-slate-500 font-mono">Slug: /{cat.slug}</span>
                    <div className="space-x-2">
                      <button 
                        onClick={() => {
                          setEditingCategory(cat);
                          setCategoryForm({
                            name: cat.name,
                            slug: cat.slug,
                            tagline: cat.tagline,
                            description: cat.description,
                            heroImage: cat.heroImage,
                            itemsString: (cat.items || []).join(', ')
                          });
                          setShowCategoryModal(true);
                        }}
                        className="p-1 text-slate-400 hover:text-brand-gold inline-flex"
                        title="Edit Category"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="p-1 text-slate-500 hover:text-red-400 inline-flex"
                        title="Delete Category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 4: QUOTE REQUESTS QUEUE */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'quotes' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Customer Quote Requests Queue</h3>
                <p className="text-slate-400 text-[11px]">Review dimensions, client contact coordinates, and issue verified cost estimates</p>
              </div>
              <span className="px-3 py-1 bg-brand-gold/10 border border-brand-gold/40 text-brand-gold font-mono font-bold rounded-lg text-xs">
                Total: {quotes.length} Requests
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Customer Info</th>
                    <th className="pb-3">Design & Category</th>
                    <th className="pb-3">Dimensions</th>
                    <th className="pb-3">Quoted Amount</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {quotes.map(q => {
                    const isEditing = editingQuoteId === q.id;
                    return (
                      <tr key={q.id} className="hover:bg-white/5 transition align-top">
                        <td className="py-3.5">
                          <p className="font-heading font-bold text-stone-100 text-xs">
                            {q.customer?.firstName} {q.customer?.lastName}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{q.customer?.phone}</p>
                          <p className="text-[10px] text-slate-500">{q.customer?.email}</p>
                          {q.customer?.address && (
                            <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{q.customer.address}</p>
                          )}
                        </td>
                        <td className="py-3.5 max-w-xs">
                          <p className="font-heading font-bold text-stone-100 text-xs">
                            {q.doorStyle || q.projectType || q.productCategory}
                          </p>
                          {q.productCode && (
                            <span className="text-[10px] text-brand-gold font-mono font-bold block">{q.productCode}</span>
                          )}
                          <p className="text-[10px] text-slate-400 leading-relaxed truncate mt-0.5">{q.notes || 'Standard specifications'}</p>
                        </td>
                        <td className="py-3.5 font-mono">
                          <p className="text-stone-100 font-bold">{q.dimensions.width}' × {q.dimensions.height}'</p>
                          <p className="text-[10px] text-slate-400">Qty: {q.dimensions.qty} Unit(s)</p>
                        </td>
                        <td className="py-3.5 font-mono font-bold text-brand-gold">
                          {isEditing ? (
                            <input 
                              type="number"
                              value={quotePriceInput}
                              onChange={(e) => setQuotePriceInput(Number(e.target.value))}
                              className="w-24 bg-brand-dark border border-brand-gold rounded px-2 py-1 text-xs text-brand-gold font-bold focus:outline-none"
                            />
                          ) : (
                            <span>Rs. {(q.estimatedPrice || 0).toLocaleString()}</span>
                          )}
                        </td>
                        <td className="py-3.5">
                          {isEditing ? (
                            <select 
                              value={quoteStatusInput}
                              onChange={(e) => setQuoteStatusInput(e.target.value)}
                              className="bg-brand-dark border border-brand-gold text-stone-200 text-xs rounded px-2 py-1 focus:outline-none"
                            >
                              <option value="Pending">Pending</option>
                              <option value="Reviewing">Reviewing</option>
                              <option value="Quoted">Quoted</option>
                              <option value="Approved">Approved</option>
                              <option value="Rejected">Rejected</option>
                            </select>
                          ) : (
                            <span className={`px-2.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                              q.status === 'Approved' ? 'bg-green-950/40 border-green-500/50 text-green-400' : 'bg-brand-gold/15 border-brand-gold/30 text-brand-gold'
                            }`}>
                              {q.status}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 text-right space-x-2">
                          {isEditing ? (
                            <div className="inline-flex gap-1">
                              <button onClick={() => handleSaveQuoteStatus(q.id)} className="p-1.5 bg-green-900/60 hover:bg-green-800 text-green-300 rounded" title="Save">
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => setEditingQuoteId(null)} className="p-1.5 bg-red-900/60 hover:bg-red-800 text-red-300 rounded" title="Cancel">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex gap-1.5">
                              <button 
                                onClick={() => setViewingQuote(q)}
                                className="px-2 py-1 bg-white/5 hover:bg-white/10 text-stone-300 rounded text-[10px] font-bold"
                              >
                                View
                              </button>
                              <button 
                                onClick={() => handleOpenEditQuote(q)}
                                className="px-2 py-1 bg-brand-gold/10 hover:bg-brand-gold hover:text-brand-dark text-brand-gold border border-brand-gold/40 rounded text-[10px] font-bold transition"
                              >
                                Edit Status
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {quotes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500 italic">No quote requests recorded.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 5: FABRICATION ORDERS */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'orders' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Recent Orders & Dispatch</h3>
                <p className="text-slate-400 text-[11px]">Track fabrication stages, customer shipments, and final site delivery</p>
              </div>
              <span className="px-3 py-1 bg-brand-gold/10 border border-brand-gold/40 text-brand-gold font-mono font-bold rounded-lg text-xs">
                Total: {orders.length} Bookings
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Order Details</th>
                    <th className="pb-3">Customer Information</th>
                    <th className="pb-3">Total Amount</th>
                    <th className="pb-3">Dispatch Status</th>
                    <th className="pb-3 text-right">Progress Workflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {orders.map(o => (
                    <tr key={o.id} className="hover:bg-white/5 transition align-top">
                      <td className="py-3.5">
                        <p className="font-mono font-bold text-brand-gold text-xs">#Order {o.id.slice(-6)}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Purchased items ({o.items?.length || 1}):</p>
                        <ul className="list-disc pl-4 text-stone-400 text-[10px] mt-1 space-y-0.5">
                          {o.items?.map((item, idx) => (
                            <li key={idx}>{item.productName} (x{item.quantity})</li>
                          ))}
                        </ul>
                      </td>
                      <td className="py-3.5">
                        <p className="font-heading font-bold text-stone-100 text-xs">{o.customerName}</p>
                        <p className="text-[10px] text-slate-400">{o.customerEmail}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{o.customerPhone || o.customer?.phone || 'N/A'}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                          {o.shippingAddress?.street}, {o.shippingAddress?.city}
                        </p>
                      </td>
                      <td className="py-3.5 font-mono font-bold text-brand-gold text-xs">
                        Rs. {(o.total || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5">
                        <span className={`px-2.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                          o.orderStatus === 'delivered' || o.orderStatus === 'shipped' 
                            ? 'bg-green-950/40 border-green-500/50 text-green-400' 
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        }`}>
                          {o.orderStatus}
                        </span>
                      </td>
                      <td className="py-3.5 text-right space-x-1.5">
                        <button 
                          onClick={() => setViewingOrder(o)}
                          className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-stone-300 rounded text-[10px] font-bold cursor-pointer"
                        >
                          Details
                        </button>
                        {o.orderStatus === 'processing' && (
                          <button 
                            onClick={async () => {
                              await updateOrderStatus(o.id, 'shipped');
                              addActivityLog('ORDER_DISPATCHED', `Marked order #${o.id.slice(-6)} as Shipped`);
                            }}
                            className="px-2.5 py-1 bg-blue-900/60 hover:bg-blue-800 text-blue-200 rounded text-[10px] font-bold cursor-pointer"
                          >
                            Ship Order
                          </button>
                        )}
                        {o.orderStatus === 'shipped' && (
                          <button 
                            onClick={async () => {
                              await updateOrderStatus(o.id, 'delivered');
                              addActivityLog('ORDER_DELIVERED', `Marked order #${o.id.slice(-6)} as Delivered`);
                            }}
                            className="px-2.5 py-1 bg-green-900/60 hover:bg-green-800 text-green-200 rounded text-[10px] font-bold cursor-pointer"
                          >
                            Mark Delivered
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-slate-500 italic">No fabrication bookings logged yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 6: CUSTOMER DESIGNS / 3D BUILDING SCANS */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'designs' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Customer Designs &amp; 3D Building Scans</h3>
                <p className="text-slate-400 text-[11px]">Live 360° 3D Fabrication Studio designs &amp; Custom Door Wizard configurations synced from Supabase</p>
              </div>
              <span className="px-3 py-1 bg-brand-gold/10 border border-brand-gold/40 text-brand-gold font-mono font-bold rounded-lg text-xs">
                Total: {savedDesigns.length + studio3DDesigns.length} Saved Designs
              </span>
            </div>

            {/* 3D Building Scanner & Fabrication Studio Saved Designs */}
            {studio3DDesigns.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-brand-gold">
                  3D Building Studio Designs ({studio3DDesigns.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {studio3DDesigns.map(sd => (
                    <div key={sd.id} className="bg-brand-dark border border-brand-gold/40 p-5 rounded-xl space-y-3 flex flex-col justify-between shadow">
                      <div>
                        <div className="flex justify-between items-center text-[10px] text-brand-gold font-mono font-bold uppercase">
                          <span>{sd.designCode}</span>
                          <span>{sd.status || 'saved'}</span>
                        </div>
                        <h4 className="font-heading font-bold text-sm text-stone-100 mt-1.5">
                          {sd.customerName || '3D Studio Customer'} {sd.customerPhone ? `• ${sd.customerPhone}` : ''}
                        </h4>
                        <div className="text-[11px] text-slate-400 space-y-1 mt-2 leading-relaxed font-sans">
                          <p><span className="text-slate-300 font-semibold">Category:</span> {sd.projectCategory || 'Custom Building'} • {sd.totalLines || sd.lines?.length || 0} lines</p>
                          <p><span className="text-slate-300 font-semibold">Measurements:</span> {(sd.totalSqFt || 0).toFixed(1)} sq.ft • {(sd.totalRunningFt || 0).toFixed(1)} r.ft</p>
                        </div>
                      </div>
                      <div className="border-t border-brand-light/30 pt-3 flex justify-between items-center">
                        <span className="text-brand-gold font-bold font-mono text-sm">
                          Rs. {(sd.estimatedTotalPKR || 0).toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm(`Delete 3D Studio design ${sd.designCode}?`)) {
                              await deleteStudio3DDesign(sd.id);
                              addActivityLog('DESIGN_3D_DELETED', `Deleted 3D Studio design: ${sd.designCode}`);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-400 bg-white/5 rounded cursor-pointer"
                          title="Delete 3D Design"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {savedDesigns.map(d => (
                <div key={d.id} className="bg-brand-dark border border-brand-light/60 p-5 rounded-xl space-y-3 flex flex-col justify-between shadow">
                  <div>
                    <div className="flex justify-between items-center text-[10px] text-brand-gold font-mono font-bold uppercase">
                      <span>Config: {d.doorType || 'Main Entry'}</span>
                      <span>#{d.id.slice(-6)}</span>
                    </div>
                    <h4 className="font-heading font-bold text-sm text-stone-100 mt-2">
                      {d.width}"W × {d.height}"H Architectural Entry
                    </h4>
                    <div className="text-[11px] text-slate-400 space-y-1 mt-2.5 leading-relaxed font-sans">
                      <p><span className="text-slate-300 font-semibold">Finish:</span> {d.finish || 'Charcoal Powder Coat'}</p>
                      <p><span className="text-slate-300 font-semibold">Glass:</span> {d.glass || 'Low-E Tempered'}</p>
                      <p><span className="text-slate-300 font-semibold">Lock & Handle:</span> {d.hardware || 'Smart Digital Multi-point'}</p>
                    </div>
                  </div>
                  <div className="border-t border-brand-light/30 pt-3 flex justify-between items-center">
                    <span className="text-brand-gold font-bold font-mono text-sm">
                      Rs. {(d.estimatedPrice || d.price || 240000).toLocaleString()}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] px-2 py-0.5 bg-brand-gold/10 border border-brand-gold/30 text-brand-gold font-bold rounded uppercase">
                        Saved Layout
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (window.confirm('Delete this saved customer design?')) {
                            await deleteCustomDesign(d.id);
                            addActivityLog('CUSTOM_DESIGN_DELETED', `Deleted custom design #${d.id.slice(-6)}`);
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-red-400 bg-white/5 rounded cursor-pointer"
                        title="Delete Design"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {savedDesigns.length === 0 && studio3DDesigns.length === 0 && (
                <div className="col-span-3 text-center py-12 text-slate-500 italic">
                  No customer 3D building scans or custom wizard configurations submitted yet.
                </div>
              )}
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 7: CUSTOMERS DATABASE */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'customers' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Customer Database & History</h3>
                <p className="text-slate-400 text-[11px]">Consolidated client records across account registrations, bookings, and inquiries</p>
              </div>
              <span className="px-3 py-1 bg-brand-gold/10 border border-brand-gold/40 text-brand-gold font-mono font-bold rounded-lg text-xs">
                Total: {customerList.length} Verified Clients
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Client Name</th>
                    <th className="pb-3">Contact Email</th>
                    <th className="pb-3">Phone</th>
                    <th className="pb-3">Site Location</th>
                    <th className="pb-3">Orders / Quotes</th>
                    <th className="pb-3">Total Value</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {customerList.map(c => (
                    <tr key={c.id} className="hover:bg-white/5 transition">
                      <td className="py-3 font-heading font-bold text-stone-100 text-xs">{c.name}</td>
                      <td className="py-3 text-slate-300 font-mono text-[11px]">{c.email}</td>
                      <td className="py-3 text-slate-400 font-mono">{c.phone}</td>
                      <td className="py-3 text-slate-400">{c.city || 'Pakistan'}</td>
                      <td className="py-3">
                        <span className="text-[11px] font-bold text-stone-200">{c.ordersCount} Orders</span> &bull; <span className="text-brand-gold">{c.quotesCount} Quotes</span>
                      </td>
                      <td className="py-3 font-mono font-bold text-brand-gold">
                        Rs. {c.totalSpent.toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        <button 
                          onClick={() => setViewingCustomer(c)}
                          className="px-2.5 py-1 bg-white/5 hover:bg-brand-gold hover:text-brand-dark text-stone-200 border border-white/10 rounded text-[10px] font-bold transition cursor-pointer"
                        >
                          View History
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 4: SERVICES MANAGEMENT (ADD / EDIT / DELETE — LIVE WEBSITE SYNC) */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'services' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-3">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100 flex items-center gap-2">
                  <span>4. Fabrication Services Management</span>
                  <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                    {services.length} Live
                  </span>
                </h3>
                <p className="text-slate-400 text-[11px]">
                  Every service you add, edit, or delete here updates live on both the Homepage Services section and <code className="text-brand-gold">/services</code>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/services"
                  target="_blank"
                  className="px-3 py-2 bg-white/5 hover:bg-white/10 text-stone-200 border border-brand-light/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5 text-brand-gold" />
                  <span>Preview Live Services</span>
                </Link>
                <button 
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setServiceForm({
                      title: '',
                      icon: 'DoorClosed',
                      image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
                      description: '',
                      featuresString: 'CNC Laser Cut Precision, Automation Motor Ready, Anti-Corrosion Zinc Undercoat, 10-Year Structural Integrity'
                    });
                    setShowServiceModal(true);
                  }}
                  className="px-3.5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow hover:brightness-110"
                >
                  <Plus className="w-4 h-4 text-brand-dark" />
                  <span>Add Fabrication Service</span>
                </button>
              </div>
            </div>

            {serviceNotice && (
              <div className="px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {serviceNotice}
                </span>
                <button type="button" onClick={() => setServiceNotice('')} className="text-emerald-200 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {services.length === 0 ? (
              <div className="bg-brand-dark border border-dashed border-brand-light/50 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-heading font-bold text-stone-200 uppercase">No Fabrication Services Yet</p>
                <p className="text-xs text-slate-400">Click &quot;Add Fabrication Service&quot; above to publish your first service to the website.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {services.map((serv, idx) => (
                  <div key={serv.id} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow flex flex-col justify-between">
                    <div>
                      <div className="h-40 relative overflow-hidden">
                        <img 
                          src={serv.image || FALLBACK_IMAGE_URL} 
                          alt={serv.title} 
                          onError={handleImageError}
                          className="w-full h-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/30"></div>
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 bg-brand-dark/90 border border-brand-gold/40 text-brand-gold font-mono text-[9px] font-bold uppercase rounded">
                          SERVICE {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-black/70 border border-brand-gold/40 text-brand-gold font-mono text-[9px] font-bold uppercase rounded">
                          {serv.icon || 'Fabrication'}
                        </span>
                      </div>
                      <div className="p-4 space-y-2">
                        <h4 className="font-heading font-bold text-sm text-stone-100">{serv.title}</h4>
                        <p className="text-slate-400 text-[11px] line-clamp-2 leading-relaxed">{serv.description}</p>
                        <div className="pt-2 border-t border-brand-light/30 space-y-1">
                          {serv.features?.slice(0, 3).map((feat, i) => (
                            <div key={i} className="flex items-center gap-1.5 text-[10px] text-slate-300">
                              <CheckCircle2 className="w-3 h-3 text-brand-gold shrink-0" />
                              <span className="truncate">{feat}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="p-4 pt-3 border-t border-brand-light/20 flex justify-end items-center gap-2">
                      <button 
                        type="button"
                        onClick={() => {
                          setEditingService(serv);
                          setServiceForm({
                            title: serv.title,
                            icon: serv.icon || 'DoorClosed',
                            image: serv.image || '',
                            description: serv.description,
                            featuresString: (serv.features || []).join(', ')
                          });
                          setShowServiceModal(true);
                        }}
                        className="px-2.5 py-1 text-slate-300 hover:text-brand-gold inline-flex items-center gap-1 bg-white/5 rounded cursor-pointer text-[10px] font-bold"
                        title="Edit Service"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button 
                        type="button"
                        onClick={() => handleDeleteService(serv.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 inline-flex bg-white/5 rounded cursor-pointer"
                        title="Delete Service"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 5: COMPLETE PROJECTS MANAGEMENT (LIVE HOMEPAGE SYNC) */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'completed_projects' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-3">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100 flex items-center gap-2">
                  <span>5. Complete Projects Management</span>
                  <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                    {projectShowcases.length} Projects
                  </span>
                </h3>
                <p className="text-slate-400 text-[11px]">
                  Manage Completed &amp; Ongoing site execution projects shown directly under Services on the Homepage.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/#completed-projects"
                  target="_blank"
                  className="px-3 py-2 bg-white/5 hover:bg-white/10 text-stone-200 border border-brand-light/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5 text-brand-gold" />
                  <span>Preview on Homepage</span>
                </Link>
                <button
                  type="button"
                  onClick={handleOpenAddShowcase}
                  className="px-3.5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow hover:brightness-110"
                >
                  <Plus className="w-4 h-4 text-brand-dark" />
                  <span>Add Complete Project</span>
                </button>
              </div>
            </div>

            {showcaseNotice && (
              <div className="px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {showcaseNotice}
                </span>
                <button type="button" onClick={() => setShowcaseNotice('')} className="text-emerald-200 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Status Filter Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {([
                { key: 'all', label: `All (${projectShowcases.length})` },
                { key: 'completed', label: `Completed (${projectShowcases.filter(p => p.status === 'completed').length})` },
                { key: 'ongoing', label: `Ongoing (${projectShowcases.filter(p => p.status === 'ongoing').length})` },
              ] as const).map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCompletedProjectStatusFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold uppercase tracking-wider border transition cursor-pointer ${
                    completedProjectStatusFilter === tab.key
                      ? 'bg-brand-gold text-brand-dark border-brand-gold'
                      : 'bg-brand-dark text-stone-300 border-brand-light/50 hover:border-brand-gold/50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {projectShowcases.filter(p => completedProjectStatusFilter === 'all' || p.status === completedProjectStatusFilter).length === 0 ? (
              <div className="bg-brand-dark border border-dashed border-brand-light/50 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-heading font-bold text-stone-200 uppercase">No Projects In This Filter</p>
                <p className="text-xs text-slate-400">Click &quot;Add Complete Project&quot; to publish a new site handover to your homepage.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projectShowcases
                  .filter(p => completedProjectStatusFilter === 'all' || p.status === completedProjectStatusFilter)
                  .map(item => {
                    const scopeTags = String(item.deliverables || '')
                      .split(',')
                      .map(s => s.trim())
                      .filter(Boolean);
                    return (
                      <div key={item.id} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow flex flex-col justify-between">
                        <div>
                          <div className="h-44 relative overflow-hidden bg-black">
                            <img
                              src={item.image || FALLBACK_IMAGE_URL}
                              alt={item.title}
                              onError={handleImageError}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/30"></div>
                            <span className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded font-mono text-[9px] font-bold uppercase border ${
                              item.status === 'completed'
                                ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
                                : 'bg-amber-950/90 text-amber-300 border-amber-500/40'
                            }`}>
                              {item.statusLabel || (item.status === 'completed' ? 'Completed' : 'Ongoing')}
                            </span>
                            {item.category && (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-black/75 border border-brand-gold/40 text-brand-gold font-mono text-[9px] font-bold uppercase rounded">
                                {item.category}
                              </span>
                            )}
                            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono">
                              <span className="text-brand-gold font-bold flex items-center gap-1 truncate">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">{item.location}</span>
                              </span>
                              <span className="bg-black/70 px-2 py-0.5 rounded text-stone-300 border border-white/10 shrink-0">
                                {item.clientType}
                              </span>
                            </div>
                          </div>
                          <div className="p-4 space-y-2.5">
                            <h4 className="font-heading font-bold text-sm text-stone-100 uppercase leading-snug">{item.title}</h4>
                            {scopeTags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {scopeTags.slice(0, 4).map((tag, idx) => (
                                  <span key={idx} className="bg-black/60 border border-brand-gold/30 px-2 py-0.5 rounded text-[10px] font-mono text-stone-200">
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="p-4 pt-3 border-t border-brand-light/20 flex justify-end items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditShowcase(item)}
                            className="px-2.5 py-1 text-slate-300 hover:text-brand-gold inline-flex items-center gap-1 bg-white/5 rounded cursor-pointer text-[10px] font-bold"
                            title="Edit Complete Project"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteShowcase(item.id)}
                            className="p-1.5 text-slate-500 hover:text-red-400 inline-flex bg-white/5 rounded cursor-pointer"
                            title="Delete Complete Project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 9: PROJECTS / CASE STUDIES CMS (/projects & /projects/:slug) */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'projects' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            
            {/* Header & Add Project Trigger */}
            <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-4">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
                  <span>Projects & Architectural Case Studies</span>
                  <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                    {projects.length} Case Studies
                  </span>
                </h3>
                <p className="text-slate-400 text-[11px]">
                  Manage client site installations, technical engineering specifications, deliverables, and full case study articles for <code className="text-brand-gold">/projects</code>.
                </p>
              </div>

              <button 
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setProjectForm({
                    title: '',
                    slug: '',
                    category: 'Main Gates',
                    shortDescription: '',
                    projectType: 'Residential Luxury Villa',
                    clientType: 'Private Residence',
                    duration: '14 Days',
                    materials: 'Grade A Mild Steel, CNC Laser Cut Sheet, Electrostatic Powder Coat',
                    services: 'CAD Custom Design, CNC Laser Cutting, Structural Welding, On-Site Installation',
                    location: 'Islamabad, Pakistan',
                    completedDate: '2026',
                    featured: true,
                    displayOrder: 0,
                    status: 'Completed',
                    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
                    galleryImages: [
                      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
                      'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80',
                      'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
                      'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80'
                    ],
                    description: 'Custom fabricated heavy-duty architectural entrance with CNC fiber laser cut patterns and oven-baked powder coating.',
                    steelGrade: 'Grade A Structural Mild Carbon Steel',
                    gauge: '14-Gauge (2.0mm) & 12-Gauge (2.5mm)',
                    finish: 'Matte Black Electrostatic Powder Coating',
                    automation: 'Italian Heavy-Duty 800KG Sliding Motor',
                    span: '14ft Width × 7.5ft Height',
                    deliverablesString: 'Main Grand Entrance Gate, Boundary Wall Grills, Balcony Safety Railings, Laser Foundation Anchoring'
                  });
                  setShowProjectModal(true);
                }}
                className="px-4 py-2.5 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg hover:brightness-110 shrink-0"
              >
                <Plus className="w-4 h-4 text-brand-dark" />
                <span>Add New Project</span>
              </button>
            </div>

            {/* Search and Category + Status Filter Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-brand-dark p-3 rounded-lg border border-brand-light/40">
              <div className="relative w-full sm:w-80">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={portfolioSearch}
                  onChange={(e) => setPortfolioSearch(e.target.value)}
                  placeholder="Search projects by title, location, category..."
                  className="w-full bg-brand-navy border border-stone-700 rounded-md pl-9 pr-3 py-1.5 text-stone-200 text-xs focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <span className="text-slate-400 text-[11px] font-bold uppercase shrink-0">Filter:</span>
                
                {/* Status Filter */}
                <select
                  value={portfolioStatusFilter}
                  onChange={(e) => setPortfolioStatusFilter(e.target.value)}
                  className="bg-brand-navy border border-stone-700 rounded-md px-3 py-1.5 text-stone-200 text-xs focus:outline-none focus:border-brand-gold font-bold"
                >
                  <option value="All">All Statuses</option>
                  <option value="Completed">Completed</option>
                  <option value="In Progress">In Progress</option>
                </select>

                {/* Category Filter */}
                <select
                  value={portfolioCategoryFilter}
                  onChange={(e) => setPortfolioCategoryFilter(e.target.value)}
                  className="bg-brand-navy border border-stone-700 rounded-md px-3 py-1.5 text-stone-200 text-xs focus:outline-none focus:border-brand-gold font-bold"
                >
                  <option value="All">All Categories ({projects.length})</option>
                  {['Main Gates', 'Steel Doors', 'Grills', 'Railings', 'Staircases', 'Steel Windows', 'Custom Fabrication', 'Commercial', 'Modern Home', 'Classical Home'].map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Projects Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {projects
                .filter(p => {
                  const s = portfolioSearch.toLowerCase();
                  const matchesSearch = !s || 
                    p.title.toLowerCase().includes(s) || 
                    (p.location && p.location.toLowerCase().includes(s)) ||
                    p.category.toLowerCase().includes(s);
                  const matchesCat = portfolioCategoryFilter === 'All' || 
                    p.category.toLowerCase() === portfolioCategoryFilter.toLowerCase() ||
                    p.category.toLowerCase().includes(portfolioCategoryFilter.toLowerCase());
                  const matchesStatus = portfolioStatusFilter === 'All' ||
                    (p.status && p.status.toLowerCase() === portfolioStatusFilter.toLowerCase());
                  return matchesSearch && matchesCat && matchesStatus;
                })
                .map(proj => (
                  <div key={proj.id} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow-xl flex flex-col justify-between group hover:border-brand-gold/60 transition-all duration-300">
                    <div>
                      {/* Image Thumbnail with Featured & Status Badge */}
                      <div className="h-44 relative overflow-hidden bg-black">
                        <img 
                          src={proj.image || (proj as any).coverImage || FALLBACK_IMAGE_URL} 
                          alt={proj.title} 
                          onError={handleImageError}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/30"></div>
                        
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                          <span className="px-2 py-0.5 bg-black/80 border border-brand-gold/50 text-brand-gold font-mono text-[9px] font-bold uppercase rounded">
                            {proj.category}
                          </span>
                        </div>

                        <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                          {proj.status?.toLowerCase() === 'in progress' && (
                            <span className="px-2 py-0.5 font-mono text-[9px] font-black uppercase rounded shadow bg-amber-500 text-black">
                              IN PROGRESS
                            </span>
                          )}
                          {proj.featured && (
                            <span className="px-2 py-0.5 bg-brand-gold text-brand-dark font-mono text-[9px] font-black uppercase rounded shadow">
                              ★
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <h4 className="font-heading font-black text-sm text-stone-100 group-hover:text-brand-gold transition-colors line-clamp-1">
                          {proj.title}
                        </h4>
                        
                        <p className="text-[10px] text-brand-gold font-mono">
                          {proj.projectType || 'Residential Project'} • {proj.clientType || 'Private Residence'}
                        </p>

                        <p className="text-slate-400 text-[11px] line-clamp-2 leading-relaxed">
                          {proj.shortDescription || proj.description}
                        </p>

                        <div className="pt-2 flex items-center justify-between text-[10px] text-slate-400 font-mono border-t border-brand-light/20">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-brand-gold" />
                            {proj.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-brand-gold" />
                            {proj.completedDate}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions Toolbar */}
                    <div className="p-4 pt-0 border-t border-brand-light/20 flex justify-between items-center gap-2 mt-2">
                      <span className="text-[10px] font-mono text-slate-500">
                        {proj.galleryImages?.length || 1} Photos
                      </span>

                      <div className="flex items-center gap-2">
                        <button 
                          type="button"
                          onClick={() => {
                            setEditingProject(proj);
                            const gallery = proj.galleryImages && proj.galleryImages.length > 0
                              ? proj.galleryImages
                              : [proj.image || (proj as any).coverImage || ''];

                            setProjectForm({
                              title: proj.title,
                              slug: proj.slug || '',
                              category: proj.category,
                              shortDescription: proj.shortDescription || '',
                              projectType: proj.projectType || 'Residential Luxury Villa',
                              clientType: proj.clientType || 'Private Residence',
                              duration: proj.duration || '14 Days',
                              materials: proj.materials || 'Grade A Mild Steel, CNC Laser Cut Sheet, Electrostatic Powder Coat',
                              services: proj.services || 'CAD Custom Design, CNC Laser Cutting, Structural Welding, On-Site Installation',
                              location: proj.location || 'Islamabad, Pakistan',
                              completedDate: proj.completedDate || '2026',
                              featured: Boolean(proj.featured),
                              displayOrder: proj.displayOrder || 0,
                              status: proj.status || 'Completed',
                              image: proj.image || (proj as any).coverImage || gallery[0],
                              galleryImages: gallery,
                              description: proj.description || '',
                              steelGrade: proj.specs?.steelGrade || 'Grade A Structural Mild Carbon Steel',
                              gauge: proj.specs?.gauge || '14-Gauge (2.0mm) & 12-Gauge (2.5mm)',
                              finish: proj.specs?.finish || 'Matte Black Electrostatic Powder Coating',
                              automation: proj.specs?.automation || 'Italian Heavy-Duty 800KG Sliding Motor',
                              span: proj.specs?.span || '14ft Width × 7.5ft Height',
                              deliverablesString: (proj.deliverables || []).join(', ') || 'Main Grand Entrance Gate, Boundary Wall Grills, Balcony Safety Railings'
                            });
                            setShowProjectModal(true);
                          }}
                          className="px-2.5 py-1 text-slate-300 hover:text-brand-gold bg-white/5 hover:bg-brand-gold/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition"
                          title="Edit Project"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button 
                          type="button"
                          onClick={() => handleDeleteProject(proj.id)}
                          className="px-2 py-1 text-slate-400 hover:text-red-400 bg-white/5 hover:bg-red-500/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition"
                          title="Delete Project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>

          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB: WHAT'S YOUR PROJECT SHOWCASE */}
        {/* ------------------------------------------------------------- */}
        {/* ------------------------------------------------------------- */}
        {/* TAB: WHAT'S YOUR PROJECT (INDEPENDENT CATEGORY & DESIGN CMS)  */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'showcase' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            {/* TIER 3: DESIGNS UNDER SELECTED SUBCATEGORY */}
            {managingDesignsCategory && managingSubcategory ? (
              <div className="space-y-6">
                {/* Breadcrumb Navigation */}
                <div className="flex items-center gap-2 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => { setManagingDesignsCategory(null); setManagingSubcategory(null); }}
                    className="text-slate-400 hover:text-brand-gold cursor-pointer"
                  >
                    Categories
                  </button>
                  <span className="text-slate-600">/</span>
                  <button
                    type="button"
                    onClick={() => setManagingSubcategory(null)}
                    className="text-slate-400 hover:text-brand-gold cursor-pointer"
                  >
                    {managingDesignsCategory.category}
                  </button>
                  <span className="text-slate-600">/</span>
                  <span className="text-brand-gold font-bold">{managingSubcategory.title} (Designs)</span>
                </div>

                {/* Header & Controls */}
                <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-4">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setManagingSubcategory(null)}
                      className="text-xs text-brand-gold hover:underline font-bold flex items-center gap-1 cursor-pointer mb-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Subcategories</span>
                    </button>
                    <h3 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-brand-gold" />
                      <span>Subcategory: {managingSubcategory.title} — Uploaded Designs</span>
                      <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                        {managingSubcategory.designs?.length || 0} Designs
                      </span>
                    </h3>
                    <p className="text-slate-400 text-[11px]">
                      Manage designs under {managingDesignsCategory.category} &gt; {managingSubcategory.title}. Each design supports custom dimensions, rate per sq.ft, specifications, and direct WhatsApp ordering without a Cart Page.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenAddDesign}
                      className="px-4 py-2 bg-brand-gold hover:brightness-110 text-brand-dark rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-brand-dark" />
                      <span>Add New Design</span>
                    </button>

                    <Link
                      to={`/what-is-your-project/${encodeURIComponent(managingDesignsCategory.category)}/${encodeURIComponent(managingSubcategory.title)}`}
                      target="_blank"
                      className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-stone-200 border border-brand-light/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5 text-brand-gold" />
                      <span>Preview On Website</span>
                    </Link>
                  </div>
                </div>

                {/* Subcategory Summary Banner */}
                <div className="bg-brand-dark border border-brand-light/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={managingSubcategory.image || FALLBACK_IMAGE_URL}
                      alt={managingSubcategory.title}
                      className="w-14 h-14 object-cover rounded-lg border border-brand-gold/40 shrink-0"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono uppercase bg-brand-gold/20 text-brand-gold px-2 py-0.5 rounded border border-brand-gold/40">
                          {managingDesignsCategory.category}
                        </span>
                        <h4 className="font-heading font-bold text-sm text-stone-100 uppercase">
                          {managingSubcategory.title}
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {managingSubcategory.description || `Collection of high tensile ${managingSubcategory.title} fabrications.`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenEditSubcategory(managingSubcategory)}
                    className="px-3 py-1.5 bg-white/5 hover:bg-brand-gold/10 text-slate-300 hover:text-brand-gold border border-brand-light/40 rounded text-xs font-bold transition flex items-center gap-1 self-start sm:self-center cursor-pointer"
                  >
                    <Edit className="w-3 h-3" />
                    <span>Edit Subcategory</span>
                  </button>
                </div>

                {/* Designs Grid */}
                {(!managingSubcategory.designs || managingSubcategory.designs.length === 0) ? (
                  <div className="bg-brand-dark border border-brand-light/40 rounded-xl p-10 text-center space-y-3">
                    <Layers className="w-10 h-10 mx-auto text-slate-500" />
                    <h4 className="font-heading font-bold text-stone-200 uppercase text-sm">
                      No Designs Added Under {managingSubcategory.title}
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Click the &quot;Add New Design&quot; button above to upload designs with specific photos, rates, product codes, and specifications.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenAddDesign}
                      className="btn-gold text-xs py-2 px-4 font-bold cursor-pointer"
                    >
                      + Add First Design
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {managingSubcategory.designs.map((design) => (
                      <div 
                        key={design.id}
                        className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow-xl flex flex-col justify-between group hover:border-brand-gold/60 transition-all duration-300"
                      >
                        <div>
                          {/* Design Image Box */}
                          <div className="h-40 relative overflow-hidden bg-black group/img">
                            <img
                              src={design.image || FALLBACK_IMAGE_URL}
                              alt={design.title}
                              onError={handleImageError}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/40" />

                            <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1">
                              <span className="px-2 py-0.5 font-mono text-[9px] font-bold rounded shadow bg-black/80 text-brand-gold border border-brand-gold/30">
                                {design.itemType || managingSubcategory.title}
                              </span>
                              <span className="px-2 py-0.5 font-mono text-[9px] font-bold rounded shadow bg-emerald-950/80 text-emerald-400 border border-emerald-500/30">
                                Rs. {Number(design.pricePerSqFt || 2500).toLocaleString()}/sq.ft
                              </span>
                            </div>

                            {/* Image Replacement Overlay */}
                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/img:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2">
                              <label className="px-3 py-1.5 bg-brand-gold text-brand-dark rounded text-[11px] font-bold cursor-pointer hover:brightness-110 flex items-center gap-1 shadow">
                                <Upload className="w-3.5 h-3.5" />
                                <span>Replace Image</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file && managingDesignsCategory) {
                                      try {
                                        const dataUrl = await compressAdminImageFile(file);
                                        if (dataUrl) {
                                          await updateProjectDesign(managingDesignsCategory.id, {
                                            ...design,
                                            image: dataUrl
                                          }, managingSubcategory.id);
                                          const refreshed = whatIsYourProject.find(w => w.id === managingDesignsCategory.id || w.category.toLowerCase() === managingDesignsCategory.category.toLowerCase());
                                          if (refreshed) {
                                            setManagingDesignsCategory(refreshed);
                                            const sub = refreshed.subcategories?.find(s => s.id === managingSubcategory.id);
                                            if (sub) setManagingSubcategory(sub);
                                          }
                                        }
                                      } catch {
                                        // ignore invalid file
                                      }
                                    }
                                  }}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>

                          {/* Design Details */}
                          <div className="p-3.5 space-y-2">
                            <div>
                              <h4 className="font-heading font-black text-xs uppercase text-stone-100 group-hover:text-brand-gold transition-colors line-clamp-1">
                                {design.title}
                              </h4>
                              <p className="text-[10px] text-slate-400 font-sans line-clamp-2 mt-0.5 leading-snug">
                                {design.description || 'Custom steel fabrication design.'}
                              </p>
                            </div>

                            <div className="bg-black/60 border border-brand-light/30 p-2 rounded text-[10px] space-y-0.5 font-mono">
                              <div className="flex items-center justify-between text-stone-300">
                                <span className="text-brand-gold">Product Code:</span>
                                <span className="text-slate-200">{design.productCode || design.associatedProductCode || 'MSF-001'}</span>
                              </div>
                              {design.gaugeSpec && (
                                <div className="flex items-center justify-between text-stone-300">
                                  <span className="text-brand-gold">Gauge:</span>
                                  <span className="text-slate-300 truncate max-w-[65%]">{design.gaugeSpec}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Actions Toolbar */}
                        <div className="p-3 pt-0 border-t border-brand-light/20 flex justify-between items-center gap-2 mt-2">
                          <Link
                            to={`/what-is-your-project/${encodeURIComponent(managingDesignsCategory.category)}/${encodeURIComponent(managingSubcategory.title)}/${encodeURIComponent(design.id)}`}
                            target="_blank"
                            className="text-[10px] font-bold text-brand-gold hover:underline flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </Link>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditDesign(design)}
                              className="px-2.5 py-1 text-slate-300 hover:text-brand-gold bg-white/5 hover:bg-brand-gold/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs font-bold"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteDesign(design.id, design.title)}
                              className="px-2 py-1 text-slate-400 hover:text-red-400 bg-white/5 hover:bg-red-500/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs"
                              title="Delete design"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : managingDesignsCategory ? (
              /* TIER 2: SUBCATEGORIES UNDER SELECTED MAIN CATEGORY */
              <div className="space-y-6">
                {/* Breadcrumb Navigation */}
                <div className="flex items-center gap-2 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setManagingDesignsCategory(null)}
                    className="text-slate-400 hover:text-brand-gold cursor-pointer"
                  >
                    Categories
                  </button>
                  <span className="text-slate-600">/</span>
                  <span className="text-brand-gold font-bold">{managingDesignsCategory.category} (Subcategories)</span>
                </div>

                {/* Header & Controls */}
                <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-4">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setManagingDesignsCategory(null)}
                      className="text-xs text-brand-gold hover:underline font-bold flex items-center gap-1 cursor-pointer mb-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to All Categories</span>
                    </button>
                    <h3 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-brand-gold" />
                      <span>Category: {managingDesignsCategory.category} — Subcategories</span>
                      <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                        {managingDesignsCategory.subcategories?.length || 0} Subcategories
                      </span>
                    </h3>
                    <p className="text-slate-400 text-[11px]">
                      Manage subcategories under {managingDesignsCategory.category} (e.g. Front Gate, Balcony, Spiral Stairs). Each subcategory has its own uploaded image and designs.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenAddSubcategory}
                      className="px-4 py-2 bg-brand-gold hover:brightness-110 text-brand-dark rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-brand-dark" />
                      <span>Add Subcategory</span>
                    </button>

                    <Link
                      to={`/what-is-your-project/${encodeURIComponent(managingDesignsCategory.category)}`}
                      target="_blank"
                      className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-stone-200 border border-brand-light/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5 text-brand-gold" />
                      <span>Preview On Website</span>
                    </Link>
                  </div>
                </div>

                {/* Category Info Strip */}
                <div className="bg-brand-dark border border-brand-light/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={managingDesignsCategory.image || FALLBACK_IMAGE_URL}
                      alt={managingDesignsCategory.category}
                      className="w-14 h-14 object-cover rounded-lg border border-brand-gold/40 shrink-0"
                    />
                    <div>
                      <h4 className="font-heading font-bold text-sm text-stone-100 uppercase">
                        {managingDesignsCategory.title}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {managingDesignsCategory.tagline}
                      </p>
                      <div className="flex items-center gap-3 text-[10px] font-mono text-stone-300 mt-1">
                        <span>Gauge: <strong className="text-brand-gold">{managingDesignsCategory.gaugeSpec || '14-Gauge'}</strong></span>
                        <span>•</span>
                        <span>Finish: <strong className="text-brand-gold">{managingDesignsCategory.finishSpec || 'Powder Coat'}</strong></span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenEditWip(managingDesignsCategory)}
                    className="px-3 py-1.5 bg-white/5 hover:bg-brand-gold/10 text-slate-300 hover:text-brand-gold border border-brand-light/40 rounded text-xs font-bold transition flex items-center gap-1 self-start sm:self-center cursor-pointer"
                  >
                    <Edit className="w-3 h-3" />
                    <span>Edit Category Details</span>
                  </button>
                </div>

                {/* Subcategories Grid */}
                {(!managingDesignsCategory.subcategories || managingDesignsCategory.subcategories.length === 0) ? (
                  <div className="bg-brand-dark border border-brand-light/40 rounded-xl p-10 text-center space-y-3">
                    <Layers className="w-10 h-10 mx-auto text-slate-500" />
                    <h4 className="font-heading font-bold text-stone-200 uppercase text-sm">
                      No Subcategories Added Under {managingDesignsCategory.category}
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Click the &quot;Add Subcategory&quot; button above to create subcategories such as Front Gate, Spiral Stairs, Balcony Railings, etc.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenAddSubcategory}
                      className="btn-gold text-xs py-2 px-4 font-bold cursor-pointer"
                    >
                      + Add First Subcategory
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {managingDesignsCategory.subcategories.map((subcat) => {
                      const designsCount = subcat.designs?.length || 0;
                      return (
                        <div
                          key={subcat.id}
                          className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow-xl flex flex-col justify-between group hover:border-brand-gold/60 transition-all duration-300"
                        >
                          <div>
                            {/* Subcategory Image Box */}
                            <div className="h-40 relative overflow-hidden bg-black group/img">
                              <img
                                src={subcat.image || managingDesignsCategory.image || FALLBACK_IMAGE_URL}
                                alt={subcat.title}
                                onError={handleImageError}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/40" />

                              <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1">
                                <span className="px-2 py-0.5 font-mono text-[9px] font-bold rounded shadow bg-brand-gold text-brand-dark">
                                  Subcategory #{subcat.displayOrder || 1}
                                </span>
                                <span className="px-1.5 py-0.5 font-mono text-[9px] font-bold rounded shadow bg-black/80 text-brand-gold border border-brand-gold/30">
                                  {designsCount} Designs
                                </span>
                              </div>

                              {/* Image Upload Overlay */}
                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/img:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2">
                                <label className="px-3 py-1.5 bg-brand-gold text-brand-dark rounded text-[11px] font-bold cursor-pointer hover:brightness-110 flex items-center gap-1 shadow">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{subcat.image ? 'Replace Image' : 'Upload Image'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleSubcategoryImageUpload(subcat, file);
                                    }}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            </div>

                            {/* Subcategory Content */}
                            <div className="p-3.5 space-y-2">
                              <div>
                                <h4 className="font-heading font-black text-xs uppercase text-stone-100 group-hover:text-brand-gold transition-colors line-clamp-1">
                                  {subcat.title}
                                </h4>
                                <p className="text-[10px] text-slate-400 font-sans line-clamp-2 mt-0.5 leading-snug">
                                  {subcat.description || `Fabricated ${subcat.title} solutions for ${managingDesignsCategory.category}.`}
                                </p>
                              </div>

                              {/* Drill down to Designs */}
                              <button
                                type="button"
                                onClick={() => handleOpenManageSubcategoryDesigns(subcat)}
                                className="w-full mt-2 py-1.5 px-3 bg-brand-gold/15 hover:bg-brand-gold text-brand-gold hover:text-brand-dark border border-brand-gold/40 rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition shadow cursor-pointer"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Manage Designs ({designsCount})</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Toolbar */}
                          <div className="p-3 pt-0 border-t border-brand-light/20 flex justify-between items-center gap-2 mt-2">
                            <Link
                              to={`/what-is-your-project/${encodeURIComponent(managingDesignsCategory.category)}/${encodeURIComponent(subcat.title)}`}
                              target="_blank"
                              className="text-[10px] font-bold text-brand-gold hover:underline flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Preview</span>
                            </Link>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditSubcategory(subcat)}
                                className="px-2.5 py-1 text-slate-300 hover:text-brand-gold bg-white/5 hover:bg-brand-gold/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs font-bold"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteSubcategory(subcat.id, subcat.title)}
                                className="px-2 py-1 text-slate-400 hover:text-red-400 bg-white/5 hover:bg-red-500/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs"
                                title="Delete subcategory"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* TIER 1: MAIN PROJECT CATEGORIES */
              <>
                {/* Header & Controls */}
                <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-4">
                  <div>
                    <h3 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-brand-gold" />
                      <span>What&apos;s Your Project — Main Categories</span>
                      <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                        3-Tier Hierarchy ({whatIsYourProject.length} Categories)
                      </span>
                    </h3>
                    <p className="text-slate-400 text-[11px]">
                      Manage Main Categories, Subcategories, and Designs for &quot;What Is Your Project?&quot;. Upload separate images and manage content at each level.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenAddWip}
                      className="px-4 py-2 bg-brand-gold hover:brightness-110 text-brand-dark rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-brand-dark" />
                      <span>Add New Project Category</span>
                    </button>

                    <Link
                      to="/what-is-your-project"
                      target="_blank"
                      className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-stone-200 border border-brand-light/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5 text-brand-gold" />
                      <span>View Public Flow</span>
                    </Link>
                  </div>
                </div>

                {/* Categories Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                  {whatIsYourProject.map((item) => {
                    const subcatCount = item.subcategories?.length || 0;
                    const totalDesignsCount = item.subcategories
                      ? item.subcategories.reduce((acc, sub) => acc + (sub.designs?.length || 0), 0)
                      : (item.designs?.length || 0);

                    return (
                      <div key={item.id || item.category} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow-xl flex flex-col justify-between group hover:border-brand-gold/60 transition-all duration-300">
                        <div>
                          {/* Category Image Box */}
                          <div className="h-40 relative overflow-hidden bg-black group/img">
                            <img 
                              src={item.image || FALLBACK_IMAGE_URL} 
                              alt={item.category} 
                              onError={handleImageError}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/40" />
                            
                            {/* Top Badges */}
                            <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1">
                              <span className="px-2 py-0.5 font-mono text-[9px] font-black uppercase rounded shadow bg-brand-gold text-brand-dark truncate max-w-[65%]">
                                {item.category}
                              </span>
                              <span className="px-1.5 py-0.5 font-mono text-[9px] font-bold rounded shadow bg-black/80 text-brand-gold border border-brand-gold/30 shrink-0">
                                {subcatCount} Subcats
                              </span>
                            </div>

                            {/* Image Upload Overlay Button */}
                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/img:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2">
                              <label className="px-3 py-1.5 bg-brand-gold text-brand-dark rounded text-[11px] font-bold cursor-pointer hover:brightness-110 flex items-center gap-1 shadow">
                                <Upload className="w-3.5 h-3.5" />
                                <span>{item.image ? 'Replace Image' : 'Upload Image'}</span>
                                <input 
                                  type="file" 
                                  accept="image/*" 
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleWipImageUpload(item, file);
                                  }} 
                                  className="hidden" 
                                />
                              </label>
                              {item.image && (
                                <button 
                                  type="button" 
                                  onClick={() => handleWipImageRemove(item)}
                                  className="px-2.5 py-1 bg-red-600/80 hover:bg-red-600 text-white rounded text-[10px] font-bold transition cursor-pointer"
                                >
                                  Remove Image
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Content Details */}
                          <div className="p-3.5 space-y-2">
                            <div>
                              <h4 className="font-heading font-black text-xs uppercase text-stone-100 group-hover:text-brand-gold transition-colors line-clamp-1">
                                {item.title}
                              </h4>
                              <p className="text-[10px] text-slate-400 font-sans line-clamp-2 mt-0.5 leading-snug">
                                {item.tagline}
                              </p>
                            </div>

                            <div className="bg-black/60 border border-brand-light/30 p-2 rounded text-[10px] space-y-0.5 font-mono">
                              <div className="flex items-center justify-between text-stone-300">
                                <span className="text-brand-gold">Subcategories:</span>
                                <span className="text-slate-200">{subcatCount} subcategories</span>
                              </div>
                              <div className="flex items-center justify-between text-stone-300">
                                <span className="text-brand-gold">Total Designs:</span>
                                <span className="text-slate-200">{totalDesignsCount} designs</span>
                              </div>
                            </div>

                            {/* Drill down to Subcategories Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenManageCategory(item)}
                              className="w-full mt-2 py-1.5 px-3 bg-brand-gold/15 hover:bg-brand-gold text-brand-gold hover:text-brand-dark border border-brand-gold/40 rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition shadow cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span>Manage Subcategories ({subcatCount})</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Actions Toolbar */}
                        <div className="p-3 pt-0 border-t border-brand-light/20 flex justify-between items-center gap-2 mt-2">
                          <Link
                            to={`/what-is-your-project/${encodeURIComponent(item.category)}`}
                            target="_blank"
                            className="text-[10px] font-bold text-brand-gold hover:underline flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </Link>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditWip(item)}
                              className="px-2.5 py-1 text-slate-300 hover:text-brand-gold bg-white/5 hover:bg-brand-gold/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs font-bold"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteWip(item)}
                              className="px-2 py-1 text-slate-400 hover:text-red-400 bg-white/5 hover:bg-red-500/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs"
                              title="Delete category"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB: TEAM & LEADERSHIP */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'team' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            {/* Header & Controls */}
            <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-brand-light/40 pb-4 gap-4">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-stone-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-brand-gold" />
                  <span>Team Management</span>
                  <span className="text-[10px] bg-brand-gold/15 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded font-mono font-bold">
                    Executive Directory
                  </span>
                </h3>
                <p className="text-slate-400 text-[11px]">
                  Manage executive leads, engineers, master craftsmen, and site directors displayed on the Team section.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  to="/about"
                  target="_blank"
                  className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-stone-200 border border-brand-light/60 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5 text-brand-gold" />
                  <span>Preview About Page</span>
                </Link>

                <button 
                  type="button"
                  onClick={handleOpenAddTeam}
                  className="px-4 py-2 bg-brand-gold hover:brightness-110 text-brand-dark rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Team Member</span>
                </button>
              </div>
            </div>

            {/* Team Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[...teamMembers]
                .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
                .map((member) => (
                  <div key={member.id} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow-xl flex flex-col justify-between group hover:border-brand-gold/60 transition-all duration-300">
                    <div>
                      {/* Photo Thumbnail */}
                      <div className="relative aspect-[4/5] bg-gradient-to-b from-[#0B1426] to-[#040810] overflow-hidden flex items-end justify-center p-3">
                        <div className="absolute inset-x-6 top-6 bottom-0 bg-gradient-to-t from-brand-gold/80 to-amber-600/70 rounded-t-xl opacity-80" />
                        <img 
                          src={member.image || FALLBACK_IMAGE_URL} 
                          alt={member.name}
                          onError={handleImageError}
                          className="relative z-10 w-full h-full object-cover object-top rounded-t-lg group-hover:scale-105 transition-transform duration-500" 
                        />
                        <div className="absolute top-2.5 right-2.5 z-20">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${
                            member.published !== false 
                              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300' 
                              : 'bg-stone-900/90 border-stone-600 text-stone-400'
                          }`}>
                            {member.published !== false ? 'Live' : 'Hidden'}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="font-heading font-black text-sm text-stone-100 group-hover:text-brand-gold transition-colors line-clamp-1">
                            {member.name}
                          </h4>
                          <span className="text-[10px] font-mono text-slate-500 bg-white/5 px-1.5 py-0.5 rounded">
                            #{member.displayOrder || 1}
                          </span>
                        </div>

                        <p className="text-xs font-mono font-bold text-brand-gold tracking-wide uppercase line-clamp-1">
                          {member.role}
                        </p>

                        {member.bio && (
                          <p className="text-slate-400 text-[11px] line-clamp-2 leading-relaxed">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions Toolbar */}
                    <div className="p-3 border-t border-brand-light/20 flex justify-end items-center gap-2">
                      <button 
                        type="button"
                        onClick={() => handleOpenEditTeam(member)}
                        className="px-2.5 py-1 text-slate-300 hover:text-brand-gold bg-white/5 hover:bg-brand-gold/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs font-bold"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button 
                        type="button"
                        onClick={() => handleDeleteTeam(member.id)}
                        className="px-2.5 py-1 text-slate-400 hover:text-red-400 bg-white/5 hover:bg-red-500/10 border border-brand-light/40 rounded flex items-center gap-1 cursor-pointer transition text-xs font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 6: CLIENT SERVICE FEEDBACK (LIVE HOMEPAGE REVIEWS) */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'testimonials' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">6. Client Service Feedback</h3>
                <p className="text-slate-400 text-[11px]">Add, publish, hide, or delete verified client reviews shown live on Homepage</p>
              </div>
              <button 
                type="button"
                onClick={() => {
                  setEditingTestimonial(null);
                  setTestimonialForm({ name: '', location: '', rating: 5, text: '', featured: true, published: true });
                  setShowTestimonialModal(true);
                }}
                className="px-3.5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow hover:brightness-110"
              >
                <Plus className="w-4 h-4 text-brand-dark" />
                <span>Add Client Feedback</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Client Name</th>
                    <th className="pb-3">Location</th>
                    <th className="pb-3">Rating</th>
                    <th className="pb-3">Review Feedback</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {testimonials.map(t => (
                    <tr key={t.id} className="hover:bg-white/5 transition align-top">
                      <td className="py-3 font-heading font-bold text-stone-100 text-xs">{t.name}</td>
                      <td className="py-3 text-slate-400">{t.location}</td>
                      <td className="py-3 text-brand-gold font-bold">{"★".repeat(t.rating)}</td>
                      <td className="py-3 max-w-sm text-slate-300 leading-relaxed italic text-[11px]">"{t.text}"</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          t.published !== false ? 'bg-green-500/15 border border-green-500/30 text-green-400' : 'bg-stone-800 text-stone-400'
                        }`}>
                          {t.published !== false ? 'Published' : 'Hidden'}
                        </span>
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTestimonial(t);
                            setTestimonialForm({
                              name: t.name,
                              location: t.location,
                              rating: t.rating,
                              text: t.text,
                              featured: t.featured !== false,
                              published: t.published !== false
                            });
                            setShowTestimonialModal(true);
                          }}
                          className="p-1 text-slate-400 hover:text-brand-gold inline-flex cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          type="button"
                          onClick={async () => {
                            await updateTestimonial({ ...t, published: !(t.published !== false) });
                            addActivityLog('TESTIMONIAL_STATUS', `Toggled publish state for: ${t.name}`);
                          }}
                          className="px-2 py-1 bg-white/5 hover:bg-brand-gold hover:text-brand-dark text-stone-200 border border-white/10 rounded text-[10px] font-bold transition cursor-pointer"
                        >
                          {t.published !== false ? 'Hide' : 'Publish'}
                        </button>
                        <button 
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete client feedback from ${t.name}?`)) return;
                            await deleteTestimonial(t.id);
                            addActivityLog('TESTIMONIAL_DELETED', `Deleted testimonial by: ${t.name}`);
                          }}
                          className="p-1 text-slate-500 hover:text-red-400 inline-flex cursor-pointer"
                          title="Delete"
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
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 10B: BLOG / EDITORIAL CMS */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'blog' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4 gap-3">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Blog & Editorial Management</h3>
                <p className="text-slate-400 text-[11px]">Publish, edit and delete articles shown on /blog and /blog/:slug.</p>
              </div>
              <button
                onClick={handleOpenAddBlog}
                className="px-3.5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow hover:brightness-110 shrink-0"
              >
                <Plus className="w-4 h-4 text-brand-dark" />
                <span>Add Article</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {blogs.map(post => (
                <div key={post.id} className="bg-brand-dark border border-brand-light/60 rounded-xl overflow-hidden shadow flex flex-col justify-between">
                  <div>
                    <div className="h-40 relative overflow-hidden">
                      <img
                        src={post.featuredImage || post.coverImage || post.image || FALLBACK_IMAGE_URL}
                        alt={post.title}
                        onError={handleImageError}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-transparent to-black/20"></div>
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-black/70 border border-brand-gold/40 text-brand-gold font-mono text-[9px] font-bold uppercase rounded">
                        {post.category || 'Editorial'}
                      </span>
                    </div>
                    <div className="p-4 space-y-2">
                      <h4 className="font-heading font-bold text-sm text-stone-100 line-clamp-2">{post.title}</h4>
                      <p className="text-slate-400 text-[11px] line-clamp-2 leading-relaxed">{post.excerpt}</p>
                      <div className="flex items-center justify-between text-[9px] text-slate-500 uppercase tracking-wider pt-2 border-t border-brand-light/30">
                        <span>{post.author || 'Mughal Steel'}</span>
                        <span>{post.date || post.publishedAt || 'Draft'}</span>
                      </div>
                      <p className="text-[9px] text-slate-500 font-mono truncate">/blog/{post.slug}</p>
                    </div>
                  </div>
                  <div className="p-4 pt-0 flex justify-end items-center gap-2">
                    <button
                      onClick={() => handleOpenEditBlog(post)}
                      className="p-1.5 text-slate-400 hover:text-brand-gold inline-flex bg-white/5 rounded cursor-pointer"
                      title="Edit Article"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteBlog(post)}
                      className="p-1.5 text-slate-500 hover:text-red-400 inline-flex bg-white/5 rounded cursor-pointer"
                      title="Delete Article"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {blogs.length === 0 && (
                <div className="col-span-full text-center py-10 text-slate-500 italic border border-dashed border-brand-light/60 rounded-xl">
                  No blog articles yet. Add your first article to populate /blog.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 11: CLIENT MESSAGES & INQUIRIES */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'messages' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Client Messages & Inquiries</h3>
                <p className="text-slate-400 text-[11px]">Messages sent via Contact Consultation & Inquiry forms</p>
              </div>
              <span className="px-3 py-1 bg-brand-gold/10 border border-brand-gold/40 text-brand-gold font-mono font-bold rounded-lg text-xs">
                Total: {contactMessages.length} Messages
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Client Contact</th>
                    <th className="pb-3">Subject</th>
                    <th className="pb-3">Message Content</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {contactMessages.map(m => (
                    <tr key={m.id} className={`hover:bg-white/5 transition align-top ${m.status === 'unread' ? 'bg-brand-gold/5' : ''}`}>
                      <td className="py-3.5">
                        <p className="font-heading font-bold text-stone-100 text-xs">{m.name}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{m.email}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{m.phone}</p>
                      </td>
                      <td className="py-3.5 font-heading font-bold text-brand-gold uppercase text-[10px]">
                        {m.subject || 'Fabrication Inquiry'}
                      </td>
                      <td className="py-3.5 max-w-sm text-slate-300 leading-relaxed italic text-[11px]">
                        "{m.message}"
                      </td>
                      <td className="py-3.5">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase font-mono ${
                          m.status === 'unread' ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300' : 'bg-stone-800 text-stone-400'
                        }`}>
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {m.status === 'unread' ? (
                            <button 
                              onClick={async () => {
                                await updateContactMessageStatus(m.id, 'read');
                                addActivityLog('MESSAGE_READ', `Marked message from ${m.name} as read`);
                              }}
                              className="px-2.5 py-1 bg-brand-gold/10 hover:bg-brand-gold hover:text-brand-dark text-brand-gold border border-brand-gold/40 rounded text-[10px] font-bold transition cursor-pointer"
                            >
                              Mark Read
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-500 uppercase font-mono">Resolved</span>
                          )}
                          <button
                            onClick={async () => {
                              if (window.confirm(`Delete message from "${m.name}"?`)) {
                                await deleteContactMessage(m.id);
                                addActivityLog('MESSAGE_DELETED', `Deleted message from ${m.name}`);
                              }
                            }}
                            title="Delete Message"
                            className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {contactMessages.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-slate-500 italic">No contact inquiries logged yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* -----------------------------------------------------        {/* TAB 12: GLOBAL WEBSITE SETTINGS */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'settings' && settingsForm && (
          <form 
            onKeyDown={preventEnterSubmit}
            onSubmit={async (e) => {
              e.preventDefault();
              await updateSettings(settingsForm);
              settingsEditedRef.current = false;
              addActivityLog('SETTINGS_UPDATED', `Updated central company fabrication coordinates & location: ${settingsForm.streetAddress || ''}, ${settingsForm.city || ''}`);
              alert('Website settings & location updated successfully! Public website, map pins, and contact pages have been refreshed.');
            }}
            className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in"
          >
            <div className="border-b border-brand-light/40 pb-4 flex justify-between items-center">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">Central Website & Company Coordinates</h3>
                <p className="text-slate-400 text-[11px]">Update phone numbers, WhatsApp contact, workshop address, live map pin, and emails</p>
              </div>
              <button 
                type="submit"
                className="px-5 py-2.5 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 transition shadow cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Settings</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Left Column */}
              <div className="space-y-4">
                <h4 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">Company Identity</h4>
                
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Company Name</label>
                  <input 
                    type="text" 
                    value={settingsForm.companyName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Official Phone</label>
                    <input 
                      type="text" 
                      value={settingsForm.phone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">WhatsApp Direct Number</label>
                    <input 
                      type="text" 
                      value={settingsForm.whatsappNumber}
                      onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Business Email</label>
                  <input 
                    type="email" 
                    value={settingsForm.email}
                    onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Operating Hours</label>
                  <input 
                    type="text" 
                    value={settingsForm.businessHours}
                    onChange={(e) => setSettingsForm({ ...settingsForm, businessHours: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>

                <div className="pt-2 border-t border-stone-800">
                  <label className="block text-[10px] text-brand-gold uppercase tracking-wider mb-1 font-bold">
                    Formspree Endpoint (Email Notifications)
                  </label>
                  <div className="flex gap-2">
                    <input 
                      type="url" 
                      value={settingsForm.formspreeEndpoint || 'https://formspree.io/f/mppzrorn'} 
                      onChange={(e) => setSettingsForm({ ...settingsForm, formspreeEndpoint: e.target.value })}
                      placeholder="https://formspree.io/f/mppzrorn"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                    <a 
                      href={settingsForm.formspreeEndpoint || 'https://formspree.io/f/mppzrorn'} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-brand-gold/10 hover:bg-brand-gold/20 text-brand-gold border border-brand-gold/30 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1 transition"
                      title="Open Formspree Portal"
                    >
                      <span>Formspree</span>
                    </a>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Website inquiries from the Contact and Quote forms are forwarded directly to your email.
                  </p>
                </div>
              </div>

              {/* Right Column */}
              <div className="space-y-4">
                <h4 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">Physical Workshop Yard & Live Location</h4>
                
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Street Address</label>
                  <input 
                    type="text" 
                    value={settingsForm.streetAddress}
                    onChange={(e) => setSettingsForm({ ...settingsForm, streetAddress: e.target.value })}
                    placeholder="e.g. 2 High Court Road, opposite zaildaar house, Gulraiz-2 Phase 3 Gulraiz Housing Scheme"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">City / Territory</label>
                    <input 
                      type="text" 
                      value={settingsForm.city}
                      onChange={(e) => setSettingsForm({ ...settingsForm, city: e.target.value })}
                      placeholder="e.g. Rawalpindi"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Province / State</label>
                    <input 
                      type="text" 
                      value={settingsForm.state}
                      onChange={(e) => setSettingsForm({ ...settingsForm, state: e.target.value })}
                      placeholder="e.g. Punjab / ICT"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Country</label>
                    <input 
                      type="text" 
                      value={settingsForm.country || 'Pakistan'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, country: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Postal / Zip Code</label>
                    <input 
                      type="text" 
                      value={settingsForm.zipCode || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, zipCode: e.target.value })}
                      placeholder="e.g. 46000"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Custom Google Maps Link (Optional)</label>
                  <input 
                    type="url" 
                    value={settingsForm.googleMapsUrl || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, googleMapsUrl: e.target.value })}
                    placeholder="Leave empty for auto-generated Google Maps pin based on address"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                  />
                </div>

                {/* Live Location & Map Preview inside Dashboard */}
                <div className="pt-2 border-t border-stone-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-brand-gold uppercase tracking-wider font-bold flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Live Public Map Pin Preview</span>
                    </span>
                    <span className="text-[9px] text-emerald-400 font-mono">● Real-Time Sync</span>
                  </div>
                  <div className="bg-brand-dark p-2.5 rounded-lg border border-stone-700/80 text-[11px] text-slate-300">
                    <p className="font-bold text-stone-100">{settingsForm.companyName || 'Mughal Steel Fabrication'}</p>
                    <p>{settingsForm.streetAddress || 'Workshop Street Address'}, {settingsForm.city || 'City'}</p>
                    <p className="text-[10px] text-slate-400">{settingsForm.state || 'State'} {settingsForm.zipCode || ''}, {settingsForm.country || 'Pakistan'}</p>
                  </div>
                  <div className="h-40 rounded-lg overflow-hidden border border-brand-gold/30 bg-brand-dark">
                    <iframe
                      title="Admin Location Preview"
                      src={getGoogleMapsEmbedUrl(settingsForm)}
                      width="100%"
                      height="100%"
                      style={{ border: 0 }}
                      loading="lazy"
                      className="w-full h-full"
                    />
                  </div>
                </div>

              </div>

            </div>

            {/* ------------------------------------------------------------- */}
            {/* BRAND, THEME, TYPOGRAPHY & HOMEPAGE CUSTOMIZATION */}
            {/* ------------------------------------------------------------- */}
            <div className="pt-6 border-t border-brand-light/40 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-brand-gold/15 border border-brand-gold/30 flex items-center justify-center text-brand-gold">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-heading font-bold text-sm text-stone-100 uppercase tracking-wider">
                      Brand, Theme & Homepage Customization
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Company identity, logo, colors, fonts, hero content, social links and SEO. Save karte hi public site par live apply hota hai.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => setSettingsForm({ ...settingsForm, ...preset })}
                      className="px-2.5 py-1.5 rounded-md border border-stone-700 bg-brand-dark hover:border-brand-gold/60 hover:text-brand-gold text-[10px] font-bold uppercase tracking-wide transition"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brand identity */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Company Name</label>
                  <input
                    type="text"
                    value={settingsForm.companyName || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Header Brand Name</label>
                  <input
                    type="text"
                    value={settingsForm.brandShortName || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, brandShortName: e.target.value })}
                    placeholder="MUGHAL STEEL"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Header Subtitle</label>
                  <input
                    type="text"
                    value={settingsForm.brandSubName || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, brandSubName: e.target.value })}
                    placeholder="FABRICATION"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.tagline || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Copyright Line</label>
                  <input
                    type="text"
                    value={settingsForm.copyrightText || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, copyrightText: e.target.value })}
                    placeholder={`© ${new Date().getFullYear()} ${settingsForm.companyName || 'Mughal Steel Fabrication'}. All rights reserved.`}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Footer Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.footerTagline || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, footerTagline: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
              </div>

              {/* Logos & favicon */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { label: 'Header Logo', key: 'logoUrl', fallback: '/mughal-steel-logo.png', preview: 'h-12 w-auto object-contain' },
                  { label: 'Footer Logo', key: 'footerLogoUrl', fallback: '/mughal-steel-logo.png', preview: 'h-12 w-auto object-contain' },
                  { label: 'Favicon', key: 'faviconUrl', fallback: '/favicon.svg', preview: 'h-9 w-9 object-contain' },
                ].map((item) => (
                  <div key={item.key} className="bg-brand-dark/60 border border-stone-700/80 rounded-lg p-3 space-y-2">
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider font-bold">{item.label}</label>
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-14 rounded-md bg-brand-medium border border-stone-700 flex items-center justify-center overflow-hidden shrink-0">
                        <img
                          src={settingsForm[item.key] || item.fallback}
                          alt={item.label}
                          className={item.preview}
                          onError={handleImageError}
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={settingsForm[item.key] || ''}
                          onChange={(e) => setSettingsForm({ ...settingsForm, [item.key]: e.target.value })}
                          placeholder={item.fallback}
                          className="w-full bg-brand-dark border border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-100 focus:outline-none focus:border-brand-gold text-[11px] font-mono"
                        />
                        <input
                          id={`brand-upload-${item.key}`}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const dataUrl = await readImageAsDataUrl(file, 350);
                              setSettingsForm((prev: any) => ({ ...prev, [item.key]: dataUrl }));
                            } catch (err: any) {
                              alert(err?.message || 'Could not read image.');
                            } finally {
                              e.currentTarget.value = '';
                            }
                          }}
                        />
                        <label
                          htmlFor={`brand-upload-${item.key}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-brand-gold/10 hover:bg-brand-gold/20 border border-brand-gold/30 text-brand-gold text-[10px] font-bold uppercase tracking-wide cursor-pointer transition"
                        >
                          <Upload className="w-3 h-3" />
                          Upload image
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Theme palette */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">Theme Palette</h5>
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsForm({
                        ...settingsForm,
                        brandGold: '#c5a880',
                        brandGoldDark: '#a68a62',
                        brandGoldLight: '#e2d5c3',
                        brandGoldMetallic: '#d4af37',
                        brandDark: '#070b12',
                        brandNavy: '#0c1322',
                        brandMedium: '#111a2e',
                        brandLight: '#1e293b',
                      })
                    }
                    className="text-[10px] font-bold uppercase tracking-wide text-slate-400 hover:text-brand-gold transition"
                  >
                    Reset palette
                  </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <BrandColorField label="Primary Accent" value={settingsForm.brandGold} onChange={(v) => setSettingsForm({ ...settingsForm, brandGold: v })} />
                  <BrandColorField label="Accent Hover" value={settingsForm.brandGoldDark} onChange={(v) => setSettingsForm({ ...settingsForm, brandGoldDark: v })} />
                  <BrandColorField label="Accent Light" value={settingsForm.brandGoldLight} onChange={(v) => setSettingsForm({ ...settingsForm, brandGoldLight: v })} />
                  <BrandColorField label="Metallic Highlight" value={settingsForm.brandGoldMetallic} onChange={(v) => setSettingsForm({ ...settingsForm, brandGoldMetallic: v })} />
                  <BrandColorField label="Page Background" value={settingsForm.brandDark} onChange={(v) => setSettingsForm({ ...settingsForm, brandDark: v })} />
                  <BrandColorField label="Panel Navy" value={settingsForm.brandNavy} onChange={(v) => setSettingsForm({ ...settingsForm, brandNavy: v })} />
                  <BrandColorField label="Card Surface" value={settingsForm.brandMedium} onChange={(v) => setSettingsForm({ ...settingsForm, brandMedium: v })} />
                  <BrandColorField label="Borders / Steel" value={settingsForm.brandLight} onChange={(v) => setSettingsForm({ ...settingsForm, brandLight: v })} />
                </div>
                <p className="text-[10px] text-slate-500">
                  Note: purani hardcoded image gradients/images apni jagah rahengi, lekin buttons, headings, borders aur poora UI palette in colors ko follow karega.
                </p>
              </div>

              {/* Typography */}
              <div className="space-y-3">
                <h5 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">Typography</h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Heading Font</label>
                    <select
                      value={settingsForm.headingFont || 'Plus Jakarta Sans'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, headingFont: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    >
                      {HEADING_FONTS.map((font) => (
                        <option key={font} value={font}>{font}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Body Font</label>
                    <select
                      value={settingsForm.bodyFont || 'Inter'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, bodyFont: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    >
                      {BODY_FONTS.map((font) => (
                        <option key={font} value={font}>{font}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="rounded-lg border border-stone-700/80 bg-brand-dark/60 p-4">
                  <p className="text-[10px] text-brand-gold uppercase tracking-wider font-bold mb-1">Live Typography Preview</p>
                  <p
                    className="text-lg text-stone-100 font-bold"
                    style={{ fontFamily: `"${settingsForm.headingFont || 'Plus Jakarta Sans'}", sans-serif` }}
                  >
                    Precision Steel. Timeless Craft.
                  </p>
                  <p
                    className="text-xs text-slate-400 mt-1"
                    style={{ fontFamily: `"${settingsForm.bodyFont || 'Inter'}", sans-serif` }}
                  >
                    The quick brown fox jumps over the lazy dog. 0123456789 — Custom fonts loaded from Google Fonts.
                  </p>
                </div>
              </div>

              {/* Homepage hero */}
              <div className="pt-4 border-t border-stone-800 space-y-3">
                <h5 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">Homepage Hero</h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Hero Badge</label>
                    <input
                      type="text"
                      value={settingsForm.heroBadge || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroBadge: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Hero Title</label>
                    <input
                      type="text"
                      value={settingsForm.heroTitle || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroTitle: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Hero Description</label>
                    <textarea
                      rows={2}
                      value={settingsForm.heroDescription || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroDescription: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs resize-y"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Primary Button Text</label>
                    <input
                      type="text"
                      value={settingsForm.heroCtaText || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroCtaText: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Primary Button Link</label>
                    <input
                      type="text"
                      value={settingsForm.heroCtaLink || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroCtaLink: e.target.value })}
                      placeholder="/quote"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Secondary Button Text</label>
                    <input
                      type="text"
                      value={settingsForm.heroSecondaryText || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroSecondaryText: e.target.value })}
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Secondary Button Link</label>
                    <input
                      type="text"
                      value={settingsForm.heroSecondaryLink || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroSecondaryLink: e.target.value })}
                      placeholder="/items"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Hero Image URL (optional — overrides video)</label>
                    <input
                      type="text"
                      value={settingsForm.heroBackgroundUrl || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroBackgroundUrl: e.target.value })}
                      placeholder="https://... or /image/hero.jpg"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Hero Video URL</label>
                    <input
                      type="text"
                      value={settingsForm.videoUrl || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, videoUrl: e.target.value })}
                      placeholder="/videos/video1.mp4"
                      className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Announcement & chatbot */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-stone-800">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-stone-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.showEmergencyBanner)}
                      onChange={(e) => setSettingsForm({ ...settingsForm, showEmergencyBanner: e.target.checked })}
                      className="accent-[rgb(var(--brand-gold))] w-4 h-4"
                    />
                    Show announcement bar
                  </label>
                  <input
                    type="text"
                    value={settingsForm.emergencyBannerText || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, emergencyBannerText: e.target.value })}
                    placeholder="Nationwide delivery & free site survey — call 0323 208 2089"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-stone-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.showChatbot !== false}
                      onChange={(e) => setSettingsForm({ ...settingsForm, showChatbot: e.target.checked })}
                      className="accent-[rgb(var(--brand-gold))] w-4 h-4"
                    />
                    Show AI chat assistant on public site
                  </label>
                  <p className="text-[10px] text-slate-500">
                    Chatbot admin/login pages par pehle hi hidden hota hai.
                  </p>
                </div>
              </div>

              {/* Social links */}
              <div className="pt-4 border-t border-stone-800 space-y-3">
                <h5 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">Social Links</h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {['facebook', 'instagram', 'tiktok', 'youtube', 'linkedin', 'pinterest', 'twitter'].map((network) => (
                    <div key={network}>
                      <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold capitalize">{network}</label>
                      <input
                        type="url"
                        value={settingsForm.socialLinks?.[network] || ''}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            socialLinks: { ...(settingsForm.socialLinks || {}), [network]: e.target.value },
                          })
                        }
                        placeholder={`https://${network}.com/your-page`}
                        className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-[11px] font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* SEO */}
              <div className="pt-4 border-t border-stone-800 space-y-3">
                <h5 className="font-heading font-bold text-xs text-brand-gold uppercase tracking-wider">SEO Defaults</h5>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Meta Title</label>
                  <input
                    type="text"
                    value={settingsForm.metaTitle || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, metaTitle: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">Meta Description</label>
                  <textarea
                    rows={2}
                    value={settingsForm.metaDescription || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, metaDescription: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg px-3 py-2 text-stone-100 focus:outline-none focus:border-brand-gold text-xs resize-y"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 transition shadow cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Save All Branding &amp; Theme Settings</span>
                </button>
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* MASTER ADMINISTRATOR SECURITY & PASSWORD RESET */}
            {/* ------------------------------------------------------------- */}
            <div className="pt-6 border-t border-brand-light/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-brand-gold">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-heading font-bold text-sm text-stone-100 uppercase tracking-wider">
                      Master Administrator Password & Security
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Change the SuperAdmin password directly. Any update takes effect immediately across all sessions.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-amber-500/10 border border-amber-500/30 text-brand-gold text-[10px] font-mono uppercase font-bold">
                    SuperAdmin Account
                  </span>
                </div>
              </div>

              {adminPassStatus && (
                <div className={`p-3 rounded-lg border text-xs flex items-center gap-2 animate-in fade-in duration-200 ${
                  adminPassStatus.type === 'success' 
                    ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300' 
                    : 'bg-red-950/60 border-red-500/50 text-red-300'
                }`}>
                  {adminPassStatus.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" /> : <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />}
                  <span>{adminPassStatus.message}</span>
                </div>
              )}

              <div className="bg-brand-dark border border-stone-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-800">
                  <div className="space-y-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-stone-500 font-bold">Master Admin Account Email</span>
                    <p className="font-mono text-xs text-stone-200 font-bold">{user?.email || 'mughalsteelfabrication51@gmail.com'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetToDefaultAdminPassword}
                    disabled={adminPassLoading}
                    className="px-3 py-1.5 rounded-lg border border-stone-700 bg-stone-900/80 hover:border-amber-500/50 text-stone-300 hover:text-brand-gold text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                  >
                    Reset to Default (Qasim@123)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">
                      New Admin Password *
                    </label>
                    <div className="relative">
                      <input 
                        type={showAdminPass ? 'text' : 'password'}
                        value={adminNewPass}
                        onChange={(e) => setAdminNewPass(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full bg-brand-navy border border-stone-700 rounded-lg px-3 py-2 pr-9 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass(!showAdminPass)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-stone-500 hover:text-stone-300 cursor-pointer"
                      >
                        {showAdminPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wider mb-1 font-bold">
                      Confirm New Password *
                    </label>
                    <div className="relative">
                      <input 
                        type={showAdminPass ? 'text' : 'password'}
                        value={adminConfirmPass}
                        onChange={(e) => setAdminConfirmPass(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full bg-brand-navy border border-stone-700 rounded-lg px-3 py-2 pr-9 text-stone-100 focus:outline-none focus:border-brand-gold text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button 
                    type="button"
                    onClick={handleAdminPasswordUpdate}
                    disabled={adminPassLoading || !adminNewPass || !adminConfirmPass}
                    className="px-4 py-2 bg-gradient-to-r from-amber-500 via-brand-gold to-yellow-500 text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 active:scale-[0.99] transition shadow cursor-pointer disabled:opacity-40 flex items-center gap-2"
                  >
                    {adminPassLoading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-dark" />
                        <span>Updating Password...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Update Admin Password</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 13: ACTIVITY AUDIT TRAIL */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'logs' && (
          <div className="bg-brand-navy border border-brand-light/60 p-6 rounded-xl space-y-6 text-xs text-stone-300 animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-4">
              <div>
                <h3 className="font-heading font-bold text-sm uppercase text-stone-100">System Activity & Audit Log</h3>
                <p className="text-slate-400 text-[11px]">Chronological record of administrator operations, status updates, and catalog changes</p>
              </div>
              <span className="px-3 py-1 bg-brand-gold/10 border border-brand-gold/40 text-brand-gold font-mono font-bold rounded-lg text-xs">
                {activityLogs.length} Logged Events
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left divide-y divide-brand-light/40 font-mono text-xs">
                <thead className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                  <tr>
                    <th className="pb-3">Timestamp</th>
                    <th className="pb-3">Action Type</th>
                    <th className="pb-3">Operator</th>
                    <th className="pb-3">Event Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/30 text-stone-300">
                  {activityLogs.map((log: ActivityLog) => (
                    <tr key={log.id} className="hover:bg-white/5 transition">
                      <td className="py-2.5 text-slate-400 text-[11px]">{new Date(log.timestamp).toLocaleString()}</td>
                      <td className="py-2.5">
                        <span className="px-2 py-0.5 bg-brand-gold/10 text-brand-gold border border-brand-gold/30 rounded text-[9px] font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-2.5 text-stone-300 text-[11px]">{log.user || user?.email || 'Admin User'}</td>
                      <td className="py-2.5 text-slate-300 text-[11px] font-sans">{log.details}</td>
                    </tr>
                  ))}
                  {activityLogs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500 italic font-sans">No security events logged in current session.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

          </div>
        )}

      </main>

      {/* ------------------------------------------------------------- */}
      {/* MODAL: PRODUCT ADD / EDIT */}
      {/* ------------------------------------------------------------- */}
      {showProductModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                {editingProduct ? 'Edit Catalog Product' : 'Add New Catalog Product'}
              </h3>
              <button type="button" onClick={() => setShowProductModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalSaveError && (
              <div className="px-3 py-2 rounded-lg bg-red-950/70 border border-red-500/60 text-red-200 text-xs">
                {modalSaveError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Product Name</label>
                  <input 
                    type="text" 
                    required 
                    value={productForm.name} 
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g. Imperial CNC Laser Main Gate"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">SKU / Product Code</label>
                  <input 
                    type="text" 
                    required 
                    value={productForm.sku} 
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="MFG-G001"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Category ({allProjectCategoryNames.length} Available)</label>
                  <select 
                    value={productForm.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      const nextItems = getItemsForCategory(nextCat);
                      const keepSub = nextItems.some((it) => it.toLowerCase() === (productForm.subcategory || '').toLowerCase());
                      setProductForm({
                        ...productForm,
                        category: nextCat,
                        subcategory: keepSub ? productForm.subcategory : (nextItems[0] || '')
                      });
                    }}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                  >
                    {allProjectCategoryNames.map(catName => (
                      <option key={catName} value={catName}>{catName}</option>
                    ))}
                    {productForm.category && !allProjectCategoryNames.some(c => c.toLowerCase() === productForm.category.toLowerCase()) && (
                      <option value={productForm.category}>{productForm.category}</option>
                    )}
                  </select>
                </div>
                <div>
                  {(() => {
                    const opts = getItemsForCategory(productForm.category);
                    const sameOriginalCategory =
                      editingProduct &&
                      (editingProduct.category || '').toLowerCase().trim() ===
                        (productForm.category || '').toLowerCase().trim();
                    if (
                      sameOriginalCategory &&
                      productForm.subcategory &&
                      !opts.some(o => o.toLowerCase() === productForm.subcategory.toLowerCase())
                    ) {
                      opts.unshift(productForm.subcategory);
                    }
                    return (
                      <>
                        <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">
                          Subcategory / Item Type ({opts.length} in {productForm.category})
                        </label>
                        <select
                          value={productForm.subcategory}
                          onChange={(e) => setProductForm({ ...productForm, subcategory: e.target.value })}
                          className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                        >
                          {opts.length === 0 ? (
                            <option value="">No items in {productForm.category} (add in 2. Items)</option>
                          ) : (
                            opts.map(itemOpt => (
                              <option key={itemOpt} value={itemOpt}>{itemOpt}</option>
                            ))
                          )}
                        </select>
                      </>
                    );
                  })()}
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Rate per Sq.Ft (PKR)</label>
                  <input 
                    type="number" 
                    required 
                    min={100}
                    value={productForm.price} 
                    onChange={(e) => setProductForm({ ...productForm, price: Number(e.target.value) })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-brand-gold font-bold focus:outline-none focus:border-brand-gold font-mono"
                  />
                </div>
              </div>

              {/* 4-SIDE PRODUCT IMAGES UPLOAD SECTION */}
              <div className="bg-brand-dark border border-stone-800 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-brand-gold" />
                      <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-stone-200">
                        4-Side Product Photos (Front, Back & 2 Sides)
                      </h4>
                    </div>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      Upload dedicated photos for all 4 angles. Customers can inspect all 4 views interactively.
                    </p>
                  </div>

                  {/* Batch Upload & Mode Switcher */}
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 bg-brand-gold/15 hover:bg-brand-gold/25 border border-brand-gold/40 text-brand-gold rounded-lg text-xs font-mono font-bold cursor-pointer transition flex items-center gap-1.5">
                      <FolderUp className="w-3.5 h-3.5" />
                      <span>Batch Upload (All 4 Sides)</span>
                      <input 
                        type="file" 
                        multiple 
                        accept="image/*" 
                        onChange={handleBatch4SidesUpload} 
                        className="hidden" 
                      />
                    </label>
                  </div>
                </div>

                {/* 4 Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  
                  {/* 1. FRONT VIEW */}
                  <div className="bg-brand-navy border border-brand-gold/40 rounded-xl p-3 flex flex-col justify-between space-y-2 relative">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-brand-gold uppercase flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-gold"></span>
                        1. Front View *
                      </span>
                      {productForm.frontImage ? (
                        <span className="text-[9px] text-emerald-400 font-mono">✓ Ready</span>
                      ) : (
                        <span className="text-[9px] text-amber-400 font-mono">Required</span>
                      )}
                    </div>

                    {productForm.frontImage ? (
                      <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-stone-700 group bg-black">
                        <img 
                          src={productForm.frontImage || FALLBACK_IMAGE_URL} 
                          alt="Front View" 
                          onError={handleImageError}
                          className="w-full h-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                          <label className="p-1.5 bg-brand-gold text-brand-dark rounded text-[10px] font-bold cursor-pointer hover:brightness-110">
                            Change
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={(e) => handleSingleImageUpload(e, 'frontImage')} 
                              className="hidden" 
                            />
                          </label>
                          <button 
                            type="button" 
                            onClick={() => setProductForm({ ...productForm, frontImage: '' })}
                            className="p-1.5 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-500"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="aspect-[4/3] rounded-lg border-2 border-dashed border-brand-gold/40 hover:border-brand-gold bg-brand-gold/5 hover:bg-brand-gold/10 transition flex flex-col items-center justify-center p-2 text-center cursor-pointer group">
                        <Upload className="w-5 h-5 text-brand-gold group-hover:scale-110 transition mb-1" />
                        <span className="text-[11px] font-bold text-stone-200 block">Upload Front Image</span>
                        <span className="text-[9px] text-stone-400 font-mono mt-0.5">Click or drag photo</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleSingleImageUpload(e, 'frontImage')} 
                          className="hidden" 
                        />
                      </label>
                    )}
                  </div>

                  {/* 2. BACK VIEW */}
                  <div className="bg-brand-navy border border-stone-800 hover:border-stone-700 rounded-xl p-3 flex flex-col justify-between space-y-2 relative">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-stone-300 uppercase flex items-center gap-1">
                        <RotateCw className="w-3 h-3 text-stone-400" />
                        2. Back View
                      </span>
                      {productForm.backImage ? (
                        <span className="text-[9px] text-emerald-400 font-mono">✓ Ready</span>
                      ) : (
                        <span className="text-[9px] text-stone-500 font-mono">Optional</span>
                      )}
                    </div>

                    {productForm.backImage ? (
                      <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-stone-700 group bg-black">
                        <img 
                          src={productForm.backImage || FALLBACK_IMAGE_URL} 
                          alt="Back View" 
                          onError={handleImageError}
                          className="w-full h-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                          <label className="p-1.5 bg-brand-gold text-brand-dark rounded text-[10px] font-bold cursor-pointer hover:brightness-110">
                            Change
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={(e) => handleSingleImageUpload(e, 'backImage')} 
                              className="hidden" 
                            />
                          </label>
                          <button 
                            type="button" 
                            onClick={() => setProductForm({ ...productForm, backImage: '' })}
                            className="p-1.5 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-500"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="aspect-[4/3] rounded-lg border-2 border-dashed border-stone-700 hover:border-stone-500 bg-stone-900/40 hover:bg-stone-900/80 transition flex flex-col items-center justify-center p-2 text-center cursor-pointer group">
                        <Upload className="w-5 h-5 text-stone-400 group-hover:scale-110 transition mb-1" />
                        <span className="text-[11px] font-bold text-stone-300 block">Upload Back View</span>
                        <span className="text-[9px] text-stone-500 font-mono mt-0.5">Interior / reverse angle</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleSingleImageUpload(e, 'backImage')} 
                          className="hidden" 
                        />
                      </label>
                    )}
                  </div>

                  {/* 3. LEFT SIDE VIEW */}
                  <div className="bg-brand-navy border border-stone-800 hover:border-stone-700 rounded-xl p-3 flex flex-col justify-between space-y-2 relative">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-stone-300 uppercase flex items-center gap-1">
                        <Layers className="w-3 h-3 text-stone-400" />
                        3. Left Side View
                      </span>
                      {productForm.leftSideImage ? (
                        <span className="text-[9px] text-emerald-400 font-mono">✓ Ready</span>
                      ) : (
                        <span className="text-[9px] text-stone-500 font-mono">Optional</span>
                      )}
                    </div>

                    {productForm.leftSideImage ? (
                      <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-stone-700 group bg-black">
                        <img 
                          src={productForm.leftSideImage || FALLBACK_IMAGE_URL} 
                          alt="Left Side View" 
                          onError={handleImageError}
                          className="w-full h-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                          <label className="p-1.5 bg-brand-gold text-brand-dark rounded text-[10px] font-bold cursor-pointer hover:brightness-110">
                            Change
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={(e) => handleSingleImageUpload(e, 'leftSideImage')} 
                              className="hidden" 
                            />
                          </label>
                          <button 
                            type="button" 
                            onClick={() => setProductForm({ ...productForm, leftSideImage: '' })}
                            className="p-1.5 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-500"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="aspect-[4/3] rounded-lg border-2 border-dashed border-stone-700 hover:border-stone-500 bg-stone-900/40 hover:bg-stone-900/80 transition flex flex-col items-center justify-center p-2 text-center cursor-pointer group">
                        <Upload className="w-5 h-5 text-stone-400 group-hover:scale-110 transition mb-1" />
                        <span className="text-[11px] font-bold text-stone-300 block">Upload Left Side</span>
                        <span className="text-[9px] text-stone-500 font-mono mt-0.5">Left profile & thickness</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleSingleImageUpload(e, 'leftSideImage')} 
                          className="hidden" 
                        />
                      </label>
                    )}
                  </div>

                  {/* 4. RIGHT SIDE VIEW */}
                  <div className="bg-brand-navy border border-stone-800 hover:border-stone-700 rounded-xl p-3 flex flex-col justify-between space-y-2 relative">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-stone-300 uppercase flex items-center gap-1">
                        <Layers className="w-3 h-3 text-stone-400" />
                        4. Right Side View
                      </span>
                      {productForm.rightSideImage ? (
                        <span className="text-[9px] text-emerald-400 font-mono">✓ Ready</span>
                      ) : (
                        <span className="text-[9px] text-stone-500 font-mono">Optional</span>
                      )}
                    </div>

                    {productForm.rightSideImage ? (
                      <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-stone-700 group bg-black">
                        <img 
                          src={productForm.rightSideImage || FALLBACK_IMAGE_URL} 
                          alt="Right Side View" 
                          onError={handleImageError}
                          className="w-full h-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                          <label className="p-1.5 bg-brand-gold text-brand-dark rounded text-[10px] font-bold cursor-pointer hover:brightness-110">
                            Change
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={(e) => handleSingleImageUpload(e, 'rightSideImage')} 
                              className="hidden" 
                            />
                          </label>
                          <button 
                            type="button" 
                            onClick={() => setProductForm({ ...productForm, rightSideImage: '' })}
                            className="p-1.5 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-500"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="aspect-[4/3] rounded-lg border-2 border-dashed border-stone-700 hover:border-stone-500 bg-stone-900/40 hover:bg-stone-900/80 transition flex flex-col items-center justify-center p-2 text-center cursor-pointer group">
                        <Upload className="w-5 h-5 text-stone-400 group-hover:scale-110 transition mb-1" />
                        <span className="text-[11px] font-bold text-stone-300 block">Upload Right Side</span>
                        <span className="text-[9px] text-stone-500 font-mono mt-0.5">Right profile & hinges</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleSingleImageUpload(e, 'rightSideImage')} 
                          className="hidden" 
                        />
                      </label>
                    )}
                  </div>

                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Description &amp; Engineering Specifications</label>
                <textarea 
                  rows={3} 
                  required 
                  value={productForm.description} 
                  onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              {/* 4 MATERIAL SPECIFICATION & RATE OPTIONS (PER-PRODUCT EDITABLE) */}
              <div className="bg-brand-dark border border-brand-gold/40 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
                  <div>
                    <h4 className="font-heading font-black text-xs uppercase tracking-wider text-brand-gold flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Material Specifications &amp; Rates ({productForm.materialSpecTiers.length} Sections)</span>
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Edit the 4 separate material descriptions, gauges, finishes, and PKR/sq.ft rates for this product.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm((prev) => ({
                          ...prev,
                          materialSpecTiers: [
                            ...prev.materialSpecTiers,
                            {
                              id: `tier-${Date.now()}`,
                              title: 'New Steel Material Option',
                              urdu: '',
                              gauge: '14-Gauge MS',
                              finishing: 'Electrostatic Powder Coat',
                              referenceRatePerSqFt: prev.price || 1800,
                              badge: 'Custom Tier'
                            }
                          ]
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-brand-light/40 text-stone-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-brand-gold" />
                      <span>Add Section</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm((prev) => ({
                          ...prev,
                          materialSpecTiers: getDefaultFourTiers()
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-brand-gold/10 hover:bg-brand-gold/20 border border-brand-gold/40 text-brand-gold text-[10px] font-bold cursor-pointer"
                    >
                      Reset 4 Defaults
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {productForm.materialSpecTiers.map((tier, idx) => (
                    <div
                      key={tier.id || idx}
                      className="p-3 rounded-xl bg-brand-navy border border-brand-light/40 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono font-bold uppercase text-brand-gold bg-brand-gold/10 border border-brand-gold/30 px-2 py-0.5 rounded">
                          Section {idx + 1}
                        </span>
                        {productForm.materialSpecTiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm((prev) => ({
                                ...prev,
                                materialSpecTiers: prev.materialSpecTiers.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25 cursor-pointer"
                            title="Delete section"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="sm:col-span-2">
                          <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5">
                            Material Title / Description
                          </label>
                          <input
                            type="text"
                            value={tier.title}
                            onChange={(e) => {
                              const next = [...productForm.materialSpecTiers];
                              next[idx] = { ...tier, title: e.target.value };
                              setProductForm({ ...productForm, materialSpecTiers: next });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-brand-dark border border-slate-700 text-white text-[11px] focus:border-brand-gold focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5">
                            Gauge / Spec
                          </label>
                          <input
                            type="text"
                            value={tier.gauge}
                            onChange={(e) => {
                              const next = [...productForm.materialSpecTiers];
                              next[idx] = { ...tier, gauge: e.target.value };
                              setProductForm({ ...productForm, materialSpecTiers: next });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-brand-dark border border-slate-700 text-white text-[11px] focus:border-brand-gold focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5">
                            Rate (Rs. / sq.ft)
                          </label>
                          <input
                            type="number"
                            min={100}
                            step={50}
                            value={tier.referenceRatePerSqFt}
                            onChange={(e) => {
                              const next = [...productForm.materialSpecTiers];
                              next[idx] = { ...tier, referenceRatePerSqFt: Math.max(0, Number(e.target.value) || 0) };
                              setProductForm({ ...productForm, materialSpecTiers: next });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-brand-dark border border-slate-700 text-brand-gold font-mono font-bold text-[11px] focus:border-brand-gold focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5">
                            Finishing Spec
                          </label>
                          <input
                            type="text"
                            value={tier.finishing}
                            onChange={(e) => {
                              const next = [...productForm.materialSpecTiers];
                              next[idx] = { ...tier, finishing: e.target.value };
                              setProductForm({ ...productForm, materialSpecTiers: next });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-brand-dark border border-slate-700 text-white text-[11px] focus:border-brand-gold focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono uppercase text-slate-400 mb-0.5">
                            Badge Tag
                          </label>
                          <input
                            type="text"
                            value={tier.badge || ''}
                            onChange={(e) => {
                              const next = [...productForm.materialSpecTiers];
                              next[idx] = { ...tier, badge: e.target.value };
                              setProductForm({ ...productForm, materialSpecTiers: next });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-brand-dark border border-slate-700 text-stone-200 text-[11px] focus:border-brand-gold focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button 
                  type="button" 
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={isSavingModal}
                  className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 shadow disabled:opacity-60 cursor-pointer"
                >
                  {isSavingModal ? 'Saving to Supabase...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: CATEGORY ADD / EDIT */}
      {/* ------------------------------------------------------------- */}
      {showCategoryModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                {editingCategory ? 'Edit Category' : 'Add Category'}
              </h3>
              <button type="button" onClick={() => setShowCategoryModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} onKeyDown={preventEnterSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Category Title</label>
                <input 
                  type="text" 
                  required 
                  value={categoryForm.name} 
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  placeholder="e.g. Modern Home"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Tagline</label>
                <input 
                  type="text" 
                  value={categoryForm.tagline} 
                  onChange={(e) => setCategoryForm({ ...categoryForm, tagline: e.target.value })}
                  placeholder="Clean lines, laser-cut geometry & architecture"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Subcategory Items (Comma separated)</label>
                <input 
                  type="text" 
                  value={categoryForm.itemsString} 
                  onChange={(e) => setCategoryForm({ ...categoryForm, itemsString: e.target.value })}
                  placeholder="Front Gates, Doors, Railing, Boundary Wall Grills"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Hero Image (Photo)</label>
                {categoryForm.heroImage ? (
                  <div className="relative h-28 w-full rounded-lg overflow-hidden border border-stone-700 bg-black group">
                    <img 
                      src={categoryForm.heroImage || FALLBACK_IMAGE_URL} 
                      alt="Category Preview" 
                      onError={handleImageError}
                      className="w-full h-full object-cover" 
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                      <label className="px-2.5 py-1 bg-brand-gold text-brand-dark rounded text-[10px] font-bold cursor-pointer hover:brightness-110">
                        Change Photo
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void compressAdminImageFile(file)
                              .then((dataUrl) => {
                                if (dataUrl) setCategoryForm(prev => ({ ...prev, heroImage: dataUrl }));
                              })
                              .catch(() => {});
                          }} 
                          className="hidden" 
                        />
                      </label>
                      <button 
                        type="button" 
                        onClick={() => setCategoryForm(prev => ({ ...prev, heroImage: '' }))}
                        className="px-2 py-1 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-500"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="h-28 w-full rounded-lg border-2 border-dashed border-brand-gold/40 hover:border-brand-gold bg-brand-gold/5 hover:bg-brand-gold/10 transition flex flex-col items-center justify-center p-2 text-center cursor-pointer group">
                    <Upload className="w-5 h-5 text-brand-gold group-hover:scale-110 transition mb-1" />
                    <span className="text-[11px] font-bold text-stone-200 block">Upload Category Photo</span>
                    <span className="text-[9px] text-stone-400 font-mono mt-0.5">Click to choose image file</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        void compressAdminImageFile(file)
                          .then((dataUrl) => {
                            if (dataUrl) setCategoryForm(prev => ({ ...prev, heroImage: dataUrl }));
                          })
                          .catch(() => {});
                      }} 
                      className="hidden" 
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Description</label>
                <textarea 
                  rows={2} 
                  value={categoryForm.description} 
                  onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button type="button" onClick={() => setShowCategoryModal(false)} className="px-4 py-2 bg-white/5 text-stone-300 rounded-lg text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110">
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: PORTFOLIO PROJECT ADD / EDIT (COMPLETE MANAGEMENT) */}
      {/* ------------------------------------------------------------- */}
      {showProjectModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-brand-navy border-2 border-brand-gold/60 rounded-2xl w-full max-w-2xl p-6 sm:p-7 space-y-5 shadow-2xl animate-fade-in my-auto max-h-[92vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center text-brand-gold">
                  <Image className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                    {editingProject ? 'Edit Portfolio Project' : 'Add New Portfolio Project'}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Supabase Storage & REST API Synchronized
                  </p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setShowProjectModal(false)} 
                className="w-7 h-7 rounded-full bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProject} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              
              {/* SECTION 1: BASIC INFORMATION */}
              <div className="space-y-3 bg-brand-dark p-4 rounded-xl border border-brand-light/40">
                <span className="text-[11px] font-heading font-black text-brand-gold uppercase tracking-wider block">
                  1. Project Identification
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Title *</label>
                    <input 
                      type="text" 
                      required 
                      value={projectForm.title} 
                      onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                      placeholder="DHA Phase 6 Luxury Villa Gate Elevation"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">URL Slug (SEO)</label>
                    <input 
                      type="text" 
                      value={projectForm.slug} 
                      onChange={(e) => setProjectForm({ ...projectForm, slug: e.target.value })}
                      placeholder="dha-phase-6-luxury-villa-gate"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Category *</label>
                    <select 
                      value={projectForm.category}
                      onChange={(e) => setProjectForm({ ...projectForm, category: e.target.value })}
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                    >
                      {categories.map(cat => (
                        <option key={cat.id || cat.name} value={cat.name}>{cat.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Type</label>
                    <input 
                      type="text" 
                      value={projectForm.projectType} 
                      onChange={(e) => setProjectForm({ ...projectForm, projectType: e.target.value })}
                      placeholder="Residential Luxury Villa"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Client Type</label>
                    <input 
                      type="text" 
                      value={projectForm.clientType} 
                      onChange={(e) => setProjectForm({ ...projectForm, clientType: e.target.value })}
                      placeholder="Private Residence / Commercial"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Location *</label>
                    <input 
                      type="text" 
                      required
                      value={projectForm.location} 
                      onChange={(e) => setProjectForm({ ...projectForm, location: e.target.value })}
                      placeholder="Islamabad, Pakistan"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Duration</label>
                    <input 
                      type="text" 
                      value={projectForm.duration} 
                      onChange={(e) => setProjectForm({ ...projectForm, duration: e.target.value })}
                      placeholder="14 Days / 3 Weeks"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Completion Year</label>
                    <input 
                      type="text" 
                      value={projectForm.completedDate} 
                      onChange={(e) => setProjectForm({ ...projectForm, completedDate: e.target.value })}
                      placeholder="2026"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Status *</label>
                    <select
                      value={projectForm.status}
                      onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value })}
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                    >
                      <option value="Completed">Completed (Public)</option>
                      <option value="In Progress">In Progress (Active Project)</option>
                      <option value="Published">Published (Public)</option>
                      <option value="Draft">Draft (Hidden)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-start gap-2 pt-5">
                    <input 
                      type="checkbox" 
                      id="featProj"
                      checked={projectForm.featured} 
                      onChange={(e) => setProjectForm({ ...projectForm, featured: e.target.checked })}
                      className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                    />
                    <label htmlFor="featProj" className="text-xs font-heading font-bold text-amber-400 uppercase cursor-pointer flex items-center gap-1">
                      <span>★ Featured on Homepage</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Short Description (Card Summary)</label>
                  <input 
                    type="text" 
                    value={projectForm.shortDescription} 
                    onChange={(e) => setProjectForm({ ...projectForm, shortDescription: e.target.value })}
                    placeholder="Brief 1-line teaser for project card..."
                    className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Full Fabrication Description *</label>
                  <textarea 
                    rows={3} 
                    required 
                    value={projectForm.description} 
                    onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                    placeholder="Full fabrication package including 14ft CNC laser gate, rust-proof hot-dip zinc primer, and Italian automation motor..."
                    className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Materials Used</label>
                    <input 
                      type="text" 
                      value={projectForm.materials} 
                      onChange={(e) => setProjectForm({ ...projectForm, materials: e.target.value })}
                      placeholder="Grade A Mild Steel, CNC Laser Plate, Powder Coat"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Services Provided</label>
                    <input 
                      type="text" 
                      value={projectForm.services} 
                      onChange={(e) => setProjectForm({ ...projectForm, services: e.target.value })}
                      placeholder="CAD Design, CNC Laser Cutting, On-Site Installation"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: MULTI-ANGLE IMAGE GALLERY */}
              <div className="space-y-3 bg-brand-dark p-4 rounded-xl border border-brand-light/40">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-heading font-black text-brand-gold uppercase tracking-wider block">
                    2. Multi-Angle Project Photography (Front, Detail, Side, Installed)
                  </span>
                  {isUploadingImage && (
                    <span className="text-[10px] text-brand-gold font-mono animate-pulse font-bold">
                      Uploading to Storage...
                    </span>
                  )}
                </div>

                {/* 4 Multi-View Gallery Slots */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: '1. Front View (Main)', index: 0 },
                    { label: '2. Close-up Detail', index: 1 },
                    { label: '3. Side Angle', index: 2 },
                    { label: '4. Installed View', index: 3 }
                  ].map(({ label, index }) => {
                    const currentImg = projectForm.galleryImages[index] || '';
                    return (
                      <div key={index} className="space-y-1.5 bg-brand-navy p-2.5 rounded-lg border border-brand-light/40 flex flex-col justify-between">
                        <span className="text-[9.5px] font-mono text-slate-300 font-bold uppercase block truncate">
                          {label}
                        </span>

                        <div className="relative aspect-[4/3] rounded overflow-hidden bg-black border border-stone-700">
                          {currentImg ? (
                            <>
                              <img 
                                src={currentImg || FALLBACK_IMAGE_URL} 
                                alt={label} 
                                onError={handleImageError}
                                className="w-full h-full object-cover" 
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setProjectForm(prev => {
                                    const nextG = [...prev.galleryImages];
                                    nextG[index] = '';
                                    return { ...prev, galleryImages: nextG };
                                  });
                                }}
                                className="absolute top-1 right-1 p-0.5 bg-red-600/80 hover:bg-red-600 text-white rounded text-[9px] cursor-pointer"
                                title="Remove photo"
                              >
                                ✕
                              </button>
                            </>
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-slate-600 text-[10px]">
                              <Image className="w-5 h-5 mb-1" />
                              <span>No image</span>
                            </div>
                          )}
                        </div>

                        <label className="w-full py-1 px-2 bg-brand-gold/15 hover:bg-brand-gold/25 border border-brand-gold/40 text-brand-gold rounded text-[10px] font-mono font-bold cursor-pointer text-center flex items-center justify-center gap-1 transition">
                          <Upload className="w-3 h-3" />
                          <span>{currentImg ? 'Replace' : 'Upload'}</span>
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={(e) => handlePortfolioImageUpload(e, index)}
                            className="hidden" 
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 3: ENGINEERING SPECIFICATIONS */}
              <div className="space-y-3 bg-brand-dark p-4 rounded-xl border border-brand-light/40">
                <span className="text-[11px] font-heading font-black text-brand-gold uppercase tracking-wider block">
                  3. Certified Engineering Specifications & Deliverables
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Steel Material Grade</label>
                    <input 
                      type="text" 
                      value={projectForm.steelGrade} 
                      onChange={(e) => setProjectForm({ ...projectForm, steelGrade: e.target.value })}
                      placeholder="Grade A Structural Mild Carbon Steel"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Standard Gauge</label>
                    <input 
                      type="text" 
                      value={projectForm.gauge} 
                      onChange={(e) => setProjectForm({ ...projectForm, gauge: e.target.value })}
                      placeholder="14-Gauge (2.0mm) & 12-Gauge (2.5mm)"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Surface Coating / Finish</label>
                    <input 
                      type="text" 
                      value={projectForm.finish} 
                      onChange={(e) => setProjectForm({ ...projectForm, finish: e.target.value })}
                      placeholder="Matte Black Electrostatic Powder Coating"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Gate Automation</label>
                    <input 
                      type="text" 
                      value={projectForm.automation} 
                      onChange={(e) => setProjectForm({ ...projectForm, automation: e.target.value })}
                      placeholder="Italian Heavy-Duty 800KG Sliding Motor"
                      className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Executed Deliverables (Comma-separated)</label>
                  <input 
                    type="text" 
                    value={projectForm.deliverablesString} 
                    onChange={(e) => setProjectForm({ ...projectForm, deliverablesString: e.target.value })}
                    placeholder="Main Entrance Gate, Boundary Wall Security Grills, Balcony Safety Railings"
                    className="w-full bg-brand-navy border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/40">
                <button 
                  type="button" 
                  onClick={() => setShowProjectModal(false)} 
                  className="px-5 py-2.5 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="px-6 py-2.5 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 shadow-lg cursor-pointer"
                >
                  {editingProject ? 'Save Changes' : 'Publish Portfolio Project'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: SERVICE ADD / EDIT */}
      {/* ------------------------------------------------------------- */}
      {showServiceModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                {editingService ? 'Edit Fabrication Service' : 'Add Fabrication Service'}
              </h3>
              <button type="button" onClick={() => setShowServiceModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} onKeyDown={preventEnterSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Service Title *</label>
                <input 
                  type="text" 
                  required 
                  value={serviceForm.title} 
                  onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                  placeholder="e.g. Custom Steel Gates & Automated Entrances"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Icon Style</label>
                  <select 
                    value={serviceForm.icon}
                    onChange={(e) => setServiceForm({ ...serviceForm, icon: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  >
                    <option value="DoorClosed">DoorClosed (Gate / Door)</option>
                    <option value="Hammer">Hammer (Artisan Forge)</option>
                    <option value="Layers">Layers (Stairs / Floating)</option>
                    <option value="Shield">Shield (Stainless Balustrades)</option>
                    <option value="Maximize2">Maximize2 (Aluminum & Glass)</option>
                    <option value="Factory">Factory (Structural Trusses)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Cover Image (Photo)</label>
                  {serviceForm.image ? (
                    <div className="relative h-28 w-full rounded-lg overflow-hidden border border-stone-700 bg-black group">
                      <img 
                        src={serviceForm.image || FALLBACK_IMAGE_URL} 
                        alt="Service Preview" 
                        onError={handleImageError}
                        className="w-full h-full object-cover" 
                      />
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                        <label className="px-2.5 py-1 bg-brand-gold text-brand-dark rounded text-[10px] font-bold cursor-pointer hover:brightness-110">
                          Change Photo
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const dataUrl = await compressAdminImageFile(file);
                                if (dataUrl) setServiceForm(prev => ({ ...prev, image: dataUrl }));
                              } catch {}
                            }} 
                            className="hidden" 
                          />
                        </label>
                        <button 
                          type="button" 
                          onClick={() => setServiceForm(prev => ({ ...prev, image: '' }))}
                          className="px-2 py-1 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-500"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="h-28 w-full rounded-lg border-2 border-dashed border-brand-gold/40 hover:border-brand-gold bg-brand-gold/5 hover:bg-brand-gold/10 transition flex flex-col items-center justify-center p-2 text-center cursor-pointer group">
                      <Upload className="w-5 h-5 text-brand-gold group-hover:scale-110 transition mb-1" />
                      <span className="text-[11px] font-bold text-stone-200 block">Upload Service Photo</span>
                      <span className="text-[9px] text-stone-400 font-mono mt-0.5">Auto-optimized for live sync</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await compressAdminImageFile(file);
                            if (dataUrl) setServiceForm(prev => ({ ...prev, image: dataUrl }));
                          } catch {}
                        }} 
                        className="hidden" 
                      />
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Or Image URL (Optional)</label>
                <input
                  type="text"
                  value={serviceForm.image}
                  onChange={(e) => setServiceForm({ ...serviceForm, image: e.target.value })}
                  placeholder="https://... or /your-image.jpg"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-200 font-mono text-[11px] focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Service Overview *</label>
                <textarea 
                  rows={3} 
                  required 
                  value={serviceForm.description} 
                  onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                  placeholder="Detailed explanation of this fabrication expertise..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Key Highlights / Features (Comma separated)</label>
                <input 
                  type="text" 
                  value={serviceForm.featuresString} 
                  onChange={(e) => setServiceForm({ ...serviceForm, featuresString: e.target.value })}
                  placeholder="CNC Laser Cut, Automation Motor Ready, Anti-Corrosion Primer, 10-Year Warranty"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button type="button" onClick={() => setShowServiceModal(false)} className="px-4 py-2 bg-white/5 text-stone-300 rounded-lg text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingService}
                  className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {isSavingService ? 'Saving...' : (editingService ? 'Update Service' : 'Save Service')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: BLOG ARTICLE ADD / EDIT */}
      {/* ------------------------------------------------------------- */}
      {showBlogModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                {editingBlog ? 'Edit Blog Article' : 'Add Blog Article'}
              </h3>
              <button type="button" onClick={() => setShowBlogModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBlog} onKeyDown={preventEnterSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Article Title</label>
                <input
                  type="text"
                  required
                  value={blogForm.title}
                  onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
                  placeholder="e.g. How to Choose the Right Main Gate for Your Villa"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">URL Slug (optional)</label>
                  <input
                    type="text"
                    value={blogForm.slug}
                    onChange={(e) => setBlogForm({ ...blogForm, slug: e.target.value })}
                    placeholder="auto-generated-from-title"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Category</label>
                  <select
                    value={blogForm.category}
                    onChange={(e) => setBlogForm({ ...blogForm, category: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  >
                    <option value="Design Trends">Design Trends</option>
                    <option value="Technology">Technology</option>
                    <option value="Style Guides">Style Guides</option>
                    <option value="Steel Insights">Steel Insights</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Author</label>
                  <input
                    type="text"
                    value={blogForm.author}
                    onChange={(e) => setBlogForm({ ...blogForm, author: e.target.value })}
                    placeholder="Mughal Steel"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Read Time</label>
                  <input
                    type="text"
                    value={blogForm.readTime}
                    onChange={(e) => setBlogForm({ ...blogForm, readTime: e.target.value })}
                    placeholder="5 min read"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Publish Date</label>
                  <input
                    type="date"
                    value={blogForm.date}
                    onChange={(e) => setBlogForm({ ...blogForm, date: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Cover Image URL</label>
                  <input
                    type="text"
                    value={blogForm.featuredImage}
                    onChange={(e) => setBlogForm({ ...blogForm, featuredImage: e.target.value })}
                    placeholder="https://... or /images/article.jpg"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
              </div>

              {blogForm.featuredImage && (
                <div className="h-32 w-full rounded-lg overflow-hidden border border-stone-700 bg-black">
                  <img
                    src={blogForm.featuredImage || FALLBACK_IMAGE_URL}
                    alt="Article cover preview"
                    onError={handleImageError}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Short Excerpt</label>
                <textarea
                  rows={2}
                  required
                  value={blogForm.excerpt}
                  onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })}
                  placeholder="One or two sentences shown on the blog listing..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Article Content</label>
                <textarea
                  rows={6}
                  value={blogForm.content}
                  onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })}
                  placeholder="Full article text. Leave empty to use the excerpt."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button type="button" onClick={() => setShowBlogModal(false)} className="px-4 py-2 bg-white/5 text-stone-300 rounded-lg text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110">
                  {editingBlog ? 'Save Changes' : 'Publish Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: TESTIMONIAL ADD */}
      {/* ------------------------------------------------------------- */}
      {showTestimonialModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                Add Verified Client Review
              </h3>
              <button type="button" onClick={() => setShowTestimonialModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTestimonial} onKeyDown={preventEnterSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Customer Full Name</label>
                <input 
                  type="text" 
                  required 
                  value={testimonialForm.name} 
                  onChange={(e) => setTestimonialForm({ ...testimonialForm, name: e.target.value })}
                  placeholder="e.g. Brig. Tariq Mehmood"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">City / Location</label>
                  <input 
                    type="text" 
                    value={testimonialForm.location} 
                    onChange={(e) => setTestimonialForm({ ...testimonialForm, location: e.target.value })}
                    placeholder="DHA Islamabad"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Rating (Stars)</label>
                  <select 
                    value={testimonialForm.rating}
                    onChange={(e) => setTestimonialForm({ ...testimonialForm, rating: Number(e.target.value) })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-bold text-brand-gold"
                  >
                    <option value={5}>★★★★★ (5 Stars)</option>
                    <option value={4}>★★★★☆ (4 Stars)</option>
                    <option value={3}>★★★☆☆ (3 Stars)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Testimonial Text</label>
                <textarea 
                  rows={3} 
                  required 
                  value={testimonialForm.text} 
                  onChange={(e) => setTestimonialForm({ ...testimonialForm, text: e.target.value })}
                  placeholder="Write the client's verified review..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button type="button" onClick={() => setShowTestimonialModal(false)} className="px-4 py-2 bg-white/5 text-stone-300 rounded-lg text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110">
                  Publish Testimonial
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: ADD / EDIT TEAM MEMBER */}
      {/* ------------------------------------------------------------- */}
      {showTeamModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-fade-in max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-gold" />
                <span>{editingTeamMember ? 'Edit Team Member' : 'Add New Team Member'}</span>
              </h3>
              <button type="button" onClick={() => setShowTeamModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeam} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Full Name *</label>
                <input 
                  type="text" 
                  required 
                  value={teamForm.name} 
                  onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                  placeholder="e.g. Muhammad Qasim"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Role / Designation *</label>
                <input 
                  type="text" 
                  required 
                  value={teamForm.role} 
                  onChange={(e) => setTeamForm({ ...teamForm, role: e.target.value })}
                  placeholder="e.g. Founder & Managing Director"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              {/* Direct Photo Upload & Preview */}
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">
                  Executive Portrait Photo (Direct Upload)
                </label>
                {teamForm.image ? (
                  <div className="relative h-44 w-full rounded-xl overflow-hidden border border-brand-gold/50 bg-[#070D18] flex items-center justify-center group">
                    <div className="absolute inset-x-12 top-6 bottom-0 bg-gradient-to-t from-brand-gold/80 to-amber-600/70 rounded-t-xl opacity-80" />
                    <img 
                      src={teamForm.image} 
                      alt="Team Member Preview" 
                      onError={handleImageError}
                      className="relative z-10 h-full object-cover rounded-t-lg" 
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition z-20 flex items-center justify-center gap-2 p-2">
                      <label className="px-3 py-1.5 bg-brand-gold text-brand-dark rounded text-[11px] font-bold cursor-pointer hover:brightness-110 flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Change Photo</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void compressAdminImageFile(file)
                              .then((dataUrl) => {
                                if (dataUrl) setTeamForm(prev => ({ ...prev, image: dataUrl }));
                              })
                              .catch(() => {});
                          }} 
                          className="hidden" 
                        />
                      </label>
                      <button 
                        type="button" 
                        onClick={() => setTeamForm(prev => ({ ...prev, image: '' }))}
                        className="px-3 py-1.5 bg-red-600 text-white rounded text-[11px] font-bold hover:bg-red-500"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="h-36 w-full rounded-xl border-2 border-dashed border-brand-gold/40 hover:border-brand-gold bg-brand-gold/5 hover:bg-brand-gold/10 transition flex flex-col items-center justify-center p-3 text-center cursor-pointer group">
                    <Upload className="w-6 h-6 text-brand-gold group-hover:scale-110 transition mb-1" />
                    <span className="text-xs font-bold text-stone-200 block">Upload Portrait Photo</span>
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5">Click to choose image file (PNG, JPG, WEBP)</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        void compressAdminImageFile(file)
                          .then((dataUrl) => {
                            if (dataUrl) setTeamForm(prev => ({ ...prev, image: dataUrl }));
                          })
                          .catch(() => {});
                      }} 
                      className="hidden" 
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Bio / Profile Description</label>
                <textarea 
                  rows={3} 
                  value={teamForm.bio} 
                  onChange={(e) => setTeamForm({ ...teamForm, bio: e.target.value })}
                  placeholder="e.g. Directs structural CAD drafting, laser cut fabrication, and custom forge standards."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Display Order</label>
                  <input 
                    type="number" 
                    min={1}
                    value={teamForm.displayOrder} 
                    onChange={(e) => setTeamForm({ ...teamForm, displayOrder: Number(e.target.value) || 1 })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={teamForm.published} 
                      onChange={(e) => setTeamForm({ ...teamForm, published: e.target.checked })}
                      className="rounded accent-brand-gold w-4 h-4 cursor-pointer"
                    />
                    <span className="text-xs text-stone-200 font-bold">Show on Website</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button 
                  type="button" 
                  onClick={() => setShowTeamModal(false)} 
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold transition"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 shadow-lg"
                >
                  {editingTeamMember ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: ADD / EDIT WHAT'S YOUR PROJECT CATEGORY CONTENT & IMAGE */}
      {/* ------------------------------------------------------------- */}
      {showWipModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl animate-fade-in max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-brand-gold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand-gold" />
                  <span>{editingWipItem ? `Edit Project: ${wipForm.category}` : 'Add New Project to "What\'s Your Project"'}</span>
                </h3>
                <p className="text-[10px] text-slate-400">Independent image &amp; content for the &quot;What Is Your Project?&quot; section.</p>
              </div>
              <button type="button" onClick={() => setShowWipModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWip} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Title *</label>
                <input 
                  type="text" 
                  required 
                  value={wipForm.title || wipForm.category || ''} 
                  onChange={(e) => setWipForm({ ...wipForm, title: e.target.value, category: e.target.value })}
                  placeholder="e.g. Modern Home, Classical Villa, Commercial Plaza..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Short Description *</label>
                <textarea 
                  rows={2}
                  required 
                  value={wipForm.description || wipForm.tagline || ''} 
                  onChange={(e) => setWipForm({ ...wipForm, description: e.target.value, tagline: e.target.value })}
                  placeholder="Brief description of this project category..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Items (Comma Separated) *</label>
                <input 
                  type="text" 
                  required
                  value={wipItemsInput} 
                  onChange={(e) => setWipItemsInput(e.target.value)}
                  placeholder="e.g. Front Gate, Front Balcony, Spiral Stairs, Balcony Railings, Indoor Railings"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Separate each item with a comma. These items automatically appear inside this project category.
                </p>
              </div>

              {/* Direct Photo Upload & Preview */}
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">
                  Category Cover Photo
                </label>
                {wipForm.image ? (
                  <div className="relative h-36 w-full rounded-xl overflow-hidden border border-brand-gold/50 bg-[#070D18] flex items-center justify-center group">
                    <img 
                      src={wipForm.image} 
                      alt="Category Preview" 
                      onError={handleImageError}
                      className="w-full h-full object-cover rounded-lg" 
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition z-20 flex items-center justify-center gap-2 p-2">
                      <label className="px-3 py-1.5 bg-brand-gold text-brand-dark rounded text-[11px] font-bold cursor-pointer hover:brightness-110 flex items-center gap-1 shadow">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Change Photo</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void compressAdminImageFile(file)
                              .then((dataUrl) => {
                                if (dataUrl) setWipForm(prev => ({ ...prev, image: dataUrl }));
                              })
                              .catch(() => {});
                          }} 
                          className="hidden" 
                        />
                      </label>
                      <button 
                        type="button" 
                        onClick={() => setWipForm(prev => ({ ...prev, image: '' }))}
                        className="px-3 py-1.5 bg-red-600 text-white rounded text-[11px] font-bold hover:bg-red-500 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="h-28 w-full rounded-xl border-2 border-dashed border-brand-gold/40 hover:border-brand-gold bg-brand-gold/5 hover:bg-brand-gold/10 transition flex flex-col items-center justify-center p-3 text-center cursor-pointer group">
                    <Upload className="w-5 h-5 text-brand-gold group-hover:scale-110 transition mb-1" />
                    <span className="text-xs font-bold text-stone-200 block">Upload Category Photo</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        void compressAdminImageFile(file)
                          .then((dataUrl) => {
                            if (dataUrl) setWipForm(prev => ({ ...prev, image: dataUrl }));
                          })
                          .catch(() => {});
                      }} 
                      className="hidden" 
                    />
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button 
                  type="button" 
                  onClick={() => setShowWipModal(false)} 
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={isSavingModal}
                  className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 shadow-lg disabled:opacity-60 cursor-pointer"
                >
                  {isSavingModal ? 'Saving to Supabase...' : (editingWipItem ? 'Save Changes' : 'Add Project Category')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
            {/* ------------------------------------------------------------- */}
      {/* MODAL: ADD / EDIT SUBCATEGORY (WHAT IS YOUR PROJECT)           */}
      {/* ------------------------------------------------------------- */}
      {showSubcategoryModal && managingDesignsCategory && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl animate-fade-in max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-brand-gold flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-gold" />
                  <span>{editingSubcategoryItem ? `Edit Subcategory: ${subcategoryForm.title}` : 'Add New Subcategory'}</span>
                </h3>
                <p className="text-[10px] text-slate-400">
                  Category: <span className="text-brand-gold font-bold">{managingDesignsCategory.category}</span> — Subcategories represent item types like Front Gates, Balcony Railings, etc.
                </p>
              </div>
              <button type="button" onClick={() => setShowSubcategoryModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubcategory} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Subcategory Title *</label>
                <input
                  type="text"
                  required
                  value={subcategoryForm.title}
                  onChange={(e) => setSubcategoryForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Front Gate, Spiral Stairs, Balcony Railings..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={subcategoryForm.description}
                  onChange={(e) => setSubcategoryForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="e.g. Architectural front driveway gates with automated sliding and swing options..."
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    value={subcategoryForm.displayOrder}
                    onChange={(e) => setSubcategoryForm(prev => ({ ...prev, displayOrder: parseInt(e.target.value) || 1 }))}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-mono"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-stone-300">
                    <input
                      type="checkbox"
                      checked={subcategoryForm.active}
                      onChange={(e) => setSubcategoryForm(prev => ({ ...prev, active: e.target.checked }))}
                      className="accent-brand-gold w-4 h-4"
                    />
                    <span className="text-xs font-bold">Active Subcategory</span>
                  </label>
                </div>
              </div>

              {/* Subcategory Image Upload */}
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Subcategory Image</label>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-16 rounded-lg bg-black border border-brand-light/40 overflow-hidden shrink-0 flex items-center justify-center">
                    {subcategoryForm.image ? (
                      <img src={subcategoryForm.image} alt="Preview" className="w-full h-full object-cover" onError={handleImageError} />
                    ) : (
                      <span className="text-[9px] text-slate-500 font-mono">No Image</span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-gold/15 text-brand-gold hover:bg-brand-gold hover:text-brand-dark border border-brand-gold/40 rounded-lg text-xs font-bold cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Subcategory Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void compressAdminImageFile(file)
                            .then((dataUrl) => {
                              if (dataUrl) setSubcategoryForm(prev => ({ ...prev, image: dataUrl }));
                            })
                            .catch(() => {});
                        }}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-slate-400">
                      Upload a photo representing this subcategory (e.g. sample front gate or railings).
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-brand-light/30">
                <button
                  type="button"
                  onClick={() => setShowSubcategoryModal(false)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-gold hover:brightness-110 text-brand-dark rounded-lg text-xs font-heading font-black uppercase tracking-wider flex items-center gap-1.5 transition shadow cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingSubcategoryItem ? 'Save Changes' : 'Create Subcategory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT WHAT'S YOUR PROJECT DESIGN ITEM */}
      {/* ------------------------------------------------------------- */}
      {showDesignModal && managingDesignsCategory && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl animate-fade-in max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-brand-gold flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-gold" />
                  <span>{editingDesignItem ? 'Edit Project Design' : 'Add New Project Design'}</span>
                </h3>
                <p className="text-[10px] text-slate-400">
                  Category: <span className="text-brand-gold font-bold">{managingDesignsCategory.category}</span> — Independent design with direct size/price calculator &amp; shared cart ordering.
                </p>
              </div>
              <button type="button" onClick={() => setShowDesignModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDesign} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              {/* Associate with Existing Product */}
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  Connect to Existing Product <span className="text-brand-gold font-normal">(Auto-fills pricing, codes &amp; calculator)</span>
                </label>
                <select
                  value={designForm.associatedProductId || ''}
                  onChange={(e) => handleSelectAssociatedProduct(e.target.value)}
                  className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white focus:border-brand-gold focus:outline-none"
                >
                  <option value="">-- Custom Design / Select Product --</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.productCode}) — PKR {p.pricePerSqFt ? `${p.pricePerSqFt.toLocaleString()}/sq ft` : 'Custom'}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Connecting an existing product lets customers directly use its Size &amp; Price Calculator and add to cart.
                </p>
              </div>

              {/* Design Title & Item Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Design Title *</label>
                  <input 
                    type="text" 
                    value={designForm.title} 
                    onChange={(e) => setDesignForm(prev => ({ ...prev, title: e.target.value }))} 
                    placeholder="e.g. Modern Laser Cut Front Gate"
                    required 
                    className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white focus:border-brand-gold focus:outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Item / Design Type</label>
                  <input 
                    type="text" 
                    value={designForm.itemType || ''} 
                    onChange={(e) => setDesignForm(prev => ({ ...prev, itemType: e.target.value }))} 
                    placeholder="e.g. Front Gate, Balcony, Stairs" 
                    className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white focus:border-brand-gold focus:outline-none" 
                  />
                </div>
              </div>

              {/* Image Upload & Preview */}
              <div>
                <label className="block text-slate-300 font-bold mb-1">Design Image</label>
                <div className="flex items-center gap-3">
                  <div className="w-20 h-16 rounded-lg bg-black border border-brand-light/40 overflow-hidden shrink-0 flex items-center justify-center">
                    {designForm.image ? (
                      <img src={designForm.image} alt="Preview" className="w-full h-full object-cover" onError={handleImageError} />
                    ) : (
                      <span className="text-[9px] text-slate-500 font-mono">No Image</span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-gold/15 text-brand-gold hover:bg-brand-gold hover:text-brand-dark border border-brand-gold/40 rounded-lg text-xs font-bold cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Device Image</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleDesignImageUpload(file);
                        }} 
                        className="hidden" 
                      />
                    </label>
                    <input 
                      type="text" 
                      value={designForm.image} 
                      onChange={(e) => setDesignForm(prev => ({ ...prev, image: e.target.value }))} 
                      placeholder="Or enter Image URL (e.g. /images/... or https://...)" 
                      className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-1.5 text-white text-[11px] focus:border-brand-gold focus:outline-none" 
                    />
                  </div>
                </div>
              </div>

              {/* Pricing & Product Code */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Price per Sq. Ft (PKR)</label>
                  <input 
                    type="number" 
                    min="0"
                    step="50"
                    value={designForm.pricePerSqFt || ''} 
                    onChange={(e) => setDesignForm(prev => ({ ...prev, pricePerSqFt: Number(e.target.value) }))} 
                    placeholder="2500" 
                    className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white font-mono focus:border-brand-gold focus:outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Product Code</label>
                  <input 
                    type="text" 
                    value={designForm.associatedProductCode || ''} 
                    onChange={(e) => setDesignForm(prev => ({ ...prev, associatedProductCode: e.target.value }))} 
                    placeholder="e.g. MFG-G001" 
                    className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white font-mono focus:border-brand-gold focus:outline-none" 
                  />
                </div>
              </div>

              {/* Specs (Gauge & Finish) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Gauge Specification</label>
                  <input 
                    type="text" 
                    value={designForm.gaugeSpec || ''} 
                    onChange={(e) => setDesignForm(prev => ({ ...prev, gaugeSpec: e.target.value }))} 
                    placeholder="e.g. 14-Gauge (2.0mm) Cold-Rolled MS" 
                    className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white focus:border-brand-gold focus:outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Finish / Coating</label>
                  <input 
                    type="text" 
                    value={designForm.finishSpec || ''} 
                    onChange={(e) => setDesignForm(prev => ({ ...prev, finishSpec: e.target.value }))} 
                    placeholder="e.g. Electrostatic Powder Coat" 
                    className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white focus:border-brand-gold focus:outline-none" 
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-slate-300 font-bold mb-1">Design Description / Fabrication Notes</label>
                <textarea 
                  value={designForm.description || ''} 
                  onChange={(e) => setDesignForm(prev => ({ ...prev, description: e.target.value }))} 
                  rows={2} 
                  placeholder="Details about craftsmanship, laser cutting, welding, or site delivery..." 
                  className="w-full bg-black/50 border border-brand-light/40 rounded-lg px-3 py-2 text-white focus:border-brand-gold focus:outline-none resize-none" 
                />
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button 
                  type="button" 
                  onClick={() => setShowDesignModal(false)} 
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 shadow-lg cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingDesignItem ? 'Update Design' : 'Add Design to Subcategory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: ADD / EDIT COMPLETE PROJECT */}
      {/* ------------------------------------------------------------- */}
      {showShowcaseModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl animate-fade-in max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-brand-gold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-brand-gold" />
                  <span>{editingShowcase ? 'Edit Complete Project' : 'Add Complete Project'}</span>
                </h3>
                <p className="text-[10px] text-slate-400">Displayed live on Homepage under &quot;Complete Projects&quot;</p>
              </div>
              <button type="button" onClick={() => setShowShowcaseModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveShowcase} onKeyDown={preventEnterSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Title *</label>
                <input 
                  type="text" 
                  required 
                  value={showcaseForm.title} 
                  onChange={(e) => setShowcaseForm({ ...showcaseForm, title: e.target.value })}
                  placeholder="e.g. 1 Kanal Luxury Residence - Faisalabad"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2.5 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Category *</label>
                  <select
                    value={showcaseForm.category || 'Housing Society'}
                    onChange={(e) => setShowcaseForm({ ...showcaseForm, category: e.target.value })}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                  >
                    {categories.map(cat => (
                      <option key={`showcase-cat-${cat.id || cat.name}`} value={cat.name}>{cat.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Site Location *</label>
                  <input 
                    type="text" 
                    required 
                    value={showcaseForm.location} 
                    onChange={(e) => setShowcaseForm({ ...showcaseForm, location: e.target.value })}
                    placeholder="e.g. Canal Road, Faisalabad"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Client / Project Type *</label>
                  <input 
                    type="text" 
                    required 
                    value={showcaseForm.clientType} 
                    onChange={(e) => setShowcaseForm({ ...showcaseForm, clientType: e.target.value })}
                    placeholder="e.g. Private Luxury Villa"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
              </div>

              {/* Direct Photo Upload & Preview */}
              <div className="space-y-2">
                <label className="block text-[10px] text-slate-300 uppercase font-bold">
                  Site / Project Picture (Direct Upload)
                </label>
                {showcaseForm.image ? (
                  <div className="relative h-44 w-full rounded-xl overflow-hidden border border-brand-gold/50 bg-[#070D18] flex items-center justify-center group">
                    <img 
                      src={showcaseForm.image} 
                      alt="Complete Project Preview" 
                      onError={handleImageError}
                      className="w-full h-full object-cover rounded-lg" 
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition z-20 flex items-center justify-center gap-2 p-2">
                      <label className="px-3 py-1.5 bg-brand-gold text-brand-dark rounded text-[11px] font-bold cursor-pointer hover:brightness-110 flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Change Photo</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const dataUrl = await compressAdminImageFile(file);
                              if (dataUrl) setShowcaseForm(prev => ({ ...prev, image: dataUrl }));
                            } catch {}
                          }} 
                          className="hidden" 
                        />
                      </label>
                      <button 
                        type="button" 
                        onClick={() => setShowcaseForm(prev => ({ ...prev, image: '' }))}
                        className="px-3 py-1.5 bg-red-600 text-white rounded text-[11px] font-bold hover:bg-red-500"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="h-36 w-full rounded-xl border-2 border-dashed border-brand-gold/40 hover:border-brand-gold bg-brand-gold/5 hover:bg-brand-gold/10 transition flex flex-col items-center justify-center p-3 text-center cursor-pointer group">
                    <Upload className="w-6 h-6 text-brand-gold group-hover:scale-110 transition mb-1" />
                    <span className="text-xs font-bold text-stone-200 block">Upload Site Photo</span>
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5">Auto-optimized for live sync (PNG, JPG, WEBP)</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressAdminImageFile(file);
                          if (dataUrl) setShowcaseForm(prev => ({ ...prev, image: dataUrl }));
                        } catch {}
                      }} 
                      className="hidden" 
                    />
                  </label>
                )}
                <input
                  type="text"
                  value={showcaseForm.image}
                  onChange={(e) => setShowcaseForm({ ...showcaseForm, image: e.target.value })}
                  placeholder="Or paste Image URL (https://...)"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-200 font-mono text-[11px] focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Execution Status *</label>
                  <select
                    value={showcaseForm.status}
                    onChange={(e) => {
                      const st = e.target.value as 'completed' | 'ongoing';
                      setShowcaseForm({
                        ...showcaseForm,
                        status: st,
                        statusLabel: st === 'completed' ? 'Completed & Handed Over' : 'Active On-Site Erection (85%)'
                      });
                    }}
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold font-bold"
                  >
                    <option value="completed">Completed &amp; Handed Over</option>
                    <option value="ongoing">Ongoing Site Execution</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Status Badge Text</label>
                  <input 
                    type="text" 
                    value={showcaseForm.statusLabel} 
                    onChange={(e) => setShowcaseForm({ ...showcaseForm, statusLabel: e.target.value })}
                    placeholder="e.g. Completed & Handed Over"
                    className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-300 uppercase font-bold mb-1">Project Items / Deliverables (Comma separated)</label>
                <input 
                  type="text" 
                  value={showcaseForm.deliverables} 
                  onChange={(e) => setShowcaseForm({ ...showcaseForm, deliverables: e.target.value })}
                  placeholder="e.g. Main Driveway Gate, Boundary Wall Grills, Balcony Railings"
                  className="w-full bg-brand-dark border border-stone-700 rounded-lg p-2 text-stone-100 focus:outline-none focus:border-brand-gold"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-brand-light/30">
                <button 
                  type="button" 
                  onClick={() => setShowShowcaseModal(false)} 
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-stone-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={isSavingShowcase}
                  className="px-5 py-2 bg-brand-gold text-brand-dark rounded-lg font-heading font-black text-xs uppercase tracking-wider hover:brightness-110 shadow-lg disabled:opacity-60 cursor-pointer"
                >
                  {isSavingShowcase ? 'Saving...' : (editingShowcase ? 'Save Changes' : 'Add Complete Project')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: VIEW QUOTE FULL DETAIL */}
      {/* ------------------------------------------------------------- */}
      {viewingQuote && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-fade-in text-xs">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                Quote Request #{viewingQuote.id.slice(-6)}
              </h3>
              <button type="button" onClick={() => setViewingQuote(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 font-sans">
              <div className="bg-brand-dark p-3.5 rounded-lg border border-stone-800 space-y-1.5">
                <span className="text-[10px] text-brand-gold font-mono font-bold uppercase tracking-wider block">Customer Details</span>
                <p className="font-bold text-stone-100 text-sm">{viewingQuote.customer?.firstName} {viewingQuote.customer?.lastName}</p>
                <p className="text-slate-400 font-mono">📞 Phone: {viewingQuote.customer?.phone}</p>
                <p className="text-slate-400 font-mono">✉️ Email: {viewingQuote.customer?.email}</p>
                <p className="text-slate-400">📍 Address: {viewingQuote.customer?.address || `${viewingQuote.customer?.city || 'Pakistan'}`}</p>
              </div>

              <div className="bg-brand-dark p-3.5 rounded-lg border border-stone-800 space-y-1.5">
                <span className="text-[10px] text-brand-gold font-mono font-bold uppercase tracking-wider block">Fabrication Specifications</span>
                <p className="font-bold text-stone-100">{viewingQuote.doorStyle || viewingQuote.projectType || viewingQuote.productCategory}</p>
                <p className="text-slate-300 font-mono">Dimensions: {viewingQuote.dimensions.width}' Width × {viewingQuote.dimensions.height}' Height</p>
                <p className="text-slate-300 font-mono">Quantity: {viewingQuote.dimensions.qty} Unit(s)</p>
                <p className="text-slate-300 font-mono">Quoted Amount: <span className="text-brand-gold font-bold">Rs. {(viewingQuote.estimatedPrice || 0).toLocaleString()}</span></p>
                <p className="text-slate-400 italic mt-1.5">Client Notes: "{viewingQuote.notes || 'No extra remarks'}"</p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-brand-light/30">
              <button 
                onClick={() => setViewingQuote(null)}
                className="px-5 py-2 bg-brand-gold text-brand-dark font-heading font-black text-xs uppercase tracking-wider rounded-lg"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: VIEW ORDER FULL DETAIL */}
      {/* ------------------------------------------------------------- */}
      {viewingOrder && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-fade-in text-xs">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                Fabrication Order #{viewingOrder.id.slice(-6)}
              </h3>
              <button type="button" onClick={() => setViewingOrder(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 font-sans">
              <div className="bg-brand-dark p-3.5 rounded-lg border border-stone-800 space-y-1.5">
                <span className="text-[10px] text-brand-gold font-mono font-bold uppercase tracking-wider block">Client Details</span>
                <p className="font-bold text-stone-100 text-sm">{viewingOrder.customerName}</p>
                <p className="text-slate-400 font-mono">📞 Phone: {viewingOrder.customerPhone || viewingOrder.customer?.phone || 'N/A'}</p>
                <p className="text-slate-400 font-mono">✉️ Email: {viewingOrder.customerEmail}</p>
                <p className="text-slate-400">📍 Site Delivery: {viewingOrder.shippingAddress?.street}, {viewingOrder.shippingAddress?.city}</p>
              </div>

              <div className="bg-brand-dark p-3.5 rounded-lg border border-stone-800 space-y-2">
                <span className="text-[10px] text-brand-gold font-mono font-bold uppercase tracking-wider block">Ordered Items</span>
                {viewingOrder.items?.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs py-1 border-b border-stone-800 last:border-0">
                    <div>
                      <p className="font-bold text-stone-100">{item.productName}</p>
                      <p className="text-[10px] text-slate-400 font-mono">Qty: {item.quantity} &bull; {item.width}ft × {item.height}ft</p>
                    </div>
                    <span className="font-mono font-bold text-brand-gold">Rs. {(item.totalPrice || 0).toLocaleString()}</span>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-2 font-mono font-bold text-sm">
                  <span>Grand Total:</span>
                  <span className="text-brand-gold">Rs. {(viewingOrder.total || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-brand-light/30">
              <button 
                onClick={() => setViewingOrder(null)}
                className="px-5 py-2 bg-brand-gold text-brand-dark font-heading font-black text-xs uppercase tracking-wider rounded-lg"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: VIEW CUSTOMER HISTORY */}
      {/* ------------------------------------------------------------- */}
      {viewingCustomer && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl animate-fade-in text-xs">
            <div className="flex justify-between items-center border-b border-brand-light/40 pb-3">
              <div>
                <h3 className="font-heading font-black text-base uppercase text-brand-gold">
                  {viewingCustomer.name}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">{viewingCustomer.email} &bull; {viewingCustomer.phone}</p>
              </div>
              <button type="button" onClick={() => setViewingCustomer(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              
              {/* Summary */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-brand-dark p-3 rounded-lg border border-stone-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Orders</span>
                  <span className="text-lg font-heading font-black text-stone-100">{viewingCustomer.ordersCount}</span>
                </div>
                <div className="bg-brand-dark p-3 rounded-lg border border-stone-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Quotes</span>
                  <span className="text-lg font-heading font-black text-brand-gold">{viewingCustomer.quotesCount}</span>
                </div>
                <div className="bg-brand-dark p-3 rounded-lg border border-stone-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Spent</span>
                  <span className="text-sm font-heading font-black text-brand-gold">Rs. {viewingCustomer.totalSpent.toLocaleString()}</span>
                </div>
              </div>

              {/* Order History */}
              <div className="bg-brand-dark p-4 rounded-xl border border-stone-800 space-y-2">
                <span className="text-xs font-heading font-bold uppercase tracking-wider text-brand-gold block">
                  Fabrication Order History
                </span>
                {viewingCustomer.orderHistory?.length > 0 ? (
                  viewingCustomer.orderHistory.map((o: Order) => (
                    <div key={o.id} className="py-2 border-b border-stone-800 last:border-0 flex justify-between items-center text-xs">
                      <div>
                        <p className="font-bold text-stone-100">Order #{o.id.slice(-6)}</p>
                        <p className="text-[10px] text-slate-400">{o.items?.map(i => i.productName).join(', ')}</p>
                      </div>
                      <span className="font-mono font-bold text-brand-gold">Rs. {(o.total || 0).toLocaleString()}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 text-[11px] italic">No completed orders yet.</p>
                )}
              </div>

              {/* Quote History */}
              <div className="bg-brand-dark p-4 rounded-xl border border-stone-800 space-y-2">
                <span className="text-xs font-heading font-bold uppercase tracking-wider text-brand-gold block">
                  Quote Requests Submitted
                </span>
                {viewingCustomer.quoteHistory?.length > 0 ? (
                  viewingCustomer.quoteHistory.map((q: Quote) => (
                    <div key={q.id} className="py-2 border-b border-stone-800 last:border-0 flex justify-between items-center text-xs">
                      <div>
                        <p className="font-bold text-stone-100">{q.doorStyle || q.projectType || 'Custom Gate'}</p>
                        <p className="text-[10px] text-slate-400">{q.dimensions.width}' × {q.dimensions.height}' (Qty: {q.dimensions.qty})</p>
                      </div>
                      <span className="font-mono font-bold text-brand-gold">Rs. {(q.estimatedPrice || 0).toLocaleString()}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 text-[11px] italic">No quote requests recorded.</p>
                )}
              </div>

            </div>

            <div className="flex justify-end pt-3 border-t border-brand-light/30">
              <button 
                onClick={() => setViewingCustomer(null)}
                className="px-5 py-2 bg-brand-gold text-brand-dark font-heading font-black text-xs uppercase tracking-wider rounded-lg"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminPage;
