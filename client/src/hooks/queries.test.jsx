import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useBalances } from './useBalances.js';
import {
  useCreateExpense,
  useDeleteExpense,
  useExpensePages,
  useExpenses,
  useExpenseTotals,
  useUpdateExpense,
} from './useExpenses.js';
import {
  useAddMember,
  useCreateGroup,
  useGroup,
  useGroups,
  useRemoveMember,
} from './useGroups.js';
import {
  useCreateSettlement,
  useDeleteSettlement,
  useSettlementPages,
} from './useSettlements.js';

const api = vi.hoisted(() => ({
  groups: {
    listGroups: vi.fn(),
    createGroup: vi.fn(),
    getGroup: vi.fn(),
    addMember: vi.fn(),
    removeMember: vi.fn(),
  },
  expenses: {
    EXPENSE_CATEGORIES: [
      'food',
      'transport',
      'stay',
      'activities',
      'shopping',
      'other',
    ],
    CATEGORY_LABELS: {
      food: 'Food & drink',
      transport: 'Transport',
      stay: 'Stay',
      activities: 'Activities',
      shopping: 'Shopping',
      other: 'Other',
    },
    listExpenses: vi.fn(),
    getExpense: vi.fn(),
    createExpense: vi.fn(),
    updateExpense: vi.fn(),
    deleteExpense: vi.fn(),
    getExpenseTotals: vi.fn(),
    exportExpensesCsv: vi.fn(),
  },
  balances: {
    getBalances: vi.fn(),
  },
  settlements: {
    listSettlements: vi.fn(),
    createSettlement: vi.fn(),
    deleteSettlement: vi.fn(),
  },
}));

