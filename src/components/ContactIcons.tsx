import { useId } from 'react';

interface IconProps {
  className?: string;
}

/** Authentic WhatsApp glyph in official #25D366 brand green */
export function WhatsAppIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        fill="#25D366"
        d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.86 9.86 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.21 8.21 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.23 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.79.97-.14.16-.29.19-.54.06-.24-.12-1.04-.38-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.24-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.44.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.13.16 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.6.19 1.14.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.17-.48-.29Z"
      />
    </svg>
  );
}

/** Authentic Instagram icon in official multi-stop brand gradient */
export function InstagramBrandIcon({ className = 'h-4 w-4' }: IconProps) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id={gradId} cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="5.5" fill={`url(#${gradId})`} />
      <rect
        x="5.5"
        y="5.5"
        width="13"
        height="13"
        rx="3.75"
        stroke="#ffffff"
        strokeWidth="1.65"
      />
      <circle cx="12" cy="12" r="3.1" stroke="#ffffff" strokeWidth="1.65" />
      <circle cx="16.1" cy="7.9" r="0.95" fill="#ffffff" />
    </svg>
  );
}

/** Authentic Gmail M-envelope mark in official Google brand colors */
export function GmailBrandIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        fill="#4285F4"
        d="M3.6 19.5h2.9v-7.1L2.2 9.2v8.9c0 .77.63 1.4 1.4 1.4Z"
      />
      <path
        fill="#34A853"
        d="M17.5 19.5h2.9c.77 0 1.4-.63 1.4-1.4V9.2l-4.3 3.2v7.1Z"
      />
      <path
        fill="#FBBC04"
        d="M17.5 6.9v5.5l4.3-3.2V7.2c0-1.73-1.98-2.72-3.36-1.68l-.94.7v.68Z"
      />
      <path
        fill="#EA4335"
        d="M6.5 12.4V6.9l5.5 4.12L17.5 6.9v5.5L12 16.52 6.5 12.4Z"
      />
      <path
        fill="#C5221F"
        d="M2.2 7.2v2l4.3 3.2V6.9l-.94-.7C4.18 5.18 2.2 6.17 2.2 7.2Z"
      />
    </svg>
  );
}
