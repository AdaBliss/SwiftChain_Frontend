import { renderHook, act } from '@testing-library/react';
import { useRegistration } from '@/hooks/useRegistration';
import * as registrationService from '@/services/registrationService';
import { useRegistrationStore } from '@/store/registrationStore';

// Mock the services
jest.mock('@/services/registrationService');
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

describe('useRegistration Hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset the store
    const store = useRegistrationStore.getState();
    store.reset();
  });

  test('should initialize with default values', () => {
    const { result } = renderHook(() => useRegistration());

    expect(result.current.errors).toEqual({});
  });

  test('should handle role selection', () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('driver');
    });

    const state = useRegistrationStore.getState();
    expect(state.role).toBe('driver');
    expect(state.currentStep).toBe(2);
  });

  test('should validate email format', async () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('customer');
    });

    const success = await act(async () => {
      return await result.current.handlePersonalDetailsSubmit({
        email: 'invalid-email',
        password: 'ValidPass123',
        confirmPassword: 'ValidPass123',
        fullName: 'John Doe',
        phone: '1234567890',
      });
    });

    expect(success).toBe(false);
    expect(result.current.errors.email).toBeDefined();
  });

  test('should validate password strength', async () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('customer');
    });

    const success = await act(async () => {
      return await result.current.handlePersonalDetailsSubmit({
        email: 'test@example.com',
        password: 'weakpass',
        confirmPassword: 'weakpass',
        fullName: 'John Doe',
        phone: '1234567890',
      });
    });

    expect(success).toBe(false);
    expect(result.current.errors.password).toBeDefined();
  });

  test('should validate password confirmation', async () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('customer');
    });

    const success = await act(async () => {
      return await result.current.handlePersonalDetailsSubmit({
        email: 'test@example.com',
        password: 'ValidPass123',
        confirmPassword: 'DifferentPass123',
        fullName: 'John Doe',
        phone: '1234567890',
      });
    });

    expect(success).toBe(false);
    expect(result.current.errors.confirmPassword).toBeDefined();
  });

  test('should accept valid personal details for customer', async () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('customer');
    });

    const mockRegister = jest.fn().mockResolvedValue({
      success: true,
      data: { id: 'user_123', email: 'test@example.com', role: 'customer', status: 'active' },
    });
    (registrationService.registrationService.register as jest.Mock) = mockRegister;

    const success = await act(async () => {
      return await result.current.handlePersonalDetailsSubmit({
        email: 'test@example.com',
        password: 'ValidPass123',
        confirmPassword: 'ValidPass123',
        fullName: 'John Doe',
        phone: '1234567890',
      });
    });

    expect(success).toBe(true);
  });

  test('should validate driver license details', async () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('driver');
    });

    const success = await act(async () => {
      return await result.current.handleDriverDetailsSubmit({
        licenseExpiry: '',
        vehicleType: '',
        vehicleRegistration: '',
        vehicleModel: '',
      });
    });

    expect(success).toBe(false);
    expect(result.current.errors.licenseExpiry).toBeDefined();
    expect(result.current.errors.vehicleType).toBeDefined();
  });

  test('should handle registration error', async () => {
    const { result } = renderHook(() => useRegistration());

    act(() => {
      result.current.handleRoleSelect('customer');
    });

    const mockError = {
      response: { data: { message: 'Email already exists' } },
    };
    (registrationService.registrationService.register as jest.Mock).mockRejectedValue(
      mockError
    );

    await act(async () => {
      await result.current.handleFinalSubmit();
    });

    expect(result.current.errors.form).toBeDefined();
  });
});

describe('useRegistration referral code and submission flow', () => {
  const details = {
    email: 'test@example.com',
    password: 'ValidPass123',
    confirmPassword: 'ValidPass123',
    fullName: 'John Doe',
    phone: '1234567890',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    useRegistrationStore.getState().reset();
  });

  test('submits entered form values and omits a blank referral code', async () => {
    const register = jest.fn().mockResolvedValue({ success: true, message: 'ok' });
    (registrationService.registrationService.register as jest.Mock) = register;
    (registrationService.registrationService.getReferralError as jest.Mock) = jest
      .fn()
      .mockReturnValue(null);
    const { result } = renderHook(() => useRegistration());
    act(() => result.current.handleRoleSelect('customer'));

    await act(async () => {
      await result.current.handlePersonalDetailsSubmit({ ...details, referralCode: '   ' });
    });

    expect(register).toHaveBeenCalledTimes(1);
    expect(register.mock.calls[0][0]).toMatchObject({ email: 'test@example.com' });
    expect(register.mock.calls[0][0]).not.toHaveProperty('referralCode');
  });

  test('sends the referral code and returns to step 2 on a referral rejection', async () => {
    const register = jest.fn().mockRejectedValue({
      response: { status: 400, data: { message: 'Invalid referral code' } },
    });
    (registrationService.registrationService.register as jest.Mock) = register;
    (registrationService.registrationService.getReferralError as jest.Mock) = jest
      .fn()
      .mockReturnValue('Invalid referral code');
    const { result } = renderHook(() => useRegistration());
    act(() => result.current.handleRoleSelect('driver'));

    await act(async () => {
      await result.current.handleDriverDetailsSubmit({
        ...details,
        referralCode: 'BAD',
        licenseNumber: 'L1',
        licenseExpiry: '2030-01-01',
        vehicleType: 'van',
        vehicleRegistration: 'ABC-123',
        vehicleModel: 'Hiace',
      });
    });

    expect(register.mock.calls[0][0]).toMatchObject({
      role: 'driver',
      referralCode: 'BAD',
      licenseNumber: 'L1',
    });
    expect(result.current.errors.referralCode).toBe('Invalid referral code');
    expect(useRegistrationStore.getState().currentStep).toBe(2);
  });

  test('ignores a second submit while one is in flight', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    const register = jest.fn().mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    (registrationService.registrationService.register as jest.Mock) = register;
    const { result } = renderHook(() => useRegistration());
    act(() => result.current.handleRoleSelect('customer'));

    let first: Promise<void>;
    await act(async () => {
      first = result.current.handleFinalSubmit(details);
      await result.current.handleFinalSubmit(details);
    });
    expect(register).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolve({ success: true, message: 'ok' });
      await first;
    });
  });
});
