import { useState } from 'react';
import { isValidHttpUrl } from '../utils/moderation';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

export function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = src && isValidHttpUrl(src) && !failed ? src : '';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'H';

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={`${name} avatar`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 bg-[#EFEAF9] dark:bg-[#231A3D] ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} avatar`}
      className={`${SIZE_CLASSES[size]} rounded-full shrink-0 bg-gradient-to-br from-violet-600 to-indigo-700 text-white font-display font-semibold flex items-center justify-center select-none ${className}`}
    >
      {initials}
    </div>
  );
}
