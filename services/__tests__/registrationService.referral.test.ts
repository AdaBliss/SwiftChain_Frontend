import axios from '@/lib/httpClient';
import { registrationService } from '@/services/registrationService';

jest.mock('@/lib/httpClient', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

const mockedPost = jest.mocked(axios.post);

const baseData = {
  role: 'customer' as const,
  email: 'jane@example.com',
  password: 'ValidPass123',
  fullName: 'Jane Doe',
  phone: '08012345678',
};

describe('registrationService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('posts the referral code in the registration payload when provided', async () => {
    mockedPost.mockResolvedValue({ data: { success: true, message: 'ok' } });

    await registrationService.register({ ...baseData, referralCode: 'FRIEND-42' });

    expect(mockedPost).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/register'),
      { ...baseData, referralCode: 'FRIEND-42' },
    );
  });

  it('posts an unchanged payload when no referral code is given', async () => {
    mockedPost.mockResolvedValue({ data: { success: true, message: 'ok' } });

    await registrationService.register(baseData);

    expect(mockedPost.mock.calls[0][1]).toEqual(baseData);
  });

  describe('getReferralError', () => {
    it('reads a field-level referralCode error', () => {
      expect(
        registrationService.getReferralError({
          response: {
            status: 422,
            data: { errors: { referralCode: 'Referral code has expired' } },
          },
        }),
      ).toBe('Referral code has expired');
    });

    it('reads the first entry of an array field error', () => {
      expect(
        registrationService.getReferralError({
          response: {
            status: 400,
            data: { errors: { referralCode: ['Unknown referral code'] } },
          },
        }),
      ).toBe('Unknown referral code');
    });

    it('detects a referral message on a 4xx response', () => {
      expect(
        registrationService.getReferralError({
          response: { status: 400, data: { message: 'Invalid referral code' } },
        }),
      ).toBe('Invalid referral code');
    });

    it('ignores unrelated validation errors', () => {
      expect(
        registrationService.getReferralError({
          response: { status: 400, data: { message: 'Email already exists' } },
        }),
      ).toBeNull();
    });

    it('ignores network errors and 5xx responses', () => {
      expect(registrationService.getReferralError(new Error('Network Error'))).toBeNull();
      expect(
        registrationService.getReferralError({
          response: { status: 500, data: { message: 'Referral service down' } },
        }),
      ).toBeNull();
    });
  });
});
