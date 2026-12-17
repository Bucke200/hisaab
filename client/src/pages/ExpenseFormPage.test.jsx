import '@testing-library/jest-dom/vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ExpenseFormPage from './ExpenseFormPage.jsx';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useGroup: vi.fn(),
  useExpense: vi.fn(),
  useCreateExpense: vi.fn(),
  useUpdateExpense: vi.fn(),
  createMutate: vi.fn(),
  updateMutate: vi.fn(),
  groupRefetch: vi.fn(),
  expenseRefetch: vi.fn(),
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: mocks.useAuth,
}));

vi.mock('../hooks/useGroups.js', () => ({
  useGroup: mocks.useGroup,
}));

vi.mock('../hooks/useExpenses.js', () => ({
  useExpense: mocks.useExpense,
  useCreateExpense: mocks.useCreateExpense,
  useUpdateExpense: mocks.useUpdateExpense,
}));

const GROUP = {
  id: 'g1',
  name: 'Goa trip',
  members: [
    { id: 'u1', name: 'Aarav', email: 'aarav@example.com' },
    { id: 'u2', name: 'Bhavya', email: 'bhavya@example.com' },
  ],
};

const EXPENSE = {
  id: 'e1',
  group: 'g1',
  description: 'Dinner',
  amountPaise: 120000,
  category: 'food',
  paidBy: { id: 'u1', name: 'Aarav' },
  splitType: 'equal',
  splits: [
    { user: { id: 'u1', name: 'Aarav' }, amountPaise: 60000, input: null },
    { user: { id: 'u2', name: 'Bhavya' }, amountPaise: 60000, input: null },
  ],
  date: '2026-12-14T00:00:00.000Z',
};

function GroupPage() {
  const location = useLocation();
  return (
    <div>
      <h1>Group page</h1>
      <p>{location.state?.toast ?? 'no toast'}</p>
    </div>
  );
}

