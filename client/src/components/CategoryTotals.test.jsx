import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CategoryTotals from './CategoryTotals.jsx';

const mocks = vi.hoisted(() => ({
  useExpenseTotals: vi.fn(),
}));

vi.mock('../hooks/useExpenses.js', () => ({
  useExpenseTotals: mocks.useExpenseTotals,
}));

function totalsResult(overrides = {}) {
  return {
    data: undefined,
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe('CategoryTotals', () => {
  beforeEach(() => {
    mocks.useExpenseTotals.mockReset();
  });

  it('shows a skeleton while totals load', () => {
    mocks.useExpenseTotals.mockReturnValue(totalsResult({ isPending: true }));
    render(<CategoryTotals groupId="g1" />);

    expect(mocks.useExpenseTotals).toHaveBeenCalledWith('g1');
    expect(screen.getByText('Spending by category')).toBeInTheDocument();
    expect(screen.getByText('Loading category totals')).toBeInTheDocument();
  });

  it('renders category buckets including Uncategorised', () => {
    mocks.useExpenseTotals.mockReturnValue(
      totalsResult({
        data: {
          totalPaise: 240000,
          count: 3,
          categories: [
            { category: 'food', totalPaise: 150000, count: 2 },
            { category: null, totalPaise: 90000, count: 1 },
          ],
        },
      }),
    );
    render(<CategoryTotals groupId="g1" />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Food & drink');
    expect(items[0]).toHaveTextContent('₹1,500.00');
    expect(items[0]).toHaveTextContent('2 expenses');
    expect(items[1]).toHaveTextContent('Uncategorised');
    expect(items[1]).toHaveTextContent('₹900.00');
    expect(items[1]).toHaveTextContent('1 expense');
  });

  it('is hidden when the group has no expenses', () => {
    mocks.useExpenseTotals.mockReturnValue(
      totalsResult({
        data: { totalPaise: 0, count: 0, categories: [] },
      }),
    );
    const { container } = render(<CategoryTotals groupId="g1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows an error card and retries', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mocks.useExpenseTotals.mockReturnValue(
      totalsResult({
        isError: true,
        error: new Error('Totals failed'),
        refetch,
      }),
    );
    render(<CategoryTotals groupId="g1" />);

    expect(screen.getByText('Totals failed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps showing cached totals when a background refetch fails', () => {
    mocks.useExpenseTotals.mockReturnValue(
      totalsResult({
        isError: true,
        error: new Error('Totals failed'),
        data: {
          totalPaise: 150000,
          count: 2,
          categories: [{ category: 'food', totalPaise: 150000, count: 2 }],
        },
      }),
    );
    render(<CategoryTotals groupId="g1" />);

    expect(screen.getByText('Food & drink')).toBeInTheDocument();
    expect(screen.getByText('₹1,500.00')).toBeInTheDocument();
    expect(screen.queryByText('Totals failed')).not.toBeInTheDocument();
  });
});
