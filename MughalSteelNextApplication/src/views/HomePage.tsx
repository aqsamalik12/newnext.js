'use client';
import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Link, useLocation } from '@/lib/router';
import { useData } from '../context/DataContext';
import { useCurrency } from '../context/CurrencyContext';
import {
  ShieldCheck, Shield, Calculator, ArrowRight, Star,
  Sparkles, CheckCircle2, CheckCircle, MessageCircle, MessageSquare, Play, Pause,
  Sliders, RefreshCw, X, Video, Award, Clock,
  MapPin, Check, Heart, Eye, Globe, Compass,
  Layers, Package, Cog, User as UserIcon, Factory, Hammer, Maximize2,
  Send, Mail, Phone, ChevronLeft, ChevronRight, Quote, Volume2, VolumeX
} from 'lucide-react';
import { useSEO } from '../utils/useSEO';
import { openDirectEmail } from '../utils/emailHelper';
import { handleImageError, FALLBACK_IMAGE_URL } from '../utils/imageFallback';
import { CountUp } from '../components/common/CountUp';
import { getGoogleMapsEmbedUrl, getGoogleMapsDirectionsUrl } from '../utils/mapsHelper';
import { LeadershipSection } from '../components/common/LeadershipSection';
import { useCart } from '../context/CartContext';
import { ShoppingBag } from 'lucide-react';


