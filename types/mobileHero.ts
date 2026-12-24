export interface MobileHeroCta {
  label: string;
  href: string;
}

export interface MobileHeroSlide {
  id: string;
  networkBadge: string;
  headline: string;
  subheadline: string;
  primaryCta: MobileHeroCta;
  secondaryCta: MobileHeroCta;
}

/**
 * Hero payload served by the backend. The top-level fields describe the first
 * (default) slide, which keeps older single-slide responses valid. When the
 * backend provides `slides`, the carousel renders those instead.
 */
export interface MobileHeroContent {
  networkBadge: string;
  headline: string;
  subheadline: string;
  primaryCta: MobileHeroCta;
  secondaryCta: MobileHeroCta;
  slides?: MobileHeroSlide[];
}
