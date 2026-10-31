import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

export interface UserAvatarProps {
  fullName: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'size-7 text-xs',
  md: 'size-9 text-xs',
  lg: 'size-11 text-sm',
};

export function extractUserInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? 'R';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

export function UserAvatar({
  fullName,
  avatarUrl,
  size = 'md',
  className,
}: UserAvatarProps): ReactElement {
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={cn(
          'shrink-0 rounded-pill border border-border/60 object-cover',
          sizeClass,
          className,
        )}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-pill border border-border/60 bg-secondary font-semibold text-secondary-foreground',
        sizeClass,
        className,
      )}
    >
      {extractUserInitials(fullName)}
    </span>
  );
}
