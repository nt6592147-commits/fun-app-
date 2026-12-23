interface WhisperLogoProps {
  size?: number;
  className?: string;
}

/**
 * Whisper brand emblem: rounded speech bubble carrying subtle whisper-wave arcs
 * on the signature violet → blue → pink gradient.
 */
export function WhisperLogo({ size = 28, className = '' }: WhisperLogoProps) {
  return (
    <img
      src="/icon.svg"
      alt=""
      width={size}
      height={size}
      className={`shrink-0 select-none ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}
      aria-hidden="true"
    />
  );
}
