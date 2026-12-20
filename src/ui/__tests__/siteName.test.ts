/** The name screens fall back on before the household's own can be read. */
import { describe, expect, it } from 'vitest';
import { siteName } from '../siteName';

const head = (content: string | null) => ({
  querySelector: () => (content === null ? null : ({ content } as HTMLMetaElement)),
}) as unknown as Pick<ParentNode, 'querySelector'>;

describe('siteName', () => {
  it("is the deployment's short name from the page's head", () => {
    expect(siteName(head('Bill Split'))).toBe('Bill Split');
  });

  it('is the app\'s own name when the page names nothing', () => {
    expect(siteName(head(null))).toBe('Pavshare');
    expect(siteName(head('  '))).toBe('Pavshare');
  });
});
