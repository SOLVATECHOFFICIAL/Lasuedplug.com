import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  X,
} from 'lucide-react';
import heroMarketplaceImg from '../../assets/images/hero_epe_marketplace_1796236203330.jpg';
import heroServicesImg from '../../assets/images/hero_epe_services_1796236204914.jpg';
import heroHousingImg from '../../assets/images/hero_epe_housing_1796236204682.jpg';
import { SITE_TAGLINE } from '../../lib/constants';
import { Button } from '../ui/Button';

interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  to: string;
  image: string;
  imageAlt: string;
}

const HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: 'marketplace',
    eyebrow: 'Epe Marketplace · Verified Campus Deals',
    title: 'Electronics, Textbooks & Student Gear',
    subtitle:
      'Compare prices from trusted sellers across LASUED, LASU, YABATECH Epe, Augustine University, and local tech colleges.',
    ctaLabel: 'Browse Marketplace',
    to: '/marketplace',
    image: heroMarketplaceImg,
    imageAlt: 'Curated campus laptop, books, and everyday student marketplace items',
  },
  {
    id: 'services',
    eyebrow: 'Verified Local Shops & Services',
    title: 'Phone Repairs, Printing & Skilled Pros',
    subtitle:
      'Find reliable Epe repair technicians, barbers, salons, tailoring shops, and student service providers near you.',
    ctaLabel: 'Explore Services & Stores',
    to: '/services',
    image: heroServicesImg,
    imageAlt: 'Modern Epe repair technician studio and verified campus service storefront',
  },
  {
    id: 'accommodation',
    eyebrow: 'Off-Campus Housing & Roommates',
    title: 'Verified Rooms & Compatible Roommates',
    subtitle:
      'Browse clean self-contains, single rooms, and roommate matches around Epe gates without endless agent runaround.',
    ctaLabel: 'Find Accommodation',
    to: '/accommodation',
    image: heroHousingImg,
    imageAlt: 'Sunlit furnished off-campus student studio apartment around Epe',
  },
];

interface HeroShowcaseSliderProps {
  searchQuery: string;
  activeSearch: string;
  onSearchQueryChange: (value: string) => void;
  onSearchSubmit: (e: FormEvent) => void;
  onClearSearch: () => void;
}

