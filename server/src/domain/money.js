const RUPEES_PATTERN = /^(\d{1,7})(?:\.(\d{1,2}))?$/;
const PERCENT_PATTERN = /^(\d{1,3})(?:\.(\d{1,2}))?$/;
const MAX_PERCENT_BP = 10000;

const parseScaled = (input, pattern, label) => {
  if (typeof input !== 'string') {
    throw new Error(`${label} must be a string`);
  }
  const cleaned = input.replace(/[,\s]/g, '');
  const match = pattern.exec(cleaned);
  if (!match) {
    throw new Error(`Enter a valid ${label} with at most 2 decimal places`);
  }
  const whole = Number(match[1]);
  const fraction = (match[2] ?? '').padEnd(2, '0');
  return whole * 100 + Number(fraction);
};

export function parseRupees(input) {
  const paise = parseScaled(input, RUPEES_PATTERN, 'rupee amount');
  if (paise === 0) {
    throw new Error('Amount must be greater than 0');
  }
  return paise;
}

export function parsePercent(input) {
  const basisPoints = parseScaled(input, PERCENT_PATTERN, 'percentage');
  if (basisPoints < 1 || basisPoints > MAX_PERCENT_BP) {
    throw new Error('Percentage must be between 0.01 and 100');
  }
  return basisPoints;
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

export function formatPaise(paise) {
  return inrFormatter.format(paise / 100);
}
