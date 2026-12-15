import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ExpenseForm from './ExpenseForm.jsx';

const GROUP = {
  id: 'g1',
  name: 'Goa trip',
  members: [
    { id: 'u1', name: 'Aarav', email: 'aarav@example.com' },
    { id: 'u2', name: 'Bhavya', email: 'bhavya@example.com' },
    { id: 'u3', name: 'Chetan', email: 'chetan@example.com' },
  ],
};

function renderForm({
  group = GROUP,
  expense = null,
  onSubmit = vi.fn().mockResolvedValue(undefined),
  submitLabel = 'Add expense',
} = {}) {
  render(
    <MemoryRouter>
      <ExpenseForm
        group={group}
        expense={expense}
        currentUserId="u1"
        cancelTo="/groups/g1"
        submitLabel={submitLabel}
        onSubmit={onSubmit}
      />
    </MemoryRouter>,
  );
  return { onSubmit };
}

describe('ExpenseForm', () => {
  it('submits an equal split with amounts converted to paise', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();

    const submit = screen.getByRole('button', { name: 'Add expense' });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText('Description'), 'Dinner');
    await user.type(screen.getByLabelText(/Amount/), '1200');
    expect(submit).toBeEnabled();
    await user.click(submit);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [input] = onSubmit.mock.calls[0];
    const { date, ...rest } = input;
    expect(rest).toEqual({
      description: 'Dinner',
      amountPaise: 120000,
      category: null,
      paidBy: 'u1',
      splitType: 'equal',
      participants: [{ user: 'u1' }, { user: 'u2' }, { user: 'u3' }],
    });
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/);
  });

  it('submits the selected category enum value', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();

    await user.type(screen.getByLabelText('Description'), 'Dinner');
    await user.type(screen.getByLabelText(/Amount/), '1200');
    const category = screen.getByLabelText('Category');
    expect(category).toHaveValue('');
    expect(screen.getByRole('option', { name: 'No category' })).toHaveValue('');
    await user.selectOptions(category, 'food');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].category).toBe('food');
  });

  it('hydrates the category in edit mode and submits null when cleared', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm({
      expense: {
        id: 'e3',
        group: 'g1',
        description: 'Cab',
        amountPaise: 90000,
        category: 'transport',
        paidBy: { id: 'u1', name: 'Aarav' },
        splitType: 'equal',
        splits: [
          {
            user: { id: 'u1', name: 'Aarav' },
            amountPaise: 30000,
            input: null,
          },
          {
            user: { id: 'u2', name: 'Bhavya' },
            amountPaise: 30000,
            input: null,
          },
          {
            user: { id: 'u3', name: 'Chetan' },
            amountPaise: 30000,
            input: null,
          },
        ],
        date: '2026-12-14T18:30:00.000Z',
        createdBy: { id: 'u1', name: 'Aarav' },
        updatedBy: null,
      },
      submitLabel: 'Save changes',
    });

    const category = screen.getByLabelText('Category');
    expect(category).toHaveValue('transport');
    expect(
      screen.getByRole('option', { name: 'Transport' }),
    ).toBeInTheDocument();

    await user.selectOptions(category, '');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].category).toBeNull();
  });

  it('exact mode disables submit until the amounts add up to the total', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Description'), 'Snacks');
    await user.type(screen.getByLabelText(/Amount/), '100');
    await user.click(screen.getByLabelText('Exact amounts'));
    await user.click(screen.getByLabelText('Chetan'));

    const submit = screen.getByRole('button', { name: 'Add expense' });
    expect(screen.getByText('₹100.00 left to assign')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/Aarav amount/), '60');
    await user.type(screen.getByLabelText(/Bhavya amount/), '40');
    expect(screen.getByText('₹0.00 left to assign')).toBeInTheDocument();
    expect(submit).toBeEnabled();
  });

  it('hydrates exact split inputs from splits[].input in edit mode', () => {
    renderForm({
      expense: {
        id: 'e1',
        group: 'g1',
        description: 'Snacks',
        amountPaise: 40000,
        paidBy: { id: 'u1', name: 'Aarav' },
        splitType: 'exact',
        splits: [
          {
            user: { id: 'u1', name: 'Aarav' },
            amountPaise: 10000,
            input: 10000,
          },
          {
            user: { id: 'u2', name: 'Bhavya' },
            amountPaise: 30000,
            input: 30000,
          },
        ],
        date: '2026-12-14T18:30:00.000Z',
        createdBy: { id: 'u1', name: 'Aarav' },
        updatedBy: null,
      },
      submitLabel: 'Save changes',
    });

    expect(screen.getByLabelText('Description')).toHaveValue('Snacks');
    expect(screen.getByLabelText(/Amount/)).toHaveValue('400');
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-14');
    expect(screen.getByLabelText('Exact amounts')).toBeChecked();
    expect(screen.getByLabelText(/Aarav amount/)).toHaveValue('100');
    expect(screen.getByLabelText(/Bhavya amount/)).toHaveValue('300');
    expect(screen.getByLabelText('Chetan')).not.toBeChecked();
    expect(screen.getByText('₹0.00 left to assign')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  it('hydrates percentage split inputs from basis points in edit mode', () => {
    renderForm({
      expense: {
        id: 'e2',
        group: 'g1',
        description: 'Hotel',
        amountPaise: 99999,
        paidBy: { id: 'u1', name: 'Aarav' },
        splitType: 'percentage',
        splits: [
          {
            user: { id: 'u1', name: 'Aarav' },
            amountPaise: 33330,
            input: 3333,
          },
          {
            user: { id: 'u2', name: 'Bhavya' },
            amountPaise: 33330,
            input: 3333,
          },
          {
            user: { id: 'u3', name: 'Chetan' },
            amountPaise: 33339,
            input: 3334,
          },
        ],
        date: '2026-12-14T18:30:00.000Z',
        createdBy: { id: 'u1', name: 'Aarav' },
        updatedBy: { id: 'u2', name: 'Bhavya' },
      },
      submitLabel: 'Save changes',
    });

    expect(screen.getByLabelText(/Amount/)).toHaveValue('999.99');
    expect(screen.getByLabelText('Percentage')).toBeChecked();
    expect(screen.getByLabelText(/Aarav percentage/)).toHaveValue('33.33');
    expect(screen.getByLabelText(/Bhavya percentage/)).toHaveValue('33.33');
    expect(screen.getByLabelText(/Chetan percentage/)).toHaveValue('33.34');
    expect(screen.getByText('0% left')).toBeInTheDocument();
  });

  it('maps server field errors after stripping the body. prefix', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Some fields are invalid',
      details: [
        { path: 'body.description', message: 'Description is too long' },
      ],
    });
    renderForm({ onSubmit });

    await user.type(screen.getByLabelText('Description'), 'Dinner');
    await user.type(screen.getByLabelText(/Amount/), '1200');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    const error = await screen.findByText('Description is too long');
    expect(error).toHaveAttribute('id', 'expense-description-error');
    expect(screen.getByLabelText('Description')).toHaveAttribute(
      'aria-describedby',
      'expense-description-error',
    );
  });
});
