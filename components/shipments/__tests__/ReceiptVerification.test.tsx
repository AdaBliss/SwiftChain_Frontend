import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReceiptVerification } from '../ReceiptVerification';
import { receiptOcrService } from '@/services/receiptOcrService';
import type { ReceiptOcrFields } from '@/types/receiptOcr';

jest.mock('@/services/receiptOcrService', () => ({
  receiptOcrService: { extract: jest.fn() },
}));
const extract = jest.mocked(receiptOcrService.extract);
const extracted: ReceiptOcrFields = { amount: 42.5, date: '2026-12-01', merchant: 'Acme Stores' };
const image = (name = 'receipt.png') => new File(['img'], name, { type: 'image/png' });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('ReceiptVerification', () => {
  it('renders the verification form', () => {
    render(<ReceiptVerification />);

    expect(
      screen.getByRole('heading', { name: /verify delivery receipt/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /verify receipt/i })
    ).toBeInTheDocument();
  });

  it('shows a validation error when the field is empty', async () => {
    const user = userEvent.setup();

    render(<ReceiptVerification />);
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Receipt ID is required.'
    );
  });

  it('shows a validation error for an invalid receipt format', async () => {
    const user = userEvent.setup();

    render(<ReceiptVerification />);
    const input = screen.getByLabelText(/receipt id/i);
    await user.type(input, 'bad receipt!');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a valid Stellar receipt ID or transaction hash.'
    );
  });

  it('submits a valid receipt and shows the success state', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn().mockResolvedValue({
      status: 'verified',
      message: 'Receipt verified on-chain.',
    });

    render(<ReceiptVerification onVerify={onVerify} />);

    const input = screen.getByLabelText(/receipt id/i);
    await user.type(input, 'ABCDEF123456');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(onVerify).toHaveBeenCalledWith('ABCDEF123456');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Receipt verified on-chain.'
    );
  });

  it('surfaces an API error when verification fails', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn().mockRejectedValue(new Error('Network timeout'));

    render(<ReceiptVerification onVerify={onVerify} />);

    const input = screen.getByLabelText(/receipt id/i);
    await user.type(input, 'ABCDEF123456');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Network timeout'
    );
  });
});

