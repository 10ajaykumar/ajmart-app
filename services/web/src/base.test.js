import { expect, test } from 'vitest';
import { joinBase, pathOf, storageKey } from './base.js';

test('the main website has no base path', () => {
  expect(pathOf('https://shop.example/')).toBe('');
});

test('staging lives under /staging', () => {
  expect(pathOf('https://shop.example/staging/')).toBe('/staging');
});

test('API and photo addresses get the base path', () => {
  expect(joinBase('/staging', '/api/products')).toBe('/staging/api/products');
  expect(joinBase('', '/api/products')).toBe('/api/products');
});

test('full addresses and empty values stay the same', () => {
  expect(joinBase('/staging', 'https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
  expect(joinBase('/staging', undefined)).toBeUndefined();
});

test('staging and production keep separate sign-ins', () => {
  expect(storageKey('', 'ajmart.token')).toBe('ajmart.token');
  expect(storageKey('/staging', 'ajmart.token')).toBe('ajmart.token:/staging');
});
