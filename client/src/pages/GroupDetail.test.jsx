import '@testing-library/jest-dom/vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GroupDetail from './GroupDetail.jsx';

const mocks = vi.hoisted(() => ({
  authUser: { id: 'u1', name: 'Aarav' },
  useGroup: vi.fn(),
  useRemoveMember: vi.fn(),
  useAddMember: vi.fn(),
  useBalances: vi.fn(),
  useExpenseTotals: vi.fn(),
  useExpensePages: vi.fn(),
  useDeleteExpense: vi.fn(),
  useSettlementPages: vi.fn(),
  removeMemberMutate: vi.fn(),
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: () => ({ user: mocks.authUser }),
}));

vi.mock('../api/client.js', () => ({
  default: {
    get: mocks.apiGet,
    post: mocks.apiPost,
    patch: mocks.apiPatch,
    delete: mocks.apiDelete,
  },
}));

vi.mock('../hooks/useExpenses.js', () => ({
  useExpenses: vi.fn(),
  useExpense: vi.fn(),
  useExpenseTotals: mocks.useExpenseTotals,
  useExpensePages: mocks.useExpensePages,
  useCreateExpense: vi.fn(),
  useUpdateExpense: vi.fn(),
  useDeleteExpense: mocks.useDeleteExpense,
}));

vi.mock('../hooks/useGroups.js', () => ({
  useGroups: vi.fn(),
  useGroup: mocks.useGroup,
  useCreateGroup: vi.fn(),
  useAddMember: mocks.useAddMember,
  useRemoveMember: mocks.useRemoveMember,
}));

vi.mock('../hooks/useBalances.js', () => ({
  useBalances: mocks.useBalances,
}));

vi.mock('../hooks/useSettlements.js', () => ({
  useSettlementPages: mocks.useSettlementPages,
  useCreateSettlement: vi.fn(),
  useDeleteSettlement: vi.fn(),
}));

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

