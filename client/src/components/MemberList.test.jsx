import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MemberList from './MemberList.jsx';

const MEMBERS = [
  { id: 'u1', name: 'Aarav', email: 'aarav@example.com' },
  { id: 'u2', name: 'Bhavya', email: 'bhavya@example.com' },
  { id: 'u3', name: 'Chetan', email: 'chetan@example.com' },
];

function renderMemberList(overrides = {}) {
  const onToast = vi.fn();
  const onSelfRemoved = vi.fn();
  const removeMember = {
    mutateAsync: vi.fn().mockResolvedValue({ id: 'g1', members: [] }),
  };
  render(
    <MemberList
      members={MEMBERS}
      createdById="u1"
      currentUserId="u1"
      nets={{ u1: 0, u2: 0, u3: 0 }}
      removeMember={removeMember}
      onToast={onToast}
      onSelfRemoved={onSelfRemoved}
      {...overrides}
    />,
  );
  return {
    onToast,
    onSelfRemoved,
    removeMember: overrides.removeMember ?? removeMember,
  };
}

function rowFor(name) {
  return screen.getByText(name).closest('li');
}

describe('MemberList', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows an empty state when there are no members', () => {
    render(<MemberList members={[]} />);
    expect(screen.getByText('No members yet.')).toBeInTheDocument();
  });

  it('shows a Creator badge and disables Remove for the creator', () => {
    renderMemberList();

    const creatorRow = rowFor('Aarav');
    expect(within(creatorRow).getByText('Creator')).toBeInTheDocument();
    expect(
      within(creatorRow).getByRole('button', { name: 'Remove' }),
    ).toBeDisabled();
    expect(
      within(creatorRow).getByText('The group creator cannot be removed.'),
    ).toBeInTheDocument();

    const otherRow = rowFor('Bhavya');
    expect(within(otherRow).queryByText('Creator')).not.toBeInTheDocument();
    expect(
      within(otherRow).getByRole('button', { name: 'Remove' }),
    ).toBeEnabled();
  });

  it('shows a balance hint and disables Remove when a member has a non-zero net', () => {
    renderMemberList({
      nets: { u1: 0, u2: 30000, u3: -90000 },
    });

    const owedRow = rowFor('Bhavya');
    expect(
      within(owedRow).getByRole('button', { name: 'Remove' }),
    ).toBeDisabled();
    expect(
      within(owedRow).getByText('Is owed ₹300.00; settle up before removing.'),
    ).toBeInTheDocument();

    const owesRow = rowFor('Chetan');
    expect(
      within(owesRow).getByRole('button', { name: 'Remove' }),
    ).toBeDisabled();
    expect(
      within(owesRow).getByText('Owes ₹900.00; settle up before removing.'),
    ).toBeInTheDocument();
  });

  it('disables Remove while balances are loading or unavailable', () => {
    const { rerender } = render(
      <MemberList
        members={MEMBERS}
        createdById="u1"
        currentUserId="u1"
        nets={{}}
        balancesPending
      />,
    );
    expect(
      within(rowFor('Bhavya')).getByRole('button', { name: 'Remove' }),
    ).toBeDisabled();
    expect(
      within(rowFor('Bhavya')).getByText('Checking balances…'),
    ).toBeInTheDocument();

    rerender(
      <MemberList
        members={MEMBERS}
        createdById="u1"
        currentUserId="u1"
        nets={{}}
        balancesError
      />,
    );
    expect(
      within(rowFor('Bhavya')).getByRole('button', { name: 'Remove' }),
    ).toBeDisabled();
    expect(
      within(rowFor('Bhavya')).getByText(/Balances are unavailable/),
    ).toBeInTheDocument();
  });

  it('confirms and removes a zero-net member, then toasts Member removed', async () => {
    const user = userEvent.setup();
    const { onToast, onSelfRemoved, removeMember } = renderMemberList();

    await user.click(
      within(rowFor('Bhavya')).getByRole('button', { name: 'Remove' }),
    );
    let dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Remove member?');
    expect(dialog).toHaveTextContent(
      'Remove Bhavya from the group? They will lose access to the group.',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(removeMember.mutateAsync).not.toHaveBeenCalled();

    await user.click(
      within(rowFor('Bhavya')).getByRole('button', { name: 'Remove' }),
    );
    dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(removeMember.mutateAsync).toHaveBeenCalledWith('u2'),
    );
    expect(onToast).toHaveBeenCalledWith('Member removed');
    expect(onSelfRemoved).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('calls onSelfRemoved instead of toasting when removing yourself', async () => {
    const user = userEvent.setup();
    const { onToast, onSelfRemoved, removeMember } = renderMemberList({
      currentUserId: 'u2',
    });

    await user.click(
      within(rowFor('Bhavya')).getByRole('button', { name: 'Remove' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Remove Bhavya (you) from the group?');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(removeMember.mutateAsync).toHaveBeenCalledWith('u2'),
    );
    expect(onSelfRemoved).toHaveBeenCalledTimes(1);
    expect(onToast).not.toHaveBeenCalledWith('Member removed');
  });

  it('shows the server error message in an error toast when removal fails with MEMBER_HAS_HISTORY', async () => {
    const user = userEvent.setup();
    const message =
      'Member has expense or settlement history and cannot be removed';
    const { onToast } = renderMemberList({
      removeMember: {
        mutateAsync: vi.fn().mockRejectedValue(new Error(message)),
      },
    });

    await user.click(
      within(rowFor('Bhavya')).getByRole('button', { name: 'Remove' }),
    );
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Remove',
      }),
    );

    await waitFor(() => expect(onToast).toHaveBeenCalledWith(message, 'error'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