export const HomePage: React.FC = () => {
  const location = useLocation();
  const { products, testimonials, addTestimonial, getWhatsAppUrl, categories, projects, projectShowcases, services, settings, whatIsYourProject } = useData();
  const { formatPrice } = useCurrency();

  useSEO({
    title: settings?.metaTitle,
    description: settings?.metaDescription,
    keywords: 'Mughal Steel Fabrication, steel gates Islamabad, laser cut main gate, wrought iron railing, stainless stairs, Pakistan steel workshop',
    url: '/'
  });

  const { addToCart, setCartOpen } = useCart();
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);
  const activeCategories = categories;

  const handleSliderQuickAdd = (prod: any) => {
    const width = 5;
    const height = 10;
    const area = 50;
    const rate = prod.pricePerSqFt || prod.price || 2500;
    addToCart({
      id: `${prod.id}-${Date.now()}`,
      productId: prod.id,
      productCode: prod.productCode,
      productName: prod.name,
      productImage: prod.frontImage || prod.images?.[0] || FALLBACK_IMAGE_URL,
      category: prod.category,
      item: prod.item,
      width,
      height,
      area,
      pricePerSqFt: rate,
      material: prod.materials?.[0] || 'Mild Steel',
      finish: 'Matte Powder Coating'
    }, 1);

    setQuickAddedId(prod.id);
    setCartOpen(true);
    setTimeout(() => setQuickAddedId(null), 2000);
  };

  const handleWipQuickAddToCart = (e: React.MouseEvent, design: any, categoryName: string, matchedProduct?: any) => {
    e.preventDefault();
    e.stopPropagation();
    const width = 5;
    const height = 10;
    const area = 50;
    const rate = design.pricePerSqFt || matchedProduct?.pricePerSqFt || 2500;
    const productCode = design.associatedProductCode || matchedProduct?.productCode || 'MSF-001';

    addToCart({
      id: `wip-${design.id}-${Date.now()}`,
      productId: design.id,
      productCode: productCode,
      productName: design.title,
      productImage: design.image || matchedProduct?.images?.[0] || FALLBACK_IMAGE_URL,
      category: categoryName,
      item: design.subcategory || design.itemType || 'Fabrication',
      width,
      height,
      area,
      pricePerSqFt: rate,
      material: 'Mild Steel',
      finish: design.finishSpec || 'Matte Powder Coating',
      gauge: design.gaugeSpec || '14-Gauge'
    }, 1);

    setQuickAddedId(design.id);
    setCartOpen(true);
    setTimeout(() => setQuickAddedId(null), 2000);
  };


  const [activeVideoModal, setActiveVideoModal] = useState<{
    title: string;
    videoUrl: string;
    description: string;
  } | null>(null);
  const [isVideoBuffering, setIsVideoBuffering] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isSliderPaused, setIsSliderPaused] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const [isHeroMuted, setIsHeroMuted] = useState(true);
  const [heroVideoReady, setHeroVideoReady] = useState(false);

  // Defer multi-MB MP4 video streaming until after initial paint/LCP (or first user interaction)
  // so Mobile Slow-4G & Desktop render the crisp LCP hero frame in < 1s with zero video bloat.
  useEffect(() => {
    let activated = false;
    const enableVideo = () => {
      if (activated) return;
      activated = true;
      setHeroVideoReady(true);
      window.removeEventListener('pointerdown', enableVideo);
      window.removeEventListener('keydown', enableVideo);
      window.removeEventListener('scroll', enableVideo);
    };
    window.addEventListener('pointerdown', enableVideo, { passive: true, once: true });
    window.addEventListener('keydown', enableVideo, { passive: true, once: true });
    window.addEventListener('scroll', enableVideo, { passive: true, once: true });
    const timer = window.setTimeout(enableVideo, 6000);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', enableVideo);
      window.removeEventListener('keydown', enableVideo);
      window.removeEventListener('scroll', enableVideo);
    };
  }, []);

  // Products type selector
  const [selectedProjectType, setSelectedProjectType] = useState<string>('all');

  // =========================================================================
  // MODULE 1: "WHAT IS YOUR PROJECT" (COMPLETELY SEPARATE & INDEPENDENT)
  // =========================================================================
  const [whatIsYourProjectCategory, setWhatIsYourProjectCategory] = useState<string>('All');

  const handleSelectWhatIsYourProjectCategory = (categoryName: string) => {
    // Only toggles category inside "What Is Your Project" - NO scroll, NO effect on Projects section
    setWhatIsYourProjectCategory(prev => prev.toLowerCase() === categoryName.toLowerCase() ? 'All' : categoryName);
  };

  // =========================================================================
  // MODULE 2: "PROJECTS" (COMPLETELY SEPARATE & INDEPENDENT)
  // =========================================================================
  const [selectedProjectCategory, setSelectedProjectCategory] = useState<string>('All');

  const matchesProjectCategory = (proj: any, cat: string) => {
    if (!cat || cat === 'All') return true;
    const c = cat.toLowerCase();

    // Direct category match
    if (proj.category && proj.category.toLowerCase() === c) return true;

    const text = `${proj.title || ''} ${proj.deliverables || ''} ${proj.scope || ''} ${proj.category || ''} ${proj.clientType || ''} ${proj.location || ''} ${proj.description || ''}`.toLowerCase();

    if (c === 'housing society') return text.includes('society') || text.includes('housing') || text.includes('ndu') || text.includes('community') || text.includes('institutional');
    if (c === 'modern home') return text.includes('modern') || text.includes('residence') || text.includes('villa') || text.includes('laser');
    if (c === 'classical home') return text.includes('classical') || text.includes('kothi') || text.includes('heritage') || text.includes('wrought');
    if (c === 'commercial') return text.includes('commercial') || text.includes('plaza') || text.includes('corporate') || text.includes('cantilever');
    if (c === 'modern farmhouse') return text.includes('modern farmhouse') || text.includes('gulberg greens') || text.includes('farmhouse') || text.includes('ranch');
    if (c === 'classical farmhouse') return text.includes('classical farmhouse') || text.includes('estate') || text.includes('farmhouse');
    if (c === 'village house') return text.includes('village') || text.includes('spikes') || text.includes('security') || text.includes('heavy');
    if (c === 'farm') return text.includes('farm') || text.includes('galvanized') || text.includes('agricultural') || text.includes('cattle');
    if (c === 'small villa') return text.includes('small villa') || text.includes('bahria') || text.includes('slimline') || text.includes('telescopic') || text.includes('villa');
    if (c === 'aluminum & glass') return text.includes('aluminum') || text.includes('glass') || text.includes('pivot') || text.includes('curtain') || text.includes('balustrade');

    return text.includes(c);
  };

  // Portfolio Completed vs Ongoing status filter state
  const [portfolioStatusTab, setPortfolioStatusTab] = useState<'all' | 'completed' | 'ongoing'>('all');

  // Active Service Tab for Large Image Showcase
  const [activeServiceTab, setActiveServiceTab] = useState<number>(0);

  // Products horizontal slider state & controls
  const productsSliderRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkProductScroll = () => {
    if (productsSliderRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = productsSliderRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  const scrollProducts = (direction: 'left' | 'right') => {
    if (productsSliderRef.current) {
      const scrollAmount = Math.max(productsSliderRef.current.clientWidth * 0.75, 300);
      productsSliderRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  // Marquee manual scroll ref
  const marqueeSliderRef = useRef<HTMLDivElement>(null);
  const scrollMarquee = (direction: 'left' | 'right') => {
    if (marqueeSliderRef.current) {
      const scrollAmount = 320;
      marqueeSliderRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  // Client Reviews Slider state
  const [activeReviewIndex, setActiveReviewIndex] = useState(0);
  const [isReviewsPaused, setIsReviewsPaused] = useState(false);

  // =========================================================================
  // HERO SLIDER CONFIGURATION (Full-Width Cinematic Carousel)
  // Slide 0: Mughal Steel Rawalpindi Fabrication Team Photo (Uploaded by User)
  // Slides 1-6: 6 Official Mughal Steel YouTube Showcase Videos
  // =========================================================================
  interface HeroSlideItem {
    id: string;
    type: 'video' | 'image';
    src?: string;
    videoSrc?: string;
    poster?: string;
    youtubeId?: string;
    badge: string;
    title: string;
    description: string;
    ctaText: string;
    ctaLink: string;
    secondaryText: string;
    secondaryLink: string;
  }

  const defaultHeroSlides: HeroSlideItem[] = [
    {
      id: 'slide-intro-video',
      type: 'video',
      videoSrc: '/videos/video1.mp4',
      poster: '/videos/hero_poster_1.jpg',
      badge: 'Mughal Steel Workshop • High Court Road Yard',
      title: 'Specializing in Heavy Fabrication & Custom Solutions',
      description: 'Delivering high-tensile architectural CNC laser gates, luxury balustrades, and certified structural steel engineering across Islamabad & Rawalpindi.',
      ctaText: 'Get A Quote',
      ctaLink: '/quote',
      secondaryText: 'Explore Products',
      secondaryLink: '/items'
    },
    {
      id: 'slide-vid-1',
      type: 'video' as const,
      videoSrc: '/videos/hero_video_1.mp4',
      poster: '/videos/hero_poster_1.jpg',
      youtubeId: 'YHK1SWPQpoA',
      badge: 'Completed Project • Gulberg Greens Farmhouse',
      title: 'COMPLETED PROJECT: GULBERG GREENS FARMHOUSE',
      description: 'Executed Entirely by Mughal Steel Fabrication: Grand entrance gates, custom fencing & ornamental details, high-strength structural framework & heavy-duty fabrication, elegant architectural custom staircases, and premium-grade aluminum windows and fittings.',
      ctaText: 'Get A Quote',
      ctaLink: '/quote',
      secondaryText: 'View Project Details',
      secondaryLink: '/portfolio/gulberg-greens-farmhouse'
    },
    {
      id: 'slide-vid-2',
      type: 'video' as const,
      videoSrc: '/videos/hero_video_2.mp4',
      poster: '/videos/hero_poster_2.jpg',
      youtubeId: '2bw7KK7sVFg',
      badge: 'Luxury Villa • Arched Gate & Balcony Railings',
      title: 'Luxury Residence Arched Gate & Balcony Railings',
      description: 'Bespoke classical wrought iron installation featuring arched driveway entrance gate, boundary security grills, and matching upper balcony balustrades.',
      ctaText: 'Get A Quote',
      ctaLink: '/quote',
      secondaryText: 'Custom Design',
      secondaryLink: '/custom-design'
    },
    {
      id: 'slide-vid-3',
      type: 'video' as const,
      videoSrc: '/videos/hero_video_3.mp4',
      poster: '/videos/hero_poster_3.jpg',
      youtubeId: 'fTgElLgHO1s',
      badge: 'DHA Islamabad • Cast Iron & Steel Work',
      title: 'Crafting Excellence in Steel & Cast Iron at DHA',
      description: 'Premium estate metalwork completed at DHA Islamabad: classical cast iron balustrades, modern steel gates, and multi-stage powder coating.',
      ctaText: 'Get A Quote',
      ctaLink: '/quote',
      secondaryText: 'View Projects',
      secondaryLink: '/projects'
    },
    {
      id: 'slide-vid-4',
      type: 'video' as const,
      videoSrc: '/videos/hero_video_4.mp4',
      poster: '/videos/hero_poster_4.jpg',
      youtubeId: '9ccCSDyRn4Q',
      badge: 'Cast Iron Railings & Custom Iron Doors',
      title: 'Luxury Cast Iron Railings & Custom Iron Doors',
      description: 'Custom hand-forged cast iron balustrades, heavy structural entrance doors, and ornamental architectural metal decor completed Alhamdulillah.',
      ctaText: 'Get A Quote',
      ctaLink: '/quote',
      secondaryText: 'Explore Doors',
      secondaryLink: '/items'
    },
    {
      id: 'slide-vid-5',
      type: 'video' as const,
      videoSrc: '/videos/hero_video_5.mp4',
      poster: '/videos/hero_poster_5.jpg',
      youtubeId: 'tdK_xYFThrI',
      badge: 'Spanish Villa • Custom Balcony Railings & Gate',
      title: 'Spanish Villa Balcony Railings & Main Entrance Gate',
      description: 'Aerial drone survey of a premium Spanish villa featuring ornate laser-cut black balustrades, arched window ironwork, and automated main entrance gate.',
      ctaText: 'Get A Quote',
      ctaLink: '/quote',
      secondaryText: 'View Stairs',
      secondaryLink: '/items'
    }
  ];

  // Admin-customizable first hero slide. Everything else stays as the curated reel.
  const customFirstSlide: HeroSlideItem = {
    ...defaultHeroSlides[0],
    type: settings?.heroBackgroundUrl ? 'image' : 'video',
    src: settings?.heroBackgroundUrl || undefined,
    videoSrc: settings?.heroBackgroundUrl ? undefined : (settings?.videoUrl || defaultHeroSlides[0].videoSrc),
    badge: settings?.heroBadge || defaultHeroSlides[0].badge,
    title: settings?.heroTitle || defaultHeroSlides[0].title,
    description: settings?.heroDescription || defaultHeroSlides[0].description,
    ctaText: settings?.heroCtaText || defaultHeroSlides[0].ctaText,
    ctaLink: settings?.heroCtaLink || defaultHeroSlides[0].ctaLink,
    secondaryText: settings?.heroSecondaryText || defaultHeroSlides[0].secondaryText,
    secondaryLink: settings?.heroSecondaryLink || defaultHeroSlides[0].secondaryLink,
  };
  const hasCustomHero = Boolean(
    settings?.heroTitle ||
    settings?.heroDescription ||
    settings?.heroBackgroundUrl ||
    settings?.heroBadge ||
    settings?.heroCtaText ||
    settings?.heroSecondaryText
  );
  const heroSlides: HeroSlideItem[] = hasCustomHero
    ? [customFirstSlide, ...defaultHeroSlides.slice(1)]
    : defaultHeroSlides;

  // The curated defaults above are also the fallback copy. Only show admin text
  // in the hero once it actually differs, so the original brand lockup survives
  // until the owner deliberately customizes it.
  const DEFAULT_HERO_TITLE = 'Specializing in Heavy Fabrication & Custom Solutions';
  const DEFAULT_HERO_DESCRIPTION =
    'Delivering high-tensile architectural CNC laser gates, luxury balustrades, and certified structural steel engineering across Islamabad & Rawalpindi.';
  const DEFAULT_HERO_BADGE = 'Mughal Steel Workshop — High Court Road Yard';
  const isCustomHeroTitle = Boolean(settings?.heroTitle && settings.heroTitle.trim() !== DEFAULT_HERO_TITLE);
  const isCustomHeroDescription = Boolean(
    settings?.heroDescription && settings.heroDescription.trim() !== DEFAULT_HERO_DESCRIPTION
  );
  const isCustomHeroBadge = Boolean(settings?.heroBadge && settings.heroBadge.trim() !== DEFAULT_HERO_BADGE);
  const heroPhoneDisplay = settings?.phone || '0323-2082089';
  const heroPhoneHref = `tel:${String(heroPhoneDisplay).replace(/[^+\d]/g, '') || '03232082089'}`;
  const customTitleWords = (settings?.heroTitle || '').trim().split(/\s+/);

  // Continuous Right-to-Left News Ticker tape highlights ("Why Choose Us")
  const whyChooseUsTickerItems = [
    {
      title: 'Nationwide Service',
      text: 'Delivering premium steel fabrication and structural solutions all across Pakistan.'
    },
    {
      title: 'Tailored for Every Structure',
      text: "Whether it's a modern house, a classic villa, or a commercial plaza, customized to your exact architectural style."
    },
    {
      title: 'Precision & Gauge Standards',
      text: 'Guaranteed structural strength using certified material gauges (14G / 12G) and accurate fabrication standards.'
    },
    {
      title: 'Expert Craftsmanship',
      text: 'Backed by professional expertise and precision MS projects nationwide since 1994.'
    },
    {
      title: '10-Year Warranty',
      text: 'Official structural weld strength & anti-corrosion chemical guarantee.'
    },
    {
      title: 'Free Laser Survey & Estimation',
      text: 'Twin Cities (Islamabad / Rawalpindi) & Nationwide Site Support • Call 0323-2082089'
    }
  ];

  const [previousSlide, setPreviousSlide] = useState<number | null>(null);
  const slideTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Helper to transition to a target slide with smooth crossfade
  const goToSlide = (nextIndex: number) => {
    if (nextIndex === currentSlide) return;
    setPreviousSlide(currentSlide);
    setCurrentSlide(nextIndex);
    setSlideProgress(0);
  };

  const nextSlide = () => {
    goToSlide((currentSlide + 1) % heroSlides.length);
  };

  const prevSlide = () => {
    goToSlide((currentSlide - 1 + heroSlides.length) % heroSlides.length);
  };

  // Hero auto-slider controller:
  // - On Image slide (Slide 0): exactly 10-second timer gives the visitor time to read before advancing
  // - On Video slides (Slides 1-6): Video plays fully; onEnded event triggers nextSlide automatically
  useEffect(() => {
    // When active slide is a video, let the video's onEnded event trigger nextSlide
    if (heroSlides[currentSlide].type === 'video') {
      // Safety watchdog: in case video duration is long or blocked, advance after 70 seconds
      const watchdog = setTimeout(() => {
        nextSlide();
      }, 70000);
      return () => clearTimeout(watchdog);
    }

    // For image slide (Slide 0), exactly 10 seconds:
    const timer = setTimeout(() => {
      nextSlide();
    }, 10000);

    return () => {
      clearTimeout(timer);
    };
  }, [currentSlide, heroSlides.length]);

  // If a YouTube video is active, automatically advance to next slide as soon as it finishes (playerState === 0)
  useEffect(() => {
    const handleYouTubeMessage = (e: MessageEvent) => {
      try {
        if (typeof e.data === 'string') {
          const data = JSON.parse(e.data);
          if (data.event === 'infoDelivery' && data.info?.playerState === 0) {
            nextSlide();
          }
        }
      } catch {
        // ignore non-json messages
      }
    };

    window.addEventListener('message', handleYouTubeMessage);
    return () => window.removeEventListener('message', handleYouTubeMessage);
  }, [currentSlide]);

  // Component unmount cleanup
  useEffect(() => {
    return () => {
      if (slideTimerRef.current) {
        clearInterval(slideTimerRef.current);
        slideTimerRef.current = null;
      }
    };
  }, []);

  // Dedicated Active Service Modal State with Full Engineering Info
  const [activeServiceModal, setActiveServiceModal] = useState<{
    id: string;
    title: string;
    subtitle: string;
    image: string;
    desc?: string;
    fullDescription: string;
    specs: string[];
    deliverables: string[];
    process: string[];
    categoryLink: string;
    categoryLabel: string;
  } | null>(null);

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [newReviewName, setNewReviewName] = useState('');
  const [newReviewCity, setNewReviewCity] = useState('');
  const [newReviewProject, setNewReviewProject] = useState('Modern Front Gate');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewText, setNewReviewText] = useState('');
  const [reviewSubmittedToast, setReviewSubmittedToast] = useState(false);

  // Projects filter tab
  const [projectCategoryTab, setProjectCategoryTab] = useState<'All' | 'Modern Home' | 'Commercial' | 'Society' | 'Farm'>('All');

  // Quick Quote Form
  const [quoteName, setQuoteName] = useState('');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteCategory, setQuoteCategory] = useState('Modern Home');
  const [quoteItem, setQuoteItem] = useState('Front Gates');
  const [quoteWidth, setQuoteWidth] = useState(12);
  const [quoteHeight, setQuoteHeight] = useState(7.5);
  const [quoteSuccess, setQuoteSuccess] = useState(false);

  // Handle hash scrolling on landing/route change with accurate navbar offset
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        const timeoutId = setTimeout(() => {
          const headerOffset = 90;
          const elementPosition = el.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
          window.scrollTo({
            top: id === 'home' ? 0 : offsetPosition,
            behavior: 'smooth'
          });
        }, 120);
        return () => clearTimeout(timeoutId);
      }
    }
  }, [location.hash, location.pathname]);

  const whatsappDirect = getWhatsAppUrl(
    'Hello Mughal Steel Fabrication, I am interested in steel fabrication and would like to get a quotation.'
  );

  const handleQuickQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const area = parseFloat((quoteWidth * quoteHeight).toFixed(2));
    const est = area * 2500;
    const msg = `*MUGHAL STEEL DIRECT QUOTE INQUIRY*\n` +
      `Name: ${quoteName}\n` +
      `Phone: ${quotePhone}\n` +
      `Project Category: ${quoteCategory}\n` +
      `Fabrication Item: ${quoteItem}\n` +
      `Approx Size: ${quoteWidth}ft (W) × ${quoteHeight}ft (H) = ${area} sq.ft\n` +
      `Estimated Base Rate: Rs. 2,500 / sq.ft\n` +
      `Estimated Base Total: Rs. ${est.toLocaleString()}\n\n` +
      `Please schedule an on-site laser survey and send an official CAD drawing.`;

    // Forward to Formspree endpoint in background for email tracking
    const formspreeUrl = settings?.formspreeEndpoint || process.env.NEXT_PUBLIC_FORMSPREE_ENDPOINT || 'https://formspree.io/f/mppzrorn';
    fetch(formspreeUrl, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        _subject: `Quick Quote Inquiry: ${quoteName} (${quoteCategory} - ${quoteItem})`,
        name: quoteName,
        phone: quotePhone,
        projectCategory: quoteCategory,
        fabricationItem: quoteItem,
        width: `${quoteWidth} ft`,
        height: `${quoteHeight} ft`,
        area: `${area} sq.ft`,
        estimatedPrice: `Rs. ${est.toLocaleString()}`,
        submittedAt: new Date().toLocaleString()
      })
    }).catch(err => console.warn('Formspree quick quote dispatch warning:', err));

    setQuoteSuccess(true);
    setTimeout(() => {
      window.open(getWhatsAppUrl(msg), '_blank');
      setQuoteSuccess(false);
    }, 1200);
  };

  const videoShowcases = [
    {
      id: 'vid-commercial',
      title: '1 Kanal House Project',
      subtitle: 'Faisalabad - Complete Villa Steel Work',
      thumbnail: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
      videoUrl: 'https://res.cloudinary.com/dfh28zk9/video/upload/q_auto,vc_h264/v1788502166/1_Kanal_House_Steel_Fabrication_Project_-_Faisalabad_-_Mughal_Steel_Fabrication.mp4',
      description: 'Comprehensive walkthrough of 1 Kanal luxury house steel fabrication in Faisalabad executed by Mughal Steel Fabrication. Featuring custom main entrance gate, boundary security grills, balcony railings, and interior stairs.'
    },
    {
      id: 'vid-showcase',
      title: 'Completed Project Overview',
      subtitle: 'Heavy Structural Steel Work & Railings',
      thumbnail: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80',
      videoUrl: 'https://res.cloudinary.com/dfh28zk9/video/upload/q_auto,vc_h264/v1788502145/Overview_of_completed_project_Mughal_steel_fabrication_Steel_Work_Railing.mp4',
      description: 'Overview of completed site installation showcasing heavy-gauge steel fabrication, precision laser cutting, forge-welded balustrades, and powder-coated boundary walls.'
    },
    {
      id: 'vid-feedback',
      title: 'Customer Review & Feedback',
      subtitle: 'NDU Islamabad Project Handover',
      thumbnail: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80',
      videoUrl: 'https://res.cloudinary.com/dfh28zk9/video/upload/q_auto,vc_h264/v1788502154/Customer_Review_NDU_Islamabad_Project_completed_by_Mughal_Steel_Fab.mp4',
      description: 'Verified client review and project handover at National Defence University (NDU) Islamabad. Client shares detailed feedback on structural craftsmanship, timely delivery, and professional installation standards.',
      rating: 5
    }
  ];

  const scopeSteps = [
    { step: '01', title: 'Consultation & Measurement', desc: 'On-site laser survey, tolerance checking & elevation verification.' },
    { step: '02', title: 'Design & 3D Approval', desc: 'Custom CAD engineering drawings and 3D visual preview prepared for your home.' },
    { step: '03', title: 'Material Selection', desc: 'Client reviews and approves exact gauge (14/16G MS), pipes, and hardware.' },
    { step: '04', title: 'Fabrication & Quality Check', desc: 'CNC fiber laser cutting, precision forge-bending, and certified structural welding.' },
    { step: '05', title: 'Finishing & Coating', desc: 'Multi-stage sandblasting, active hot-zinc chemical anti-rust primer & powder coat.' },
    { step: '06', title: 'Delivery & Installation', desc: 'Turnkey on-site laser alignment, heavy structural anchoring & motor calibration.' },
    { step: '07', title: 'After-Sales Support', desc: 'Comprehensive 10-year structural warranty and lifetime support.' },
  ];

  const aboutStats = [
    { value: 'Muhammad Qasim', label: 'Owner & Operator' },
    { value: 'High Court Road', label: 'Rawalpindi, Pakistan' },
    { value: '30+', label: 'Years Metal Heritage' },
    { value: '100%', label: 'Heavy Structural Steel' }
  ];

  return (
    <div className="page-home-root w-full bg-brand-dark text-stone-100 font-sans">

      {/* ======================================================== */}
      {/* 1. HOME SECTION: FULL-WIDTH CINEMATIC HERO SLIDER        */}
      {/* Slide 0: Glowing Hot Steel Rolling Mill Image            */}
      {/* Slides 1-4: 4 Workshop Fabrication Videos Sequentially  */}
      {/* ======================================================== */}
      <section
        id="home"
        className="relative scroll-mt-24 w-full min-h-[660px] sm:min-h-[720px] lg:min-h-[760px] xl:h-[88vh] xl:max-h-[890px] overflow-hidden bg-brand-dark flex flex-col justify-between select-none"
        role="region"
        aria-roledescription="carousel"
        aria-label="Mughal Steel Production & Fabrication Showcase"
      >
        {/* Full-Width Slide Track: Edge-to-Edge Image & Videos with Smooth Crossfade */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          {heroSlides.map((slide, idx) => {
            const isActive = idx === currentSlide;
            const isPrev = idx === previousSlide;
            if (!isActive && !isPrev) return null;
            const posterUrl = slide.poster || '/videos/hero_poster_1.jpg';

            return (
              <div
                key={slide.id}
                role="group"
                aria-roledescription="slide"
                aria-hidden={!isActive}
                aria-label={`Slide ${idx + 1} of ${heroSlides.length}: ${slide.title}`}
                className={`absolute inset-0 w-full h-full transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${isActive
                    ? 'opacity-100 z-10'
                    : 'opacity-0 z-0 pointer-events-none'
                  }`}
              >
                {slide.type === 'image' ? (
                  <div className="relative w-full h-full overflow-hidden bg-brand-dark">
                    <img
                      src={slide.src}
                      alt={slide.title}
                      width={1280}
                      height={720}
                      fetchPriority={idx === 0 ? 'high' : 'auto'}
                      loading="eager"
                      decoding={idx === 0 ? 'sync' : 'async'}
                      onError={handleImageError}
                      className="w-full h-full object-cover object-top sm:object-[center_25%] filter brightness-[0.92] contrast-[1.06]"
                    />
                  </div>
                ) : (
                  <div className="relative w-full h-full overflow-hidden bg-black flex items-center justify-center pointer-events-none select-none">
                    {/* Instant SSR-discoverable AVIF/WebP LCP poster image (0ms video wait) */}
                    {posterUrl.startsWith('/') ? (
                      <Image
                        src={posterUrl}
                        alt={slide.title}
                        fill
                        priority={idx === 0}
                        fetchPriority={idx === 0 ? 'high' : 'auto'}
                        sizes="100vw"
                        quality={68}
                        className="object-cover object-center filter brightness-[0.92] contrast-[1.05]"
                      />
                    ) : (
                      <img
                        src={posterUrl}
                        alt={slide.title}
                        width={1280}
                        height={720}
                        fetchPriority={idx === 0 ? 'high' : 'auto'}
                        loading="eager"
                        decoding={idx === 0 ? 'sync' : 'async'}
                        className="w-full h-full object-cover object-center filter brightness-[0.92] contrast-[1.05]"
                      />
                    )}
                    {/* Progressive MP4 video stream mounted after initial paint / interaction */}
                    {slide.videoSrc && isActive && heroVideoReady && (
                      <video
                        key={`hero-vid-${slide.id}`}
                        src={slide.videoSrc}
                        poster={posterUrl}
                        autoPlay
                        muted={isHeroMuted}
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.92] contrast-[1.05]"
                        onEnded={() => {
                          nextSlide();
                        }}
                        onError={() => {
                          setTimeout(nextSlide, 3000);
                        }}
                      >
                        <track kind="captions" src="/videos/captions.vtt" srcLang="en" label="English" />
                      </video>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Cinematic Dark Gradient Overlays:
              - Left side gradient: Guarantees 100% crisp typography legibility matching reference
              - Top & bottom vignettes: Seamless blend with navigation header and credential ribbons */}
          <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-brand-dark via-brand-dark/95 sm:via-brand-dark/90 to-transparent w-full sm:w-[70%] md:w-[55%] lg:w-[48%] pointer-events-none z-10" />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-brand-dark via-brand-dark/50 to-transparent pointer-events-none z-10" />
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-brand-dark/90 via-brand-dark/40 to-transparent pointer-events-none z-10" />
        </div>

        {/* Desktop Navigation Arrows (Right Arrow only on wide desktop to prevent any left text overlap) */}
        <button
          onClick={nextSlide}
          aria-label="Next Slide"
          className="hidden xl:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/40 hover:bg-black/75 border border-white/20 hover:border-brand-gold text-white hover:text-brand-gold items-center justify-center backdrop-blur-md transition-all shadow-xl hover:scale-110 active:scale-95 cursor-pointer"
        >
          <ChevronRight className="w-6 h-6" />
        </button>

        {/* Hero Content Area: Aligned Flush to the Left Edge of the Screen */}
        <div className="relative z-20 w-full px-3 sm:px-5 md:px-6 lg:pl-8 lg:pr-6 xl:pl-10 flex-1 flex flex-col justify-center py-6 sm:py-8 lg:py-10">
          <div className="w-full max-w-md sm:max-w-lg lg:max-w-[420px] xl:max-w-[450px] text-left">

            {currentSlide === 0 ? (
              // Intro Video Slide: Clean Left Column Layout bounded by black shadow
              <div className="border-l-2 sm:border-l-[3px] border-brand-gold pl-3 sm:pl-4 space-y-2 sm:space-y-2.5">

                {/* Brand Hero Heading */}
                <div className="space-y-0.5">
                  {isCustomHeroBadge && (
                    <p className="text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-brand-gold/90 drop-shadow">
                      {settings?.heroBadge}
                    </p>
                  )}
                  <p className="text-white text-sm sm:text-base lg:text-lg font-heading font-medium tracking-wide drop-shadow">
                    Welcome to
                  </p>
                  {isCustomHeroTitle ? (
                    <h1 className="font-heading font-black tracking-wider drop-shadow-2xl text-2xl sm:text-3xl lg:text-[38px] xl:text-[42px] leading-tight">
                      <span className="text-brand-gold">{customTitleWords[0]}</span>{' '}
                      <span className="text-white">{customTitleWords.slice(1).join(' ')}</span>
                    </h1>
                  ) : (
                    <h1 className="flex flex-col items-start gap-0.5 font-heading font-black tracking-wider drop-shadow-2xl">
                      <span className="text-3xl sm:text-4xl lg:text-[46px] xl:text-[50px] text-brand-gold leading-none font-black inline-flex">
                        <span className="border-b-2 sm:border-b-4 border-brand-gold pb-0.5">Mu</span>
                        <span className="border-b-2 sm:border-b-4 border-transparent pb-0.5">g</span>
                        <span className="border-b-2 sm:border-b-4 border-brand-gold pb-0.5">hal</span>
                      </span>
                      <span className="text-2xl sm:text-3xl lg:text-[34px] xl:text-[38px] text-white leading-tight font-black">
                        Steel Fabrication.
                      </span>
                    </h1>
                  )}
                </div>

                {/* Tagline / Subtitle (Small Text) */}
                <p className="text-[11px] sm:text-xs text-stone-200 font-sans font-semibold drop-shadow-md leading-snug">
                  {isCustomHeroDescription ? (
                    settings?.heroDescription
                  ) : (
                    <>
                      Premium Steel &amp; Metal Fabrication Solutions <span className="text-brand-gold font-bold mx-1">|</span> Serving All Over Pakistan
                    </>
                  )}
                </p>

                {/* Action Buttons: primaired by Admin -> Global Settings -> Homepage Hero */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Link
                    to={heroSlides[0].ctaLink}
                    className="inline-flex items-center justify-center bg-brand-gold hover:bg-[#d8ad56] text-stone-950 font-heading font-bold text-xs px-4 sm:px-5 py-2 rounded-md shadow-lg hover:shadow-[0_0_20px_rgba(204,160,75,0.4)] transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <span>{heroSlides[0].ctaText}</span>
                  </Link>

                  <Link
                    to={heroSlides[0].secondaryLink}
                    className="inline-flex items-center justify-center bg-black/60 hover:bg-black/85 text-white border border-stone-400/80 hover:border-white font-heading font-medium text-xs px-4 sm:px-5 py-2 rounded-md backdrop-blur-md shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <span>{heroSlides[0].secondaryText}</span>
                  </Link>
                </div>

                {/* Direct Call Number Placed Directly UNDER the Explore Projects Buttons Section */}
                <div className="pt-0.5">
                  <a
                    href={heroPhoneHref}
                    aria-label={`Call Mughal Steel Workshop directly at ${heroPhoneDisplay}`}
                    className="inline-flex items-center gap-1.5 text-white hover:text-brand-gold font-heading font-bold text-xs tracking-wider py-0.5 transition-colors drop-shadow group"
                  >
                    <div className="w-5 h-5 rounded-full bg-brand-gold/20 flex items-center justify-center group-hover:bg-brand-gold/30 transition-colors">
                      <Phone className="w-3 h-3 text-brand-gold" />
                    </div>
                    <span className="font-mono font-bold text-stone-100 text-xs">Call: {heroPhoneDisplay}</span>
                  </a>
                </div>

                {/* 4 Architectural Fabrication Specialties */}
                <div className="pt-1 space-y-1.5 text-left">
                  <div>
                    <h2 className="text-xs font-black text-brand-gold uppercase tracking-wider underline underline-offset-2 decoration-brand-gold">
                      WROUGHT &amp; CAST IRON WORK,
                    </h2>
                    <p className="text-[11px] text-stone-100 font-sans leading-snug drop-shadow pt-0.5">
                      Custom double-height main entrance doors, heavy-duty security gates, and ornamental window panels crafted to perfection.
                    </p>
                  </div>

                  <div>
                    <h2 className="text-xs font-black text-brand-gold uppercase tracking-wider underline underline-offset-2 decoration-brand-gold">
                      MODERN STAIRCASES,
                    </h2>
                    <p className="text-[11px] text-stone-100 font-sans leading-snug drop-shadow pt-0.5">
                      Precision-engineered spiral stairs, L-shaped staircases, and single-beam structures with marble-topped steel steps.
                    </p>
                  </div>

                  <div>
                    <h2 className="text-xs font-black text-brand-gold uppercase tracking-wider underline underline-offset-2 decoration-brand-gold">
                      GLASS RAILINGS &amp; CNC GRILLS,
                    </h2>
                    <p className="text-[11px] text-stone-100 font-sans leading-snug drop-shadow pt-0.5">
                      Tempered glass balcony railings, architectural fences, and intricate CNC laser-cut metal panels.
                    </p>
                  </div>

                  <div>
                    <h2 className="text-xs font-black text-brand-gold uppercase tracking-wider underline underline-offset-2 decoration-brand-gold">
                      SHADE PERGOLAS &amp; CANOPIES,
                    </h2>
                    <p className="text-[11px] text-stone-100 font-sans leading-snug drop-shadow pt-0.5">
                      Durable outdoor fencing systems and modern retractable shade pergolas with tensile fabric.
                    </p>
                  </div>
                </div>

              </div>
            ) : (
              // Video Slides: Active Project Headline & Dynamic Info
              <div className="border-l-2 sm:border-l-[3px] border-brand-gold pl-3 sm:pl-4 space-y-2 sm:space-y-2.5">

                {/* Top: Welcome to */}
                <div className="space-y-0.5">
                  <p className="text-white text-sm sm:text-base lg:text-lg font-heading font-medium tracking-wide drop-shadow">
                    Welcome to
                  </p>
                  {/* Brand Heading: Mughal (Big) & Steel Fabrication. (Big) */}
                  <h1 className="flex flex-col items-start gap-0.5 font-heading font-black tracking-wider drop-shadow-2xl">
                    <span className="text-3xl sm:text-4xl lg:text-[46px] xl:text-[50px] text-brand-gold leading-none font-black inline-flex">
                      <span className="border-b-2 sm:border-b-4 border-brand-gold pb-0.5">Mu</span>
                      <span className="border-b-2 sm:border-b-4 border-transparent pb-0.5">g</span>
                      <span className="border-b-2 sm:border-b-4 border-brand-gold pb-0.5">hal</span>
                    </span>
                    <span className="text-2xl sm:text-3xl lg:text-[34px] xl:text-[38px] text-white leading-tight font-black">
                      Steel Fabrication.
                    </span>
                  </h1>
                </div>

                {/* Concise supporting subtext */}
                <div className="space-y-1 pt-0.5">
                  <p className="text-[10px] sm:text-[11px] font-heading font-bold text-brand-gold uppercase tracking-wider drop-shadow">
                    COMPLETE RESIDENTIAL FABRICATION PROJECT
                  </p>

                  <p className="text-[10px] sm:text-[11px] font-sans font-medium text-stone-300 uppercase tracking-wide drop-shadow leading-snug">
                    Featuring custom wrought iron gates, security grills and premium aluminum windows
                  </p>

                  <p className="text-xs sm:text-[13px] font-heading font-bold text-stone-100 uppercase tracking-wide drop-shadow pt-0.5">
                    {heroSlides[currentSlide].title}
                  </p>
                </div>

                <p className="text-[11px] sm:text-xs text-stone-300/95 font-sans font-normal leading-relaxed drop-shadow-md">
                  {heroSlides[currentSlide].description}
                </p>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Link
                    to="/projects"
                    className="inline-flex items-center justify-center bg-brand-gold hover:bg-[#d8ad56] text-stone-950 font-heading font-bold text-xs px-4 sm:px-5 py-2 rounded-md shadow-lg hover:shadow-[0_0_20px_rgba(204,160,75,0.4)] transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <span>Explore Projects</span>
                  </Link>

                  <Link
                    to="/quote"
                    className="inline-flex items-center justify-center bg-black/60 hover:bg-black/85 text-white border border-stone-400/80 hover:border-white font-heading font-medium text-xs px-4 sm:px-5 py-2 rounded-md backdrop-blur-md shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  >
                    <span>Get a Free Quote</span>
                  </Link>
                </div>

                {/* Direct Call Number Placed Directly UNDER the Explore Projects Buttons Section */}
                <div className="pt-0.5">
                  <a
                    href="tel:03232082089"
                    className="inline-flex items-center gap-1.5 text-white hover:text-brand-gold font-heading font-bold text-xs tracking-wider py-0.5 transition-colors drop-shadow group"
                  >
                    <div className="w-5 h-5 rounded-full bg-brand-gold/20 flex items-center justify-center group-hover:bg-brand-gold/30 transition-colors">
                      <Phone className="w-3 h-3 text-brand-gold" />
                    </div>
                    <span className="font-mono font-bold text-stone-100 text-xs">0323-2082089</span>
                  </a>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Bottom Pagination Bar: Centered Circular Dots with Prev/Next Controls • • ⦿ • • */}
        <div className="relative z-30 w-full pb-2.5 sm:pb-3 flex items-center justify-center gap-3 sm:gap-4">
          <button
            onClick={prevSlide}
            aria-label="Previous Slide"
            className="w-8 h-8 rounded-full bg-black/60 hover:bg-brand-gold text-white hover:text-stone-950 border border-white/20 hover:border-brand-gold flex items-center justify-center backdrop-blur-md transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Centered Circular Dots matching reference image • • ⦿ • • */}
          <div className="flex items-center justify-center gap-2.5 sm:gap-3" role="tablist" aria-label="Slider Pagination">
            {heroSlides.map((slide, idx) => {
              const isActive = idx === currentSlide;
              return (
                <button
                  key={`dot-${slide.id}`}
                  onClick={() => goToSlide(idx)}
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Go to slide ${idx + 1}: ${slide.title}`}
                  className="relative p-1.5 flex items-center justify-center focus:outline-none group cursor-pointer"
                >
                  {isActive ? (
                    <span className="w-4 h-4 rounded-full border-2 border-white flex items-center justify-center shadow-lg transition-transform scale-110">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    </span>
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full bg-white/50 group-hover:bg-white group-hover:scale-125 transition-all shadow-md" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={nextSlide}
            aria-label="Next Slide"
            className="w-8 h-8 rounded-full bg-black/60 hover:bg-brand-gold text-white hover:text-stone-950 border border-white/20 hover:border-brand-gold flex items-center justify-center backdrop-blur-md transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Continuous News Ticker Tape (Black Strip with White Text Moving Right-to-Left) */}
        <div className="relative z-30 w-full bg-black border-t border-b border-brand-gold/40 py-2 sm:py-2.5 overflow-hidden flex items-center shadow-2xl">
          {/* Static Left Badge */}
          <div className="shrink-0 bg-gradient-to-r from-brand-gold via-[#e6c87a] to-brand-gold text-brand-dark font-heading font-black text-[11px] sm:text-xs uppercase px-3 sm:px-4 py-1.5 flex items-center gap-1.5 z-20 shadow-md ml-0 select-none">
            <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span className="tracking-wider">WHY CHOOSE US</span>
          </div>

          {/* Marquee Viewport with Infinite Right-to-Left Gliding Track */}
          <div className="overflow-hidden w-full flex items-center select-none py-0.5">
            <div className="news-ticker-track flex items-center gap-8 whitespace-nowrap pl-4">
              {/* Set 1 */}
              {whyChooseUsTickerItems.map((item, idx) => (
                <div key={`ticker-item-1-${idx}`} className="inline-flex items-center gap-2">
                  <span className="text-brand-gold font-heading font-black text-xs sm:text-[13px] uppercase tracking-wider">
                    {item.title}:
                  </span>
                  <span className="text-white font-medium text-xs sm:text-[13px] tracking-wide">
                    {item.text}
                  </span>
                  <span className="text-brand-gold font-bold text-sm px-2 select-none">✦</span>
                </div>
              ))}
              {/* Set 2 (Duplicate for Seamless Infinite Marquee Loop) */}
              {whyChooseUsTickerItems.map((item, idx) => (
                <div key={`ticker-item-2-${idx}`} className="inline-flex items-center gap-2" aria-hidden="true">
                  <span className="text-brand-gold font-heading font-black text-xs sm:text-[13px] uppercase tracking-wider">
                    {item.title}:
                  </span>
                  <span className="text-white font-medium text-xs sm:text-[13px] tracking-wide">
                    {item.text}
                  </span>
                  <span className="text-brand-gold font-bold text-sm px-2 select-none">✦</span>
                </div>
              ))}
            </div>
          </div>

          {/* Subtle Fade Gradient on Right Edge */}
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-black to-transparent z-10" />
        </div>
      </section>

      {/* Floating Live Workshop & Engineering Credentials Ribbon */}
      <div className="w-full bg-[#080D17] border-b border-brand-light/50 py-5 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* Card 1: Active Workshop Floor */}
          <div className="bg-brand-navy/60 hover:bg-brand-navy border border-brand-light/70 hover:border-brand-gold/60 p-4 rounded-xl shadow-lg flex items-center gap-3.5 transition-all group">
            <div className="relative flex items-center justify-center shrink-0">
              <span className="absolute w-3.5 h-3.5 rounded-full bg-emerald-400 animate-ping opacity-75"></span>
              <span className="relative w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-heading font-black text-brand-gold uppercase tracking-wide">
                Active Workshop Floor
              </div>
              <div className="text-[11px] text-slate-200 font-sans drop-shadow-sm">
                Rawalpindi Industrial Fabrication Yard • Live On-Site
              </div>
            </div>
          </div>

          {/* Card 2: Heritage & Client Rating */}
          <div className="bg-brand-navy/60 hover:bg-brand-navy border border-brand-light/70 hover:border-brand-gold/60 p-4 rounded-xl shadow-lg flex items-center gap-3.5 transition-all group">
            <Award className="w-5 h-5 text-brand-gold shrink-0" />
            <div className="space-y-0.5">
              <div className="text-xs font-heading font-black text-stone-100 uppercase tracking-wide flex items-center gap-1.5 drop-shadow-sm">
                <span>30+ Years Heritage</span>
                <span className="text-amber-400 text-xs">★★★★★</span>
              </div>
              <div className="text-[11px] text-slate-200 font-sans drop-shadow-sm">
                5,000+ Precision MS Projects in Twin Cities
              </div>
            </div>
          </div>

          {/* Card 3: Engineering Assurance */}
          <div className="bg-brand-navy/60 hover:bg-brand-navy border border-brand-light/70 hover:border-brand-gold/60 p-4 rounded-xl shadow-lg flex items-center gap-3.5 transition-all group">
            <ShieldCheck className="w-5 h-5 text-brand-gold shrink-0" />
            <div className="space-y-0.5">
              <div className="text-xs font-heading font-black text-stone-100 uppercase tracking-wide drop-shadow-sm">
                10-Year Warranty
              </div>
              <div className="text-[11px] text-slate-200 font-sans drop-shadow-sm">
                Anti-Sag Structural Warranty & Multi-Stage Primer
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. WHAT IS YOUR PROJECT? (CATEGORIES ONLY)               */}
      {/* ======================================================== */}
      <section id="what-is-your-project" className="cv-auto scroll-mt-24 w-full bg-brand-dark border-b border-brand-light/40 py-16 md:py-24 relative">
        <div id="products" className="absolute -top-24 left-0 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          {/* INTERACTIVE "WHAT IS YOUR PROJECT?" CATEGORIES ONLY */}
          <div className="bg-gradient-to-b from-brand-navy/90 to-[#070D18] border border-brand-gold/40 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-72 h-72 bg-brand-gold/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-brand-light/40 pb-5">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-gold/15 border border-brand-gold/40 text-brand-gold text-[10px] font-heading font-black uppercase tracking-widest rounded-full shadow-sm">
                  <Sparkles className="w-3 h-3 text-brand-gold animate-pulse" />
                  <span>Project Categories</span>
                </div>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-heading font-black text-stone-100 uppercase tracking-wider flex flex-wrap items-center gap-2">
                  <span>WHAT IS</span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-gold via-amber-300 to-brand-gold drop-shadow">
                    YOUR PROJECT?
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 font-sans max-w-2xl">
                  Select your project category below to explore tailored architectural steelwork across Pakistan.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Link to="/what-is-your-project" className="text-xs font-heading font-bold text-brand-gold hover:underline flex items-center gap-1">
                  <span>Explore All Categories</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Categories Selector Grid Only */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-heading font-black uppercase tracking-wider text-brand-gold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-gold animate-pulse" />
                  <span>Choose Your Project Category ({whatIsYourProject.length} Categories Available):</span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {whatIsYourProject.map((item) => {
                  const subCount = item.subcategories?.length || 0;
                  const designsCount = item.designs?.length || item.itemsCount || 0;
                  const catSlug =
                    item.slug ||
                    item.category
                      .toLowerCase()
                      .replace(/[\s&]+/g, '-')
                      .replace(/-+/g, '-')
                      .replace(/^-|-$/g, '');
                  return (
                    <Link
                      key={`wip-cat-${item.id || item.category}`}
                      to={`/what-is-your-project/${catSlug}`}
                      className="group rounded-xl border text-left transition-all duration-300 cursor-pointer flex flex-col justify-between relative overflow-hidden card-interactive bg-[#0B1322]/90 hover:bg-[#101B30] border-slate-700/60 text-stone-200 hover:border-brand-gold/80"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/80">
                        <img
                          src={item.image || FALLBACK_IMAGE_URL}
                          alt={item.category}
                          width={400}
                          height={250}
                          loading="lazy"
                          decoding="async"
                          onError={handleImageError}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1322] via-[#0B1322]/30 to-transparent" />
                        <div className="absolute top-1.5 right-1.5">
                          <span className="font-mono text-[9px] font-black px-1.5 py-0.5 rounded bg-black/80 text-brand-gold border border-brand-gold/40 shadow">
                            {subCount > 0 ? `${subCount} Subcategories` : `${designsCount} Designs`}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <h3 className="font-heading font-black text-xs sm:text-[13px] uppercase tracking-wide text-stone-100 group-hover:text-brand-gold truncate">
                              {item.category}
                            </h3>
                            <ArrowRight className="w-3.5 h-3.5 text-brand-gold shrink-0 transition-transform group-hover:translate-x-0.5" />
                          </div>
                          <p className="text-[10px] text-slate-400 line-clamp-2 font-sans mt-0.5">
                            {item.tagline || item.description}
                          </p>
                        </div>
                        <div className="mt-2 pt-1.5 border-t border-slate-700/60 flex items-center justify-between text-[10px]">
                          <span className="text-brand-gold font-mono font-bold text-[9px] uppercase">
                            Explore Category →
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

        </div>
      </section>
      {/* ======================================================== */}
      {/* ======================================================== */}
      {/* 3. OUR PROJECTS & SITE EXECUTION (HERITAGE & MILESTONES) */}
      {/* ======================================================== */}
      <section id="projects" className="cv-auto scroll-mt-24 w-full bg-[#080D17] border-b border-brand-light/40 py-16 md:py-20 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">

          {/* Section Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-brand-light/40 pb-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-gold/15 border border-brand-gold/40 text-brand-gold text-[10px] font-heading font-black uppercase tracking-widest rounded-full shadow-sm">
                <Factory className="w-3.5 h-3.5 text-brand-gold" />
                <span>Established 1994 • 30+ Years Metal Heritage</span>
              </div>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-heading font-black text-stone-100 uppercase tracking-wider flex flex-wrap items-center gap-2">
                <span>OUR PROJECTS &amp;</span>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-gold via-amber-200 to-brand-gold drop-shadow">
                  SITE EXECUTION
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 font-sans max-w-3xl">
                Over 1,500+ luxury residential villas, commercial plazas, and society entrances executed across Pakistan. Explore our recently completed handovers alongside live on-site installations.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/portfolio"
                className="text-xs font-heading font-bold text-brand-gold hover:underline flex items-center gap-1.5 uppercase tracking-wider bg-black/60 px-4 py-2.5 rounded-lg border border-brand-gold/40 shadow-md hover:border-brand-gold transition"
              >
                <span>Complete Portfolio ({projects.length} Works)</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Company Heritage & Milestone Statistics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <div className="bg-gradient-to-br from-brand-navy to-[#060A12] border border-brand-light/60 p-5 rounded-xl space-y-1 shadow-lg hover:border-brand-gold transition-all card-interactive">
              <div className="flex items-center justify-between text-brand-gold">
                <span className="text-xs font-mono font-bold uppercase">Experience</span>
                <Award className="w-4 h-4" />
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-black text-white">
                <CountUp end={1994} duration={1000} prefix="Since " />
              </p>
              <p className="text-[11px] text-slate-400 font-sans">30+ Years of Metalworking &amp; Structural Heritage</p>
            </div>

            <div className="bg-gradient-to-br from-brand-navy to-[#060A12] border border-brand-light/60 p-5 rounded-xl space-y-1 shadow-lg hover:border-brand-gold transition-all card-interactive">
              <div className="flex items-center justify-between text-brand-gold">
                <span className="text-xs font-mono font-bold uppercase">Executed</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-black text-white">
                <CountUp end={1500} duration={1000} suffix="+ Projects" separator={true} />
              </p>
              <p className="text-[11px] text-slate-400 font-sans">Delivered Nationwide with Zero Defect Rate</p>
            </div>

            <div className="bg-gradient-to-br from-brand-navy to-[#060A12] border border-brand-light/60 p-5 rounded-xl space-y-1 shadow-lg hover:border-brand-gold transition-all card-interactive">
              <div className="flex items-center justify-between text-brand-gold">
                <span className="text-xs font-mono font-bold uppercase">Certified Standard</span>
                <ShieldCheck className="w-4 h-4 text-brand-gold" />
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-black text-white">
                <CountUp end={100} duration={1000} suffix="% Gauge" />
              </p>
              <p className="text-[11px] text-slate-400 font-sans">14G / 12G Certified High-Tensile Mild Steel</p>
            </div>

            <div className="bg-gradient-to-br from-brand-navy to-[#060A12] border border-brand-light/60 p-5 rounded-xl space-y-1 shadow-lg hover:border-brand-gold transition-all card-interactive">
              <div className="flex items-center justify-between text-brand-gold">
                <span className="text-xs font-mono font-bold uppercase">Warranty</span>
                <Clock className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-black text-white">
                <CountUp end={10} duration={1000} suffix="-Year Cover" />
              </p>
              <p className="text-[11px] text-slate-400 font-sans">Official Structural Strength &amp; Anti-Rust Guarantee</p>
            </div>
          </div>

        </div>
      </section>

      {/* ======================================================== */}
      {/* 4. OUR SERVICES (LIVE FROM NAVBAR / ADMIN SERVICES CMS)  */}
      {/* ======================================================== */}
      <section id="services" className="cv-auto scroll-mt-24 w-full bg-brand-dark border-b border-brand-light/40 py-20 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-brand-light/40 pb-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-gold/15 border border-brand-gold/40 text-brand-gold text-[10px] font-heading font-black uppercase tracking-widest rounded-full shadow-sm">
                <Hammer className="w-3.5 h-3.5 text-brand-gold" />
                <span>Industrial &amp; Architectural Expertise</span>
              </div>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-heading font-black text-stone-100 uppercase tracking-wider flex flex-wrap items-center gap-2">
                <span>STEEL FABRICATION</span>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-gold via-amber-200 to-brand-gold drop-shadow">
                  SERVICES
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 font-sans max-w-3xl">
                From CNC fiber laser cutting and hand-forged wrought iron to structural industrial trusses and architectural pivot glass facades, explore our live turnkey fabrication services.
              </p>
            </div>

            <Link
              to="/services"
              className="text-xs font-heading font-bold text-brand-gold hover:underline flex items-center gap-1.5 uppercase tracking-wider bg-black/60 px-4 py-2.5 rounded-lg border border-brand-gold/40 shadow-md hover:border-brand-gold transition shrink-0"
            >
              <span>View All Services ({services.length})</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {services.length === 0 ? (
            <div className="bg-brand-navy border border-brand-light/50 rounded-xl p-10 text-center text-slate-400 text-xs">
              Services are being updated. Contact us on WhatsApp for any custom steel fabrication requirement.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {services.map((serv, idx) => {
                const renderServiceIcon = (iconName: string) => {
                  switch (iconName) {
                    case 'DoorClosed': return <ShieldCheck className="w-5 h-5 text-brand-gold" />;
                    case 'Hammer': return <Hammer className="w-5 h-5 text-brand-gold" />;
                    case 'Layers': return <Layers className="w-5 h-5 text-brand-gold" />;
                    case 'Shield': return <Shield className="w-5 h-5 text-brand-gold" />;
                    case 'Maximize2': return <Maximize2 className="w-5 h-5 text-brand-gold" />;
                    default: return <Factory className="w-5 h-5 text-brand-gold" />;
                  }
                };
                return (
                  <div
                    key={serv.id}
                    className="bg-brand-navy border border-brand-light/60 rounded-xl overflow-hidden flex flex-col justify-between group hover:border-brand-gold transition-all duration-300 shadow-xl card-interactive"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-black">
                      <img
                        src={serv.image || FALLBACK_IMAGE_URL}
                        alt={serv.title}
                        width={480}
                        height={360}
                        loading="lazy"
                        decoding="async"
                        onError={handleImageError}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      />
                      <div className="absolute top-4 left-4 bg-brand-dark/90 backdrop-blur-md border border-brand-gold/40 text-brand-gold text-xs font-mono font-bold px-2.5 py-1 rounded shadow">
                        SERVICE {String(idx + 1).padStart(2, '0')}
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-navy via-transparent to-transparent" />
                    </div>

                    <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center text-brand-gold shrink-0">
                            {renderServiceIcon(serv.icon)}
                          </div>
                          <h3 className="font-heading text-base sm:text-lg font-bold text-stone-100 group-hover:text-brand-gold transition-colors tracking-wide leading-snug">
                            {serv.title}
                          </h3>
                        </div>

                        <p className="text-slate-300 text-xs sm:text-sm leading-relaxed font-sans line-clamp-3">
                          {serv.description}
                        </p>

                        {Array.isArray(serv.features) && serv.features.length > 0 && (
                          <div className="pt-2 border-t border-brand-light/40 space-y-1.5">
                            <span className="text-[10px] font-heading font-bold text-brand-gold uppercase tracking-wider block">
                              Key Highlights:
                            </span>
                            {serv.features.slice(0, 4).map((feat, i) => (
                              <div key={i} className="flex items-center gap-2 text-xs text-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-brand-gold shrink-0" />
                                <span>{feat}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-4 border-t border-brand-light/40 flex items-center justify-between gap-3">
                        <a
                          href={getWhatsAppUrl(`Hello Mughal Steel, I am inquiring about your ${serv.title} service.`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Inquire on WhatsApp about ${serv.title}`}
                          className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 font-bold uppercase tracking-wider"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>

                        <Link
                          to="/quote"
                          className="btn-gold text-[10px] py-2 px-3.5 uppercase font-bold flex items-center gap-1"
                        >
                          <span>Get Quote</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      </section>

      {/* ======================================================== */}
      {/* 5. COMPLETE PROJECTS (LIVE FROM ADMIN COMPLETE PROJECTS) */}
      {/* ======================================================== */}
      <section id="completed-projects" className="cv-auto scroll-mt-24 w-full bg-[#080D17] border-b border-brand-light/40 py-20 md:py-24 relative">
        <div id="portfolio" className="absolute -top-24 left-0 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-brand-light/40 pb-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-gold/15 border border-brand-gold/40 text-brand-gold text-[10px] font-heading font-black uppercase tracking-widest rounded-full shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Verified Site Handovers &amp; Live Executions</span>
              </div>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-heading font-black text-stone-100 uppercase tracking-wider flex flex-wrap items-center gap-2">
                <span>COMPLETE</span>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-gold via-amber-200 to-brand-gold drop-shadow">
                  PROJECTS
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 font-sans max-w-3xl">
                Inspect our completed residential villas, farmhouses, commercial plazas, and active on-site installations executed across Pakistan.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/portfolio"
                className="text-xs font-heading font-bold text-brand-gold hover:underline flex items-center gap-1.5 uppercase tracking-wider bg-black/60 px-4 py-2.5 rounded-lg border border-brand-gold/40 shadow-md hover:border-brand-gold transition"
              >
                <span>View Full Portfolio ({projects.length} Works)</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {(() => {
            const completedCount = projectShowcases.filter(p => (p.status || 'completed').toLowerCase() === 'completed').length;
            const ongoingCount = projectShowcases.filter(p => (p.status || '').toLowerCase() === 'ongoing').length;
            const filteredShowcases = portfolioStatusTab === 'all'
              ? projectShowcases
              : projectShowcases.filter(p => (p.status || 'completed').toLowerCase() === portfolioStatusTab);

            return (
              <>
                {/* Interactive Status Filter Tabs */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {[
                    { id: 'all', label: `All Projects (${projectShowcases.length})` },
                    { id: 'completed', label: `Completed Projects (${completedCount})` },
                    { id: 'ongoing', label: `Active On-Site (${ongoingCount})` }
                  ].map((tab) => {
                    const isActive = portfolioStatusTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPortfolioStatusTab(tab.id as any)}
                        className={`px-5 py-2.5 rounded-lg font-heading font-bold text-xs uppercase tracking-wider transition-all duration-300 flex items-center gap-2 cursor-pointer card-interactive ${
                          isActive
                            ? 'bg-brand-gold text-brand-dark shadow-[0_0_20px_rgba(204,160,75,0.4)] scale-105'
                            : 'bg-brand-navy/80 border border-brand-light/60 text-stone-300 hover:border-brand-gold/60 hover:text-brand-gold'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${tab.id === 'ongoing' ? 'bg-amber-400 animate-pulse' : tab.id === 'completed' ? 'bg-emerald-400' : 'bg-brand-gold'}`} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Complete Projects Cards Grid */}
                {filteredShowcases.length === 0 ? (
                  <div className="bg-brand-navy border border-brand-light/50 rounded-xl p-10 text-center text-slate-400 text-xs">
                    No projects found in this status filter yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
                    {filteredShowcases.map((item) => {
                      const isOngoing = (item.status || '').toLowerCase() === 'ongoing';
                      const rawDeliverables: unknown = item.deliverables;
                      const itemsList: string[] = Array.isArray(rawDeliverables)
                        ? rawDeliverables.map((s) => String(s).trim()).filter(Boolean)
                        : typeof rawDeliverables === 'string' && rawDeliverables.trim()
                          ? rawDeliverables.split(',').map((s) => s.trim()).filter(Boolean)
                          : [item.category || 'Complete On-Site Execution'];

                      return (
                        <div
                          key={`complete-proj-${item.id}`}
                          className="group bg-brand-navy border border-brand-light/60 rounded-xl overflow-hidden hover:border-brand-gold transition-all duration-300 shadow-2xl flex flex-col justify-between card-interactive"
                        >
                          <div className="relative aspect-[16/10] w-full overflow-hidden bg-black">
                            <img
                              src={item.image || FALLBACK_IMAGE_URL}
                              alt={item.title}
                              width={480}
                              height={300}
                              loading="lazy"
                              decoding="async"
                              onError={handleImageError}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                              {item.category && (
                                <span className="text-[10px] font-mono font-bold bg-black/80 text-brand-gold border border-brand-gold/40 px-2 py-0.5 rounded shadow">
                                  {item.category}
                                </span>
                              )}
                              <span className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded shadow ${
                                isOngoing
                                  ? 'bg-amber-500/90 text-black'
                                  : 'bg-emerald-600/90 text-white'
                              }`}>
                                {isOngoing ? 'Ongoing Site' : 'Completed'}
                              </span>
                            </div>

                            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-stone-200">
                              <span className="text-[11px] font-mono font-bold text-brand-gold flex items-center gap-1 drop-shadow">
                                <MapPin className="w-3.5 h-3.5" />
                                <span>{item.location}</span>
                              </span>
                              <span className="text-[10px] font-mono bg-black/60 px-2 py-0.5 rounded text-stone-300 border border-white/10">
                                {item.clientType || 'Project'}
                              </span>
                            </div>
                          </div>

                          <div className="p-5 space-y-3.5 flex-1 flex flex-col justify-between">
                            <div className="space-y-2.5">
                              <h3 className="font-heading font-black text-sm sm:text-base text-stone-100 group-hover:text-brand-gold transition-colors uppercase leading-snug">
                                {item.title}
                              </h3>

                              <div className="bg-black/50 border border-brand-light/40 p-2.5 rounded-lg">
                                <div className="flex flex-wrap gap-1.5">
                                  {itemsList.map((deliv, dIdx) => (
                                    <span
                                      key={`${item.id}-deliv-${dIdx}`}
                                      className="bg-black/60 border border-brand-gold/30 px-2 py-0.5 rounded text-[10px] font-mono text-stone-200"
                                    >
                                      {deliv}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-brand-light/40 flex items-center justify-between gap-2">
                              <a
                                href={getWhatsAppUrl(`*COMPLETED PROJECT INQUIRY*\nI am interested in project: ${item.title} located at ${item.location}.\nPlease share complete technical drawing, material specifications, and quotation.`)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-navy text-[10px] py-2 px-3.5 font-bold uppercase tracking-wider flex items-center gap-1.5 w-full justify-center"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Inquire On Site</span>
                              </a>

                              <Link
                                to="/quote"
                                className="btn-gold text-[10px] py-2 px-3.5 font-bold uppercase tracking-wider flex items-center gap-1 shrink-0"
                              >
                                <span>Get Rate</span>
                                <ArrowRight className="w-3 h-3" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}

          {/* Bottom Action Strip */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4 border-t border-brand-light/30">
            <Link
              to="/portfolio"
              className="btn-gold text-xs py-3 px-8 uppercase font-bold tracking-wider shadow-lg"
            >
              <span>View Complete Portfolio</span>
            </Link>

            <a
              href={getWhatsAppUrl('Hello Mughal Steel Fabrication, I want to schedule a site laser survey for my upcoming house project.')}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline text-xs py-3 px-6 uppercase font-bold tracking-wider flex items-center gap-2"
            >
              <Phone className="w-4 h-4 text-brand-gold" />
              <span>Book Site Laser Survey</span>
            </a>
          </div>

        </div>
      </section>

      {/* ======================================================== */}
      {/* 6. REVIEWS SECTION: VERIFIED FEEDBACK & CLIENT REVIEWS   */}
      {/* Placed Directly Below Projects as Requested             */}
      {/* ======================================================== */}
      <section id="reviews" className="cv-auto scroll-mt-24 w-full bg-brand-dark border-b border-brand-light/40 py-20 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-brand-light/40 pb-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-gold/15 border border-brand-gold/40 text-brand-gold text-[10px] font-heading font-black uppercase tracking-widest rounded-full shadow-sm">
                <Star className="w-3.5 h-3.5 fill-brand-gold text-brand-gold" />
                <span>5.0 Star Rating Across 500+ Projects in Pakistan</span>
              </div>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-heading font-black text-stone-100 uppercase tracking-wider flex flex-wrap items-center gap-2">
                <span>CLIENT REVIEWS &amp;</span>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-gold via-amber-200 to-brand-gold drop-shadow">
                  HANDOVER FEEDBACK
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 font-sans max-w-3xl">
                Read real verified feedback from homeowners, commercial developers, overseas Pakistanis, and architects who trusted Mughal Steel Fabrication for their architectural metalwork.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => setShowReviewModal(true)}
                className="btn-gold text-xs py-2.5 px-4 uppercase font-bold tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 fill-brand-dark" />
                <span>+ Add Your Project Review</span>
              </button>
            </div>
          </div>

          {/* Active Review Spotlight Card & Slider Controls (Live from Admin Client Service Feedback) */}
          {(() => {
            const fallbackImages = [
              'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80',
              'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
              'https://images.unsplash.com/photo-1509644851169-2acc08aa25b5?auto=format&fit=crop&w=800&q=80',
              'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=800&q=80',
              'https://images.unsplash.com/photo-1582268611958-ebfd161ef9cf?auto=format&fit=crop&w=800&q=80'
            ];

            const publishedTestimonials = testimonials.filter((t) => t.published !== false);
            const clientReviews = publishedTestimonials.map((t, idx) => ({
              name: t.name,
              location: t.location || 'Pakistan',
              project: t.projectType || 'Architectural Fabrication Project',
              image: (t as any).image || fallbackImages[idx % fallbackImages.length],
              rating: Math.max(1, Math.min(5, Number(t.rating) || 5)),
              text: t.text
            }));

            if (clientReviews.length === 0) {
              return (
                <div className="bg-brand-navy border border-brand-light/50 rounded-xl p-10 text-center text-slate-400 text-xs">
                  No published client reviews yet. Click &quot;+ Add Your Project Review&quot; above to share your feedback.
                </div>
              );
            }

            const safeIdx = activeReviewIndex % clientReviews.length;
            const currentRev = clientReviews[safeIdx];

            return (
              <div
                className="space-y-8"
                onMouseEnter={() => setIsReviewsPaused(true)}
                onMouseLeave={() => setIsReviewsPaused(false)}
              >
                {/* Spotlight Featured Testimonial Card */}
                <div className="relative bg-brand-navy border border-brand-light/70 hover:border-brand-gold/60 rounded-2xl overflow-hidden shadow-2xl transition-all duration-500 card-interactive">
                  <div className="grid grid-cols-1 lg:grid-cols-12 items-center">

                    {/* Left: Project Installation Photo with Overlay */}
                    <div className="lg:col-span-5 relative aspect-[16/11] lg:aspect-auto lg:h-full min-h-[260px] bg-black overflow-hidden">
                      <img
                        src={currentRev.image || FALLBACK_IMAGE_URL}
                        alt={currentRev.project}
                        width={600}
                        height={412}
                        loading="lazy"
                        decoding="async"
                        onError={handleImageError}
                        className="w-full h-full object-cover animate-fade-in filter contrast-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-black/80 via-black/30 to-transparent" />
                      <div className="absolute top-3 left-3 bg-brand-dark/90 text-brand-gold border border-brand-gold/40 text-[10px] font-mono font-bold px-2.5 py-1 rounded shadow">
                        VERIFIED ON-SITE INSTALLATION
                      </div>
                      <div className="absolute bottom-3 left-4 right-4 text-white text-xs font-heading font-bold truncate">
                        {currentRev.project}
                      </div>
                    </div>

                    {/* Right: Feedback Details with Quote & Author */}
                    <div className="lg:col-span-7 p-6 sm:p-8 space-y-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1 text-amber-400">
                          {[...Array(currentRev.rating)].map((_, i) => (
                            <Star key={i} className="w-4 h-4 fill-amber-400" />
                          ))}
                        </div>
                        <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                          100% Client Verified
                        </span>
                      </div>

                      <div className="relative">
                        <Quote className="w-10 h-10 text-brand-gold/20 absolute -top-4 -left-2 pointer-events-none" />
                        <p className="text-sm sm:text-base text-stone-200 font-sans leading-relaxed italic pl-6 animate-fade-in">
                          &ldquo;{currentRev.text}&rdquo;
                        </p>
                      </div>

                      <div className="pt-4 border-t border-brand-light/50 flex items-center justify-between">
                        <div>
                          <h3 className="font-heading font-black text-sm text-stone-100 uppercase">
                            {currentRev.name}
                          </h3>
                          <span className="text-xs text-brand-gold font-mono block">
                            {currentRev.location}
                          </span>
                        </div>

                        {/* Slide Navigation Buttons */}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setActiveReviewIndex((prev) => (prev - 1 + clientReviews.length) % clientReviews.length)}
                            aria-label="Previous review"
                            className="p-2 rounded-full border border-brand-gold/40 bg-brand-medium hover:bg-brand-gold hover:text-brand-dark text-brand-gold transition-all cursor-pointer shadow active:scale-95"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="text-xs font-mono font-bold text-slate-400 px-1">
                            {safeIdx + 1} / {clientReviews.length}
                          </span>
                          <button
                            onClick={() => setActiveReviewIndex((prev) => (prev + 1) % clientReviews.length)}
                            aria-label="Next review"
                            className="p-2 rounded-full border border-brand-gold/40 bg-brand-medium hover:bg-brand-gold hover:text-brand-dark text-brand-gold transition-all cursor-pointer shadow active:scale-95"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                    </div>

                  </div>
                </div>

                {/* Thumbnail Strip: Click any review to jump directly */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 pt-2">
                  {clientReviews.map((rev, idx) => {
                    const isActive = idx === safeIdx;
                    return (
                      <button
                        key={idx}
                        onClick={() => setActiveReviewIndex(idx)}
                        className={`text-left p-3 rounded-lg border transition-all duration-300 cursor-pointer ${isActive
                            ? 'bg-brand-medium border-brand-gold shadow-glow-gold'
                            : 'bg-brand-navy border-brand-light/60 hover:border-brand-gold/60'
                          }`}
                      >
                        <p className={`text-xs font-heading font-bold truncate ${isActive ? 'text-brand-gold' : 'text-stone-100'}`}>
                          {rev.name}
                        </p>
                        <p className="text-[10px] text-slate-200 truncate">
                          {rev.project}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Video Feedback Spotlight Banner */}
          <div className="bg-gradient-to-r from-[#0B1320] via-brand-navy to-[#0B1320] border border-brand-gold/40 rounded-xl p-6 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
            <div className="space-y-1.5 text-center sm:text-left">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-brand-gold bg-brand-gold/10 px-2.5 py-0.5 rounded border border-brand-gold/30">
                Official Project Handover Video
              </span>
              <h3 className="text-lg sm:text-xl font-heading font-black text-white uppercase">
                Customer Review: NDU Islamabad Project Handover
              </h3>
              <p className="text-xs text-slate-300 font-sans max-w-xl">
                Watch verified on-camera client feedback upon final laser inspection, gate motor calibration, and official handover.
              </p>
            </div>

            <button
              onClick={() => setActiveVideoModal({
                title: 'Customer Review & Feedback - NDU Islamabad Project',
                videoUrl: 'https://res.cloudinary.com/dfh28zk9/video/upload/q_auto,vc_h264/v1788502154/Customer_Review_NDU_Islamabad_Project_completed_by_Mughal_Steel_Fab.mp4',
                description: 'Verified client review and project handover at National Defence University (NDU) Islamabad. Client shares detailed feedback on structural craftsmanship, timely delivery, and professional installation standards.'
              })}
              className="btn-gold text-xs py-3 px-6 uppercase font-bold tracking-wider flex items-center gap-2 shrink-0 cursor-pointer shadow-lg"
            >
              <Play className="w-4 h-4 fill-brand-dark" />
              <span>Watch Video Review</span>
            </button>
          </div>

          <div className="flex justify-center pt-2">
            <Link
              to="/reviews"
              className="btn-outline text-xs py-3 px-8 uppercase font-bold tracking-wider"
            >
              <span>View All Verified Client Reviews</span>
            </Link>
          </div>

        </div>
      </section>

      {/* ======================================================== */}
      {/* 7. ABOUT SECTION: 30+ YEARS HERITAGE & WORKFLOW           */}
      {/* ======================================================== */}
      <section
        id="about"
        className="cv-auto scroll-mt-24 w-full relative border-b border-brand-light/40 py-20 md:py-28 bg-cover bg-center bg-no-repeat overflow-hidden"
        style={{
          backgroundImage: `linear-gradient(to bottom, rgba(5,8,14,0.30), rgba(5,8,14,0.45)), url('/mughal-luxury-architectural-villa.jpg')`
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14 relative z-10">

          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/20 pb-5 bg-black/55 backdrop-blur-md p-6 rounded-2xl border">
            <div className="space-y-1">
              <span className="text-brand-gold text-xs font-mono font-bold uppercase tracking-widest block drop-shadow">
                {settings?.streetAddress ? `${settings.streetAddress.toUpperCase()}, ${settings.city?.toUpperCase()} • MUHAMMAD QASIM` : 'HIGH COURT ROAD, RAWALPINDI • MUHAMMAD QASIM'}
              </span>
              <h2 className="text-2xl sm:text-4xl font-heading font-black text-white uppercase tracking-wider drop-shadow-2xl">
                ABOUT MUGHAL STEEL FABRICATION
              </h2>
              <p className="text-xs sm:text-sm text-stone-200 font-sans max-w-3xl drop-shadow-md">
                Premier metal fabrication business located on {settings?.streetAddress || 'High Court Road'} in {settings?.city || 'Rawalpindi'}, Pakistan, owned and operated by Muhammad Qasim. Recognized for combining traditional craftsmanship with modern engineering and digital workflows.
              </p>
            </div>
            <Link to="/about" className="text-xs font-heading font-bold text-brand-gold hover:text-white hover:underline flex items-center gap-1.5 shrink-0 bg-black/60 px-4 py-2.5 rounded-lg border border-brand-gold/50 shadow-md">
              <span>Read Full Story</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            {aboutStats.map((s, idx) => (
              <div key={idx} className="bg-black/70 backdrop-blur-md border border-brand-gold/40 p-6 rounded-xl space-y-1 shadow-2xl hover:border-brand-gold transition-all duration-300 card-interactive">
                <p className="text-xl sm:text-2xl lg:text-3xl font-heading font-black text-brand-gold truncate drop-shadow">{s.value}</p>
                <p className="text-stone-300 text-xs uppercase tracking-wider font-semibold font-mono">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Story & Philosophy Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-4 bg-black/70 backdrop-blur-md border border-white/20 p-6 sm:p-8 rounded-2xl shadow-2xl">
              <span className="text-brand-gold text-xs font-mono font-bold uppercase tracking-widest block drop-shadow">
                TRADITIONAL CRAFTSMANSHIP & DIGITAL WORKFLOWS
              </span>
              <h3 className="text-xl sm:text-3xl font-heading font-black text-white uppercase tracking-wider drop-shadow-md">
                Dedicated Yard in {settings?.city || 'Rawalpindi'} with Modern 3D & AI Design
              </h3>
              <p className="text-stone-200 text-xs sm:text-sm leading-relaxed font-sans drop-shadow">
                Mughal Steel Fabrication is a premier metal fabrication business located on {settings?.streetAddress || 'High Court Road'} in {settings?.city || 'Rawalpindi'}, Pakistan, owned and operated by Muhammad Qasim. The enterprise is recognized for combining traditional craftsmanship with modern engineering and digital workflows.
              </p>
              <p className="text-stone-200 text-xs sm:text-sm leading-relaxed font-sans drop-shadow">
                Operating a dedicated fabrication yard in {settings?.city || 'Rawalpindi'} equipped with modern machinery and tools, powered by skilled steel fabricators, welders, and operational managers who ensure high structural standards and precision.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="flex items-center gap-2 text-stone-100">
                  <CheckCircle2 className="w-4 h-4 text-brand-gold shrink-0" />
                  <span>Custom Ironwork & Doors</span>
                </div>
                <div className="flex items-center gap-2 text-stone-100">
                  <CheckCircle2 className="w-4 h-4 text-brand-gold shrink-0" />
                  <span>Staircase Engineering</span>
                </div>
                <div className="flex items-center gap-2 text-stone-100">
                  <CheckCircle2 className="w-4 h-4 text-brand-gold shrink-0" />
                  <span>Architectural Railings</span>
                </div>
                <div className="flex items-center gap-2 text-stone-100">
                  <CheckCircle2 className="w-4 h-4 text-brand-gold shrink-0" />
                  <span>AI & 3D Visual Previews</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-brand-gold/60 shadow-2xl bg-black aspect-[16/10] group">
                <img
                  src="/mughal-steel-workshop-master.jpg"
                  alt="Mughal Steel Dedicated Fabrication Yard - High Court Road Rawalpindi"
                  width={640}
                  height={400}
                  loading="lazy"
                  decoding="async"
                  onError={handleImageError}
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent flex flex-col justify-end p-5 sm:p-6">
                  <span className="text-xs font-mono font-bold text-brand-gold bg-black/90 px-3 py-1 rounded border border-brand-gold/50 self-start">
                    {settings?.streetAddress || 'High Court Road'} Fabrication Yard • Muhammad Qasim & Team
                  </span>
                  <span className="text-xs text-slate-200 font-sans mt-1.5 leading-relaxed">
                    Powered by skilled steel fabricators, welders, and operational managers ensuring high structural standards and precision.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 7-Step Workflow */}
          <div className="space-y-6 pt-4">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono font-bold text-brand-gold uppercase tracking-wider">
                TURNKEY EXECUTION PROCESS
              </span>
              <h3 className="text-xl sm:text-2xl font-heading font-black text-stone-100 uppercase">
                7-Step Fabrication & Delivery Workflow
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              {scopeSteps.map((step, idx) => (
                <div
                  key={idx}
                  className="bg-brand-navy border border-brand-light/60 p-3.5 rounded-lg flex flex-col justify-between space-y-2 shadow-md group hover:border-brand-gold transition-all"
                >
                  <div className="flex items-center justify-between border-b border-brand-light/40 pb-1.5">
                    <span className="text-sm font-mono font-black text-brand-gold">
                      {step.step}
                    </span>
                    <div className="w-1.5 h-1.5 rounded-full bg-brand-gold/60"></div>
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="font-heading font-bold text-[11px] text-stone-100 uppercase line-clamp-1">
                      {step.title}
                    </h4>
                    <p className="text-[10px] text-slate-400 leading-relaxed font-sans line-clamp-2">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* ======================================================== */}
      {/* 7. LEADERSHIP & EXECUTIVE TEAM                          */}
      {/* ======================================================== */}
      <LeadershipSection className="bg-brand-dark border-b border-brand-light/40" />

      {/* ======================================================== */}
      {/* 8. CONTACT SECTION: WORKSHOP LIVE LOCATION & DIRECT INQUIRY */}
      {/* ======================================================== */}
      <section id="contact" className="cv-auto scroll-mt-24 w-full bg-[#080D17] border-b border-brand-light/40 py-16 md:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">

          {/* Section Header */}
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-gold/15 border border-brand-gold/40 text-brand-gold text-[11px] font-heading font-black uppercase tracking-widest rounded-sm">
              <MapPin className="w-3.5 h-3.5" />
              <span>Workshop & Fabrication Yard</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-heading font-black text-stone-100 uppercase tracking-wider">
              CONTACT & LIVE LOCATION
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-sans">
              Visit our fabrication yard in {settings?.streetAddress ? `${settings.streetAddress}, ${settings.city}` : '2 High Court Road, opposite zaildaar house, Gulraiz-2 Phase 3 Gulraiz Housing Scheme, Rawalpindi'} or send project dimensions for an immediate estimate.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

            {/* Left: Quick Quote & Consultation Form */}
            <div className="lg:col-span-6">
              <form
                action={settings?.formspreeEndpoint || 'https://formspree.io/f/mppzrorn'}
                method="POST"
                onSubmit={handleQuickQuoteSubmit}
                className="bg-brand-navy border border-brand-gold/40 p-6 sm:p-8 rounded-lg space-y-4 shadow-2xl"
              >
                <div className="border-b border-brand-light pb-3 flex items-center justify-between">
                  <h3 className="font-heading font-black text-base text-stone-100 uppercase tracking-wider">
                    Instant Price Quotation
                  </h3>
                  <span className="text-[10px] font-mono text-brand-gold font-bold">15-Min Response</span>
                </div>

                {quoteSuccess && (
                  <div className="p-3 bg-emerald-950 border border-emerald-500 rounded text-emerald-300 text-xs">
                    Generating quotation and connecting to project estimator...
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label htmlFor="quick-quote-name" className="block text-slate-300 mb-1 font-bold">Your Name *</label>
                    <input
                      id="quick-quote-name"
                      name="name"
                      type="text" required placeholder="e.g. Ali Khan"
                      value={quoteName} onChange={(e) => setQuoteName(e.target.value)}
                      className="w-full bg-brand-dark border border-brand-light px-3 py-2.5 text-stone-100 rounded focus:border-brand-gold outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="quick-quote-phone" className="block text-slate-300 mb-1 font-bold">Phone Number *</label>
                    <input
                      id="quick-quote-phone"
                      name="phone"
                      type="tel" required placeholder="e.g. 0300 1234567"
                      value={quotePhone} onChange={(e) => setQuotePhone(e.target.value)}
                      className="w-full bg-brand-dark border border-brand-light px-3 py-2.5 text-stone-100 rounded focus:border-brand-gold outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label htmlFor="quick-quote-category" className="block text-slate-300 mb-1 font-bold">Project Category</label>
                    <select
                      id="quick-quote-category"
                      name="projectCategory"
                      aria-label="Project Category"
                      value={quoteCategory} onChange={(e) => setQuoteCategory(e.target.value)}
                      className="w-full bg-brand-dark border border-brand-light px-3 py-2.5 text-stone-100 rounded focus:border-brand-gold outline-none"
                    >
                      {activeCategories.map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="quick-quote-item" className="block text-slate-300 mb-1 font-bold">Fabrication Item</label>
                    <select
                      id="quick-quote-item"
                      name="fabricationItem"
                      aria-label="Fabrication Item"
                      value={quoteItem} onChange={(e) => setQuoteItem(e.target.value)}
                      className="w-full bg-brand-dark border border-brand-light px-3 py-2.5 text-stone-100 rounded focus:border-brand-gold outline-none"
                    >
                      <option value="Front Gates">Main / Front Gate</option>
                      <option value="Doors">Pivot / Steel Door</option>
                      <option value="Railing">Stair / Balcony Railing</option>
                      <option value="Grills">Security Window Grills</option>
                      <option value="Sheds & Canopies">Car Porch / Terrace Shed</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label htmlFor="quick-quote-width" className="block text-slate-300 mb-1 font-bold">Width (Feet)</label>
                    <input
                      id="quick-quote-width"
                      name="widthFeet"
                      aria-label="Width in Feet"
                      type="number" step="0.5" min="2" max="50"
                      value={quoteWidth} onChange={(e) => setQuoteWidth(parseFloat(e.target.value) || 0)}
                      className="w-full bg-brand-dark border border-brand-light px-3 py-2.5 text-stone-100 rounded focus:border-brand-gold outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="quick-quote-height" className="block text-slate-300 mb-1 font-bold">Height (Feet)</label>
                    <input
                      id="quick-quote-height"
                      name="heightFeet"
                      aria-label="Height in Feet"
                      type="number" step="0.5" min="2" max="30"
                      value={quoteHeight} onChange={(e) => setQuoteHeight(parseFloat(e.target.value) || 0)}
                      className="w-full bg-brand-dark border border-brand-light px-3 py-2.5 text-stone-100 rounded focus:border-brand-gold outline-none font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn-gold w-full py-3.5 text-center justify-center font-bold text-xs uppercase tracking-wider shadow-lg flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Quotation Request</span>
                </button>
              </form>
            </div>

            {/* Right: Live Interactive Google Maps & Workshop Information */}
            <div className="lg:col-span-6 bg-brand-navy border border-brand-light/60 p-6 sm:p-8 rounded-lg space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-brand-light/40 pb-3">
                <h3 className="font-heading text-sm font-black uppercase tracking-wider text-brand-gold flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-brand-gold" />
                  <span>Mughal Steel Workshop Complex</span>
                </h3>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/80 border border-emerald-500/40 px-2 py-0.5 rounded">
                  ● Live Map Pin
                </span>
              </div>

              <div className="space-y-1 text-xs text-slate-300 font-sans">
                <p className="font-bold text-stone-100">{settings?.streetAddress || '2 High Court Road, opposite zaildaar house, Gulraiz-2 Phase 3 Gulraiz Housing Scheme'}</p>
                <p className="text-slate-400 text-xs">{settings?.city || 'Rawalpindi'}{settings?.state ? `, ${settings.state}` : ''}, {settings?.country || 'Pakistan'}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-brand-gold font-mono font-bold text-[11px]">
                  {settings?.phone && (
                    <a href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`} className="hover:underline flex items-center gap-1">📞 {settings.phone}</a>
                  )}
                  {settings?.whatsappNumber && (
                    <a href={getWhatsAppUrl('Hello Mughal Steel, I would like to inquire about steel fabrication services.')} target="_blank" rel="noopener noreferrer" className="hover:underline flex items-center gap-1 text-emerald-400">💬 {settings.whatsappNumber}</a>
                  )}
                  {settings?.email && (
                    <a
                      href={`mailto:${settings.email}?subject=Website%20Inquiry%20%E2%80%93%20Mughal%20Steel%20Fabrication`}
                      onClick={(e) => { e.preventDefault(); openDirectEmail(settings.email); }}
                      className="hover:underline flex items-center gap-1 text-stone-200 hover:text-brand-gold transition-colors cursor-pointer"
                      title="Send Email to Mughal Steel"
                    >
                      ✉️ {settings.email}
                    </a>
                  )}
                </div>
              </div>

              {/* Google Map Iframe */}
              <div className="relative h-60 sm:h-64 bg-brand-dark border-2 border-brand-gold/40 rounded-lg overflow-hidden shadow-xl">
                <iframe
                  title="Mughal Steel Fabrication Live Map Location"
                  src={getGoogleMapsEmbedUrl(settings)}
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen={true}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full"
                />
              </div>

              {/* Map CTA Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <a
                  href={getGoogleMapsDirectionsUrl(settings)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-gold text-xs py-2.5 text-center justify-center font-bold uppercase tracking-wider flex items-center gap-1.5 shadow"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Open in Google Maps</span>
                </a>

                <a
                  href={`mailto:${settings?.email || 'mughalsteelfabrication51@gmail.com'}?subject=Website%20Inquiry%20%E2%80%93%20Mughal%20Steel%20Fabrication`}
                  onClick={(e) => { e.preventDefault(); openDirectEmail(settings?.email); }}
                  className="btn-outline text-xs py-2.5 text-center justify-center font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  title="Click to Email Directly"
                >
                  <Mail className="w-4 h-4 text-brand-gold" />
                  <span>Email Us Directly</span>
                </a>
              </div>

            </div>

          </div>

        </div>
      </section>



      {/* Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-navy border border-brand-gold/50 rounded-lg max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-brand-light pb-3">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 fill-brand-gold text-brand-gold" />
                <h3 className="font-heading text-base font-black text-stone-100 uppercase">
                  Write a Client Review
                </h3>
              </div>
              <button
                onClick={() => setShowReviewModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-brand-medium"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reviewSubmittedToast ? (
              <div className="p-6 bg-emerald-950 border border-emerald-500 rounded text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <h4 className="font-heading text-sm font-bold text-emerald-200 uppercase">Thank You!</h4>
                <p className="text-xs text-emerald-300">Your review has been published.</p>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newReviewName.trim() || !newReviewText.trim()) return;
                  await addTestimonial({
                    name: newReviewName,
                    location: newReviewCity || 'Islamabad / Rawalpindi',
                    projectType: newReviewProject,
                    rating: newReviewRating,
                    text: newReviewText,
                    featured: true,
                    published: true
                  });
                  setReviewSubmittedToast(true);
                  setTimeout(() => {
                    setReviewSubmittedToast(false);
                    setShowReviewModal(false);
                    setNewReviewName('');
                    setNewReviewCity('');
                    setNewReviewText('');
                  }, 2000);
                }}
                className="space-y-4 text-xs"
              >
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Your Name *</label>
                  <input
                    type="text" required value={newReviewName} onChange={(e) => setNewReviewName(e.target.value)}
                    placeholder="e.g. Farhan Tariq"
                    className="w-full bg-brand-dark border border-brand-light rounded p-2.5 text-stone-100 focus:border-brand-gold outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">City / Location</label>
                    <input
                      type="text" value={newReviewCity} onChange={(e) => setNewReviewCity(e.target.value)}
                      placeholder="e.g. Rawalpindi / DHA"
                      className="w-full bg-brand-dark border border-brand-light rounded p-2.5 text-stone-100 focus:border-brand-gold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Rating</label>
                    <div className="flex items-center gap-1 pt-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          type="button" key={star} onClick={() => setNewReviewRating(star)}
                          className="hover:scale-110 transition-transform"
                        >
                          <Star className={`w-5 h-5 ${star <= newReviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Your Feedback *</label>
                  <textarea
                    rows={3} required value={newReviewText} onChange={(e) => setNewReviewText(e.target.value)}
                    placeholder="Share your experience with fabrication quality, timeline or installation..."
                    className="w-full bg-brand-dark border border-brand-light rounded p-2.5 text-stone-100 focus:border-brand-gold outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="btn-gold w-full py-3 text-center justify-center font-bold text-xs uppercase tracking-wider"
                >
                  Submit Review
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      {/* ======================================================== */}
      {/* VIDEO SHOWCASE MODAL PLAYER (SMOOTH 60 FPS BUFFERED) */}
      {/* ======================================================== */}
      {activeVideoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => {
            setActiveVideoModal(null);
            setIsVideoBuffering(false);
          }}
        >
          <div
            className="relative w-full max-w-4xl bg-[#080D18] border border-brand-gold/50 rounded-2xl overflow-hidden shadow-2xl space-y-4 p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-brand-light/40 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-brand-gold/15 flex items-center justify-center text-brand-gold border border-brand-gold/40">
                  <Video className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-sm sm:text-base text-stone-100 uppercase tracking-wide">
                    {activeVideoModal.title}
                  </h3>
                  <p className="text-[11px] text-brand-gold font-mono uppercase font-bold tracking-wider">
                    Mughal Steel Verified On-Site Fabrication Video
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveVideoModal(null);
                  setIsVideoBuffering(false);
                }}
                className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Close Video"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Smooth Buffered Video Player */}
            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-stone-800 shadow-inner flex items-center justify-center">
              {isVideoBuffering && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/60 backdrop-blur-xs gap-2">
                  <RefreshCw className="w-8 h-8 animate-spin text-brand-gold" />
                  <span className="text-xs text-brand-gold font-mono uppercase tracking-wider font-bold">Buffering 60 FPS Stream...</span>
                </div>
              )}

              <video
                key={activeVideoModal.videoUrl}
                src={`${activeVideoModal.videoUrl}#t=3`}
                controls
                autoPlay
                preload="auto"
                playsInline
                disablePictureInPicture={false}
                onLoadedMetadata={(e) => {
                  try {
                    if (e.currentTarget.currentTime < 3) {
                      e.currentTarget.currentTime = 3;
                    }
                  } catch (err) { }
                }}
                onWaiting={() => setIsVideoBuffering(true)}
                onPlaying={() => setIsVideoBuffering(false)}
                onCanPlay={() => setIsVideoBuffering(false)}
                onCanPlayThrough={() => setIsVideoBuffering(false)}
                className="w-full h-full object-contain"
                style={{
                  willChange: 'transform',
                  transform: 'translate3d(0, 0, 0)',
                  backfaceVisibility: 'hidden'
                }}
              />
            </div>

            {/* Video Description */}
            <div className="bg-brand-dark p-3.5 rounded-xl border border-stone-800/80 text-xs text-stone-300 leading-relaxed font-sans">
              <p>{activeVideoModal.description}</p>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* COMPREHENSIVE PROFESSIONAL SERVICE DETAIL MODAL (COMPACT & CENTERED) */}
      {/* ======================================================== */}
      {activeServiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setActiveServiceModal(null)}
        >
          <div
            className="relative w-full max-w-3xl bg-brand-navy border border-brand-gold/50 rounded-xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Header */}
            <div className="flex items-center justify-between border-b border-brand-light/40 px-4 py-3 bg-[#070D18] shrink-0 gap-3">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="bg-brand-gold text-brand-dark text-[9px] font-mono font-black px-2 py-0.5 rounded uppercase">
                    Certified Capability
                  </span>
                  <span className="text-[11px] text-brand-gold font-mono font-bold">
                    Pakistan Building Code Compliant
                  </span>
                </div>
                <h3 className="font-heading font-black text-sm sm:text-base text-stone-100 uppercase tracking-wider truncate">
                  {activeServiceModal.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setActiveServiceModal(null)}
                className="w-7 h-7 rounded-full bg-stone-800 hover:bg-red-600 text-stone-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Close Service Info"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-4 space-y-3 flex-1">

              {/* Service Banner Image */}
              <div className="relative h-44 sm:h-56 w-full rounded-lg overflow-hidden border border-brand-light shadow-lg">
                <img
                  src={activeServiceModal.image || FALLBACK_IMAGE_URL}
                  alt={activeServiceModal.title}
                  onError={handleImageError}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-brand-navy via-black/30 to-transparent" />
                <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between">
                  <span className="text-[10px] font-heading font-bold text-brand-gold uppercase tracking-wider bg-brand-dark/90 px-2.5 py-0.5 rounded border border-brand-gold/40">
                    On-Site Mughal Steel Installation Standard
                  </span>
                  <span className="text-[10px] text-stone-200 font-mono hidden sm:inline-block">
                    Rawalpindi & Islamabad Turnkey Service
                  </span>
                </div>
              </div>

              {/* Engineering Specs & Deliverables Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-stone-200">

                {/* Left Column: Full Description & Turnkey Workflow */}
                <div className="space-y-3">
                  <div className="bg-brand-dark p-3 rounded-lg border border-brand-light/60 space-y-1.5">
                    <h4 className="font-heading font-bold text-[11px] uppercase tracking-wider text-brand-gold flex items-center gap-1.5">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Engineering Overview</span>
                    </h4>
                    <p className="text-slate-300 leading-relaxed font-sans text-xs">
                      {activeServiceModal.fullDescription}
                    </p>
                  </div>

                  <div className="bg-brand-dark p-3 rounded-lg border border-brand-light/60 space-y-1.5">
                    <h4 className="font-heading font-bold text-[11px] uppercase tracking-wider text-brand-gold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>6-Step Execution Workflow</span>
                    </h4>
                    <ul className="space-y-1 text-slate-300 font-sans text-[11px]">
                      {activeServiceModal.process.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-gold mt-1 shrink-0" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Right Column: Key Technical Specs & Deliverables */}
                <div className="space-y-3">
                  <div className="bg-brand-dark p-3 rounded-lg border border-brand-light/60 space-y-1.5">
                    <h4 className="font-heading font-bold text-[11px] uppercase tracking-wider text-brand-gold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" />
                      <span>Material & Fabrication Specs</span>
                    </h4>
                    <ul className="space-y-1 text-slate-300 font-sans text-[11px]">
                      {activeServiceModal.specs.map((spec, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-brand-gold font-bold">✓</span>
                          <span>{spec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-brand-dark p-3 rounded-lg border border-brand-light/60 space-y-1.5">
                    <h4 className="font-heading font-bold text-[11px] uppercase tracking-wider text-brand-gold flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Key Deliverables</span>
                    </h4>
                    <ul className="space-y-1 text-slate-300 font-sans text-[11px]">
                      {activeServiceModal.deliverables.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-brand-gold font-bold">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

              </div>

            </div>

            {/* Bottom Direct Actions */}
            <div className="px-4 py-2.5 bg-[#070D18] border-t border-brand-light/40 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <Link
                to={activeServiceModal.categoryLink}
                onClick={() => setActiveServiceModal(null)}
                className="text-[11px] font-heading font-bold text-brand-gold hover:underline flex items-center gap-1 uppercase"
              >
                <span>{activeServiceModal.categoryLabel}</span>
                <ArrowRight className="w-3 h-3" />
              </Link>

              <div className="flex items-center gap-2">
                <a
                  href={getWhatsAppUrl(`*MUGHAL STEEL SERVICE INQUIRY*\nService: ${activeServiceModal.title}\nSubtitle: ${activeServiceModal.subtitle}\n\nHello Mughal Steel Engineering Team, I want to discuss a fabrication project for this service.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-navy text-[11px] py-1.5 px-3 font-bold uppercase tracking-wider flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  <span>WhatsApp Engg</span>
                </a>

                <Link
                  to="/quote"
                  onClick={() => setActiveServiceModal(null)}
                  className="btn-gold text-[11px] py-1.5 px-3 font-bold uppercase tracking-wider flex items-center gap-1"
                >
                  <span>Request Quote</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>

          </div>
        </div>
      )}



    </div>
  );
};
