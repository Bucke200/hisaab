import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettlementList from './SettlementList.jsx';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  useDeleteSettlement: vi.fn(),
}));

vi.mock('../hooks/useSettlements.js', () => ({
  useCreateSettlement: vi.fn(),
  useDeleteSettlement: mocks.useDeleteSettlement,
}));

const SETTLEMENTS = [
  {
    id: 's1',
    from: { id: 'c', name: 'Chetan' },
    to: { id: 'b', name: 'Bhavya' },
    amountPaise: 20000,
    note: 'UPI',
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 's2',
    from: { id: 'd', name: 'Diya' },
    to: { id: 'a', name: 'Aarav' },
    amountPaise: 80000,
    note: '',
    createdAt: '2026-12-14T10:00:00.000Z',
  },
];

describe('SettlementList', () => {
  beforeEach(() => {
    mocks.mutateAsync.mockReset();
    mocks.mutateAsync.mockResolvedValue(undefined);
    mocks.useDeleteSettlement.mockReset();
    mocks.useDeleteSettlement.mockReturnValue({
      mutateAsync: mocks.mutateAsync,
    });
  });

  it('lists recorded payments newest first with note and amount', () => {
    render(<SettlementList groupId="g1" settlements={SETTLEMENTS} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Diya paid Aarav');
    expect(items[0]).toHaveTextContent('₹800.00');
    expect(items[1]).toHaveTextContent('Chetan paid Bhavya');
    expect(items[1]).toHaveTextContent('₹200.00');
    expect(items[1]).toHaveTextContent('UPI');
  });

  it('asks for confirmation before deleting a payment', async () => {
    const user = userEvent.setup();
    const onToast = vi.fn();
    render(
      <SettlementList
        groupId="g1"
        settlements={SETTLEMENTS}
        onToast={onToast}
      />,
    );

    const newest = screen.getAllByRole('listitem')[0];
    await user.click(within(newest).getByRole('button', { name: 'Delete' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(
      'Delete payment from Diya to Aarav (₹800.00)? Balances will update.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledWith('s2'));
    expect(onToast).toHaveBeenCalledWith('Payment deleted');
  });

  it('shows an empty state when no payments are recorded', () => {
    render(<SettlementList groupId="g1" settlements={[]} />);
    expect(screen.getByText('No payments recorded yet.')).toBeInTheDocument();
  });
});
