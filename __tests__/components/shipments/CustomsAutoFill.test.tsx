import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CustomsAutoFillSection from '@/components/shipments/CustomsAutoFillSection';
import CustomsDocumentationManager from '@/components/shipments/CustomsDocumentationManager';
import { customsService } from '@/services/customsService';
import { customsDocsService } from '@/services/customsDocsService';

jest.mock('@/services/customsService', () => ({
  customsService: { getCustomsSuggestions: jest.fn() },
}));
jest.mock('@/services/customsDocsService', () => ({
  customsDocsService: {
    listDocuments: jest.fn(),
    uploadDocument: jest.fn(),
    deleteDocument: jest.fn(),
  },
}));
jest.mock('@/hooks/useCustomsDocs', () => ({
  ...jest.requireActual('@/hooks/useCustomsDocs'),
  useCustomsDocs: () => ({
    documents: [],
    filteredDocuments: [],
    isLoading: false,
    isError: false,
    errorMessage: null,
    typeFilter: 'all',
    setTypeFilter: jest.fn(),
    isUploading: false,
    uploadError: null,
    daysUntilExpiry: () => null,
    getExpiryUrgency: () => 'valid',
    uploadDocument: jest.fn(),
    refetch: jest.fn(),
  }),
}));

const mockedGet = jest.mocked(customsService.getCustomsSuggestions);
void customsDocsService;

const suggestion = {
  hsCodes: [{ code: '8517', description: 'Telephone sets' }],
  fields: {
    hsCode: '8517',
    goodsDescription: 'Telephone sets',
    countryOfOrigin: 'Nigeria',
  },
};

describe('customs auto-fill', () => {
  beforeEach(() => jest.clearAllMocks());

  it('prefills HS code and customs fields from the route', async () => {
    mockedGet.mockResolvedValue(suggestion);
    render(<CustomsAutoFillSection origin="Lagos" destination="Accra" />);

    await waitFor(() => expect(screen.getByLabelText('HS code')).toHaveValue('8517'));
    expect(screen.getByLabelText('Goods description')).toHaveValue('Telephone sets');
    expect(screen.getByLabelText('Country of origin')).toHaveValue('Nigeria');
    expect(mockedGet).toHaveBeenCalledWith('Lagos', 'Accra', expect.any(AbortSignal));
  });

  it('shows a loading state while the request is in flight', async () => {
    mockedGet.mockReturnValue(new Promise(() => undefined));
    render(<CustomsAutoFillSection origin="Lagos" destination="Accra" />);

    expect(await screen.findByText(/loading customs suggestions/i)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Customs declaration' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('prompts for a route and makes no request when origin or destination is missing', async () => {
    render(<CustomsAutoFillSection origin="Lagos" destination="" />);

    expect(
      screen.getByText(/enter an origin and destination/i),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it('shows an error with retry when the request fails', async () => {
    mockedGet.mockRejectedValueOnce(new Error('Customs service unavailable'));
    mockedGet.mockResolvedValueOnce(suggestion);
    const user = userEvent.setup();
    render(<CustomsAutoFillSection origin="Lagos" destination="Accra" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Customs service unavailable',
    );
    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => expect(screen.getByLabelText('HS code')).toHaveValue('8517'));
  });

  it('tells the user when there are no suggestions and keeps fields editable', async () => {
    mockedGet.mockResolvedValue({ hsCodes: [], fields: {} });
    const user = userEvent.setup();
    render(<CustomsAutoFillSection origin="Lagos" destination="Accra" />);

    expect(await screen.findByText(/no customs suggestions are available/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText('HS code'), '1234');
    expect(screen.getByLabelText('HS code')).toHaveValue('1234');
  });

  it('keeps manual edits when the route changes and reports current values', async () => {
    mockedGet
      .mockResolvedValueOnce(suggestion)
      .mockResolvedValueOnce({
        hsCodes: [{ code: '6403', description: 'Footwear' }],
        fields: { hsCode: '6403', goodsDescription: 'Footwear', countryOfOrigin: 'Kenya' },
      });
    const onValuesChange = jest.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <CustomsAutoFillSection
        origin="Lagos"
        destination="Accra"
        onValuesChange={onValuesChange}
      />,
    );
    await waitFor(() => expect(screen.getByLabelText('HS code')).toHaveValue('8517'));

    const hsCode = screen.getByLabelText('HS code');
    await user.clear(hsCode);
    await user.type(hsCode, '9999');

    rerender(
      <CustomsAutoFillSection
        origin="Lagos"
        destination="Nairobi"
        onValuesChange={onValuesChange}
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Country of origin')).toHaveValue('Kenya'),
    );

    expect(screen.getByLabelText('HS code')).toHaveValue('9999');
    expect(screen.getByLabelText('Goods description')).toHaveValue('Footwear');
    expect(onValuesChange).toHaveBeenLastCalledWith({
      hsCode: '9999',
      goodsDescription: 'Footwear',
      countryOfOrigin: 'Kenya',
    });
  });

  it('does not overwrite edits on ordinary rerenders', async () => {
    mockedGet.mockResolvedValue(suggestion);
    const user = userEvent.setup();
    const { rerender } = render(
      <CustomsAutoFillSection origin="Lagos" destination="Accra" />,
    );
    await waitFor(() => expect(screen.getByLabelText('HS code')).toHaveValue('8517'));
    await user.type(screen.getByLabelText('Goods description'), ' (new)');

    rerender(<CustomsAutoFillSection origin="Lagos" destination="Accra" />);

    expect(screen.getByLabelText('Goods description')).toHaveValue('Telephone sets (new)');
    expect(mockedGet).toHaveBeenCalledTimes(1);
  });

  it('renders the auto-fill section from the documentation manager only when a route is provided', async () => {
    mockedGet.mockResolvedValue(suggestion);
    const { rerender } = render(<CustomsDocumentationManager shipmentId="SW-1" />);
    expect(screen.queryByRole('region', { name: 'Customs declaration' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Customs documentation' })).toBeInTheDocument();

    rerender(
      <CustomsDocumentationManager shipmentId="SW-1" origin="Lagos" destination="Accra" />,
    );
    expect(
      await screen.findByRole('region', { name: 'Customs declaration' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('HS code')).toHaveValue('8517'));
  });
});
