import { useState } from 'react';

type EngineerAvatarProps = {
  name: string;
  photoUrl?: string | null;
  className?: string;
};

export function EngineerAvatar({ name, photoUrl, className = 'size-9' }: EngineerAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toLocaleUpperCase('vi-VN') || 'KT';

  return (
    <span
      aria-label={`Ảnh đại diện ${name}`}
      className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-white bg-[#f3e8e8] font-semibold text-[#8f1d2c] shadow-sm ${className}`}
      title={name}
    >
      {photoUrl && !imageFailed ? (
        <img alt="" className="h-full w-full object-cover" onError={() => setImageFailed(true)} src={photoUrl} />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}
