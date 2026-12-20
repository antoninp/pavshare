/** A room's invite link: made, sent and stopped from the room's own sheet. */

import { useState } from 'react';
import { localDateOf } from '../../domain/dates';
import { inviteLink, inviteMessage, openInvites } from '../../domain/invites';
import type { Invite } from '../../domain/types';
import { siteAddress } from '../siteAddress';
import type { Household } from '../useHousehold';
import ShareButtons from './ShareButtons';
import { Banner, Button, formatDate } from './primitives';

export default function RoomInvite({ household, roomId }: { household: Household; roomId: string }) {
  const { backend, invites, data } = household;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const open = openInvites(invites, roomId, new Date());
  const current: Invite | undefined = open[0];

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch {
      setProblem('That did not work. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const until = current ? formatDate(localDateOf(current.expiresAt), data.settings.locale) : '';
  const place = data.settings.householdName ? `the bills for ${data.settings.householdName}` : 'our house bills';

  return (
    <section className="space-y-2 border-t border-ink-100 pt-4">
      <h3 className="text-sm font-semibold text-ink-900">Invite link</h3>
      {problem && <Banner tone="error">{problem}</Banner>}
      {current ? (
        <>
          <p className="text-xs leading-snug text-ink-500">
            Works until {until}. Whoever signs up with it goes straight into this room.
          </p>
          <ShareButtons
            message={inviteMessage({ place, link: inviteLink(siteAddress(), current.code), until })}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => Promise.all(open.map((invite) => backend!.deleteInvite(invite.code))))}
            className="py-1 text-sm font-medium text-ink-600 hover:text-ink-900"
          >
            Stop this link
          </button>
        </>
      ) : (
        <>
          <p className="text-xs leading-snug text-ink-500">
            Whoever signs up with it goes straight into this room. It works for a week.
          </p>
          <Button disabled={busy || !backend} onClick={() => void run(() => backend!.createInvite(roomId))}>
            {busy ? 'Making it…' : 'Make an invite link'}
          </Button>
        </>
      )}
    </section>
  );
}
