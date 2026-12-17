import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CreateGroupDialog from './CreateGroupDialog.jsx';

const mocks = vi.hoisted(() => ({
  useCreateGroup: vi.fn(),
}));

vi.mock('../hooks/useGroups.js', () => ({
  useCreateGroup: mocks.useCreateGroup,
}));

function CreateGroupHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open create group
      </button>
      {open && (
        <CreateGroupDialog
          open
          onClose={() => setOpen(false)}
          onCreated={() => setOpen(false)}
        />
      )}
    </div>
  );
}

describe('CreateGroupDialog', () => {
  beforeEach(() => {
    mocks.useCreateGroup.mockReset();
    mocks.useCreateGroup.mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'g1', name: 'Goa trip' }),
    });
  });

  it('focuses the name input, traps Tab in both directions, and restores focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<CreateGroupHarness />);
    const trigger = screen.getByRole('button', { name: 'Open create group' });

    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByLabelText('Group name');
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    const create = within(dialog).getByRole('button', {
      name: 'Create group',
    });

    expect(input).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(create).toHaveFocus();
    await user.tab();
    expect(input).toHaveFocus();

    await user.tab({ shift: true });
    expect(create).toHaveFocus();
    await user.tab({ shift: true });
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(input).toHaveFocus();

    await user.click(cancel);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape and restores focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<CreateGroupHarness />);
    const trigger = screen.getByRole('button', { name: 'Open create group' });

    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
