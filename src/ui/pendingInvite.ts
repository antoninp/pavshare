/** An invite link's code, kept from opening the link until its holder has signed in and joined. */
const KEY = 'pavshare.invite';

export function keepInvite(code: string): void {
  try {
    localStorage.setItem(KEY, code);
  } catch {
  }
}

export function pendingInvite(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function forgetInvite(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
  }
}
