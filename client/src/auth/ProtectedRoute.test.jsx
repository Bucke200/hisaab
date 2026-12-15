import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';

const { getMe, login, logout, register } = vi.hoisted(() => ({
  getMe: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
}));

vi.mock('../api/auth.js', () => ({
  getMe,
  login,
  logout,
  register,
}));

function LoginLocation() {
  const location = useLocation();
  return (
    <div data-testid="login-location">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderApp(initialEntry = '/groups/abc') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<div>Groups page</div>} />
              <Route
                path="/groups/:groupId"
                element={<div>Group detail</div>}
              />
            </Route>
            <Route path="/login" element={<LoginLocation />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    getMe.mockReset();
    login.mockReset();
    logout.mockReset();
    register.mockReset();
  });

  it('shows a spinner while /auth/me is loading', () => {
    getMe.mockReturnValue(new Promise(() => {}));
    renderApp();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('Group detail')).not.toBeInTheDocument();
  });

  it('redirects to /login?next=<path> when /auth/me returns 401', async () => {
    getMe.mockRejectedValue({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required',
    });
    renderApp('/groups/abc');
    expect(await screen.findByTestId('login-location')).toHaveTextContent(
      '/login?next=%2Fgroups%2Fabc',
    );
    expect(screen.queryByText('Group detail')).not.toBeInTheDocument();
  });

  it('renders the protected page when /auth/me returns a user', async () => {
    getMe.mockResolvedValue({
      id: '665f1c2e8b3e4a0012ab34cd',
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    renderApp('/');
    expect(await screen.findByText('Groups page')).toBeInTheDocument();
  });
});