function renderPage(initialEntry) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Link to="/groups/g1">Leave page</Link>
      <Routes>
        <Route
          path="/groups/:groupId/expenses/new"
          element={<ExpenseFormPage mode="create" />}
        />
        <Route
          path="/groups/:groupId/expenses/:expenseId/edit"
          element={<ExpenseFormPage mode="edit" />}
        />
        <Route path="/groups/:groupId" element={<GroupPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillCreateForm(user) {
  await user.type(screen.getByLabelText('Description'), 'Dinner');
  await user.type(screen.getByLabelText(/Amount/), '1200');
}

describe('ExpenseFormPage', () => {
  beforeEach(() => {
    mocks.useAuth.mockReset();
    mocks.useAuth.mockReturnValue({ user: { id: 'u1', name: 'Aarav' } });

    mocks.createMutate.mockReset();
    mocks.createMutate.mockResolvedValue({ id: 'new-expense' });
    mocks.updateMutate.mockReset();
    mocks.updateMutate.mockResolvedValue({ id: 'e1' });
    mocks.groupRefetch.mockReset();
    mocks.expenseRefetch.mockReset();

    mocks.useGroup.mockReset();
    mocks.useGroup.mockReturnValue({
      data: GROUP,
      isPending: false,
      isError: false,
      error: null,
      refetch: mocks.groupRefetch,
    });

    mocks.useExpense.mockReset();
    mocks.useExpense.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
      error: null,
      refetch: mocks.expenseRefetch,
    });

    mocks.useCreateExpense.mockReset();
    mocks.useCreateExpense.mockReturnValue({ mutateAsync: mocks.createMutate });
    mocks.useUpdateExpense.mockReset();
    mocks.useUpdateExpense.mockReturnValue({ mutateAsync: mocks.updateMutate });
  });

  it('shows an ErrorCard with Retry when the initial group load fails', async () => {
    const user = userEvent.setup();
    mocks.useGroup.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('Group failed'),
      refetch: mocks.groupRefetch,
    });
    renderPage('/groups/g1/expenses/new');

    expect(screen.getByText('Group failed')).toBeInTheDocument();
    expect(screen.queryByLabelText('Description')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mocks.groupRefetch).toHaveBeenCalledTimes(1);
  });

  it('shows an ErrorCard when the edit load fails without a cached expense', async () => {
    const user = userEvent.setup();
    mocks.useExpense.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('Expense failed'),
      refetch: mocks.expenseRefetch,
    });
    renderPage('/groups/g1/expenses/e1/edit');

    expect(screen.getByText('Expense failed')).toBeInTheDocument();
    expect(screen.queryByLabelText('Description')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mocks.expenseRefetch).toHaveBeenCalledTimes(1);
  });

  it('keeps rendering the cached create form when a background refetch fails', () => {
    mocks.useGroup.mockReturnValue({
      data: GROUP,
      isPending: false,
      isError: true,
      error: new Error('Group refetch failed'),
      refetch: mocks.groupRefetch,
    });
    renderPage('/groups/g1/expenses/new');

    expect(screen.getByLabelText('Description')).toBeInTheDocument();
    expect(screen.queryByText('Group refetch failed')).not.toBeInTheDocument();
  });

  it('keeps rendering the cached edit form when a background refetch fails', () => {
    mocks.useGroup.mockReturnValue({
      data: GROUP,
      isPending: false,
      isError: true,
      error: new Error('Group refetch failed'),
      refetch: mocks.groupRefetch,
    });
    mocks.useExpense.mockReturnValue({
      data: EXPENSE,
      isPending: false,
      isError: true,
      error: new Error('Expense refetch failed'),
      refetch: mocks.expenseRefetch,
    });
    renderPage('/groups/g1/expenses/e1/edit');

    expect(screen.getByLabelText('Description')).toHaveValue('Dinner');
    expect(
      screen.queryByText('Expense refetch failed'),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  it('creates an expense and navigates back to the group with a toast state', async () => {
    const user = userEvent.setup();
    renderPage('/groups/g1/expenses/new');
    await fillCreateForm(user);

    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    await waitFor(() =>
      expect(mocks.createMutate).toHaveBeenCalledWith({
        description: 'Dinner',
        amountPaise: 120000,
        category: null,
        paidBy: 'u1',
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/),
        splitType: 'equal',
        participants: [{ user: 'u1' }, { user: 'u2' }],
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Group page' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Expense added')).toBeInTheDocument();
  });

  it('hydrates, updates an expense and navigates with the edit toast', async () => {
    const user = userEvent.setup();
    mocks.useExpense.mockReturnValue({
      data: EXPENSE,
      isPending: false,
      isError: false,
      error: null,
      refetch: mocks.expenseRefetch,
    });
    renderPage('/groups/g1/expenses/e1/edit');

    expect(screen.getByLabelText('Description')).toHaveValue('Dinner');
    expect(screen.getByLabelText(/Amount/)).toHaveValue('1200');
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-14');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(mocks.updateMutate).toHaveBeenCalledWith({
        expenseId: 'e1',
        input: expect.objectContaining({
          description: 'Dinner',
          amountPaise: 120000,
          category: 'food',
        }),
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Group page' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Expense updated')).toBeInTheDocument();
  });

  it('cancels back to the group without submitting', async () => {
    const user = userEvent.setup();
    renderPage('/groups/g1/expenses/new');

    await user.click(screen.getByRole('link', { name: 'Cancel' }));

    expect(
      screen.getByRole('heading', { name: 'Group page' }),
    ).toBeInTheDocument();
    expect(mocks.createMutate).not.toHaveBeenCalled();
  });

  it('disables Cancel while submitting and still navigates when the submit succeeds', async () => {
    const user = userEvent.setup();
    let resolveCreate;
    mocks.createMutate.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    renderPage('/groups/g1/expenses/new');
    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    const cancel = screen.getByRole('link', { name: 'Cancel' });
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    expect(cancel).toHaveAttribute('tabindex', '-1');

    await user.click(cancel);
    expect(screen.getByLabelText('Description')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Group page' }),
    ).not.toBeInTheDocument();

    await act(async () => {
      resolveCreate({ id: 'new-expense' });
    });
    expect(
      await screen.findByRole('heading', { name: 'Group page' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Expense added')).toBeInTheDocument();
  });

  it('does not navigate after unmount when a slow submit resolves', async () => {
    const user = userEvent.setup();
    let resolveCreate;
    mocks.createMutate.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    renderPage('/groups/g1/expenses/new');
    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    await user.click(screen.getByRole('link', { name: 'Leave page' }));
    expect(
      screen.getByRole('heading', { name: 'Group page' }),
    ).toBeInTheDocument();
    expect(screen.getByText('no toast')).toBeInTheDocument();

    await act(async () => {
      resolveCreate({ id: 'new-expense' });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      screen.getByRole('heading', { name: 'Group page' }),
    ).toBeInTheDocument();
    expect(screen.getByText('no toast')).toBeInTheDocument();
    expect(screen.queryByText('Expense added')).not.toBeInTheDocument();
  });
});
