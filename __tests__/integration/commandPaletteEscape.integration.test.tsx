import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CommandPalette from '@/components/ui/CommandPalette';
import { commandPaletteService } from '@/services/commandPaletteService';

/**
 * Opens and closes the real palette (hook and cmdk dialog included) with the
 * keyboard. Only the router and the API call are replaced.
 */

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/services/commandPaletteService', () => ({
  commandPaletteService: { fetchDeliveries: jest.fn() },
}));

describe('Command palette keyboard flow', () => {
  beforeEach(() => {
    (commandPaletteService.fetchDeliveries as jest.Mock).mockResolvedValue([]);
  });

  const renderPalette = () =>
    render(
      <>
        <button type="button">Open menu</button>
        <CommandPalette />
      </>,
    );

  it.each(['{Meta>}k{/Meta}', '{Control>}k{/Control}'])(
    'unmounts on Escape after opening with %s and returns focus',
    async (shortcut) => {
      const user = userEvent.setup();
      renderPalette();
      const trigger = screen.getByRole('button', { name: 'Open menu' });
      act(() => trigger.focus());

      await user.keyboard(shortcut);
      const input = await screen.findByPlaceholderText(/search deliveries/i);
      expect(input).toHaveFocus();

      await user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
    },
  );

  it('removes its keydown listener on unmount', () => {
    const add = jest.spyOn(window, 'addEventListener');
    const remove = jest.spyOn(window, 'removeEventListener');
    const { unmount } = renderPalette();
    const listener = add.mock.calls.find(([type]) => type === 'keydown')?.[1];
    expect(listener).toBeDefined();

    unmount();

    expect(remove).toHaveBeenCalledWith('keydown', listener);
    jest.restoreAllMocks();
  });
});
