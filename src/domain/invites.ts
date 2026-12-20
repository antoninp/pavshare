/** Invite links: one per room, good for a week, that put whoever signs up with them straight into that room. */
import type { Invite } from './types';

export const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export function newInviteCode(
  random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (bytes) => crypto.getRandomValues(bytes),
): string {
  const bytes = random(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
}

export function inviteExpiry(now: Date): string {
  return new Date(now.getTime() + INVITE_DAYS * DAY_MS).toISOString();
}

export function openInvites(invites: Invite[], roomId: string, now: Date): Invite[] {
  const at = now.toISOString();
  return invites
    .filter((invite) => invite.roomId === roomId && invite.expiresAt > at)
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt));
}

export function inviteLink(siteAddress: string, code: string): string {
  return `${siteAddress}/#/join/${encodeURIComponent(code)}`;
}

export function inviteMessage({ place, link, until }: { place: string; link: string; until: string }): string {
  return `Here is your link to ${place}: ${link}\nSign up with it by ${until} and you will go straight into your room.`;
}
