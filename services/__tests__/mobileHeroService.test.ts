import apiClient from '@/lib/httpClient';
import {
  mobileHeroService,
  normalizeHeroSlides,
} from '@/services/mobileHeroService';

jest.mock('@/lib/httpClient', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const mockGet = apiClient.get as jest.Mock;

const cta = { label: 'Go', href: '/go' };
const base = {
  networkBadge: 'BADGE',
  headline: 'Headline',
  subheadline: 'Sub',
  primaryCta: cta,
  secondaryCta: cta,
};

describe('normalizeHeroSlides', () => {
  it('treats a payload without slides as a single slide', () => {
    const slides = normalizeHeroSlides(base);
    expect(slides).toHaveLength(1);
    expect(slides[0]).toMatchObject({ id: 'slide-1', headline: 'Headline' });
  });

  it('uses the slides array when provided', () => {
    const slides = normalizeHeroSlides({
      ...base,
      slides: [
        { ...base, id: 'a', headline: 'A' },
        { ...base, id: 'b', headline: 'B' },
      ],
    });
    expect(slides.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('drops incomplete slides and assigns ids when missing', () => {
    const slides = normalizeHeroSlides({
      ...base,
      slides: [{ headline: 'broken' }, { ...base, headline: 'ok' }],
    });
    expect(slides).toHaveLength(1);
    expect(slides[0].id).toBe('slide-2');
  });

  it('falls back to the top-level fields when every slide is invalid', () => {
    const slides = normalizeHeroSlides({ ...base, slides: [{}, null, 5] });
    expect(slides).toHaveLength(1);
    expect(slides[0].headline).toBe('Headline');
  });

  it('returns an empty list for unusable payloads', () => {
    expect(normalizeHeroSlides(null)).toEqual([]);
    expect(normalizeHeroSlides('nope')).toEqual([]);
    expect(normalizeHeroSlides({ headline: 'only' })).toEqual([]);
  });
});

describe('mobileHeroService.getContent', () => {
  afterEach(() => jest.clearAllMocks());

  it('requests the hero endpoint and returns normalized slides', async () => {
    mockGet.mockResolvedValue({ data: { ...base, slides: [{ ...base, id: 'x' }] } });
    const controller = new AbortController();
    const result = await mobileHeroService.getContent(controller.signal);
    expect(mockGet).toHaveBeenCalledWith('/api/mobile/hero-content', {
      signal: controller.signal,
    });
    expect(result.slides.map((s) => s.id)).toEqual(['x']);
  });

  it('throws when the response has no usable content', async () => {
    mockGet.mockResolvedValue({ data: {} });
    await expect(mobileHeroService.getContent()).rejects.toThrow(/empty or invalid/);
  });
});
