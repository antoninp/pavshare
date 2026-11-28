/** Small building blocks shared by every screen. */

import type { ReactNode } from 'react';
import { monthInName } from '../../domain/stats';
import { AlertIcon, CheckCircleIcon, InfoIcon } from './icons';

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = '',
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-ink-200/80 bg-white ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2.5 border-b border-ink-100 px-4 pb-3.5 pt-4 sm:px-5">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[17px] font-semibold leading-snug text-ink-900">{title}</h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: 'bg-ink-900 text-white hover:bg-ink-800 disabled:bg-ink-300',
  secondary:
    'bg-white text-ink-900 ring-1 ring-inset ring-ink-200 hover:bg-ink-50 hover:ring-ink-300 disabled:text-ink-400',
  ghost: 'text-ink-600 hover:bg-ink-100 hover:text-ink-900 disabled:text-ink-400',
  danger: 'bg-white text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-50 disabled:text-red-300',
};

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 sm:min-h-9 ${BUTTON_STYLES[variant]} ${className}`}
    />
  );
}

export function IconButton({
  label,
  onNight = false,
  className = '',
  children,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  label: string;
  onNight?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`relative inline-flex size-11 shrink-0 items-center sm:size-10 justify-center rounded-xl transition active:scale-95 ${
        onNight
          ? 'text-wall/80 hover:bg-snow/10 hover:text-wall'
          : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-700">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-snug text-ink-500">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-ink-900 outline-none transition placeholder:text-ink-400 hover:border-ink-300 focus:border-ink-900 focus:ring-4 focus:ring-ink-900/10 disabled:bg-ink-50 disabled:text-ink-400';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'red' | 'night';
}) {
  const tones = {
    neutral: 'bg-ink-100 text-ink-600',
    green: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/20',
    amber: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    red: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20',
    night: 'bg-ink-900/[0.06] text-ink-800 ring-1 ring-inset ring-ink-900/15',
  };
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="px-4 py-10 text-center text-sm leading-relaxed text-ink-500 sm:px-5">
      {children}
    </p>
  );
}

export function Banner({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'error' | 'success';
  children: ReactNode;
}) {
  const tones = {
    info: 'bg-white text-ink-700 ring-ink-200',
    warn: 'bg-amber-50 text-amber-950 ring-amber-200',
    error: 'bg-red-50 text-red-900 ring-red-200',
    success: 'bg-emerald-50 text-emerald-950 ring-emerald-200',
  };
  const icons = {
    info: <InfoIcon className="size-5 text-ink-400" />,
    warn: <AlertIcon className="size-5 text-amber-600" />,
    error: <AlertIcon className="size-5 text-red-600" />,
    success: <CheckCircleIcon className="size-5 text-emerald-600" />,
  };
  return (
    <div className={`flex gap-3 rounded-xl px-3.5 py-3 text-sm leading-relaxed ring-1 ring-inset ${tones[tone]}`}>
      <span className="mt-px">{icons[tone]}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export { DownloadIcon } from './icons';

export function formatDate(iso: string | undefined, locale = 'en-NZ'): string {
  if (!iso) return 'not set';
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateRange(start: string | undefined, end: string | undefined, locale = 'en-NZ'): string {
  if (!start || !end) return `${formatDate(start, locale)} to ${formatDate(end, locale)}`;
  if (start.slice(0, 4) !== end.slice(0, 4)) return `${formatDate(start, locale)} to ${formatDate(end, locale)}`;
  const from = new Date(`${start}T00:00:00`);
  if (Number.isNaN(from.getTime())) return `${start} to ${end}`;
  const short = from.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  return `${short} to ${formatDate(end, locale)}`;
}

export function BillName({ label, locale = 'en-NZ' }: { label: string; locale?: string }) {
  const month = monthInName(label);
  if (!month || month.index < 0) return <>{label}</>;
  const short = new Date(2026, month.index, 1).toLocaleDateString(locale, { month: 'short' });
  if (short.toLowerCase() === month.word.toLowerCase()) return <>{label}</>;
  return (
    <span className="relative">
      {month.before}
      <span aria-hidden className="sm:hidden">
        {short}
      </span>
      <span className="max-sm:sr-only">{month.word}</span>
      {month.after}
    </span>
  );
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-xl bg-ink-100 p-1">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition sm:px-3 ${
              on
                ? 'bg-white text-ink-900 shadow-[0_1px_2px_rgba(30,34,45,0.14),0_0_0_1px_rgba(30,34,45,0.05)] dark:bg-ink-300'
                : 'text-ink-500 hover:text-ink-900'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
