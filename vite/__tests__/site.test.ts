import { describe, expect, it } from 'vitest';
import { withName } from '../site';

const HTML = `<head>
    <meta name="apple-mobile-web-app-title" content="Pavshare" />
    <title>Pavshare</title>
</head>`;

describe('a deployment named in its own manifest', () => {
  it('names the page and the home-screen icon', () => {
    const out = withName(HTML, { name: 'Flat & Friends', short_name: 'Flat' });
    expect(out).toContain('<title>Flat &amp; Friends</title>');
    expect(out).toContain('content="Flat"');
  });

  it('uses the full name on the home screen when there is no short one', () => {
    expect(withName(HTML, { name: 'Our flat' })).toContain('content="Our flat"');
  });

  it('leaves the page alone without a name', () => {
    expect(withName(HTML, {})).toBe(HTML);
  });
});
