/** The app's address, at a site's root and in a folder of it. */
import { describe, expect, it } from 'vitest';
import { siteAddress } from '../siteAddress';

describe('siteAddress', () => {
  it("is the site's own address at its root", () => {
    expect(siteAddress({ origin: 'https://example.web.app', pathname: '/' })).toBe('https://example.web.app');
  });

  it('keeps the folder the app is served from', () => {
    expect(siteAddress({ origin: 'https://example.github.io', pathname: '/pavshare/' })).toBe(
      'https://example.github.io/pavshare',
    );
    expect(siteAddress({ origin: 'https://example.github.io', pathname: '/pavshare/index.html' })).toBe(
      'https://example.github.io/pavshare',
    );
  });
});

