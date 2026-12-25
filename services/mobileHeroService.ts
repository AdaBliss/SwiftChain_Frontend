import apiClient from '@/lib/httpClient';
import type {
  MobileHeroContent,
  MobileHeroCta,
  MobileHeroSlide,
} from '@/types/mobileHero';

export interface MobileHeroData {
  content: MobileHeroContent;
  slides: MobileHeroSlide[];
}

function isCta(value: unknown): value is MobileHeroCta {
  if (!value || typeof value !== 'object') return false;
  const cta = value as Record<string, unknown>;
  return typeof cta.label === 'string' && typeof cta.href === 'string';
}

function toSlide(value: unknown, fallbackId: string): MobileHeroSlide | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.networkBadge !== 'string' ||
    typeof raw.headline !== 'string' ||
    typeof raw.subheadline !== 'string' ||
    !isCta(raw.primaryCta) ||
    !isCta(raw.secondaryCta)
  ) {
    return null;
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : fallbackId,
    networkBadge: raw.networkBadge,
    headline: raw.headline,
    subheadline: raw.subheadline,
    primaryCta: raw.primaryCta,
    secondaryCta: raw.secondaryCta,
  };
}

/**
 * Builds the slide list from a hero payload. Incomplete slides are dropped;
 * a payload without a usable `slides` array is treated as a single slide made
 * from its top-level fields.
 */
export function normalizeHeroSlides(payload: unknown): MobileHeroSlide[] {
  if (!payload || typeof payload !== 'object') return [];
  const raw = payload as Record<string, unknown>;

  if (Array.isArray(raw.slides)) {
    const slides = raw.slides
      .map((slide, index) => toSlide(slide, `slide-${index + 1}`))
      .filter((slide): slide is MobileHeroSlide => slide !== null);
    if (slides.length > 0) return slides;
  }

  const single = toSlide(raw, 'slide-1');
  return single ? [single] : [];
}

export const mobileHeroService = {
  async getContent(signal?: AbortSignal): Promise<MobileHeroData> {
    const { data } = await apiClient.get<MobileHeroContent>(
      '/api/mobile/hero-content',
      { signal },
    );
    const slides = normalizeHeroSlides(data);
    if (slides.length === 0) {
      throw new Error('Hero content response was empty or invalid');
    }
    return { content: data, slides };
  },
};
