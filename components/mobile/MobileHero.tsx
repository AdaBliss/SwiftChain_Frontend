'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Menu, X } from 'lucide-react';
import { useMobileHeroCarousel } from '@/hooks/useMobileHeroCarousel';
import { useMobileHeroContent } from '@/hooks/useMobileHeroContent';
import { useMobileNavOverlay } from '@/hooks/useMobileNavOverlay';
import type { MobileHeroSlide } from '@/types/mobileHero';

const NAV_LINKS = ['Product', 'Fleet', 'Pricing', 'Docs'] as const;

function MobileNavOverlay({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  useMobileNavOverlay(overlayRef, isOpen);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose();
          }}
        >
          <div className="flex items-center justify-between px-6 py-6">
            <span className="text-xl font-extrabold tracking-tight text-white">
              Swift<span className="text-blue-500">Chain</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gray-600 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav aria-label="Primary" className="flex flex-1 flex-col justify-center gap-2 px-6">
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href={`#${link.toLowerCase()}`}
                onClick={onClose}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-lg font-medium text-gray-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {link}
              </a>
            ))}
          </nav>

          <div className="px-6 pb-10">
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-blue-600 px-6 text-base font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Sign In
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function HeroSlide({
  slide,
  isActive,
  isFirst,
}: {
  slide: MobileHeroSlide;
  isActive: boolean;
  isFirst: boolean;
}) {
  const Heading = isFirst ? 'h1' : 'h2';
  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-hidden={!isActive}
      // Inactive slides are removed from the tab order so their links are
      // only reachable when visible.
      inert={!isActive}
      className="w-full shrink-0 px-4 py-14 text-center"
    >
      <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-sm font-semibold tracking-wide text-emerald-400">
        {slide.networkBadge}
      </span>

      <Heading className="mt-5 text-balance text-3xl font-extrabold leading-tight">
        {slide.headline}
      </Heading>

      <p className="mx-auto mt-4 max-w-sm text-base leading-relaxed text-gray-300">
        {slide.subheadline}
      </p>

      <div className="mt-8 flex flex-col gap-3">
        <a
          href={slide.primaryCta.href}
          className="flex min-h-[44px] items-center justify-center rounded-lg bg-blue-600 px-6 text-base font-semibold shadow-lg transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          {slide.primaryCta.label}
        </a>
        <a
          href={slide.secondaryCta.href}
          className="flex min-h-[44px] items-center justify-center rounded-lg border border-gray-600 px-6 text-base font-semibold transition hover:border-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          {slide.secondaryCta.label}
        </a>
      </div>
    </div>
  );
}

function HeroCarousel({ slides }: { slides: MobileHeroSlide[] }) {
  const { activeIndex, goTo, next, prev, canGoNext, canGoPrev, handlers } =
    useMobileHeroCarousel(slides.length);
  const hasMultiple = slides.length > 1;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured highlights"
      onKeyDown={handlers.onKeyDown}
    >
      <div
        className="overflow-hidden"
        // pan-y keeps vertical page scrolling native while we read horizontal swipes.
        style={{ touchAction: 'pan-y' }}
        onTouchStart={handlers.onTouchStart}
        onTouchEnd={handlers.onTouchEnd}
        onTouchCancel={handlers.onTouchCancel}
      >
        <div
          data-testid="hero-track"
          className="flex transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          aria-live="polite"
        >
          {slides.map((slide, index) => (
            <HeroSlide
              key={slide.id}
              slide={slide}
              isActive={index === activeIndex}
              isFirst={index === 0}
            />
          ))}
        </div>
      </div>

      {hasMultiple && (
        <div className="flex items-center justify-center gap-2 pb-6">
          <button
            type="button"
            onClick={prev}
            disabled={!canGoPrev}
            aria-label="Previous slide"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white transition hover:bg-white/10 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="flex items-center" role="group" aria-label="Choose slide">
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => goTo(index)}
                aria-label={`Go to slide ${index + 1} of ${slides.length}`}
                aria-current={index === activeIndex ? 'true' : undefined}
                data-active={index === activeIndex}
                className="inline-flex h-11 w-8 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <span
                  aria-hidden="true"
                  className={`block h-2 rounded-full transition-all motion-reduce:transition-none ${
                    index === activeIndex ? 'w-6 bg-blue-500' : 'w-2 bg-white/30'
                  }`}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={next}
            disabled={!canGoNext}
            aria-label="Next slide"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white transition hover:bg-white/10 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * MobileHero — touch-optimized mobile top navigation and hero section.
 * The hamburger menu opens a full-screen overlay that traps focus and
 * disables body scroll while active (see useMobileNavOverlay). All CTAs
 * and the nav toggle meet the 44px minimum touch target. Hero slides are
 * swipeable (see useMobileHeroCarousel) with pagination dots.
 */
export function MobileHero() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { slides, isLoading, error } = useMobileHeroContent();

  return (
    <section className="relative bg-gradient-to-b from-black via-gray-900 to-black text-white">
      <nav aria-label="Primary" className="flex items-center justify-between px-4 py-4">
        <span className="text-lg font-extrabold tracking-tight text-white">
          Swift<span className="text-blue-500">Chain</span>
        </span>

        <button
          type="button"
          onClick={() => setIsMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={isMenuOpen}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gray-600 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Menu className="h-5 w-5" />
        </button>
      </nav>

      <MobileNavOverlay isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      {error ? (
        <div className="px-4 py-14 text-center">
          <p role="alert" className="mx-auto max-w-sm text-sm text-red-400">
            {error}
          </p>
        </div>
      ) : isLoading || slides.length === 0 ? (
        <div className="px-4 py-14 text-center">
          <div className="mx-auto max-w-sm animate-pulse space-y-4" aria-label="Loading hero content">
            <div className="mx-auto h-6 w-40 rounded-full bg-white/10" />
            <div className="mx-auto h-16 w-full rounded bg-white/10" />
            <div className="mx-auto h-11 w-full max-w-xs rounded-lg bg-white/10" />
          </div>
        </div>
      ) : (
        <HeroCarousel slides={slides} />
      )}
    </section>
  );
}

export default MobileHero;
