import type { IntegerAmount } from '@actual-app/core/shared/util';

const MAX_WHOLE_DIGITS = 7;

/**
 * Applies a keypad key to the amount being typed, which is kept as a plain
 * decimal string such as "12.5".
 */
export function applyKeypadKey(value: string, key: string): string {
  if (key === 'del') {
    return value.slice(0, -1);
  }

  const [whole, fraction] = value.split('.');

  if (key === '.') {
    return fraction === undefined ? `${whole || '0'}.` : value;
  }

  if (!/^\d$/.test(key)) {
    return value;
  }

  if (fraction !== undefined) {
    return fraction.length >= 2 ? value : value + key;
  }

  if (whole === '0') {
    return key;
  }

  return whole.length >= MAX_WHOLE_DIGITS ? value : value + key;
}

/** Converts the typed amount to an integer number of pence. */
export function keypadValueToInteger(value: string): IntegerAmount {
  const [whole = '', fraction = ''] = value.split('.');
  return (
    parseInt(whole || '0', 10) * 100 +
    parseInt(fraction.padEnd(2, '0') || '0', 10)
  );
}
