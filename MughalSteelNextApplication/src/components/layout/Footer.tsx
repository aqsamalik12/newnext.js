'use client';
import React from 'react';
import Image from 'next/image';
import { Link } from '@/lib/router';
import { useData } from '../../context/DataContext';
import { useBranding } from '../../context/BrandingContext';
import { Phone, MessageCircle, Mail, MapPin, ArrowRight, ShieldCheck, Clock, Award } from 'lucide-react';
import { openDirectEmail } from '../../utils/emailHelper';
import { handleImageError } from '../../utils/imageFallback';
import { getGoogleMapsDirectionsUrl } from '../../utils/mapsHelper';

export const Footer: React.FC = () => {
  const { getWhatsAppUrl, settings, whatIsYourProject } = useData();
  const { companyName, tagline, footerLogoUrl } = useBranding();

  const toCategorySlug = (cat: string) =>
    cat
      .toLowerCase()
      .replace(/[\s&]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

  const whatsappDirect = getWhatsAppUrl(
    'Hello Mughal Steel Fabrication, I would like to inquire about steel fabrication services and get a price estimate.'
  );

  return (
    <footer className="w-full bg-brand-dark text-stone-300 border-t border-brand-light/40 font-sans">
      
      {/* Top Value Strip / Trust Badges */}
      <div className="w-full border-b border-brand-light/30 bg-[#080D17]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-brand-gold" />
            </div>
            <div>
              <p className="font-heading font-black text-stone-100 uppercase tracking-wide">30+ Years Experience</p>
              <p className="text-slate-400 text-[11px]">Master steel fabricators & engineers</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-brand-gold" />
            </div>
            <div>
              <p className="font-heading font-black text-stone-100 uppercase tracking-wide">10-Year Warranty</p>
              <p className="text-slate-400 text-[11px]">Certified structural weld integrity</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-brand-gold" />
            </div>
            <div>
              <p className="font-heading font-black text-stone-100 uppercase tracking-wide">On-Time Delivery</p>
              <p className="text-slate-400 text-[11px]">Turnkey on-site installation</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5 text-brand-gold" />
            </div>
            <div>
              <p className="font-heading font-black text-stone-100 uppercase tracking-wide">{settings?.city || 'Rawalpindi & Islamabad'}</p>
              <p className="text-slate-400 text-[11px]">{settings?.streetAddress || 'Nationwide project execution'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Full-Width 4-Column Footer */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          
          {/* Column 1: Brand & Contact Info (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Brand Logo & Name */}
            <Link to="/" className="flex items-center gap-3 group">
              {footerLogoUrl.startsWith('/') ? (
                <Image
                  src={footerLogoUrl}
                  alt={companyName}
                  width={64}
                  height={64}
                  sizes="64px"
                  quality={75}
                  className="h-14 sm:h-16 w-14 sm:w-16 object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <img
                  src={footerLogoUrl}
                  alt={companyName}
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  onError={handleImageError}
                  className="h-14 sm:h-16 w-auto object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] group-hover:scale-105 transition-transform duration-300"
                />
              )}
            </Link>

            <p className="text-xs text-slate-400 leading-relaxed">
              {settings?.footerTagline || tagline} Serving {settings?.city || 'Rawalpindi'}, {settings?.state || 'Punjab'} and all across Pakistan.
            </p>

            {/* Direct Contact Details */}
            <div className="space-y-2.5 text-xs text-slate-300">
              {settings?.streetAddress && (
                <a 
                  href={getGoogleMapsDirectionsUrl(settings)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 hover:text-brand-gold transition-colors group"
                  title="Open Workshop Location in Google Maps"
                >
                  <div className="w-7 h-7 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0 group-hover:border-brand-gold">
                    <MapPin className="w-3.5 h-3.5 text-brand-gold" />
                  </div>
                  <span className="text-xs text-stone-200 group-hover:text-brand-gold leading-tight">
                    {settings.streetAddress}, {settings.city}
                  </span>
                </a>
              )}

              {settings?.phone && (
                <a href={`tel:${settings.phone.replace(/[^0-9+]/g, '')}`} aria-label={`Call Mughal Steel Fabrication at ${settings.phone}`} className="flex items-center gap-3 hover:text-brand-gold transition-colors">
                  <div className="w-7 h-7 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0">
                    <Phone className="w-3.5 h-3.5 text-brand-gold" />
                  </div>
                  <span className="font-mono text-xs font-bold">{settings.phone} (Call)</span>
                </a>
              )}

              <a href={whatsappDirect} target="_blank" rel="noopener noreferrer" aria-label={`Chat on WhatsApp with Mughal Steel Fabrication at ${settings?.whatsappNumber || '0323-2082089'}`} className="flex items-center gap-3 hover:text-brand-gold transition-colors">
                <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <span className="font-mono text-xs font-bold">{settings?.whatsappNumber || '0323-2082089'} (WhatsApp)</span>
              </a>

              <a 
                href={`mailto:${settings?.email || 'mughalsteelfabrication51@gmail.com'}?subject=Website%20Inquiry%20%E2%80%93%20Mughal%20Steel%20Fabrication`} 
                onClick={(e) => { e.preventDefault(); openDirectEmail(settings?.email); }}
                className="flex items-center gap-3 hover:text-brand-gold transition-colors group cursor-pointer"
                title="Send Email to Mughal Steel Fabrication"
              >
                <div className="w-7 h-7 rounded-full bg-brand-gold/15 border border-brand-gold/40 flex items-center justify-center shrink-0 group-hover:border-brand-gold">
                  <Mail className="w-3.5 h-3.5 text-brand-gold" />
                </div>
                <span className="font-mono text-xs text-stone-200 group-hover:text-brand-gold">{settings?.email || 'mughalsteelfabrication51@gmail.com'}</span>
              </a>
            </div>

            {/* Social Icons */}
            <div className="flex items-center gap-3 pt-2">
              <a href={settings?.socialLinks?.facebook || 'https://www.facebook.com/101947381864652'} target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow hover:scale-110 transition-transform" title="Facebook Page">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              </a>
              <a href={settings?.socialLinks?.instagram || 'https://www.instagram.com/mughalsteelfabrication/'} target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white flex items-center justify-center shadow hover:scale-110 transition-transform" title="Instagram Profile">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
              </a>
              <a href={settings?.socialLinks?.tiktok || 'https://www.tiktok.com/@mughalsteelfabrication'} target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-full bg-black text-white border border-stone-700 hover:border-[#25F4EE] flex items-center justify-center shadow hover:scale-110 transition-transform hover:shadow-[0_0_12px_rgba(37,244,238,0.4)]" title="TikTok Profile">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.86 4.46 6.27 6.27 0 0 0 1.89-4.48V8.65a8.31 8.31 0 0 0 4.84 1.54V6.74c-.33 0-.67-.02-1-.05z"/></svg>
              </a>
              <a href={settings?.socialLinks?.youtube || 'https://youtube.com/playlist?list=PLIY_NugRLGiBoPBJd6qhjl3Ra5QqTCb-f'} target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-full bg-[#FF0000] text-white flex items-center justify-center shadow hover:scale-110 transition-transform" title="YouTube Playlist">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
              </a>
              <a href={getWhatsAppUrl('Hello Mughal Steel Fabrication, I would like to inquire about steel fabrication services.')} target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-full bg-[#25D366] text-white flex items-center justify-center shadow hover:scale-110 transition-transform" title="WhatsApp Chat">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links (exact Navbar order & wording) */}
          <div className="lg:col-span-2 space-y-4">
            <h4 className="font-heading font-black text-xs text-brand-gold uppercase tracking-wider border-b border-brand-light/40 pb-2">
              Quick Links
            </h4>
            <ul className="space-y-2 text-xs text-slate-300">
              <li><Link to="/" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Home</span></Link></li>
              <li><Link to="/what-is-your-project" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>What Is Your Project</span></Link></li>
              <li><Link to="/items" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Items</span></Link></li>
              <li><Link to="/products" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Products</span></Link></li>
              <li><Link to="/services" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Services</span></Link></li>
              <li><Link to="/portfolio" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Portfolio</span></Link></li>
              <li><Link to="/reviews" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Reviews</span></Link></li>
              <li><Link to="/about" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>About Us</span></Link></li>
              <li><Link to="/contact" className="hover:text-brand-gold transition-colors flex items-center gap-1.5"><ArrowRight className="w-3 h-3 text-brand-gold" /><span>Contact Us</span></Link></li>
            </ul>
          </div>

          {/* Column 3: What Is Your Project (Live Categories Synced with Admin) */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="font-heading font-black text-xs text-brand-gold uppercase tracking-wider border-b border-brand-light/40 pb-2">
              What Is Your Project
            </h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-slate-300">
              {whatIsYourProject.map((item) => (
                <Link
                  key={item.id || item.category}
                  to={`/what-is-your-project/${item.slug || toCategorySlug(item.category)}`}
                  className="hover:text-brand-gold transition-colors truncate"
                  title={item.category}
                >
                  {item.category}
                </Link>
              ))}
            </div>
          </div>

          {/* Column 4: Customer Support & Legal (2.5 cols) */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="font-heading font-black text-xs text-brand-gold uppercase tracking-wider border-b border-brand-light/40 pb-2">
              Assurance &amp; Policies
            </h4>
            <ul className="space-y-2 text-xs text-slate-300">
              <li><Link to="/design-your-house" className="text-brand-gold hover:underline font-bold transition-colors">Design Your House (3D)</Link></li>
              <li><Link to="/try-at-home" className="hover:text-brand-gold transition-colors">Try at Home 3D Studio</Link></li>
              <li><Link to="/quote" className="hover:text-brand-gold transition-colors">Request a Quote</Link></li>
              <li><Link to="/warranty" className="hover:text-brand-gold transition-colors">10-Year Warranty Policy</Link></li>
              <li><Link to="/terms" className="hover:text-brand-gold transition-colors">Terms &amp; Commercial Conditions</Link></li>
              <li><Link to="/faq" className="hover:text-brand-gold transition-colors">Frequently Asked Questions</Link></li>
            </ul>

            <div className="bg-brand-navy border border-brand-light/60 p-3.5 rounded space-y-2">
              <span className="text-[11px] font-heading font-bold text-stone-100 block uppercase">
                Instant Quotation Desk
              </span>
              <p className="text-[11px] text-slate-400">
                Send your gate elevation photo or CAD drawing directly on WhatsApp for 15-minute preliminary estimation.
              </p>
              <a 
                href={whatsappDirect} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn-whatsapp text-[11px] py-2 px-3 w-full text-center justify-center font-bold uppercase tracking-wider flex items-center gap-1.5 mt-1"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Now</span>
              </a>
            </div>
          </div>

        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="w-full border-t border-brand-light/30 bg-[#030508] py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-300">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
            <p className="text-slate-300">{settings?.copyrightText || `© ${new Date().getFullYear()} ${companyName}. All rights reserved.`}</p>
          </div>
          <div className="flex items-center gap-6 text-[11px] text-slate-300">
            <Link to="/warranty" className="text-slate-300 hover:text-brand-gold transition-colors">Warranty</Link>
            <Link to="/terms" className="text-slate-300 hover:text-brand-gold transition-colors">Terms &amp; Conditions</Link>
            <Link to="/contact" className="text-slate-300 hover:text-brand-gold transition-colors">Contact</Link>
            <Link to="/admin/login" className="text-stone-300 hover:text-brand-gold font-mono transition-colors flex items-center gap-1">
              <span>Admin Portal</span>
            </Link>
          </div>
        </div>
      </div>

    </footer>
  );
};
