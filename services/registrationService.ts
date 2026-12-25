import axios from '@/lib/httpClient';
import { toApiError } from '@/lib/errorUtils';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

export interface RegistrationData {
  role: 'customer' | 'driver' | 'admin';
  email: string;
  password: string;
  fullName: string;
  phone: string;
  businessName?: string;
  businessRegistration?: string;
  /** Optional. Only sent when the user entered a code; the backend validates it. */
  referralCode?: string;
  licenseNumber?: string;
  licenseExpiry?: string;
  vehicleType?: string;
  vehicleRegistration?: string;
  vehicleModel?: string;
}

export interface RegistrationResponse {
  id: string;
  email: string;
  role: string;
  status: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}

/**
 * registrationService — responsible for all registration-related API communication.
 * Follows the Strict Layered Architecture: Component -> Hook -> Service.
 */
const REFERRAL_ERROR_STATUSES = new Set([400, 404, 409, 410, 422]);

export const registrationService = {
  /**
   * Returns the backend's referral-code rejection message, or null when the
   * error is unrelated to the referral code (network failure, server error,
   * other field validation). The backend stays authoritative: this only
   * classifies what it responded with.
   */
  getReferralError(caught: unknown): string | null {
    const error = toApiError(caught);
    const status = error.response?.status ?? error.status;
    if (status === undefined || !REFERRAL_ERROR_STATUSES.has(status)) {
      return null;
    }

    const data = error.response?.data;
    const fieldErrors = data?.errors as Record<string, unknown> | undefined;
    const fieldMessage = fieldErrors?.referralCode;
    if (typeof fieldMessage === 'string' && fieldMessage) return fieldMessage;
    if (Array.isArray(fieldMessage) && typeof fieldMessage[0] === 'string') {
      return fieldMessage[0];
    }

    const message = data?.message || data?.error;
    if (typeof message === 'string' && /referral/i.test(message)) {
      return message;
    }
    return null;
  },

  /**
   * Register a new user
   * @param data - Registration data including role, personal details, and optional driver details
   * @returns Promise with registration response
   */
  async register(data: RegistrationData): Promise<ApiResponse<RegistrationResponse>> {
    try {
      const { data: response } = await axios.post<
        ApiResponse<RegistrationResponse>
      >(`${API_BASE_URL}/api/auth/register`, data);
      return response;
    } catch (caught) {
      const error = toApiError(caught);
      throw error;
    }
  },

  /**
   * Validate email availability
   * @param email - Email to check
   * @returns Promise indicating if email is available
   */
  async validateEmailAvailability(
    email: string
  ): Promise<ApiResponse<{ available: boolean }>> {
    try {
      const { data } = await axios.post<ApiResponse<{ available: boolean }>>(
        `${API_BASE_URL}/api/auth/validate-email`,
        { email }
      );
      return data;
    } catch (caught) {
      const error = toApiError(caught);
      throw error;
    }
  },

  /**
   * Validate license number for driver registration
   * @param licenseNumber - Driver license number
   * @returns Promise indicating if license is valid
   */
  async validateLicense(
    licenseNumber: string
  ): Promise<ApiResponse<{ valid: boolean }>> {
    try {
      const { data } = await axios.post<ApiResponse<{ valid: boolean }>>(
        `${API_BASE_URL}/api/auth/validate-license`,
        { licenseNumber }
      );
      return data;
    } catch (caught) {
      const error = toApiError(caught);
      throw error;
    }
  },
};
