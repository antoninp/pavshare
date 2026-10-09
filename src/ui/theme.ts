/** Light or dark: the phone's setting by default, or one chosen outright under Your account. */

export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'billsplit.theme';
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

export function themeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

function apply(choice: ThemeChoice): void {
  const dark = choice === 'dark' || (choice === 'system' && systemDark());
  document.documentElement.classList.toggle('theme-dark', dark);
}

export function setThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
  }
  apply(choice);
}

export function followSystemTheme(): void {
  apply(themeChoice());
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', () => {
      if (themeChoice() === 'system') apply('system');
    });
}
