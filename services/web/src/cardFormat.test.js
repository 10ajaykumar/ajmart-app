import { describe, expect, it } from 'vitest';
import { cardBrand, formatCardNumber, formatExpiry, isValidCardNumber } from './cardFormat.js';

describe('payment form formatting', () => {
  it('groups card digits in fours and drops other characters', () => {
    expect(formatCardNumber('4242-4242 4242424a2')).toBe('4242 4242 4242 4242');
  });
  it('stops at 16 digits', () => {
    expect(formatCardNumber('42424242424242421234')).toBe('4242 4242 4242 4242');
  });
  it('stops American Express at 15 digits', () => {
    expect(formatCardNumber('3782822463100059999')).toBe('3782 822463 10005');
  });
  it('uses 4-6-5 groups for American Express', () => {
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
  });
  it('adds the slash in the expiry date', () => {
    expect(formatExpiry('0828')).toBe('08/28');
    expect(formatExpiry('1')).toBe('1');
  });
  it('names the card network', () => {
    expect(cardBrand('4242')).toBe('Visa');
    expect(cardBrand('5555')).toBe('Mastercard');
    expect(cardBrand('6074')).toBe('RuPay');
    expect(cardBrand('9')).toBe('');
  });
  it('accepts any full-length card number and rejects short ones', () => {
    expect(isValidCardNumber('4242 4242 4242 4242')).toBe(true);
    expect(isValidCardNumber('1234 5678 9012 3456')).toBe(true);
    expect(isValidCardNumber('3782 822463 10005')).toBe(true);
    expect(isValidCardNumber('4242 4242')).toBe(false);
  });
});
