'use client';

import { useState, useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import { registrationService, RegistrationData } from '@/services/registrationService';
import { useRegistrationStore, type RegistrationState } from '@/store/registrationStore';
import { useRouter } from 'next/navigation';
import { toApiError } from '@/lib/errorUtils';

interface UseRegistrationReturn {
  handleRoleSelect: (role: 'customer' | 'driver' | 'admin') => void;
  handlePersonalDetailsSubmit: (details: Partial<RegistrationState>) => Promise<boolean>;
  handleDriverDetailsSubmit: (details: Partial<RegistrationState>) => Promise<boolean>;
  handleFinalSubmit: (overrides?: Partial<RegistrationState>) => Promise<void>;
  errors: Record<string, string>;
  setErrors: Dispatch<SetStateAction<Record<string, string>>>;
}

/**
 * useRegistration — Custom hook for handling multi-step registration.
 * Follows the Strict Layered Architecture: Component -> Hook -> Service.
 */
export function useRegistration(): UseRegistrationReturn {
  const router = useRouter();
  const {
    role,
    email,
    password,
    fullName,
    phone,
    businessName,
    businessRegistration,
    referralCode,
    licenseNumber,
    licenseExpiry,
    vehicleType,
    vehicleRegistration,
    vehicleModel,
    setRole,
    setPersonalDetails,
    setDriverDetails,
    nextStep,
    setStep,
    setIsSubmitting,
  } = useRegistrationStore();
  const isSubmittingRef = useRef(false);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleRoleSelect = useCallback(
    (selectedRole: 'customer' | 'driver' | 'admin') => {
      setRole(selectedRole);
      setErrors({});
    },
    [setRole]
  );

  const validateEmail = useCallback((email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }, []);

  const validatePassword = useCallback((password: string): boolean => {
    // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{8,}$/;
    return passwordRegex.test(password);
  }, []);

  const handleFinalSubmit = useCallback(
    async (overrides: Partial<RegistrationState> = {}) => {
      if (!role) {
        setErrors({ form: 'Please select a role' });
        return;
      }
      // Prevent duplicate submissions (double click / Enter while in flight).
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;

      // Values just entered in the form take precedence over the store, which
      // may not have re-rendered into this closure yet.
      const values = {
        email,
        password,
        fullName,
        phone,
        businessName,
        businessRegistration,
        referralCode,
        licenseNumber,
        licenseExpiry,
        vehicleType,
        vehicleRegistration,
        vehicleModel,
        ...overrides,
      };
      const trimmedReferralCode = values.referralCode?.trim();

      setIsSubmitting(true);

      try {
        const registrationData: RegistrationData = {
          role,
          email: values.email,
          password: values.password,
          fullName: values.fullName,
          phone: values.phone,
          ...(trimmedReferralCode ? { referralCode: trimmedReferralCode } : {}),
          ...(role === 'driver'
            ? {
                licenseNumber: values.licenseNumber,
                licenseExpiry: values.licenseExpiry,
                vehicleType: values.vehicleType,
                vehicleRegistration: values.vehicleRegistration,
                vehicleModel: values.vehicleModel,
              }
            : {
                businessName: values.businessName,
                businessRegistration: values.businessRegistration,
              }),
        };

        const response = await registrationService.register(registrationData);

        if (response.success) {
          // Redirect to login page after successful registration
          router.push('/login?registered=true');
        } else {
          setErrors({ form: response.message || 'Registration failed' });
        }
      } catch (caught) {
        const referralError = registrationService.getReferralError(caught);
        if (referralError) {
          // The referral field lives on step 2; return there so the error and
          // the preserved code are visible.
          setErrors({ referralCode: referralError });
          setStep(2);
        } else {
          const error = toApiError(caught);
          const isNetworkError = !error?.response;
          setErrors({
            form: isNetworkError
              ? 'Unable to reach the server. Check your connection and try again.'
              : error?.response?.data?.message ||
                error?.message ||
                'An error occurred during registration',
          });
        }
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [
      role,
      email,
      password,
      fullName,
      phone,
      businessName,
      businessRegistration,
      referralCode,
      licenseNumber,
      licenseExpiry,
      vehicleType,
      vehicleRegistration,
      vehicleModel,
      setIsSubmitting,
      setStep,
      router,
    ],
  );

  const handlePersonalDetailsSubmit = useCallback(
    async (details: Partial<RegistrationState>): Promise<boolean> => {
      const newErrors: Record<string, string> = {};

      // Validate required fields
      if (!details.email || details.email.trim() === '') {
        newErrors.email = 'Email is required';
      } else if (!validateEmail(details.email)) {
        newErrors.email = 'Please enter a valid email address';
      }

      if (!details.password || details.password.trim() === '') {
        newErrors.password = 'Password is required';
      } else if (!validatePassword(details.password)) {
        newErrors.password =
          'Password must be at least 8 characters with uppercase, lowercase, and number';
      }

      if (!details.confirmPassword || details.confirmPassword.trim() === '') {
        newErrors.confirmPassword = 'Please confirm your password';
      } else if (details.password !== details.confirmPassword) {
        newErrors.confirmPassword = 'Passwords do not match';
      }

      if (!details.fullName || details.fullName.trim() === '') {
        newErrors.fullName = 'Full name is required';
      }

      if (!details.phone || details.phone.trim() === '') {
        newErrors.phone = 'Phone number is required';
      }

      if (role === 'driver') {
        if (!details.licenseNumber || details.licenseNumber.trim() === '') {
          newErrors.licenseNumber = 'License number is required';
        }
      } else if (role !== 'customer') {
        if (!details.businessName || details.businessName.trim() === '') {
          newErrors.businessName = 'Business name is required';
        }
      }

      if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors);
        return false;
      }

      // Update store
      setPersonalDetails(details);
      setErrors({});

      if (role === 'driver') {
        nextStep();
      } else {
        // For non-drivers, submit directly
        await handleFinalSubmit(details);
      }

      return true;
    },
    [role, validateEmail, validatePassword, setPersonalDetails, nextStep, handleFinalSubmit]
  );

  const handleDriverDetailsSubmit = useCallback(
    async (details: Partial<RegistrationState>): Promise<boolean> => {
      const newErrors: Record<string, string> = {};

      if (!details.licenseExpiry || details.licenseExpiry.trim() === '') {
        newErrors.licenseExpiry = 'License expiry date is required';
      }

      if (!details.vehicleType || details.vehicleType.trim() === '') {
        newErrors.vehicleType = 'Vehicle type is required';
      }

      if (!details.vehicleRegistration || details.vehicleRegistration.trim() === '') {
        newErrors.vehicleRegistration = 'Vehicle registration is required';
      }

      if (!details.vehicleModel || details.vehicleModel.trim() === '') {
        newErrors.vehicleModel = 'Vehicle model is required';
      }

      if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors);
        return false;
      }

      setDriverDetails(details);
      setErrors({});
      await handleFinalSubmit(details);
      return true;
    },
    [setDriverDetails, handleFinalSubmit]
  );

  return {
    handleRoleSelect,
    handlePersonalDetailsSubmit,
    handleDriverDetailsSubmit,
    handleFinalSubmit,
    errors,
    setErrors,
  };
}
