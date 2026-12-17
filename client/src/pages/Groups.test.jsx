import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Groups from './Groups.jsx';

const mocks = vi.hoisted(() => ({
  useGroups: vi.fn(),
}));

vi.mock('../hooks/useGroups.js', () => ({
  useGroups: mocks.useGroups,
  useCreateGroup: vi.fn(),
}));

function renderGroups() {
  return render(
    <MemoryRouter>
      <Groups />
    </MemoryRouter>,
  );
}

describe('Groups', () => {
  beforeEach(() => {
    mocks.useGroups.mockReset();
  });

  it('shows an error card with Retry when the initial load fails', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mocks.useGroups.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('Groups failed'),
      refetch,
    });
    renderGroups();

    expect(screen.getByText('Groups failed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps showing cached groups when a background refetch fails', () => {
    mocks.useGroups.mockReturnValue({
      data: [
        {
          id: 'g1',
          name: 'Goa trip',
          memberCount: 2,
          myNetPaise: 80000,
        },
      ],
      isPending: false,
      isError: true,
      error: new Error('Groups refetch failed'),
      refetch: vi.fn(),
    });
    renderGroups();

    expect(screen.getByText('Goa trip')).toBeInTheDocument();
    expect(screen.queryByText('Groups refetch failed')).not.toBeInTheDocument();
  });
});
