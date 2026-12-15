/** Pictures already fetched, kept for as long as the app is open. */

export type Fetched = { url: string; blob: Blob };

type Entry = {
  pending?: Promise<Fetched>;
  fetched?: Fetched;
  users: number;
};

export type AttachmentUrls = ReturnType<typeof createAttachmentUrls>;

export function createAttachmentUrls(
  read: (id: string) => Promise<Blob>,
  urls: { create: (blob: Blob) => string; revoke: (url: string) => void } = {
    create: (blob) => URL.createObjectURL(blob),
    revoke: (url) => URL.revokeObjectURL(url),
  },
  keep = 120,
) {
  const entries = new Map<string, Entry>();

  function touch(id: string, entry: Entry) {
    entries.delete(id);
    entries.set(id, entry);
  }

  function trim() {
    let extra = [...entries.values()].filter((entry) => entry.fetched).length - keep;
    for (const [id, entry] of entries) {
      if (extra <= 0) break;
      if (!entry.fetched || entry.users > 0) continue;
      urls.revoke(entry.fetched.url);
      entries.delete(id);
      extra--;
    }
  }

  return {
    peek(id: string): Fetched | undefined {
      return entries.get(id)?.fetched;
    },

    acquire(id: string): Promise<Fetched> {
      const entry = entries.get(id) ?? { users: 0 };
      entry.users++;
      touch(id, entry);
      if (entry.fetched) return Promise.resolve(entry.fetched);
      entry.pending ??= read(id).then(
        (blob) => {
          entry.fetched = { url: urls.create(blob), blob };
          entry.pending = undefined;
          trim();
          return entry.fetched;
        },
        (error: unknown) => {
          entries.delete(id);
          throw error;
        },
      );
      return entry.pending;
    },

    release(id: string) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.users = Math.max(0, entry.users - 1);
      trim();
    },
  };
}
