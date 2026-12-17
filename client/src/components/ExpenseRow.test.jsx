import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ExpenseRow from './ExpenseRow.jsx';

function makeExpense(overrides = {}) {
  return {
    id: 'e1',
    description: 'Goa resort',
    category: null,
    amountPaise: 400000,
    paidBy: { id: 'u1', name: 'Aarav' },
    splits: [
      { user: { id: 'u1', name: 'Aarav' }, amountPaise: 100000 },
      { user: { id: 'u2', name: 'Bhavya' }, amountPaise: 100000 },
      { user: { id: 'u3', name: 'Chitra' }, amountPaise: 100000 },
      { user: { id: 'u4', name: 'Dev' }, amountPaise: 100000 },
    ],
    date: '2026-12-14T18:30:00.000Z',
    updatedBy: null,
    ...overrides,
  };
}

function renderRow(expenseOverrides = {}, props = {}) {
  const expense = makeExpense(expenseOverrides);
  const onDelete = vi.fn();
  render(
    <MemoryRouter>
      <ul>
        <ExpenseRow
          groupId="g1"
          expense={expense}
          currentUserId="u1"
          onDelete={onDelete}
          {...props}
        />
      </ul>
    </MemoryRouter>,
  );
  return { expense, onDelete, row: screen.getByRole('listitem') };
}

describe('ExpenseRow', () => {
  it('shows payer metadata and the amount the payer is owed for a shared expense', () => {
    const { row } = renderRow();

    expect(row).toHaveClass(
      'flex',
      'items-start',
      'justify-between',
      'gap-3',
      'px-4',
      'py-3',
    );
    const metadata = within(row).getByText(
      '14 Dec 2026 · You paid ₹4,000.00 · Your share ₹1,000.00',
    );
    expect(metadata).toHaveClass('mt-0.5', 'text-xs', 'text-slate-500');
    expect(metadata.parentElement).toHaveClass('min-w-0', 'flex-1');
    expect(
      within(row).getByText('You are owed ₹3,000.00 for this'),
    ).toHaveClass('text-emerald-700');
    expect(within(row).getByText('₹4,000.00')).toHaveClass('font-semibold');
  });

  it('shows who paid and what a non-payer participant owes', () => {
    const { row } = renderRow({
      paidBy: { id: 'u2', name: 'Aarav' },
    });

    expect(
      within(row).getByText(
        '14 Dec 2026 · Aarav paid ₹4,000.00 · Your share ₹1,000.00',
      ),
    ).toBeInTheDocument();
    expect(within(row).getByText('You owe ₹1,000.00 for this')).toHaveClass(
      'text-red-700',
    );
  });

  it('shows the full amount owed when the payer is not in the split', () => {
    const { row } = renderRow({
      paidBy: { id: 'u1', name: 'Aarav' },
      splits: [
        { user: { id: 'u2', name: 'Bhavya' }, amountPaise: 200000 },
        { user: { id: 'u3', name: 'Chitra' }, amountPaise: 200000 },
      ],
    });

    expect(
      within(row).getByText('14 Dec 2026 · You paid ₹4,000.00 · Not in split'),
    ).toBeInTheDocument();
    expect(
      within(row).getByText('You are owed ₹4,000.00 for this'),
    ).toHaveClass('text-emerald-700');
  });

  it('shows no balance change when a non-payer is not in the split', () => {
    const { row } = renderRow({
      paidBy: { id: 'u2', name: 'Aarav' },
      splits: [
        { user: { id: 'u2', name: 'Aarav' }, amountPaise: 200000 },
        { user: { id: 'u3', name: 'Chitra' }, amountPaise: 200000 },
      ],
    });

    expect(
      within(row).getByText(
        '14 Dec 2026 · Aarav paid ₹4,000.00 · Not in split',
      ),
    ).toBeInTheDocument();
    expect(within(row).getByText('No balance change')).toHaveClass(
      'text-slate-600',
    );
  });

  it('shows no balance change when the payer covers a solo expense', () => {
    const { row } = renderRow({
      splits: [{ user: { id: 'u1', name: 'Aarav' }, amountPaise: 400000 }],
    });

    expect(
      within(row).getByText(
        '14 Dec 2026 · You paid ₹4,000.00 · Your share ₹4,000.00',
      ),
    ).toBeInTheDocument();
    expect(within(row).getByText('No balance change')).toHaveClass(
      'text-slate-600',
    );
  });

  it('shows a zero share and no balance change for a 0-paisa rounded participant share', () => {
    const { row } = renderRow({
      amountPaise: 1,
      paidBy: { id: 'u2', name: 'Aarav' },
      splits: [
        { user: { id: 'u2', name: 'Aarav' }, amountPaise: 1 },
        { user: { id: 'u1', name: 'Bhavya' }, amountPaise: 0 },
      ],
    });

    expect(
      within(row).getByText(
        '14 Dec 2026 · Aarav paid ₹0.01 · Your share ₹0.00',
      ),
    ).toBeInTheDocument();
    expect(within(row).getByText('No balance change')).toHaveClass(
      'text-slate-600',
    );
  });

  it('shows the category badge only when the category is set', () => {
    const { row: uncategorised } = renderRow();

    expect(
      within(uncategorised).queryByText('Food & drink'),
    ).not.toBeInTheDocument();
  });

  it('shows the category badge label for a known category', () => {
    const { row } = renderRow({ category: 'food' });

    expect(within(row).getByText('Food & drink')).toBeInTheDocument();
  });

  it('shows edited by when updatedBy is present and hides it otherwise', () => {
    const { row } = renderRow({
      updatedBy: { id: 'u2', name: 'Bhavya' },
    });

    expect(within(row).getByText('edited by Bhavya')).toBeInTheDocument();
  });

  it('hides edited by when updatedBy is null', () => {
    const { row } = renderRow();

    expect(within(row).queryByText(/^edited by/)).not.toBeInTheDocument();
  });

  it('links to the edit page and passes the expense to onDelete', async () => {
    const user = userEvent.setup();
    const { expense, onDelete, row } = renderRow();

    const editLink = within(row).getByRole('link', { name: 'Edit' });
    expect(editLink).toHaveAttribute('href', '/groups/g1/expenses/e1/edit');

    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(expense);
  });

  it('matches payer and split user ids when they are strings', () => {
    const { row } = renderRow({
      paidBy: 'u1',
      splits: [
        { user: 'u1', amountPaise: 100000 },
        { user: 'u2', amountPaise: 300000 },
      ],
    });

    expect(
      within(row).getByText(
        '14 Dec 2026 · You paid ₹4,000.00 · Your share ₹1,000.00',
      ),
    ).toBeInTheDocument();
    expect(
      within(row).getByText('You are owed ₹3,000.00 for this'),
    ).toHaveClass('text-emerald-700');
  });

  it('matches a string payer id for a non-payer participant', () => {
    const { row } = renderRow({
      paidBy: 'u2',
      splits: [{ user: 'u1', amountPaise: 50000 }],
    });

    expect(
      within(row).getByText(
        '14 Dec 2026 · Unknown paid ₹4,000.00 · Your share ₹500.00',
      ),
    ).toBeInTheDocument();
    expect(within(row).getByText('You owe ₹500.00 for this')).toHaveClass(
      'text-red-700',
    );
  });
});
