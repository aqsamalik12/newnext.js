'use client';
import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Link, useNavigate, useLocation } from '@/lib/router';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';
import { useData } from '../../context/DataContext';
import { useBranding } from '../../context/BrandingContext';
import { useCurrency, CURRENCIES, type CurrencyCode } from '../../context/CurrencyContext';
import { MegaMenu } from './MegaMenu';
import { useAuth } from '../../context/AuthContext';
import { 
  Search, Heart, Menu, X, Phone, MessageCircle, 
  ChevronDown, ChevronRight, Layers, Sparkles, Shield, Compass, 
  FileText, CheckCircle, Globe, MapPin, Eye, Grid, DoorClosed, Star,
  LogOut, User as UserIcon, Home, Cog, Package, Image as ImageIcon, Mail,
  ShoppingBag
} from 'lucide-react';
import { prefetchRoute } from '../../utils/prefetchRoutes';
import { handleImageError, FALLBACK_IMAGE_URL } from '../../utils/imageFallback';

export const Header: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { wishlist } = useWishlist();
  const { products, settings, getWhatsAppUrl, categories } = useData();
  const { companyName, shortName, subName, logoUrl } = useBranding();
  const { currency, setCurrency } = useCurrency();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cart, setCartOpen } = useCart();
  const totalCartCount = cart.reduce((acc, item) => acc + (item.quantity || 1), 0);

  // Scroll detection for sticky header transition
  const [isScrolled, setIsScrolled] = useState(false);

  // Navigation states
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMegaType, setActiveMegaType] = useState<'categories' | 'items' | 'services' | 'more' | null>(null);

  // Hover & debounced close timer for smooth dropdown interaction
  const megaTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnterMega = (type: 'categories' | 'items' | 'services' | 'more') => {
    if (megaTimeoutRef.current) {
      clearTimeout(megaTimeoutRef.current);
      megaTimeoutRef.current = null;
    }
    setActiveMegaType(type);
  };

  const handleMouseLeaveMega = () => {
    if (megaTimeoutRef.current) {
      clearTimeout(megaTimeoutRef.current);
    }
    megaTimeoutRef.current = setTimeout(() => {
      setActiveMegaType(null);
    }, 250);
  };

  const handleToggleMega = (type: 'categories' | 'items' | 'services' | 'more') => {
    if (megaTimeoutRef.current) {
      clearTimeout(megaTimeoutRef.current);
      megaTimeoutRef.current = null;
    }
    setActiveMegaType(prev => prev === type ? null : type);
  };

  // Mobile Accordion States
  const [mobileExpandedSection, setMobileExpandedSection] = useState<'about' | 'projects' | 'products' | 'services' | 'company' | null>(null);


  // Search states
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<typeof products>([]);

  // Optimized 60-120 FPS Scroll Spy & Sticky Header handler (Zero layout thrashing on touchpad gestures)
  const [activeSection, setActiveSection] = useState<string>('home');
  const isScrolledRef = useRef<boolean>(false);
  const activeSectionRef = useRef<string>('home');

  useEffect(() => {
    let animationFrameId: number | null = null;
    let isTicking = false;

    const sections = ['home', 'what-is-your-project', 'products', 'services', 'portfolio', 'projects', 'reviews', 'about', 'contact'];

    const onScroll = () => {
      if (!isTicking) {
        animationFrameId = window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          const newScrolled = currentScrollY > 20;

          // Only update state when scrolled boolean state actually changes
          if (newScrolled !== isScrolledRef.current) {
            isScrolledRef.current = newScrolled;
            setIsScrolled(newScrolled);
          }

          // On Home page, update scrollspy if section changed
          if (location.pathname === '/') {
            const scrollPos = currentScrollY + 160;
            let currentSec = 'home';
            for (let i = sections.length - 1; i >= 0; i--) {
              const el = document.getElementById(sections[i]);
              if (el && scrollPos >= el.offsetTop) {
                currentSec = sections[i];
                break;
              }
            }
            if (currentSec !== activeSectionRef.current) {
              activeSectionRef.current = currentSec;
              setActiveSection(currentSec);
            }
          }

          isTicking = false;
        });
        isTicking = true;
      }
    };

    if (location.pathname !== '/') {
      setActiveSection('');
      activeSectionRef.current = '';
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, [location.pathname]);

  // Close menus on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setActiveMegaType(null);
    setSearchOpen(false);
  }, [location.pathname]);

  const wishlistCount = wishlist.length;

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }
    let el = document.getElementById(sectionId);
    if (!el && (sectionId === 'portfolio' || sectionId === 'projects')) {
      el = document.getElementById('projects') || document.getElementById('portfolio');
    }
    if (el) {
      const headerOffset = 90;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
      return true;
    }
    return false;
  };

  const handleNavClick = (sectionId: string, fallbackPath?: string) => {
    setActiveMegaType(null);
    setMobileMenuOpen(false);

    if (location.pathname === '/' || location.pathname === '') {
      const didScroll = scrollToSection(sectionId);
      if (!didScroll && fallbackPath) {
        navigate(fallbackPath);
      }
      return;
    }

    navigate(fallbackPath || `/#${sectionId}`);
    setTimeout(() => {
      scrollToSection(sectionId);
    }, 120);
  };

  // Search logic
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const q = searchQuery.toLowerCase().trim();
    const results = products.filter(p => 
      p.name.toLowerCase().includes(q) || 
      p.category.toLowerCase().includes(q) || 
      p.productCode?.toLowerCase().includes(q) ||
      p.sku?.toLowerCase().includes(q) ||
      p.item?.toLowerCase().includes(q)
    ).slice(0, 6);
    setSearchResults(results);
  }, [searchQuery, products]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const executeSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearchOpen(false);
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
    }
  };

  const isNavActive = (sectionId: string, path: string) => {
    if (location.pathname === '/' || location.pathname === '') {
      if (activeSection === sectionId) return true;
      if (sectionId === 'portfolio' && activeSection === 'projects') return true;
      if (sectionId === 'projects' && activeSection === 'portfolio') return true;
      return false;
    }
    if (location.pathname.startsWith(path) && path !== '/') return true;
    return false;
  };

  const whatsappDirectUrl = getWhatsAppUrl(
    `Hello Mughal Steel Fabrication! I am browsing your architectural catalog and would like to request an instant design estimate.`
  );

  return (
    <>
      {/* ======================================================== */}
      {/* MAIN NAVIGATION HEADER (PERFECT RESPONSIVE LAYOUT) */}
      {/* ======================================================== */}
      <header 
        className={`sticky top-0 z-50 w-full transition-all duration-300 ${
          isScrolled 
            ? 'bg-[#070D18]/95 backdrop-blur-md shadow-2xl py-2.5 border-b border-brand-gold/40' 
            : 'bg-[#070D18] py-3 border-b border-brand-gold/25'
        }`}
      >
        <div className="w-full px-3 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between">
          
          {/* 1. LEFT CORNER: LOGO EMBLEM + MUGHAL STEEL BRANDING */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Mobile Menu Icon for small screens */}
            <button 
              className="lg:hidden p-1.5 text-stone-300 hover:text-brand-gold transition-colors rounded"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-6 h-6" />
            </button>

            <Link 
              to="/" 
              className="flex items-center gap-2.5 sm:gap-3 group shrink-0 select-none py-0.5" 
              title={companyName}
            >
              {/* Emblem Logo */}
              <div className="relative rounded-lg overflow-hidden shrink-0 border border-brand-gold/40 shadow-[0_0_15px_rgba(212,175,55,0.15)] group-hover:border-brand-gold transition duration-300">
                {logoUrl.startsWith('/') ? (
                  <Image
                    src={logoUrl}
                    alt={`${companyName} Logo`}
                    width={44}
                    height={44}
                    sizes="44px"
                    quality={75}
                    className="h-9 sm:h-10 md:h-11 w-9 sm:w-10 md:w-11 object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <img
                    src={logoUrl}
                    alt={`${companyName} Logo`}
                    width={44}
                    height={44}
                    decoding="async"
                    onError={handleImageError}
                    className="h-9 sm:h-10 md:h-11 w-9 sm:w-10 md:w-11 object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                )}
              </div>

              {/* Professional Brand Title & Subtitle */}
              <div className="flex flex-col">
                <span className="font-heading font-black text-sm sm:text-base md:text-lg tracking-wider text-stone-100 uppercase leading-tight group-hover:text-brand-gold transition-colors duration-200 whitespace-nowrap">
                  {shortName}
                </span>
                <span className="text-[8px] sm:text-[9px] font-mono tracking-[0.2em] text-brand-gold font-bold uppercase mt-0.5 leading-none whitespace-nowrap">
                  {subName}
                </span>
              </div>
            </Link>
          </div>

          {/* 2. CENTER: NAVIGATION MENU ITEMS (CLEAN SPACING & ZERO OVERLAP) */}
          <div className="hidden lg:flex items-center justify-center flex-1 mx-2 xl:mx-5 shrink">
            <nav className="flex items-center space-x-2.5 xl:space-x-4 font-heading">
              
              {/* 1. HOME */}
              <button 
                type="button"
                onClick={() => handleNavClick('home', '/')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center whitespace-nowrap ${
                  isNavActive('home', '/') && location.pathname === '/' 
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                HOME
              </button>

              {/* 2. WHAT IS YOUR PROJECT */}
              <div 
                className="relative group/nav"
                onMouseEnter={() => { handleMouseEnterMega('categories'); prefetchRoute('categories'); }}
                onMouseLeave={handleMouseLeaveMega}
              >
                <button 
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNavClick('what-is-your-project', '/what-is-your-project');
                  }}
                  className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center gap-1 whitespace-nowrap ${
                    isNavActive('what-is-your-project', '/what-is-your-project') || isNavActive('projects', '/categories') || activeMegaType === 'categories'
                      ? 'text-brand-gold font-bold' 
                      : 'text-stone-300 hover:text-brand-gold'
                  }`}
                >
                  <span>WHAT IS YOUR PROJECT</span>
                  <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${activeMegaType === 'categories' ? 'rotate-180 text-brand-gold' : 'text-stone-400 group-hover/nav:text-brand-gold'}`} />
                </button>
              </div>

              {/* 3. ITEMS */}
              <div 
                className="relative group/nav"
                onMouseEnter={() => { handleMouseEnterMega('items'); prefetchRoute('products'); }}
                onMouseLeave={handleMouseLeaveMega}
              >
                <button 
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveMegaType(null);
                    navigate('/items');
                  }}
                  className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center gap-1 whitespace-nowrap ${
                    location.pathname === '/items' || activeMegaType === 'items'
                      ? 'text-brand-gold font-bold' 
                      : 'text-stone-300 hover:text-brand-gold'
                  }`}
                >
                  <span>ITEMS</span>
                  <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${activeMegaType === 'items' ? 'rotate-180 text-brand-gold' : 'text-stone-400 group-hover/nav:text-brand-gold'}`} />
                </button>
              </div>

              {/* 4. PRODUCTS */}
              <button 
                type="button"
                onClick={() => {
                  setActiveMegaType(null);
                  navigate('/products');
                }}
                onMouseEnter={() => prefetchRoute('products')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center whitespace-nowrap ${
                  isNavActive('products', '/products') || isNavActive('products', '/product')
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                PRODUCTS
              </button>

              {/* 4b. DESIGN YOUR HOUSE (3D CONFIGURATOR) */}
              <button
                type="button"
                onClick={() => {
                  setActiveMegaType(null);
                  navigate('/design-your-house');
                }}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center gap-1 whitespace-nowrap ${
                  location.pathname === '/design-your-house' || location.pathname === '/try-at-home'
                    ? 'text-brand-gold font-bold'
                    : 'text-brand-gold/90 hover:text-brand-gold'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>DESIGN YOUR HOUSE</span>
              </button>

              {/* 5. SERVICES */}
              <button 
                type="button"
                onClick={() => handleNavClick('services', '/services')}
                onMouseEnter={() => prefetchRoute('services')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 whitespace-nowrap ${
                  isNavActive('services', '/services')
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                SERVICES
              </button>

              {/* 6. PORTFOLIO */}
              <button 
                type="button"
                onClick={() => handleNavClick('portfolio', '/portfolio')}
                onMouseEnter={() => prefetchRoute('portfolio')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center whitespace-nowrap ${
                  isNavActive('portfolio', '/portfolio') || isNavActive('projects', '/projects')
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                PORTFOLIO
              </button>

              {/* 7. REVIEWS */}
              <button 
                type="button"
                onClick={() => handleNavClick('reviews', '/reviews')}
                onMouseEnter={() => prefetchRoute('reviews')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center whitespace-nowrap ${
                  isNavActive('reviews', '/reviews') || location.hash === '#reviews'
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                REVIEWS
              </button>

              {/* 8. ABOUT US */}
              <button 
                type="button"
                onClick={() => handleNavClick('about', '/about')}
                onMouseEnter={() => prefetchRoute('about')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center whitespace-nowrap ${
                  isNavActive('about', '/about')
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                ABOUT US
              </button>

              {/* 9. CONTACT US */}
              <button 
                type="button"
                onClick={() => handleNavClick('contact', '/contact')}
                onMouseEnter={() => prefetchRoute('contact')}
                className={`text-[10px] xl:text-[11px] font-heading font-black tracking-wider uppercase transition-colors duration-200 cursor-pointer py-1 flex items-center whitespace-nowrap ${
                  isNavActive('contact', '/contact') || location.pathname === '/contact-us'
                    ? 'text-brand-gold font-bold' 
                    : 'text-stone-300 hover:text-brand-gold'
                }`}
              >
                CONTACT US
              </button>

            </nav>
          </div>

          {/* 3. RIGHT CORNER: CART, USER PROFILE & LOGOUT */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Quotation Cart Button with Live Animated Badge */}
            <button 
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-brand-gold/60 bg-gradient-to-r from-brand-gold/20 via-brand-navy to-brand-gold/10 hover:border-brand-gold hover:from-brand-gold/30 hover:to-amber-500/20 text-brand-gold transition-all duration-300 group cursor-pointer shrink-0 shadow-[0_0_12px_rgba(212,175,55,0.15)] hover:shadow-[0_0_18px_rgba(212,175,55,0.35)] active:scale-95"
              title="Open Quotation Cart"
              aria-label="Quotation Cart"
            >
              <div className="relative">
                <ShoppingBag className="w-4 h-4 text-brand-gold group-hover:scale-110 transition-transform duration-300" />
                {totalCartCount > 0 && (
                  <span className="absolute -top-2.5 -right-2.5 bg-brand-gold text-brand-dark font-mono font-black text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow-lg border border-[#070D18] animate-pulse">
                    {totalCartCount > 99 ? '99+' : totalCartCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] sm:text-xs font-heading font-black tracking-wider uppercase text-stone-100 group-hover:text-brand-gold flex items-center gap-1">
                <span>Cart</span>
                {totalCartCount > 0 && (
                  <span className="hidden md:inline font-mono text-[10px] text-brand-gold/90 bg-black/40 px-1 rounded">
                    {totalCartCount}
                  </span>
                )}
              </span>
            </button>

            {/* User Profile Link */}
            <Link 
              to={isAdmin ? "/admin" : "/account"} 
              onMouseEnter={() => prefetchRoute(isAdmin ? 'admin' : 'account')}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-brand-gold/40 bg-brand-navy/60 hover:border-brand-gold hover:bg-brand-gold/10 text-brand-gold transition group cursor-pointer shrink-0 max-w-[180px]"
              title={isAuthenticated ? (isAdmin ? "Admin Dashboard" : `Account (${user?.displayName || user?.firstName || 'User'})`) : "Account Login"}
            >
              <div className="w-5 h-5 rounded-full bg-brand-gold/15 flex items-center justify-center text-brand-gold border border-brand-gold/30 shrink-0 overflow-hidden">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt={user?.displayName || user?.firstName || 'User'} onError={handleImageError} className="w-full h-full object-cover rounded-full" />
                ) : isAdmin ? (
                  <Shield className="w-3 h-3 text-amber-400" />
                ) : (
                  <UserIcon className="w-3 h-3" />
                )}
              </div>
              <span className="text-[11px] sm:text-xs font-heading font-black tracking-wider uppercase text-stone-200 group-hover:text-brand-gold truncate">
                {isAuthenticated 
                  ? (user?.displayName || (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : (isAdmin ? 'Admin' : 'Profile')))
                  : 'Profile'
                }
              </span>
            </Link>

            {/* Logout Button */}
            {isAuthenticated ? (
              <button 
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-red-500/30 bg-red-950/20 hover:bg-red-900/40 hover:border-red-500/60 text-red-400 hover:text-red-300 transition text-[11px] sm:text-xs font-heading font-black tracking-wider uppercase cursor-pointer shrink-0 whitespace-nowrap"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            ) : (
              <Link 
                to="/login"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-gold/40 hover:bg-brand-gold hover:text-brand-dark text-brand-gold transition text-xs font-heading font-black tracking-wider uppercase shrink-0 whitespace-nowrap"
              >
                <span>Sign In</span>
              </Link>
            )}
          </div>

        </div>

        {/* MEGA MENU CONTAINER */}
        <MegaMenu 
          type={activeMegaType} 
          onClose={() => setActiveMegaType(null)} 
          onMouseEnter={() => {
            if (megaTimeoutRef.current) {
              clearTimeout(megaTimeoutRef.current);
              megaTimeoutRef.current = null;
            }
          }}
          onMouseLeave={handleMouseLeaveMega}
        />

      </header>

      {/* ======================================================== */}
      {/* 3. MOBILE SLIDE-OUT MENU DRAWER */}
      {/* ======================================================== */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/85 backdrop-blur-sm transition-opacity" 
            onClick={() => setMobileMenuOpen(false)} 
          />

          {/* Drawer Panel */}
          <div className="relative w-full max-w-sm bg-brand-dark border-r border-brand-gold/40 text-stone-100 flex flex-col justify-between shadow-2xl z-10 overflow-y-auto">
            
            {/* Drawer Header */}
            <div className="p-4 border-b border-brand-light/40 flex items-center justify-between bg-brand-navy">
              <Link to="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2.5">
                <img src="/mughal-steel-logo.png" alt="Mughal Steel Logo" onError={handleImageError} className="h-10 w-auto object-contain drop-shadow" />
              </Link>

              <div className="flex items-center gap-2">
                <Link 
                  to="/wishlist" 
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-stone-300 hover:text-brand-gold relative"
                  title="Saved Designs"
                >
                  <Heart className="w-5 h-5" />
                  {wishlistCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-brand-gold text-brand-dark font-mono font-bold text-[9px] w-4 h-4 rounded-full flex items-center justify-center">
                      {wishlistCount}
                    </span>
                  )}
                </Link>
                <button 
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded"
                  aria-label="Close menu"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>


            {/* Drawer Navigation List */}
            <div className="p-4 space-y-1 font-heading text-xs font-bold uppercase tracking-wider divide-y divide-brand-light/30">
              
              {/* 1. HOME */}
              <div className="pt-2 pb-2">
                <button 
                  type="button"
                  onClick={() => handleNavClick('home', '/')}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('home', '/') ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Home className="w-4 h-4 text-brand-gold" />
                    <span>HOME</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* QUICK CART ACCESS IN MOBILE DRAWER */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setCartOpen(true);
                  }}
                  className="w-full flex items-center justify-between py-2.5 px-3 rounded text-left bg-brand-gold/15 border border-brand-gold/50 text-brand-gold hover:bg-brand-gold/25 transition-all shadow-md"
                >
                  <span className="flex items-center gap-2.5 font-heading font-black">
                    <ShoppingBag className="w-4 h-4 text-brand-gold" />
                    <span>QUOTATION CART</span>
                  </span>
                  <span className="bg-brand-gold text-brand-dark px-2 py-0.5 rounded-full text-[10px] font-mono font-black shadow">
                    {totalCartCount} {totalCartCount === 1 ? 'item' : 'items'}
                  </span>
                </button>
              </div>

              {/* 2. WHAT IS YOUR PROJECT Accordion */}
              <div className="py-2 space-y-2">
                <button 
                  onClick={() => setMobileExpandedSection(mobileExpandedSection === 'projects' ? null : 'projects')}
                  className="w-full flex items-center justify-between py-2 px-3 text-stone-200 hover:text-brand-gold cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Grid className="w-4 h-4 text-brand-gold" />
                    <span>WHAT IS YOUR PROJECT</span>
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${mobileExpandedSection === 'projects' ? 'rotate-180 text-brand-gold' : 'text-slate-500'}`} />
                </button>

                {mobileExpandedSection === 'projects' && (
                  <div className="pl-6 space-y-1 font-sans text-xs normal-case border-l-2 border-brand-gold/40 my-2">
                    <button 
                      type="button"
                      onClick={() => handleNavClick('what-is-your-project', '/what-is-your-project')} 
                      className="block w-full text-left py-1 text-brand-gold font-bold font-heading uppercase text-[11px]"
                    >
                      ★ View All Project Categories →
                    </button>
                    {(categories || []).map((cat) => (
                      <Link 
                        key={cat.id} 
                        to={`/what-is-your-project/${cat.slug}`} 
                        onClick={() => setMobileMenuOpen(false)}
                        className="block py-1 text-slate-300 hover:text-brand-gold"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. ITEMS Accordion */}
              <div className="py-2 space-y-2">
                <button 
                  onClick={() => setMobileExpandedSection(mobileExpandedSection === 'products' ? null : 'products')}
                  className="w-full flex items-center justify-between py-2 px-3 text-stone-200 hover:text-brand-gold cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <DoorClosed className="w-4 h-4 text-brand-gold" />
                    <span>ITEMS</span>
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${mobileExpandedSection === 'products' ? 'rotate-180 text-brand-gold' : 'text-slate-500'}`} />
                </button>

                {mobileExpandedSection === 'products' && (
                  <div className="pl-6 space-y-1 font-sans text-xs normal-case border-l-2 border-brand-gold/40 my-2">
                    <Link to="/items" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-brand-gold font-bold font-heading uppercase text-[11px]">★ All Fabrication Items →</Link>
                    <Link to="/items?item=Main+Gates" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-slate-300 hover:text-brand-gold">Main &amp; Front Gates</Link>
                    <Link to="/items?item=Doors" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-slate-300 hover:text-brand-gold">Pivot &amp; Steel Doors</Link>
                    <Link to="/items?item=Windows" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-slate-300 hover:text-brand-gold">Windows &amp; Security Grills</Link>
                    <Link to="/items?item=Balcony+Railing" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-slate-300 hover:text-brand-gold">Balcony &amp; Stair Railings</Link>
                    <Link to="/items?item=Aluminum+%26+Glass+Partitions" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-slate-300 hover:text-brand-gold">Aluminum &amp; Glass Works</Link>
                    <Link to="/items?item=Sheds+%26+Canopies" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-slate-300 hover:text-brand-gold">Car Porch Sheds &amp; Pergolas</Link>
                  </div>
                )}
              </div>

              {/* 4. PRODUCTS */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => { setMobileMenuOpen(false); navigate('/products'); }}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('products', '/products') ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Package className="w-4 h-4 text-brand-gold" />
                    <span>PRODUCTS</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* 5. SERVICES */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => handleNavClick('services', '/services')}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('services', '/services') ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Cog className="w-4 h-4 text-brand-gold" />
                    <span>SERVICES</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* 6. PORTFOLIO */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => handleNavClick('portfolio', '/portfolio')}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('portfolio', '/portfolio') ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4 text-brand-gold" />
                    <span>PORTFOLIO</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* 7. REVIEWS */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => handleNavClick('reviews', '/reviews')}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('reviews', '/reviews') ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Star className="w-4 h-4 text-amber-400" />
                    <span>REVIEWS</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* 8. ABOUT US */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => handleNavClick('about', '/about')}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('about', '/about') ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <UserIcon className="w-4 h-4 text-brand-gold" />
                    <span>ABOUT US</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* 9. CONTACT US */}
              <div className="py-2">
                <button 
                  type="button"
                  onClick={() => handleNavClick('contact', '/contact')}
                  className={`w-full flex items-center justify-between py-2 px-3 rounded text-left ${
                    isNavActive('contact', '/contact') || location.pathname === '/contact-us' ? 'bg-brand-navy text-brand-gold border border-brand-gold/40' : 'text-stone-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-brand-gold" />
                    <span>CONTACT US</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              {/* Account / Admin / Logout */}
              <div className="py-2 border-t border-brand-light/30">
                {isAuthenticated ? (
                  <div className="space-y-1">
                    {isAdmin && (
                      <Link 
                        to="/admin" 
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center justify-between py-2 px-3 text-amber-400 font-bold hover:bg-brand-dark/40 rounded"
                      >
                        <span className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-amber-400" />
                          <span>ADMIN PORTAL</span>
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    )}
                    <Link 
                      to="/account" 
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-between py-2 px-3 text-stone-200 hover:text-brand-gold"
                    >
                      <span className="flex items-center gap-2 truncate pr-2">
                        <div className="w-5 h-5 rounded-full bg-brand-gold/15 flex items-center justify-center text-brand-gold border border-brand-gold/30 shrink-0 overflow-hidden">
                          {user?.photoURL ? (
                            <img src={user.photoURL} alt={user?.displayName || user?.firstName || 'User'} onError={handleImageError} className="w-full h-full object-cover rounded-full" />
                          ) : (
                            <UserIcon className="w-3 h-3" />
                          )}
                        </div>
                        <span className="truncate">MY ACCOUNT ({user?.displayName || (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'User')})</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </Link>
                    <button 
                      onClick={async () => { 
                        await logout(); 
                        setMobileMenuOpen(false); 
                        navigate('/');
                      }}
                      className="w-full text-left flex items-center justify-between py-2 px-3 text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <LogOut className="w-4 h-4 text-red-400" />
                        <span>LOGOUT</span>
                      </span>
                    </button>
                  </div>
                ) : (
                  <Link 
                    to="/login" 
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between py-2 px-3 text-stone-200 hover:text-brand-gold"
                  >
                    <span className="flex items-center gap-2">
                      <UserIcon className="w-4 h-4 text-brand-gold" />
                      <span>SIGN IN / REGISTER</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </Link>
                )}
              </div>

            </div>

            {/* Drawer Bottom Actions */}
            <div className="p-4 bg-brand-navy border-t border-brand-light/40 space-y-2.5">
              <Link 
                to="/quote" 
                onClick={() => setMobileMenuOpen(false)}
                className="btn-gold w-full text-center py-3 text-xs font-bold uppercase tracking-wider block"
              >
                Request a Free Quote
              </Link>

              <a 
                href={whatsappDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-whatsapp w-full text-center py-3 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Message Us on WhatsApp</span>
              </a>

              <p className="text-[10px] text-slate-400 text-center pt-1 font-mono">
                {settings?.city || 'Rawalpindi'} Workshop • {settings?.phone || '0323-2082089'}
              </p>
            </div>

          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 4. LIVE PRODUCT SEARCH MODAL */}
      {/* ======================================================== */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-start justify-center pt-16 px-4 animate-fade-in">
          <div className="bg-brand-navy border border-brand-gold/50 max-w-2xl w-full p-6 rounded-lg shadow-2xl space-y-5">
            
            <div className="flex items-center justify-between border-b border-brand-light/40 pb-3">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-brand-gold" />
                <h3 className="font-heading text-sm font-black uppercase tracking-wider text-brand-gold">
                  Search Mughal Steel Products
                </h3>
              </div>
              <button 
                onClick={() => setSearchOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={executeSearch} className="relative">
              <input 
                type="text" 
                placeholder="Search by code (MFG-001), name (Metropolis Gate), or item (Door, Railing)..."
                value={searchQuery}
                onChange={handleSearch}
                autoFocus
                className="w-full bg-brand-dark border border-brand-light p-3.5 pr-12 text-sm text-stone-100 placeholder-slate-500 rounded focus:outline-none focus:border-brand-gold font-sans"
              />
              <button 
                type="submit"
                className="absolute right-3 top-3.5 text-brand-gold hover:text-white"
              >
                <Search className="w-5 h-5" />
              </button>
            </form>

            {/* Live Search Results */}
            {searchResults.length > 0 ? (
              <div className="space-y-2">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">
                  Found {searchResults.length} Products:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {searchResults.map((prod) => (
                    <Link
                      key={prod.id}
                      to={`/product/${prod.slug}`}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center gap-3 p-2.5 bg-brand-dark/90 hover:bg-brand-medium border border-brand-light/60 rounded transition-colors"
                    >
                      <img src={prod.images?.[0] || prod.frontImage || FALLBACK_IMAGE_URL} alt={prod.name} onError={handleImageError} className="w-12 h-12 object-cover rounded shrink-0 bg-black" />
                      <div className="space-y-0.5 overflow-hidden">
                        <span className="text-[9px] font-mono text-brand-gold font-bold block">{prod.productCode}</span>
                        <h4 className="font-heading font-bold text-xs text-stone-100 truncate">{prod.name}</h4>
                        <span className="text-[10px] text-slate-400 block">{prod.category}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ) : searchQuery.trim().length > 1 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                No products matching &ldquo;{searchQuery}&rdquo;. Try &ldquo;Gate&rdquo;, &ldquo;Door&rdquo;, or &ldquo;MFG-001&rdquo;.
              </p>
            ) : null}

          </div>
        </div>
      )}

    </>
  );
};
