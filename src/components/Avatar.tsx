import { useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');
}

const sizeClasses = {
  sm: 'w-7 h-7 text-[11px]',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
};

export function Avatar({ name, src, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClasses[size]} rounded-full object-cover border border-[#A3704C]/45 shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClasses[size]} rounded-full bg-[#364037] border border-[#A3704C]/45 text-[#F2E9DC] font-semibold font-display flex items-center justify-center shrink-0`}
    >
      {getInitials(name)}
    </div>
  );
}
