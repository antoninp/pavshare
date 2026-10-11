/** How people are named to each other. */

import type { UserProfile } from './types';

export function firstName(user: Pick<UserProfile, 'displayName' | 'email'>): string {
  const first = user.displayName?.trim().split(/\s+/)[0];
  return first || user.email;
}
