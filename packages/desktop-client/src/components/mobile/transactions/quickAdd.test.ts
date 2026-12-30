import { applyKeypadKey, keypadValueToInteger } from './quickAdd';

function type(keys: string) {
  return keys.split(' ').reduce((value, key) => applyKeypadKey(value, key), '');
}

describe('applyKeypadKey', () => {
  it('builds up an amount digit by digit', () => {
    expect(type('1 2 . 5')).toBe('12.5');
    expect(type('4 . 2 0')).toBe('4.20');
  });

  it('starts a fraction with a leading zero', () => {
    expect(type('. 8')).toBe('0.8');
  });

  it('ignores a second decimal point and a third decimal place', () => {
    expect(type('1 . 2 . 3 4')).toBe('1.23');
  });

  it('replaces a leading zero', () => {
    expect(type('0 0 5')).toBe('5');
  });

  it('removes the last character', () => {
    expect(type('1 2 . 5 del')).toBe('12.');
    expect(type('1 del del')).toBe('');
  });

  it('limits the whole part', () => {
    expect(type('1 2 3 4 5 6 7 8 9')).toBe('1234567');
  });

  it('ignores unknown keys', () => {
    expect(applyKeypadKey('12', 'x')).toBe('12');
  });
});

describe('keypadValueToInteger', () => {
  it('converts the typed amount to pence', () => {
    expect(keypadValueToInteger('')).toBe(0);
    expect(keypadValueToInteger('12')).toBe(1200);
    expect(keypadValueToInteger('12.')).toBe(1200);
    expect(keypadValueToInteger('12.5')).toBe(1250);
    expect(keypadValueToInteger('0.05')).toBe(5);
    expect(keypadValueToInteger('17.99')).toBe(1799);
  });
});
