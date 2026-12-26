import { describe, expect, it } from 'vitest';
import { estimate } from './pricing.js';
import { errorText, money } from './api.js';

describe('estimate', () => {
  it('charges ₹99 shipping under ₹4,999 and adds 18% GST', () => {
    expect(estimate(179900)).toEqual({ subtotalCents: 179900, shippingCents: 9900, taxCents: 32382, totalCents: 222182 });
  });
  it('ships free from ₹4,999 and for an empty cart', () => {
    expect(estimate(499900).shippingCents).toBe(0);
    expect(estimate(0).totalCents).toBe(0);
  });
});

describe('errorText', () => {
  it('reads both error shapes an API may return', () => {
    expect(errorText({ errors: ['Nope.'] }, 400)).toBe('Nope.');
    expect(errorText({ detail: ['A', 'B'] }, 400)).toBe('A B');
    expect(errorText({ detail: [{ msg: 'Field required' }] }, 422)).toBe('Field required');
    expect(errorText(null, 502)).toMatch(/not available/);
  });
});

describe('money', () => {
  it('shows Indian rupees with Indian digit grouping', () => {
    expect(money(12999000)).toBe('₹1,29,990');
    expect(money(222182)).toBe('₹2,221.82');
    expect(money(0)).toBe('₹0');
  });
});
