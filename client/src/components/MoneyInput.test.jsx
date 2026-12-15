import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import MoneyInput from './MoneyInput.jsx';

function ControlledMoneyInput() {
  const [value, setValue] = useState('');
  return (
    <MoneyInput
      id="amount"
      label="Amount (₹)"
      value={value}
      onChange={setValue}
    />
  );
}

describe('MoneyInput', () => {
  it('shows an error for "12.345" and links it with aria-describedby', async () => {
    const user = userEvent.setup();
    render(<ControlledMoneyInput />);
    const input = screen.getByLabelText(/Amount/);
    expect(input).toHaveAttribute('inputmode', 'decimal');

    await user.type(input, '12.345');
    const error = await screen.findByText('Use at most 2 decimal places');
    expect(error).toHaveAttribute('id', 'amount-error');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'amount-error');

    await user.clear(input);
    await user.type(input, '1,200');
    expect(
      screen.queryByText('Use at most 2 decimal places'),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('shows an external error alongside a hint', () => {
    const onChange = vi.fn();
    render(
      <MoneyInput
        id="amount"
        label="Amount (₹)"
        value=""
        onChange={onChange}
        error="Amount is too large"
        hint="In rupees"
      />,
    );
    const input = screen.getByLabelText(/Amount/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute(
      'aria-describedby',
      'amount-hint amount-error',
    );
    expect(screen.getByText('Amount is too large')).toBeInTheDocument();
    expect(screen.getByText('In rupees')).toBeInTheDocument();
  });
});