describe('ReceiptVerification OCR preview', () => {
  beforeEach(() => jest.clearAllMocks());

  async function uploadAndWait(user: ReturnType<typeof userEvent.setup>, fields = extracted) {
    extract.mockResolvedValueOnce(fields);
    await user.upload(screen.getByLabelText(/receipt image/i), image());
    await screen.findByRole('group', { name: /receipt preview/i });
  }

  it('sends the uploaded image to the OCR service and shows a loading state', async () => {
    const user = userEvent.setup();
    const d = deferred<ReceiptOcrFields>();
    extract.mockReturnValueOnce(d.promise);
    render(<ReceiptVerification />);

    const file = image();
    await user.upload(screen.getByLabelText(/receipt image/i), file);

    expect(extract).toHaveBeenCalledWith(file, expect.any(AbortSignal));
    expect(screen.getByRole('status')).toHaveTextContent(/scanning receipt receipt\.png/i);
    expect(screen.queryByRole('group', { name: /receipt preview/i })).not.toBeInTheDocument();

    d.resolve(extracted);
    expect(await screen.findByRole('group', { name: /receipt preview/i })).toBeInTheDocument();
  });

  it('previews the extracted amount, date and merchant before confirmation', async () => {
    const user = userEvent.setup();
    render(<ReceiptVerification />);
    await uploadAndWait(user);

    expect(screen.getByLabelText('Amount')).toHaveValue('42.5');
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Merchant')).toHaveValue('Acme Stores');
    expect(screen.queryByText('Details confirmed.')).not.toBeInTheDocument();
  });

  it('does not submit OCR results until the user confirms them', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn().mockResolvedValue({ status: 'verified', message: 'ok' });
    render(<ReceiptVerification onVerify={onVerify} />);
    await uploadAndWait(user);

    await user.type(screen.getByLabelText(/receipt id/i), 'ABCDEF123456');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(onVerify).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/review and confirm the receipt details/i);
  });

  it('submits the user-edited values, not the original OCR output', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn().mockResolvedValue({ status: 'verified', message: 'Receipt verified on-chain.' });
    render(<ReceiptVerification onVerify={onVerify} />);
    await uploadAndWait(user);

    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), '50');
    await user.clear(screen.getByLabelText('Merchant'));
    await user.type(screen.getByLabelText('Merchant'), 'Corrected Ltd');
    await user.click(screen.getByRole('button', { name: /confirm details/i }));
    expect(screen.getByText('Details confirmed.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/receipt id/i), 'ABCDEF123456');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(onVerify).toHaveBeenCalledTimes(1);
    expect(onVerify).toHaveBeenCalledWith('ABCDEF123456', {
      amount: 50,
      date: '2026-12-01',
      merchant: 'Corrected Ltd',
    });
    expect(await screen.findByText('Receipt verified on-chain.')).toBeInTheDocument();
  });

  it('requires editing again to be reconfirmed after a change', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn();
    render(<ReceiptVerification onVerify={onVerify} />);
    await uploadAndWait(user);

    await user.click(screen.getByRole('button', { name: /confirm details/i }));
    await user.type(screen.getByLabelText('Merchant'), ' Ltd');
    expect(screen.queryByText('Details confirmed.')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/receipt id/i), 'ABCDEF123456');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));
    expect(onVerify).not.toHaveBeenCalled();
  });

  it('shows validation messages and blocks confirmation for invalid edits', async () => {
    const user = userEvent.setup();
    render(<ReceiptVerification />);
    await uploadAndWait(user);

    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), '-3');
    await user.clear(screen.getByLabelText('Merchant'));
    await user.click(screen.getByRole('button', { name: /confirm details/i }));

    expect(screen.getByText('Enter an amount greater than zero.')).toBeInTheDocument();
    expect(screen.getByText('Merchant is required.')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('Details confirmed.')).not.toBeInTheDocument();
  });

  it('asks for fields the OCR engine could not read', async () => {
    const user = userEvent.setup();
    render(<ReceiptVerification />);
    await uploadAndWait(user, { amount: null, date: '2026-12-01', merchant: null });

    expect(screen.getAllByText('Not detected. Enter it manually.')).toHaveLength(2);
    expect(screen.getByLabelText('Amount')).toHaveValue('');
  });

  it('keeps edits when the component rerenders', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ReceiptVerification />);
    await uploadAndWait(user);
    await user.clear(screen.getByLabelText('Merchant'));
    await user.type(screen.getByLabelText('Merchant'), 'My edit');

    rerender(<ReceiptVerification title="Verify delivery receipt" />);
    expect(screen.getByLabelText('Merchant')).toHaveValue('My edit');
  });

  it('keeps a typed value after OCR has filled in other fields', async () => {
    const user = userEvent.setup();
    const d = deferred<ReceiptOcrFields>();
    extract.mockReturnValueOnce(d.promise);
    render(<ReceiptVerification />);
    await user.upload(screen.getByLabelText(/receipt image/i), image());
    d.resolve({ amount: null, date: null, merchant: 'From OCR' });
    await screen.findByRole('group', { name: /receipt preview/i });
    await user.clear(screen.getByLabelText('Merchant'));
    await user.type(screen.getByLabelText('Merchant'), 'Mine');

    // The delayed-response case itself is covered in useReceiptOCR.test.ts.
    expect(screen.getByLabelText('Merchant')).toHaveValue('Mine');
  });

  it('shows an OCR failure, lets the user retry, and still allows manual entry', async () => {
    const user = userEvent.setup();
    extract.mockRejectedValueOnce(new Error('OCR engine unavailable'));
    render(<ReceiptVerification />);
    await user.upload(screen.getByLabelText(/receipt image/i), image());

    expect(await screen.findByRole('alert')).toHaveTextContent('OCR engine unavailable');
    expect(screen.getByLabelText('Amount')).toBeInTheDocument();

    extract.mockResolvedValueOnce(extracted);
    await user.click(screen.getByRole('button', { name: /retry scan/i }));
    await waitFor(() => expect(screen.getByLabelText('Merchant')).toHaveValue('Acme Stores'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a network failure message', async () => {
    const user = userEvent.setup();
    extract.mockRejectedValueOnce(new Error('Network error. Check your connection and try again.'));
    render(<ReceiptVerification />);
    await user.upload(screen.getByLabelText(/receipt image/i), image());
    expect(await screen.findByRole('alert')).toHaveTextContent(/network error/i);
  });

  it('shows an error for an invalid OCR response', async () => {
    const user = userEvent.setup();
    extract.mockRejectedValueOnce(new Error('The receipt scanner returned an unexpected response.'));
    render(<ReceiptVerification />);
    await user.upload(screen.getByLabelText(/receipt image/i), image());
    expect(await screen.findByRole('alert')).toHaveTextContent(/unexpected response/i);
  });

  it('ignores the response of a replaced receipt', async () => {
    const user = userEvent.setup();
    const first = deferred<ReceiptOcrFields>();
    const second = deferred<ReceiptOcrFields>();
    extract.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(<ReceiptVerification />);

    const input = screen.getByLabelText(/receipt image/i);
    await user.upload(input, image('first.png'));
    await user.upload(input, image('second.png'));

    second.resolve({ amount: 2, date: '2026-12-02', merchant: 'Second' });
    await screen.findByRole('group', { name: /receipt preview/i });
    first.resolve({ amount: 1, date: '2026-12-01', merchant: 'First' });

    await waitFor(() => expect(screen.getByLabelText('Merchant')).toHaveValue('Second'));
    expect(screen.getByLabelText('Amount')).toHaveValue('2');
  });

  it('prevents duplicate confirmation submissions', async () => {
    const user = userEvent.setup();
    const pending = deferred<{ status: 'verified'; message: string }>();
    const onVerify = jest.fn().mockReturnValue(pending.promise);
    render(<ReceiptVerification onVerify={onVerify} />);
    await uploadAndWait(user);
    await user.click(screen.getByRole('button', { name: /confirm details/i }));
    await user.type(screen.getByLabelText(/receipt id/i), 'ABCDEF123456');

    const submit = screen.getByRole('button', { name: /verify receipt/i });
    await user.click(submit);
    await user.click(submit);
    await user.click(submit);

    expect(onVerify).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /verifying/i })).toBeDisabled();

    pending.resolve({ status: 'verified', message: 'Done.' });
    expect(await screen.findByText('Done.')).toBeInTheDocument();
  });

  it('blocks submission while a scan is running', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn();
    extract.mockReturnValueOnce(new Promise(() => {}));
    render(<ReceiptVerification onVerify={onVerify} />);
    await user.upload(screen.getByLabelText(/receipt image/i), image());
    await user.type(screen.getByLabelText(/receipt id/i), 'ABCDEF123456');

    expect(screen.getByRole('button', { name: /verify receipt/i })).toBeDisabled();
    expect(onVerify).not.toHaveBeenCalled();
  });

  it('keeps the original flow when no image is attached', async () => {
    const user = userEvent.setup();
    const onVerify = jest.fn().mockResolvedValue({ status: 'verified', message: 'ok' });
    render(<ReceiptVerification onVerify={onVerify} />);
    await user.type(screen.getByLabelText(/receipt id/i), 'ABCDEF123456');
    await user.click(screen.getByRole('button', { name: /verify receipt/i }));

    expect(extract).not.toHaveBeenCalled();
    expect(onVerify).toHaveBeenCalledWith('ABCDEF123456');
  });
});
