import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RecordPaymentDialog from './RecordPaymentDialog.jsx';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  useCreateSettlement: vi.fn(),
}));

vi.mock('../hooks/useSettlements.js', () => ({
  useCreateSettlement: mocks.useCreateSettlement,
  useDeleteSettlement: vi.fn(),
}));

const MEMBERS = [
  { user: { id: 'a', name: 'Aarav' }, netPaise: 80000 },
  { user: { id: 'd', name: 'Diya' }, netPaise: -90000 },
];

const SUGGESTION = {
  from: { id: 'd', name: 'Diya' },
  to: { id: 'a', name: 'Aarav' },
  amountPaise: 80000,
};

function renderDialog(overrides = {}) {
  const onClose = vi.fn();
  const onRecorded = vi.fn();
  render(
    <RecordPaymentDialog
      open
      groupId="g1"
      suggestion={SUGGESTION}
      members={MEMBERS}
      onClose={onClose}
      onRecorded={onRecorded}
      {...overrides}
    />,
  );
  return { onClose, onRecorded };
}

function RecordPaymentHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open record payment
      </button>
      {open && (
        <RecordPaymentDialog
          open
          groupId="g1"
          suggestion={SUGGESTION}
          members={MEMBERS}
          onClose={() => setOpen(false)}
          onRecorded={() => setOpen(false)}
        />
      )}
    </div>
  );
}

describe('RecordPaymentDialog', () => {
  beforeEach(() => {
    mocks.mutateAsync.mockReset();
    mocks.mutateAsync.mockResolvedValue({ id: 's1' });
    mocks.useCreateSettlement.mockReset();
    mocks.useCreateSettlement.mockReturnValue({
      mutateAsync: mocks.mutateAsync,
      isPending: false,
    });
  });

  it('prefills the suggestion and records a payment', async () => {
    const user = userEvent.setup();
    const { onRecorded } = renderDialog();

    expect(screen.getByLabelText('From')).toHaveValue('d');
    expect(screen.getByLabelText('To')).toHaveValue('a');
    expect(screen.getByLabelText(/Amount/)).toHaveValue('800');
    expect(screen.queryByText(/more than Diya owes/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    await waitFor(() =>
      expect(mocks.mutateAsync).toHaveBeenCalledWith({
        from: 'd',
        to: 'a',
        amountPaise: 80000,
      }),
    );
    expect(onRecorded).toHaveBeenCalledWith({ id: 's1' });
  });

  it('warns about overpayment and requires confirmation before saving', async () => {
    const user = userEvent.setup();
    const { onRecorded } = renderDialog();
    const amount = screen.getByLabelText(/Amount/);
    const submit = screen.getByRole('button', { name: 'Record payment' });

    await user.clear(amount);
    await user.type(amount, '1000');

    expect(
      screen.getByText(
        "₹100.00 more than Diya owes; Diya's balance will flip to owed.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveAttribute(
      'aria-describedby',
      'record-payment-warning',
    );
    expect(submit).toBeDisabled();

    const confirm = screen.getByLabelText(/Confirm overpayment/);
    await user.click(confirm);
    expect(submit).toBeEnabled();

    await user.type(screen.getByLabelText(/Note/), 'via UPI');
    await user.click(submit);

    await waitFor(() =>
      expect(mocks.mutateAsync).toHaveBeenCalledWith({
        from: 'd',
        to: 'a',
        amountPaise: 100000,
        note: 'via UPI',
      }),
    );
    expect(onRecorded).toHaveBeenCalledWith({ id: 's1' });
  });

  it('describes an overpayment by a creditor accurately without claiming a flip', async () => {
    const user = userEvent.setup();
    const { onRecorded } = renderDialog({
      suggestion: {
        from: { id: 'a', name: 'Aarav' },
        to: { id: 'd', name: 'Diya' },
        amountPaise: 10000,
      },
    });

    expect(
      screen.getByText(
        'Aarav is already owed ₹800.00; this payment increases what Aarav is owed to ₹900.00.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/flip to owed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/more than Aarav owes/)).not.toBeInTheDocument();

    const submit = screen.getByRole('button', { name: 'Record payment' });
    expect(submit).toBeDisabled();
    await user.click(screen.getByLabelText(/Confirm overpayment/));
    await user.click(submit);
    await waitFor(() =>
      expect(mocks.mutateAsync).toHaveBeenCalledWith({
        from: 'a',
        to: 'd',
        amountPaise: 10000,
      }),
    );
    expect(onRecorded).toHaveBeenCalledWith({ id: 's1' });
  });

  it('describes an overpayment by a member with zero balance accurately', () => {
    renderDialog({
      suggestion: {
        from: { id: 'z', name: 'Zoya' },
        to: { id: 'd', name: 'Diya' },
        amountPaise: 5000,
      },
      members: [...MEMBERS, { user: { id: 'z', name: 'Zoya' }, netPaise: 0 }],
    });

    expect(
      screen.getByText(
        "Zoya doesn't owe anything; this payment will make Zoya owed ₹50.00.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/flip to owed/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Record payment' }),
    ).toBeDisabled();
    expect(screen.getByLabelText('From')).toHaveValue('z');
    expect(screen.getByLabelText('To')).toHaveValue('d');
  });

  it('traps focus inside the dialog, wraps Tab, and restores focus on close', async () => {
    const user = userEvent.setup();
    render(<RecordPaymentHarness />);
    const trigger = screen.getByRole('button', {
      name: 'Open record payment',
    });

    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    const from = within(dialog).getByLabelText('From');
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    const submit = within(dialog).getByRole('button', {
      name: 'Record payment',
    });
    expect(from).toHaveFocus();

    await user.tab({ shift: true });
    expect(submit).toHaveFocus();

    await user.tab();
    expect(from).toHaveFocus();

    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(submit).toHaveFocus();
    await user.tab();
    expect(from).toHaveFocus();

    await user.click(cancel);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes with Escape and restores focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<RecordPaymentHarness />);
    const trigger = screen.getByRole('button', {
      name: 'Open record payment',
    });

    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
