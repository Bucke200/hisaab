import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import SplitEditor, { computeSplitPreview } from './SplitEditor.jsx';

const PARTICIPANTS = [
  { id: 'u1', name: 'Aarav' },
  { id: 'u2', name: 'Bhavya' },
  { id: 'u3', name: 'Chetan' },
];

function SplitHarness({ splitType, amountPaise, participants = PARTICIPANTS }) {
  const [values, setValues] = useState({});
  const preview = computeSplitPreview({
    splitType,
    amountPaise,
    participants,
    values,
  });
  return (
    <div>
      <SplitEditor
        splitType={splitType}
        amountPaise={amountPaise}
        participants={participants}
        values={values}
        onValueChange={(userId, value) =>
          setValues((previous) => ({ ...previous, [userId]: value }))
        }
      />
      <button type="submit" disabled={!preview.valid}>
        Save expense
      </button>
    </div>
  );
}

describe('SplitEditor', () => {
  it('exact mode tracks what is left to assign and enables submit only at ₹0', async () => {
    const user = userEvent.setup();
    render(<SplitHarness splitType="exact" amountPaise={150000} />);
    const submit = screen.getByRole('button', { name: 'Save expense' });
    expect(screen.getByText('₹1,500.00 left to assign')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/Aarav amount/), '700');
    expect(screen.getByText('₹800.00 left to assign')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/Bhavya amount/), '500');
    expect(screen.getByText('₹300.00 left to assign')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/Chetan amount/), '300');
    expect(screen.getByText('₹0.00 left to assign')).toBeInTheDocument();
    expect(submit).toBeEnabled();

    await user.clear(screen.getByLabelText(/Chetan amount/));
    await user.type(screen.getByLabelText(/Chetan amount/), '400');
    expect(screen.getByText('₹100.00 over')).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it('percentage mode shows "0.01% left" for 33.33 × 3 and previews shares at 100%', async () => {
    const user = userEvent.setup();
    render(<SplitHarness splitType="percentage" amountPaise={99999} />);
    const submit = screen.getByRole('button', { name: 'Save expense' });

    const aarav = screen.getByLabelText(/Aarav percentage/);
    const bhavya = screen.getByLabelText(/Bhavya percentage/);
    const chetan = screen.getByLabelText(/Chetan percentage/);

    await user.type(aarav, '33.33');
    await user.type(bhavya, '33.33');
    await user.type(chetan, '33.33');
    expect(screen.getByText('0.01% left')).toBeInTheDocument();
    expect(submit).toBeDisabled();
    expect(screen.getAllByText('—')).toHaveLength(3);

    await user.clear(chetan);
    await user.type(chetan, '33.34');
    expect(screen.getByText('0% left')).toBeInTheDocument();
    expect(submit).toBeEnabled();
    expect(screen.getAllByText('₹333.30')).toHaveLength(2);
    expect(screen.getByText('₹333.39')).toBeInTheDocument();
  });

  it('equal mode lists the allocated shares by largest remainder', () => {
    render(<SplitHarness splitType="equal" amountPaise={10000} />);
    expect(screen.getByText('₹33.34')).toBeInTheDocument();
    expect(screen.getAllByText('₹33.33')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Save expense' })).toBeEnabled();
  });
});
