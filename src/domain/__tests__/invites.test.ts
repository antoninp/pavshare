/** Invite links: their codes, how long they last, which are still open, and the message that carries one. */
import { describe, expect, it } from 'vitest';
import { inviteExpiry, inviteLink, inviteMessage, newInviteCode, openInvites } from '../invites';
import type { Invite } from '../types';

const invite = (over: Partial<Invite>): Invite => ({
  code: 'code',
  roomId: 'room-a',
  createdBy: 'manager',
  expiresAt: '2026-12-27T00:00:00.000Z',
  ...over,
});

describe('newInviteCode', () => {
  it('is long enough not to be guessed, and safe in an address', () => {
    const code = newInviteCode();
    expect(code).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(newInviteCode()).not.toBe(code);
  });

  it('comes from the random bytes it is given', () => {
    expect(newInviteCode((bytes) => bytes.fill(255))).toBe('________________________');
  });
});

describe('inviteExpiry', () => {
  it('is a week on', () => {
    expect(inviteExpiry(new Date('2026-12-20T05:00:00Z'))).toBe('2026-12-27T05:00:00.000Z');
  });
});

describe('openInvites', () => {
  const now = new Date('2026-12-21T00:00:00Z');

  it("lists a room's invites that are still in date, the one lasting longest first", () => {
    const invites = [
      invite({ code: 'old', expiresAt: '2026-12-20T00:00:00.000Z' }),
      invite({ code: 'sooner', expiresAt: '2026-12-24T00:00:00.000Z' }),
      invite({ code: 'later', expiresAt: '2026-12-27T00:00:00.000Z' }),
      invite({ code: 'other-room', roomId: 'room-b' }),
    ];
    expect(openInvites(invites, 'room-a', now).map((i) => i.code)).toEqual(['later', 'sooner']);
  });
});

describe('inviteLink', () => {
  it('opens the join page of the app, wherever it is served', () => {
    expect(inviteLink('https://example.web.app', 'abc_-1')).toBe('https://example.web.app/#/join/abc_-1');
    expect(inviteLink('https://example.github.io/pavshare', 'abc')).toBe('https://example.github.io/pavshare/#/join/abc');
  });
});

describe('inviteMessage', () => {
  it('says where the link leads and until when it works', () => {
    expect(
      inviteMessage({ place: 'the bills for A & B Example Street', link: 'https://example.web.app/#/join/abc', until: '27 Dec 2026' }),
    ).toBe(
      'Here is your link to the bills for A & B Example Street: https://example.web.app/#/join/abc\n' +
        'Sign up with it by 27 Dec 2026 and you will go straight into your room.',
    );
  });
});
