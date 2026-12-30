import { useState } from 'react';

interface BrandLogoProps {
  size?: 'mobile' | 'header' | 'footer';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  mobile: 'w-[94px] aspect-[25/8]',
  header: 'w-[108px] aspect-[25/8]',
  footer: 'w-[122px] aspect-[25/8]',
};

/**
 * Renders the original Learn With Kaustubh transparent PNG wordmark at exact
 * native proportions without distortion, boxes, or altering the asset.
 * The tight outer window trims only empty transparent canvas margins so the
 * wordmark sits flush and reads crisply across header and footer scales.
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
    <span
      className={`relative inline-block shrink-0 overflow-hidden align-middle ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/Duo_Logo_a6f2888f.png"
        alt="Learn With Kaustubh"
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="pointer-events-none absolute top-1/2 left-[-30.4%] h-auto w-[160%] max-w-none -translate-y-1/2 select-none object-contain"
      />
    </span>
  );
}
