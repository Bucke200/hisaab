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
    const localDate = new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(SETTLEMENTS[1].createdAt));
    expect(items[0]).toHaveTextContent(localDate);
  });

  it('orders ties by id with plain string comparison', () => {
    const sameInstant = [
      {
        id: 's2',
        from: { id: 'a', name: 'Aarav' },
        to: { id: 'b', name: 'Bhavya' },
        amountPaise: 1000,
        createdAt: '2026-12-10T10:00:00.000Z',
      },
      {
        id: 's1',
        from: { id: 'c', name: 'Chetan' },
        to: { id: 'd', name: 'Diya' },
        amountPaise: 2000,
        createdAt: '2026-12-10T10:00:00.000Z',
      },
    ];
    render(<SettlementList groupId="g1" settlements={sameInstant} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Aarav paid Bhavya');
    expect(items[1]).toHaveTextContent('Chetan paid Diya');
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

  it('shows pagination progress and calls onLoadMore for the next page', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    const pageOne = Array.from({ length: 50 }, (_, index) => ({
      id: `s${index + 1}`,
      from: { id: 'a', name: 'Aarav' },
      to: { id: 'b', name: 'Bhavya' },
      amountPaise: 1000,
      createdAt: `2026-12-10T10:${String(index).padStart(2, '0')}:00.000Z`,
    }));
    const { rerender } = render(
      <SettlementList
        groupId="g1"
        settlements={pageOne}
        total={60}
        canLoadMore
        onLoadMore={onLoadMore}
      />,
    );

    expect(screen.getByText('Showing 50 of 60')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(
      <SettlementList
        groupId="g1"
        settlements={pageOne}
        total={60}
        canLoadMore
        isLoadingMore
        onLoadMore={onLoadMore}
      />,
    );
    expect(screen.getByRole('button', { name: /Load more/ })).toBeDisabled();

    const allSixty = [
      ...pageOne,
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `s${index + 51}`,
        from: { id: 'a', name: 'Aarav' },
        to: { id: 'b', name: 'Bhavya' },
        amountPaise: 1000,
        createdAt: `2026-12-09T10:${String(index).padStart(2, '0')}:00.000Z`,
      })),
    ];
    rerender(
      <SettlementList
        groupId="g1"
        settlements={allSixty}
        total={60}
        canLoadMore={false}
      />,
    );
    expect(screen.getByText('Showing 60 of 60')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
  });

  it('shows an error card and hides Load more when a later page fails', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const pageOne = Array.from({ length: 50 }, (_, index) => ({
      id: `s${index + 1}`,
      from: { id: 'a', name: 'Aarav' },
      to: { id: 'b', name: 'Bhavya' },
      amountPaise: 1000,
      createdAt: `2026-12-10T10:${String(index).padStart(2, '0')}:00.000Z`,
    }));
    render(
      <SettlementList
        groupId="g1"
        settlements={pageOne}
        total={60}
        canLoadMore={false}
        error={new Error('Page failed')}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText('Page failed')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
