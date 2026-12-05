import React, { useEffect, useState } from 'react';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  email?: string | null;
  className?: string;
  fallbackClassName?: string;
}

const isBrokenDefaultUrl = (value?: string | null) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  if (/^https?:\/\/picsum\.photos\//i.test(trimmed)) return true;
  return false;
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  email,
  className = 'w-10 h-10 rounded-full object-cover border border-[var(--pv-border)]',
  fallbackClassName = 'w-10 h-10 rounded-full bg-gradient-to-br from-[#2dd4bf] to-[#22d3ee] text-[#04212a] text-xs font-extrabold flex items-center justify-center',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const trimmedSrc = String(src || '').trim();
  const initial = (String(name || '').trim() || String(email || '').trim() || 'U')
    .slice(0, 1)
    .toUpperCase();

  if (!trimmedSrc || isBrokenDefaultUrl(trimmedSrc) || failed) {
    return (
      <span className={fallbackClassName} aria-label={name || email || 'Avatar'}>
        {initial}
      </span>
    );
  }

  return (
    <img
      src={trimmedSrc}
      alt={name || email || 'Avatar'}
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
