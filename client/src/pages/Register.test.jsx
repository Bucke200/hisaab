import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client.js';
import Register from './Register.jsx';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  register: vi.fn(),
}));

vi.mock('../auth/AuthContext.jsx', () => ({
  useAuth: mocks.useAuth,
}));

function renderRegister() {
  render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Register', () => {
  beforeEach(() => {
    mocks.register.mockReset();
    mocks.useAuth.mockReset();
    mocks.useAuth.mockReturnValue({
      status: 'anonymous',
      register: mocks.register,
    });
  });

  it('clears the edited field error while preserving other field errors', async () => {
    const user = userEvent.setup();
    mocks.register.mockRejectedValue(
      new ApiClientError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [
          { path: 'body.email', message: 'That email is already registered.' },
          { path: 'body.password', message: 'Use at least 8 characters.' },
        ],
      }),
    );
    renderRegister();

    await user.type(screen.getByLabelText('Name'), 'Aarav');
    await user.type(screen.getByLabelText('Email'), 'aarav@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('That email is already registered.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();

    const email = screen.getByLabelText('Email');
    await user.type(email, 'x');
    expect(
      screen.queryByText('That email is already registered.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'false');
  });

  it('clears a validation error when its input changes', async () => {
    const user = userEvent.setup();
    renderRegister();

    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Enter your name.')).toBeInTheDocument();
    expect(screen.getByText('Enter your email.')).toBeInTheDocument();
    expect(screen.getByText('Enter a password.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'A');
    expect(screen.queryByText('Enter your name.')).not.toBeInTheDocument();
    expect(screen.getByText('Enter your email.')).toBeInTheDocument();
    expect(screen.getByText('Enter a password.')).toBeInTheDocument();
  });
});