function renderGroupDetail(initialEntry = '/groups/g1') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/" element={<div>My groups page</div>} />
        <Route path="/groups/:groupId" element={<GroupDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

function rowFor(name) {
  return screen.getByText(name).closest('li');
}

describe('GroupDetail', () => {
  beforeEach(() => {
    mocks.authUser = { id: 'u1', name: 'Aarav' };
    mocks.apiGet.mockReset();
    mocks.apiPost.mockReset();
    mocks.apiPatch.mockReset();
    mocks.apiDelete.mockReset();
    mocks.removeMemberMutate.mockReset();
    mocks.removeMemberMutate.mockResolvedValue({ id: 'g1', members: [] });

    mocks.useGroup.mockReset();
    mocks.useGroup.mockReturnValue({
      isPending: false,
      isError: false,
      error: null,
      data: {
        id: 'g1',
        name: 'Goa trip',
        createdBy: { id: 'u1', name: 'Aarav' },
        members: [
          { id: 'u1', name: 'Aarav', email: 'aarav@example.com' },
          { id: 'u2', name: 'Bhavya', email: 'bhavya@example.com' },
        ],
      },
      refetch: vi.fn(),
    });

    mocks.useBalances.mockReset();
    mocks.useBalances.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        members: [
          { user: { id: 'u1', name: 'Aarav' }, netPaise: 0 },
          { user: { id: 'u2', name: 'Bhavya' }, netPaise: 0 },
        ],
      },
    });

    mocks.useRemoveMember.mockReset();
    mocks.useRemoveMember.mockReturnValue({
      mutateAsync: mocks.removeMemberMutate,
    });

    mocks.useAddMember.mockReset();
    mocks.useAddMember.mockReturnValue({ mutateAsync: vi.fn() });

    mocks.useExpenseTotals.mockReset();
    mocks.useExpenseTotals.mockReturnValue({
      isPending: false,
      isError: false,
      error: null,
      data: {
        totalPaise: 120000,
        count: 1,
        categories: [{ category: 'food', totalPaise: 120000, count: 1 }],
      },
      refetch: vi.fn(),
    });

    mocks.useExpensePages.mockReset();
    mocks.useExpensePages.mockReturnValue({
      items: [],
      total: 0,
      isLoading: false,
      isLoadingMore: false,
      isError: false,
      error: null,
      canLoadMore: false,
      loadMore: vi.fn(),
      refetch: vi.fn(),
    });

    mocks.useDeleteExpense.mockReset();
    mocks.useDeleteExpense.mockReturnValue({ mutateAsync: vi.fn() });

    mocks.useSettlementPages.mockReset();
    mocks.useSettlementPages.mockReturnValue({
      items: [],
      total: 0,
      isLoading: false,
      isLoadingMore: false,
      isFetching: false,
      isError: false,
      error: null,
      hasMore: false,
      canLoadMore: false,
      loadMore: vi.fn(),
      refetch: vi.fn(),
    });

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:mock-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalCreateObjectURL === undefined) {
      delete URL.createObjectURL;
    } else {
      URL.createObjectURL = originalCreateObjectURL;
    }
    if (originalRevokeObjectURL === undefined) {
      delete URL.revokeObjectURL;
    } else {
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });

  it('shows CategoryTotals above ExpenseList and Export CSV beside Add expense', () => {
    renderGroupDetail();

    const totalsHeading = screen.getByRole('heading', {
      name: 'Spending by category',
    });
    expect(screen.getByText('Food & drink')).toBeInTheDocument();

    const totalsSection = totalsHeading.closest('section');
    const emptyList = screen.getByText('No expenses yet. Add the first one.');
    expect(
      totalsSection.compareDocumentPosition(emptyList) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const exportButton = screen.getByRole('button', { name: 'Export CSV' });
    const addExpense = screen.getByRole('link', { name: 'Add expense' });
    expect(exportButton.parentElement).toBe(addExpense.parentElement);
    expect(exportButton.nextElementSibling).toBe(addExpense);
  });

  it('shows a category badge on expense rows only when the category is set', () => {
    const expenseBase = {
      amountPaise: 10000,
      paidBy: { id: 'u1', name: 'Aarav' },
      splits: [{ user: { id: 'u1', name: 'Aarav' }, amountPaise: 10000 }],
      date: '2026-12-14T18:30:00.000Z',
      updatedBy: null,
    };
    mocks.useExpensePages.mockReturnValue({
      items: [
        { ...expenseBase, id: 'e1', description: 'Dinner', category: 'food' },
        { ...expenseBase, id: 'e2', description: 'Misc', category: null },
      ],
      total: 2,
      isLoading: false,
      isLoadingMore: false,
      isError: false,
      error: null,
      canLoadMore: false,
      loadMore: vi.fn(),
      refetch: vi.fn(),
    });
    renderGroupDetail();

    const dinnerRow = screen.getByText('Dinner').closest('li');
    expect(within(dinnerRow).getByText('Food & drink')).toBeInTheDocument();
    const miscRow = screen.getByText('Misc').closest('li');
    expect(within(miscRow).queryByText('Food & drink')).not.toBeInTheDocument();
  });

  it('downloads the exported CSV blob and revokes the object URL', async () => {
    const user = userEvent.setup();
    mocks.apiGet.mockResolvedValue({
      data: 'id,date,description\r\n',
      headers: {
        'content-disposition': 'attachment; filename="goa-trip-expenses.csv"',
      },
    });
    let clickedLink = null;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function captureClick() {
        clickedLink = this;
      });
    renderGroupDetail();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() =>
      expect(mocks.apiGet).toHaveBeenCalledWith('/groups/g1/expenses/export'),
    );
    await waitFor(() => expect(clickedLink).not.toBeNull());

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const blob = URL.createObjectURL.mock.calls[0][0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(clickedLink.getAttribute('href')).toBe('blob:mock-url');
    expect(clickedLink.download).toBe('goa-trip-expenses.csv');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedLink.isConnected).toBe(false);
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
  });

  it('falls back to expenses.csv when Content-Disposition is missing', async () => {
    const user = userEvent.setup();
    mocks.apiGet.mockResolvedValue({
      data: 'id,date\r\n',
      headers: {},
    });
    let clickedLink = null;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function captureClick() {
        clickedLink = this;
      },
    );
    renderGroupDetail();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => expect(clickedLink).not.toBeNull());
    expect(clickedLink.download).toBe('expenses.csv');
  });

  it('disables Export CSV while the export is in flight', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let resolveExport;
    mocks.apiGet.mockReturnValue(
      new Promise((resolve) => {
        resolveExport = resolve;
      }),
    );
    renderGroupDetail();

    const button = screen.getByRole('button', { name: 'Export CSV' });
    await user.click(button);
    expect(mocks.apiGet).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Exporting…');

    await act(async () => {
      resolveExport({ data: 'id,date\r\n', headers: {} });
    });
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveTextContent('Export CSV');
  });

  it('shows an error toast when the CSV export fails', async () => {
    const user = userEvent.setup();
    mocks.apiGet.mockRejectedValue(new Error('Export unavailable'));
    renderGroupDetail();

    const button = screen.getByRole('button', { name: 'Export CSV' });
    await user.click(button);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Export unavailable');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('wires balances and member removal in the Members tab', async () => {
    const user = userEvent.setup();
    renderGroupDetail('/groups/g1?tab=members');

    expect(mocks.useRemoveMember).toHaveBeenCalledWith('g1');
    expect(mocks.useBalances).toHaveBeenCalledWith('g1');

    const creatorRow = rowFor('Aarav');
    expect(within(creatorRow).getByText('Creator')).toBeInTheDocument();
    expect(
      within(creatorRow).getByRole('button', { name: 'Remove' }),
    ).toBeDisabled();

    const otherRow = rowFor('Bhavya');
    const removeButton = within(otherRow).getByRole('button', {
      name: 'Remove',
    });
    expect(removeButton).toBeEnabled();

    await user.click(removeButton);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(mocks.removeMemberMutate).toHaveBeenCalledWith('u2'),
    );
    expect(await screen.findByText('Member removed')).toBeInTheDocument();
  });

  it('wires paginated recorded payments in the Balances tab', async () => {
    const user = userEvent.setup();
    const loadMore = vi.fn();
    const pageOne = Array.from({ length: 50 }, (_, index) => ({
      id: `s${index + 1}`,
      from: { id: 'u1', name: 'Aarav' },
      to: { id: 'u2', name: 'Bhavya' },
      amountPaise: 1000,
      createdAt: `2026-12-10T10:${String(index).padStart(2, '0')}:00.000Z`,
    }));
    mocks.useSettlementPages.mockReturnValue({
      items: pageOne,
      total: 60,
      isLoading: false,
      isLoadingMore: false,
      isFetching: false,
      isError: false,
      error: null,
      hasMore: true,
      canLoadMore: true,
      loadMore,
      refetch: vi.fn(),
    });
    renderGroupDetail('/groups/g1?tab=balances');

    expect(mocks.useSettlementPages).toHaveBeenCalledWith('g1');
    expect(screen.getByText('Showing 50 of 60')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('keeps recorded payments visible and shows Retry when a later page fails', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mocks.useSettlementPages.mockReturnValue({
      items: [
        {
          id: 's1',
          from: { id: 'u1', name: 'Aarav' },
          to: { id: 'u2', name: 'Bhavya' },
          amountPaise: 1000,
          createdAt: '2026-12-10T10:00:00.000Z',
        },
      ],
      total: 60,
      isLoading: false,
      isLoadingMore: false,
      isFetching: false,
      isError: true,
      error: new Error('Page failed'),
      hasMore: true,
      canLoadMore: false,
      loadMore: vi.fn(),
      refetch,
    });
    renderGroupDetail('/groups/g1?tab=balances');

    expect(screen.getByText('Aarav paid Bhavya')).toBeInTheDocument();
    expect(screen.getByText('Page failed')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Load more' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps showing the cached group and balances when background refetches fail', () => {
    mocks.useGroup.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error('Group refetch failed'),
      data: {
        id: 'g1',
        name: 'Goa trip',
        createdBy: { id: 'u1', name: 'Aarav' },
        members: [
          { id: 'u1', name: 'Aarav', email: 'aarav@example.com' },
          { id: 'u2', name: 'Bhavya', email: 'bhavya@example.com' },
        ],
      },
      refetch: vi.fn(),
    });
    mocks.useBalances.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error('Balances refetch failed'),
      data: {
        members: [
          { user: { id: 'u1', name: 'Aarav' }, netPaise: 0 },
          { user: { id: 'u2', name: 'Bhavya' }, netPaise: 0 },
        ],
        transfers: [],
      },
      refetch: vi.fn(),
    });
    renderGroupDetail('/groups/g1?tab=balances');

    expect(
      screen.getByRole('heading', { name: 'Goa trip' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Balances' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Aarav')).toBeInTheDocument();
    expect(screen.getByText('Bhavya')).toBeInTheDocument();
    expect(screen.queryByText('Group refetch failed')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Balances refetch failed'),
    ).not.toBeInTheDocument();
  });

  it('navigates to My groups when the current user removes themselves', async () => {
    const user = userEvent.setup();
    mocks.authUser = { id: 'u2', name: 'Bhavya' };
    renderGroupDetail('/groups/g1?tab=members');

    const row = rowFor('Bhavya');
    await user.click(within(row).getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Remove Bhavya (you) from the group?');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(mocks.removeMemberMutate).toHaveBeenCalledWith('u2'),
    );
    expect(await screen.findByText('My groups page')).toBeInTheDocument();
  });
});
