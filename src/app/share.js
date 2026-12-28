// Share codes, links and file names. A link is the page's address, then "#" and the code.

import { decode, encode } from '../planet/settings.js';

export const hashOf = (settings) => `#${encodeURIComponent(encode(settings))}`;

/** Reads what stands behind the "#" of an address. Gives null if there is no planet in it. */
export function fromHash(hash) {
  const text = String(hash ?? '').replace(/^#/, '');
  try { return decode(decodeURIComponent(text)); } catch { return decode(text); }
}

/** Reads what somebody typed or pasted: a seed, a share code, or a whole link. */
export function fromText(text) {
  const tidy = String(text ?? '').trim();
  const link = /^[a-z][a-z0-9+.-]*:\/\/[^#]*(#.*)?$/i.exec(tidy);
  return link ? fromHash(link[1]) : decode(tidy);
}

/** The link to a planet, or null for a page opened from disk: nobody else could open that. */
export const linkTo = (settings, address) => (/^https?:/i.test(address) ? address.replace(/#.*$/s, '') + hashOf(settings) : null);

/** A file name that every system takes. */
export function pictureName(settings) {
  const tidy = settings.seed.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
  return `planet-${tidy || 'picture'}.png`;
}
