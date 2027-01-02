import { useState } from 'react';

interface BrandLogoProps {
  size?: 'mobile' | 'header' | 'footer';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  mobile: 'h-[26px] w-auto',
  header: 'h-[30px] w-auto',
  footer: 'h-[34px] w-auto',
};

/**
 * Renders the trimmed Learn With Kaustubh transparent PNG wordmark (640x180)
 * in normal document flow for crisp rendering across desktop, mobile, and offline PWA.
 */
export function BrandLogo({ size = 'header', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={`font-display font-semibold tracking-[0.14em] text-white uppercase whitespace-nowrap ${
          size === 'footer' ? 'text-base' : 'text-sm'
        } ${className}`}
      >
        Learn With Kaustubh
      </span>
    );
  }

  return (
    <img
      src="/brand-wordmark.png"
      alt="Learn With Kaustubh"
      width={640}
      height={180}
      loading="eager"
      draggable={false}
      onError={() => setFailed(true)}
      className={`block shrink-0 select-none object-contain ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}
