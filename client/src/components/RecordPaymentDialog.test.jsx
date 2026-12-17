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