vi.mock('../api/groups.js', () => api.groups);
vi.mock('../api/expenses.js', () => api.expenses);
vi.mock('../api/balances.js', () => api.balances);
vi.mock('../api/settlements.js', () => api.settlements);

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe('query hooks', () => {
  beforeEach(() => {
    for (const group of Object.values(api)) {
      for (const fn of Object.values(group)) {
        if (typeof fn === 'function') fn.mockReset();
      }
    }
  });

  it('uses the DESIGN query keys for groups, group, expenses, balances and settlements', async () => {
    api.groups.listGroups.mockResolvedValue([
      { id: 'g1', name: 'Goa trip', memberCount: 4, myNetPaise: 80000 },
    ]);
    api.groups.getGroup.mockResolvedValue({ id: 'g1', members: [] });
    api.expenses.listExpenses.mockResolvedValue({
      items: [],
      page: 2,
      limit: 20,
      total: 0,
    });
    api.expenses.getExpenseTotals.mockResolvedValue({
      totalPaise: 120000,
      count: 1,
      categories: [{ category: 'food', totalPaise: 120000, count: 1 }],
    });
    api.balances.getBalances.mockResolvedValue({ members: [], transfers: [] });
    api.settlements.listSettlements.mockResolvedValue({
      items: [],
      page: 1,
      limit: 50,
      total: 0,
    });
    const { queryClient, wrapper } = setup();

    const groupsHook = renderHook(() => useGroups(), { wrapper });
    await waitFor(() => expect(groupsHook.result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(['groups'])).toHaveLength(1);

    const groupHook = renderHook(() => useGroup('g1'), { wrapper });
    await waitFor(() => expect(groupHook.result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(['group', 'g1'])).toEqual({
      id: 'g1',
      members: [],
    });

    const expensesHook = renderHook(() => useExpenses('g1', 2), { wrapper });
    await waitFor(() =>
      expect(expensesHook.result.current.isSuccess).toBe(true),
    );
    expect(api.expenses.listExpenses).toHaveBeenCalledWith('g1', { page: 2 });
    expect(queryClient.getQueryData(['expenses', 'g1', 2])).toBeDefined();

    const totalsHook = renderHook(() => useExpenseTotals('g1'), { wrapper });
    await waitFor(() => expect(totalsHook.result.current.isSuccess).toBe(true));
    expect(api.expenses.getExpenseTotals).toHaveBeenCalledWith('g1');
    expect(queryClient.getQueryData(['expenseTotals', 'g1'])).toEqual({
      totalPaise: 120000,
      count: 1,
      categories: [{ category: 'food', totalPaise: 120000, count: 1 }],
    });

    const balancesHook = renderHook(() => useBalances('g1'), { wrapper });
    await waitFor(() =>
      expect(balancesHook.result.current.isSuccess).toBe(true),
    );
    expect(queryClient.getQueryData(['balances', 'g1'])).toBeDefined();

    const settlementsHook = renderHook(() => useSettlementPages('g1'), {
      wrapper,
    });
    await waitFor(() =>
      expect(settlementsHook.result.current.isLoading).toBe(false),
    );
    expect(api.settlements.listSettlements).toHaveBeenCalledWith('g1', {
      page: 1,
      limit: 50,
    });
    expect(queryClient.getQueryData(['settlements', 'g1', 1])).toBeDefined();
  });

  it('loads additional settlement pages past 50 with per-page keys', async () => {
    const pageItems = (offset, count) =>
      Array.from({ length: count }, (_, index) => ({
        id: `s${offset + index + 1}`,
      }));
    api.settlements.listSettlements.mockImplementation((_groupId, { page }) =>
      Promise.resolve(
        page === 1
          ? {
              items: pageItems(0, 50),
              page: 1,
              limit: 50,
              total: 60,
            }
          : {
              items: pageItems(50, 10),
              page: 2,
              limit: 50,
              total: 60,
            },
      ),
    );
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useSettlementPages('g1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items).toHaveLength(50);
    expect(result.current.total).toBe(60);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.canLoadMore).toBe(true);
    expect(queryClient.getQueryData(['settlements', 'g1', 1])).toBeDefined();
    expect(queryClient.getQueryData(['settlements', 'g1', 2])).toBeUndefined();

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(60));
    expect(api.settlements.listSettlements).toHaveBeenCalledWith('g1', {
      page: 2,
      limit: 50,
    });
    expect(result.current.items.map((item) => item.id)).toContain('s60');
    expect(result.current.total).toBe(60);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.canLoadMore).toBe(false);
    expect(queryClient.getQueryData(['settlements', 'g1', 2])).toBeDefined();
  });

  it('does not load more settlement pages while a page is in error', async () => {
    api.settlements.listSettlements.mockImplementation((_groupId, { page }) => {
      if (page === 1) {
        return Promise.resolve({
          items: Array.from({ length: 50 }, (_, index) => ({
            id: `s${index + 1}`,
          })),
          page: 1,
          limit: 50,
          total: 60,
        });
      }
      return Promise.reject(new Error('Page failed'));
    });
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useSettlementPages('g1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(api.settlements.listSettlements).toHaveBeenCalledWith('g1', {
      page: 2,
      limit: 50,
    });
    expect(result.current.error?.message).toBe('Page failed');
    expect(result.current.canLoadMore).toBe(false);

    act(() => result.current.loadMore());
    expect(api.settlements.listSettlements).not.toHaveBeenCalledWith('g1', {
      page: 3,
      limit: 50,
    });
    expect(queryClient.getQueryData(['settlements', 'g1', 3])).toBeUndefined();
  });

  it('loads additional expense pages with per-page keys', async () => {
    api.expenses.listExpenses.mockImplementation((_groupId, { page }) =>
      Promise.resolve(
        page === 1
          ? {
              items: [{ id: 'e1' }, { id: 'e2' }],
              page: 1,
              limit: 20,
              total: 3,
            }
          : { items: [{ id: 'e3' }], page: 2, limit: 20, total: 3 },
      ),
    );
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useExpensePages('g1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items.map((item) => item.id)).toEqual(['e1', 'e2']);
    expect(result.current.hasMore).toBe(true);
    expect(queryClient.getQueryData(['expenses', 'g1', 1])).toBeDefined();

    act(() => result.current.loadMore());
    await waitFor(() =>
      expect(result.current.items.map((item) => item.id)).toEqual([
        'e1',
        'e2',
        'e3',
      ]),
    );
    expect(api.expenses.listExpenses).toHaveBeenCalledWith('g1', { page: 2 });
    expect(result.current.hasMore).toBe(false);
    expect(queryClient.getQueryData(['expenses', 'g1', 2])).toBeDefined();
  });

  it('does not load more while a page is in error', async () => {
    api.expenses.listExpenses.mockImplementation((_groupId, { page }) => {
      if (page === 1) {
        return Promise.resolve({
          items: [{ id: 'e1' }, { id: 'e2' }],
          page: 1,
          limit: 20,
          total: 5,
        });
      }
      return Promise.reject(new Error('Page failed'));
    });
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useExpensePages('g1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(api.expenses.listExpenses).toHaveBeenCalledWith('g1', { page: 2 });
    expect(result.current.canLoadMore).toBe(false);

    act(() => result.current.loadMore());
    expect(api.expenses.listExpenses).not.toHaveBeenCalledWith('g1', {
      page: 3,
    });
    expect(queryClient.getQueryData(['expenses', 'g1', 3])).toBeUndefined();
  });

  it('invalidates the DESIGN queries after group and member mutations', async () => {
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    api.groups.createGroup.mockResolvedValue({ id: 'g1', name: 'Goa trip' });
    api.groups.addMember.mockResolvedValue({ id: 'g1', members: [] });

    const createHook = renderHook(() => useCreateGroup(), { wrapper });
    await act(async () => {
      await createHook.result.current.mutateAsync({ name: 'Goa trip' });
    });
    expect(api.groups.createGroup).toHaveBeenCalledWith({ name: 'Goa trip' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['groups'] });

    invalidateSpy.mockClear();
    const addHook = renderHook(() => useAddMember(), { wrapper });
    await act(async () => {
      await addHook.result.current.mutateAsync({
        groupId: 'g1',
        email: 'diya@example.com',
      });
    });
    expect(api.groups.addMember).toHaveBeenCalledWith('g1', {
      email: 'diya@example.com',
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['group', 'g1'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['groups'] });
  });

  it('invalidates group, balances and groups after removing a member', async () => {
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    api.groups.removeMember.mockResolvedValue({ id: 'g1', members: [] });

    const removeHook = renderHook(() => useRemoveMember('g1'), { wrapper });
    await act(async () => {
      await removeHook.result.current.mutateAsync('u2');
    });
    expect(api.groups.removeMember).toHaveBeenCalledWith('g1', 'u2');
    for (const queryKey of [['group', 'g1'], ['balances', 'g1'], ['groups']]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }
  });

  it('invalidates expenses, totals, balances and groups after expense mutations', async () => {
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const input = {
      description: 'Dinner',
      amountPaise: 120000,
      paidBy: 'u1',
      date: '2026-12-14T00:00:00.000Z',
      splitType: 'equal',
      participants: [{ user: 'u1' }, { user: 'u2' }],
    };
    api.expenses.createExpense.mockResolvedValue({ id: 'e1', ...input });
    api.expenses.updateExpense.mockResolvedValue({ id: 'e1', ...input });
    api.expenses.deleteExpense.mockResolvedValue(undefined);

    const createHook = renderHook(() => useCreateExpense('g1'), { wrapper });
    await act(async () => {
      await createHook.result.current.mutateAsync(input);
    });
    expect(api.expenses.createExpense).toHaveBeenCalledWith('g1', input);
    for (const queryKey of [
      ['expenses', 'g1'],
      ['expenseTotals', 'g1'],
      ['balances', 'g1'],
      ['groups'],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }

    invalidateSpy.mockClear();
    const updateHook = renderHook(() => useUpdateExpense('g1'), { wrapper });
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        expenseId: 'e1',
        input,
      });
    });
    expect(api.expenses.updateExpense).toHaveBeenCalledWith('e1', input);
    for (const queryKey of [
      ['expenses', 'g1'],
      ['expenseTotals', 'g1'],
      ['balances', 'g1'],
      ['groups'],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }

    invalidateSpy.mockClear();
    const deleteHook = renderHook(() => useDeleteExpense('g1'), { wrapper });
    await act(async () => {
      await deleteHook.result.current.mutateAsync('e1');
    });
    expect(api.expenses.deleteExpense).toHaveBeenCalledWith('e1');
    for (const queryKey of [
      ['expenses', 'g1'],
      ['expenseTotals', 'g1'],
      ['balances', 'g1'],
      ['groups'],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }
  });

  it('invalidates settlements, balances and groups after settlement mutations', async () => {
    const { queryClient, wrapper } = setup();
    const invalidateSpy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const input = { from: 'u4', to: 'u1', amountPaise: 80000 };
    api.settlements.createSettlement.mockResolvedValue({ id: 's1', ...input });
    api.settlements.deleteSettlement.mockResolvedValue(undefined);

    const createHook = renderHook(() => useCreateSettlement('g1'), {
      wrapper,
    });
    await act(async () => {
      await createHook.result.current.mutateAsync(input);
    });
    expect(api.settlements.createSettlement).toHaveBeenCalledWith('g1', input);
    for (const queryKey of [
      ['settlements', 'g1'],
      ['balances', 'g1'],
      ['groups'],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }

    invalidateSpy.mockClear();
    const deleteHook = renderHook(() => useDeleteSettlement('g1'), {
      wrapper,
    });
    await act(async () => {
      await deleteHook.result.current.mutateAsync('s1');
    });
    expect(api.settlements.deleteSettlement).toHaveBeenCalledWith('s1');
    for (const queryKey of [
      ['settlements', 'g1'],
      ['balances', 'g1'],
      ['groups'],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }
  });
});
