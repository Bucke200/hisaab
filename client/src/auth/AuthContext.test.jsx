import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Login from '../pages/Login.jsx';
import Register from '../pages/Register.jsx';
import { AuthProvider } from './AuthContext.jsx';

const mocks = vi.hoisted(() => {
  const state = { unauthorizedHandler: null };
  return {
    state,
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    register: vi.fn(),
    setUnauthorizedHandler: vi.fn((handler) => {
      state.unauthorizedHandler = handler;
      return () => {
        if (state.unauthorizedHandler === handler) {
          state.unauthorizedHandler = null;
        }
      };
    }),
  };
});

vi.mock('../api/auth.js', () => ({
  getMe: mocks.getMe,
  login: mocks.login,
  logout: mocks.logout,
  register: mocks.register,
}));

vi.mock('../api/client.js', () => ({
  setUnauthorizedHandler: mocks.setUnauthorizedHandler,
}));

function renderAuthRoutes(initialEntry = '/login') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={<div>Home page</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { queryClient };
}

describe('AuthProvider session expiry', () => {
  beforeEach(() => {
    mocks.getMe.mockReset();
    mocks.login.mockReset();
    mocks.logout.mockReset();
    mocks.register.mockReset();
    mocks.setUnauthorizedHandler.mockClear();
    mocks.state.unauthorizedHandler = null;
  });

  it('clears the query cache and shows the notice when the session expires', async () => {
    mocks.getMe.mockRejectedValue({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required',
    });
    const { queryClient } = renderAuthRoutes('/login');

    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.state.unauthorizedHandler).toEqual(expect.any(Function)),
    );

    queryClient.setQueryData(['groups'], [{ id: 'g1' }]);
    act(() => {
      mocks.state.unauthorizedHandler();
    });

    expect(queryClient.getQueryData(['groups'])).toBeUndefined();
    expect(
      await screen.findByText('Session expired. Please log in again.'),
    ).toBeInTheDocument();
  });

  it('does not show a stale notice after Login -> Register -> Login', async () => {
    const user = userEvent.setup();
    mocks.getMe.mockRejectedValue({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required',
    });
    renderAuthRoutes('/login');

    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.state.unauthorizedHandler).toEqual(expect.any(Function)),
    );
    act(() => {
      mocks.state.unauthorizedHandler();
    });
    expect(
      await screen.findByText('Session expired. Please log in again.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(await screen.findByText('Create your account')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Log in' }));
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(
      screen.queryByText('Session expired. Please log in again.'),
    ).not.toBeInTheDocument();
  });
});
