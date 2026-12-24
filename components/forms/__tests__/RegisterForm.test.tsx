import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RegisterForm from '@/components/forms/RegisterForm';
import { registrationService } from '@/services/registrationService';
import { useRegistrationStore } from '@/store/registrationStore';

const push = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('@/services/registrationService', () => ({
  registrationService: {
    register: jest.fn(),
    getReferralError: jest.fn(),
  },
}));

const mockedService = jest.mocked(registrationService);

async function fillAccountDetails(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/email address/i), 'jane@example.com');
  await user.type(screen.getByLabelText(/^password/i), 'ValidPass123');
  await user.type(screen.getByLabelText(/confirm password/i), 'ValidPass123');
  await user.type(screen.getByLabelText(/full name/i), 'Jane Doe');
  await user.type(screen.getByLabelText(/phone number/i), '08012345678');
}

describe('RegisterForm referral code', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useRegistrationStore.getState().reset();
    useRegistrationStore.getState().setRole('customer');
    mockedService.register.mockResolvedValue({
      success: true,
      message: 'ok',
    });
    mockedService.getReferralError.mockReturnValue(null);
  });

  it('renders an optional referral code input with a label and placeholder', () => {
    render(<RegisterForm />);

    const input = screen.getByLabelText(/referral code \(optional\)/i);
    expect(input).toHaveAttribute(
      'placeholder',
      'Enter a referral code if you have one',
    );
    expect(input).not.toBeRequired();
  });

  it('registers exactly as before when the referral code is empty', async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => expect(mockedService.register).toHaveBeenCalledTimes(1));
    const payload = mockedService.register.mock.calls[0][0];
    expect(payload).toMatchObject({
      role: 'customer',
      email: 'jane@example.com',
      fullName: 'Jane Doe',
      phone: '08012345678',
    });
    expect(payload).not.toHaveProperty('referralCode');
    await waitFor(() => expect(push).toHaveBeenCalledWith('/login?registered=true'));
  });

  it('sends a trimmed referral code when provided', async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    await user.type(screen.getByLabelText(/referral code/i), '  FRIEND-42 ');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => expect(mockedService.register).toHaveBeenCalledTimes(1));
    expect(mockedService.register.mock.calls[0][0]).toMatchObject({
      referralCode: 'FRIEND-42',
    });
  });

  it('shows the backend referral rejection, keeps the code, and does not navigate', async () => {
    mockedService.register.mockRejectedValue({
      response: { status: 400, data: { message: 'Referral code is invalid' } },
    });
    mockedService.getReferralError.mockReturnValue('Referral code is invalid');
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    await user.type(screen.getByLabelText(/referral code/i), 'BADCODE');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    const alert = await screen.findByText('Referral code is invalid');
    expect(alert).toBeInTheDocument();
    expect(screen.getByLabelText(/referral code/i)).toHaveValue('BADCODE');
    expect(screen.getByLabelText(/referral code/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(push).not.toHaveBeenCalled();
  });

  it('reports network errors separately from referral errors', async () => {
    mockedService.register.mockRejectedValue(new Error('Network Error'));
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    await user.type(screen.getByLabelText(/referral code/i), 'FRIEND-42');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(
      await screen.findByText(/unable to reach the server/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/referral code/i)).toHaveAttribute(
      'aria-invalid',
      'false',
    );
    expect(screen.getByLabelText(/referral code/i)).toHaveValue('FRIEND-42');
    expect(push).not.toHaveBeenCalled();
  });

  it('shows the server message for non-referral server errors', async () => {
    mockedService.register.mockRejectedValue({
      response: { status: 500, data: { message: 'Internal error' } },
    });
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByText('Internal error')).toBeInTheDocument();
  });

  it('shows a loading state and prevents duplicate submissions', async () => {
    let resolveRegister: (value: { success: boolean; message: string }) => void =
      () => undefined;
    mockedService.register.mockReturnValue(
      new Promise((resolve) => {
        resolveRegister = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    const submit = screen.getByRole('button', { name: 'Create Account' });
    await user.click(submit);

    const processing = await screen.findByRole('button', { name: /processing/i });
    expect(processing).toBeDisabled();
    await user.click(processing);
    await user.keyboard('{Enter}');
    expect(mockedService.register).toHaveBeenCalledTimes(1);

    resolveRegister({ success: true, message: 'ok' });
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it('does not navigate when the backend reports success: false', async () => {
    mockedService.register.mockResolvedValue({
      success: false,
      message: 'Registration failed',
    });
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillAccountDetails(user);
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByText('Registration failed')).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('still validates the existing required fields', async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(mockedService.register).not.toHaveBeenCalled();
  });
});
