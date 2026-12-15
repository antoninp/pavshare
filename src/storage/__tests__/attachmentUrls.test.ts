import { describe, expect, it } from 'vitest';
import { createAttachmentUrls } from '../attachmentUrls';

function setup(keep = 3) {
  const reads: string[] = [];
  const revoked: string[] = [];
  let failNext = false;
  let made = 0;
  const urls = createAttachmentUrls(
    async (id) => {
      reads.push(id);
      if (failNext) {
        failNext = false;
        throw new Error('offline');
      }
      return new Blob([id]);
    },
    {
      create: () => `blob:${++made}`,
      revoke: (url) => revoked.push(url),
    },
    keep,
  );
  return { urls, reads, revoked, failOnce: () => (failNext = true) };
}

describe('attachment URLs', () => {
  it('has a picture ready at once the second time it is shown', async () => {
    const { urls, reads } = setup();
    expect(urls.peek('a')).toBeUndefined();

    const first = await urls.acquire('a');
    urls.release('a');
    expect(urls.peek('a')?.url).toBe(first.url);
    await urls.acquire('a');
    expect(reads).toEqual(['a']);
  });

  it('fetches a picture once when two places ask for it together', async () => {
    const { urls, reads } = setup();
    const [one, two] = await Promise.all([urls.acquire('a'), urls.acquire('a')]);
    expect(one.url).toBe(two.url);
    expect(reads).toEqual(['a']);
  });

  it('tries again after a failed fetch instead of keeping the failure', async () => {
    const { urls, reads, failOnce } = setup();
    failOnce();
    await expect(urls.acquire('a')).rejects.toThrow('offline');
    expect(urls.peek('a')).toBeUndefined();
    await expect(urls.acquire('a')).resolves.toMatchObject({ url: 'blob:1' });
    expect(reads).toEqual(['a', 'a']);
  });

  it('lets go of the oldest pictures nobody is showing, never one on screen', async () => {
    const { urls, revoked } = setup(2);
    const a = await urls.acquire('a');
    const b = await urls.acquire('b');
    urls.release('b');
    const c = await urls.acquire('c');
    urls.release('c');
    await urls.acquire('d');
    urls.release('d');

    expect(revoked).toEqual([b.url, c.url]);
    expect(urls.peek('a')?.url).toBe(a.url);
    expect(urls.peek('b')).toBeUndefined();
  });
});
