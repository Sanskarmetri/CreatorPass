import { formatDuration } from '@creatorpass/shared';

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string, mode: 'relative' | 'iso' = 'relative'): string {
  if (mode === 'iso') {
    return iso.replace('T', ' ').slice(0, 16) + ' UTC';
  }
  const date = new Date(iso);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export { formatDuration };
