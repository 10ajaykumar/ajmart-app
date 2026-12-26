// Where the store lives on the website: '' for https://site/ and '/staging' for https://site/staging.
// nginx writes the path into <base href> when the container starts (BASE_PATH), so one image works everywhere.

export const pathOf = (baseUri) => new URL(baseUri).pathname.replace(/\/+$/, '');

/** Adds the base path to an address that starts with "/", such as /api/products. */
export const joinBase = (base, url) => (url && url.startsWith('/') && !url.startsWith('//') ? base + url : url);

/** Each environment keeps its own sign-in, because the browser shares its storage between all paths of a website. */
export const storageKey = (base, name) => (base ? `${name}:${base}` : name);

export const BASE = typeof document === 'undefined' ? '' : pathOf(document.baseURI);
export const withBase = (url) => joinBase(BASE, url);
