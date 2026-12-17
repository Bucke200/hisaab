import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ConfirmDialog from './ConfirmDialog.jsx';

function ConfirmHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open confirm
      </button>
      <ConfirmDialog
        open={open}
        title="Delete item?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={vi.fn()}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

describe('ConfirmDialog', () => {
  it('moves focus inside, traps Tab, and restores focus on close', async () => {
    const user = userEvent.setup();
    render(<ConfirmHarness />);
    const trigger = screen.getByRole('button', { name: 'Open confirm' });

    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete' });
    expect(cancel).toHaveFocus();

    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
    await user.tab({ shift: true });
    expect(cancel).toHaveFocus();

    await user.click(cancel);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape and restores focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<ConfirmHarness />);
    const trigger = screen.getByRole('button', { name: 'Open confirm' });

    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      'This cannot be undone.',
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('falls back to the main container when the trigger unmounts', async () => {
    const user = userEvent.setup();
    function UnmountingTriggerHarness() {
      const [open, setOpen] = useState(false);
      const [showTrigger, setShowTrigger] = useState(true);
      return (
        <div>
          <main tabIndex={-1} data-focus-fallback>
            Fallback content
          </main>
          {showTrigger && (
            <button type="button" onClick={() => setOpen(true)}>
              Open confirm
            </button>
          )}
          <ConfirmDialog
            open={open}
            title="Delete item?"
            message="This cannot be undone."
            onConfirm={vi.fn()}
            onCancel={() => {
              setOpen(false);
              setShowTrigger(false);
            }}
          />
        </div>
      );
    }

    render(<UnmountingTriggerHarness />);
    const trigger = screen.getByRole('button', { name: 'Open confirm' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open confirm' })).toBeNull();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('falls back to a plain main element when the trigger unmounts', async () => {
    const user = userEvent.setup();
    function PlainMainHarness() {
      const [open, setOpen] = useState(false);
      const [showTrigger, setShowTrigger] = useState(true);
      return (
        <div>
          <main tabIndex={-1}>Main content</main>
          {showTrigger && (
            <button type="button" onClick={() => setOpen(true)}>
              Open confirm
            </button>
          )}
          <ConfirmDialog
            open={open}
            title="Delete item?"
            message="This cannot be undone."
            onConfirm={vi.fn()}
            onCancel={() => {
              setOpen(false);
              setShowTrigger(false);
            }}
          />
        </div>
      );
    }

    render(<PlainMainHarness />);
    await user.click(screen.getByRole('button', { name: 'Open confirm' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('main')).toHaveFocus();
  });
});
