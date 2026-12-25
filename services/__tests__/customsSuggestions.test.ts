import axios from 'axios';
import {
  customsService,
  normalizeCustomsSuggestion,
} from '@/services/customsService';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('customsService.getCustomsSuggestions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sends the trimmed origin and destination and normalizes the response', async () => {
    mockedAxios.get.mockResolvedValue({
      status: 200,
      data: {
        success: true,
        message: 'ok',
        data: {
          hsCodes: [{ code: ' 8517 ', description: 'Phones' }],
          fields: { countryOfOrigin: 'Nigeria', unknown: 'dropped' },
        },
      },
    });
    const signal = new AbortController().signal;

    const result = await customsService.getCustomsSuggestions(' Lagos ', 'Accra', signal);

    expect(mockedAxios.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/shipments/customs-suggestions'),
      { params: { origin: 'Lagos', destination: 'Accra' }, signal },
    );
    expect(result).toEqual({
      hsCodes: [{ code: '8517', description: 'Phones' }],
      fields: {
        countryOfOrigin: 'Nigeria',
        hsCode: '8517',
        goodsDescription: 'Phones',
      },
    });
  });

  it('rejects a missing origin or destination without calling the API', async () => {
    await expect(customsService.getCustomsSuggestions('', 'Accra')).rejects.toThrow(
      'Origin and destination are required',
    );
    await expect(customsService.getCustomsSuggestions('Lagos', '  ')).rejects.toThrow(
      'Origin and destination are required',
    );
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('throws the backend message when success is false', async () => {
    mockedAxios.get.mockResolvedValue({
      status: 200,
      data: { success: false, message: 'Route not supported', data: null },
    });

    await expect(
      customsService.getCustomsSuggestions('Lagos', 'Accra'),
    ).rejects.toThrow('Route not supported');
  });

  it('normalizes network and HTTP errors', async () => {
    mockedAxios.get.mockRejectedValue({
      isAxiosError: true,
      message: 'Request failed',
      response: { status: 503, data: { message: 'Unavailable' } },
    });

    await expect(
      customsService.getCustomsSuggestions('Lagos', 'Accra'),
    ).rejects.toMatchObject({ name: 'APIError', message: 'Unavailable', status: 503 });
  });
});

describe('normalizeCustomsSuggestion', () => {
  it('returns an empty suggestion for null or malformed payloads', () => {
    expect(normalizeCustomsSuggestion(null)).toEqual({ hsCodes: [], fields: {} });
    expect(
      normalizeCustomsSuggestion({ hsCodes: 'nope', fields: ['x'] }),
    ).toEqual({ hsCodes: [], fields: {} });
  });

  it('drops incomplete entries and blank values', () => {
    expect(
      normalizeCustomsSuggestion({
        hsCodes: [{ description: 'no code' }, null, { code: '  ' }, { code: '6403' }],
        fields: { hsCode: '   ', goodsDescription: 42 },
      }),
    ).toEqual({
      hsCodes: [{ code: '6403', description: '' }],
      fields: { hsCode: '6403' },
    });
  });

  it('prefers explicit field values over the first HS code', () => {
    expect(
      normalizeCustomsSuggestion({
        hsCodes: [{ code: '6403', description: 'Footwear' }],
        fields: { hsCode: '6404', goodsDescription: 'Sandals' },
      }).fields,
    ).toEqual({ hsCode: '6404', goodsDescription: 'Sandals' });
  });
});