export function HeroShowcaseSlider({
  searchQuery,
  activeSearch,
  onSearchQueryChange,
  onSearchSubmit,
  onClearSearch,
}: HeroShowcaseSliderProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slideCount = HERO_SLIDES.length;

  useEffect(() => {
    if (isPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slideCount);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPaused, slideCount]);

  const handlePrev = () => {
    setActiveSlide((prev) => (prev - 1 + slideCount) % slideCount);
  };

  const handleNext = () => {
    setActiveSlide((prev) => (prev + 1) % slideCount);
  };

  const currentSlide = HERO_SLIDES[activeSlide];

  return (
    <section
      aria-label="Epe Market Plug Featured Showcase"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      className="relative overflow-hidden bg-brand-navy text-white border-b border-slate-800/80"
    >
      {/* Subtle Architectural Royal-Blue Radial Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-brand-electric/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-24 w-80 h-80 rounded-full bg-brand-blue/25 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
          {/* Left Column: Corporate Headline, Search & Primary Actions */}
          <div className="lg:col-span-6 space-y-5 text-left">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-300">
              Epe Marketplace · Epe Community &amp; Campus Hub
            </p>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-extrabold text-white tracking-tight leading-[1.12] text-balance">
              Buy, Sell &amp; Book Across Every Epe Campus
            </h1>

            <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
              {SITE_TAGLINE} Connect directly with verified sellers, skilled shops, and
              approved lodges across Epe.
            </p>

            {/* Primary Search Box */}
            <form
              onSubmit={onSearchSubmit}
              role="search"
              aria-label="Search Epe marketplace, services, stores, and accommodation"
              className="pt-1"
            >
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-lg focus-within:ring-2 focus-within:ring-blue-400 transition-all duration-200">
                <div className="flex items-center gap-2.5 flex-1 min-w-0 px-2.5">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      const next = e.target.value;
                      onSearchQueryChange(next);
                      if (!next.trim() && activeSearch) {
                        onClearSearch();
                      }
                    }}
                    placeholder="Search laptops, textbooks, barbers, hostels..."
                    aria-label="Search products, services, stores, or accommodation"
                    className="w-full min-w-0 py-2 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-transparent focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={onClearSearch}
                      aria-label="Clear search"
                      className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="sm:px-5 rounded-lg bg-brand-blue hover:bg-primary-700"
                >
                  Search
                </Button>
              </div>
            </form>

            {activeSearch && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span>
                  Showing matching results for &ldquo;{activeSearch}&rdquo;.
                </span>
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="font-semibold text-blue-300 hover:text-white underline underline-offset-2"
                >
                  Clear Search
                </button>
              </div>
            )}

            {/* Corporate CTA Row & Direct Navigation Links */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/marketplace/create">
                <Button
                  type="button"
                  size="md"
                  className="bg-brand-orange hover:bg-orange-600 text-white border-0 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Post Ad Free</span>
                </Button>
              </Link>
              <Link to="/marketplace">
                <Button
                  type="button"
                  size="md"
                  variant="outline"
                  className="bg-white/10 hover:bg-white/15 text-white border-white/25 hover:border-white/40"
                >
                  <span>Explore Marketplace</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <div className="hidden sm:flex items-center gap-3 pl-1 text-xs font-medium text-slate-300">
                <Link to="/services" className="hover:text-white transition-colors">
                  Services
                </Link>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <Link to="/accommodation" className="hover:text-white transition-colors">
                  Lodges
                </Link>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <Link to="/roommates" className="hover:text-white transition-colors">
                  Roommates
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Smooth Sliding 3-Slide Visual Carousel */}
          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl">
              {/* Sliding Track */}
              <div
                className="flex transition-transform duration-500 ease-out"
                style={{ transform: `translateX(-${activeSlide * 100}%)` }}
                aria-live="polite"
              >
                {HERO_SLIDES.map((slide) => (
                  <div
                    key={slide.id}
                    className="w-full shrink-0 relative aspect-[16/10] sm:aspect-[16/9]"
                  >
                    <img
                      src={slide.image}
                      alt={slide.imageAlt}
                      className="w-full h-full object-cover"
                      loading={slide.id === 'marketplace' ? 'eager' : 'lazy'}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-brand-navy/95 via-brand-navy/45 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                        {slide.eyebrow}
                      </span>
                      <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-snug">
                        {slide.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-200/90 line-clamp-2 max-w-lg">
                        {slide.subtitle}
                      </p>
                      <div className="pt-1">
                        <Link
                          to={slide.to}
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-orange-300 hover:text-orange-200 transition-colors"
                        >
                          <span>{slide.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Prev / Next Controls */}
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous showcase slide"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-brand-navy/75 hover:bg-brand-navy text-white border border-white/20 backdrop-blur-sm flex items-center justify-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next showcase slide"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-brand-navy/75 hover:bg-brand-navy text-white border border-white/20 backdrop-blur-sm flex items-center justify-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Slide Progress Dots */}
              <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-brand-navy/70 backdrop-blur-sm px-2.5 py-1.5 rounded-full border border-white/15">
                {HERO_SLIDES.map((slide, idx) => {
                  const isCurrent = idx === activeSlide;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveSlide(idx)}
                      aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        isCurrent
                          ? 'w-6 bg-brand-orange'
                          : 'w-2 bg-white/45 hover:bg-white/75'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Screen-reader friendly live label */}
              <span className="sr-only">
                Slide {activeSlide + 1} of {slideCount}: {currentSlide.title}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
