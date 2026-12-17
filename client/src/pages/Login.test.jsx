import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client.js';
import Login from './Login.jsx';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  login: vi.fn(),
  clearSessionExpired: vi.fn(),
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: mocks.useAuth,
}));

function renderLogin() {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Login', () => {
  beforeEach(() => {
    mocks.login.mockReset();
    mocks.clearSessionExpired.mockReset();
    mocks.useAuth.mockReset();
    mocks.useAuth.mockReturnValue({
      status: 'anonymous',
      login: mocks.login,
      sessionExpired: false,
      clearSessionExpired: mocks.clearSessionExpired,
    });
  });

  it('clears the edited field error while preserving other field errors', async () => {
    const user = userEvent.setup();
    mocks.login.mockRejectedValue(
      new ApiClientError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [
          { path: 'body.email', message: 'Enter a valid email address.' },
          { path: 'body.password', message: 'Password is too short.' },
        ],
      }),
    );
    renderLogin();

    await user.type(screen.getByLabelText('Email'), 'aarav@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Password is too short.')).toBeInTheDocument();

    const email = screen.getByLabelText('Email');
    await user.type(email, 'x');
    expect(
      screen.queryByText('Enter a valid email address.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Password is too short.')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'false');
  });

  it('clears the form error when a field changes', async () => {
    const user = userEvent.setup();
    mocks.login.mockRejectedValue(
      new ApiClientError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      }),
    );
    renderLogin();

    await user.type(screen.getByLabelText('Email'), 'aarav@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(
      await screen.findByText('Invalid email or password.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Password'), 'x');
    expect(
      screen.queryByText('Invalid email or password.'),
    ).not.toBeInTheDocument();
  });
});
