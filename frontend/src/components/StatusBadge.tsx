import type { BadgeTone } from '../lib/workshops';

const TONE_CLASSES: Record<BadgeTone, string> = {
  open: 'bg-badge-open-bg text-badge-open-text',
  full: 'bg-badge-full-bg text-badge-full-text',
  closed: 'bg-badge-closed-bg text-badge-closed-text',
};

export interface StatusBadgeProps {
  label: string;
  tone: BadgeTone;
  className?: string;
}

export function StatusBadge({ label, tone, className = '' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
}
