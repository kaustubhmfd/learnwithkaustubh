import React from 'react';
import { useAppData } from '../../contexts/AppDataContext';
import { SECTION_PATHS } from '../../routing/router';
import { NavSection } from '../../types/theory';
import { BrandLogo } from './BrandLogo';
import { GmailBrandIcon, InstagramBrandIcon, WhatsAppIcon } from './ContactIcons';

interface BrandFooterProps {
  activeNav: NavSection | null;
  onNavigate: (section: NavSection, finderTab?: 'chords' | 'scales') => void;
}

const TOOL_LINKS: readonly { id: NavSection; label: string }[] = [
  { id: 'courses', label: 'Courses' },
  { id: 'chords', label: 'Chord Dictionary' },
  { id: 'scales', label: 'Scale Dictionary' },
  { id: 'finder', label: 'Find by Notes' },
  { id: 'utilities', label: 'Music Utilities' },
  { id: 'games', label: 'Mini Games' },
];

export function BrandFooter({ activeNav, onNavigate }: BrandFooterProps) {
  const { coursesData } = useAppData();
  const brandContact = coursesData?.brandContact ?? null;
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, section: NavSection) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate(section);
  };
  return (
    <footer className="relative mt-auto overflow-hidden border-t border-white/[0.08] bg-[#050507]">
      {/* Subtle brand gradient hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-500/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(38% 120% at 10% 100%, rgba(20, 184, 166, 0.055), transparent 65%), radial-gradient(38% 120% at 90% 100%, rgba(124, 58, 237, 0.065), transparent 65%)',
        }}
      />

      <div className="relative mx-auto max-w-[1400px] px-4 pt-8 pb-6 sm:px-6 lg:px-8">
        {/* Balanced 3-Column Compact Grid */}
        <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-12 md:gap-6">
          {/* Brand */}
          <div className="md:col-span-4 lg:col-span-4">
            <a
              href={SECTION_PATHS.courses}
              onClick={(e) => handleLinkClick(e, 'courses')}
              aria-label="Learn With Kaustubh — Go to Courses"
              className="inline-flex items-center rounded-md opacity-95 transition-opacity hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            >
              <BrandLogo size="footer" />
            </a>
            {brandContact && (
              <p className="mt-2.5 text-[13px] font-medium text-zinc-300">
                {brandContact.tagline}
              </p>
            )}
          </div>

          {/* Explore Tools (stacked on md tablet, 2x2 compact grid on lg desktop) */}
          <div className="min-w-0 md:col-span-4 lg:col-span-4 md:justify-self-center">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Explore
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-1 lg:grid-cols-2 lg:gap-x-8">
              {TOOL_LINKS.map((link) => {
                const isActive = activeNav === link.id;
                return (
                  <li key={link.id}>
                    <a
                      href={SECTION_PATHS[link.id]}
                      onClick={(e) => handleLinkClick(e, link.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`text-[13px] whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:text-white ${
                        isActive
                          ? 'font-medium text-white'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {link.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Connect */}
          {brandContact && (
            <div className="min-w-0 md:col-span-4 lg:col-span-4 md:justify-self-end">
              <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Connect
              </h2>
              <ul className="mt-3 space-y-2 text-[13px]">
                <li>
                  <a
                    href={brandContact.whatsappBaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 text-zinc-300 transition-colors duration-150 hover:text-white"
                  >
                    <WhatsAppIcon className="h-4 w-4 shrink-0" />
                    <span className="font-mono text-[12.5px] tabular-nums">{brandContact.whatsappNumber}</span>
                  </a>
                </li>
                <li>
                  <a
                    href={brandContact.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 text-zinc-300 transition-colors duration-150 hover:text-white"
                  >
                    <InstagramBrandIcon className="h-4 w-4 shrink-0" />
                    <span>{brandContact.instagramHandle}</span>
                  </a>
                </li>
                <li>
                  <a
                    href={brandContact.emailUrl}
                    className="inline-flex max-w-full items-center gap-2.5 text-zinc-300 transition-colors duration-150 hover:text-white"
                  >
                    <GmailBrandIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{brandContact.email}</span>
                  </a>
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-7 border-t border-white/[0.06] pt-4 text-[11px] text-zinc-500">
          <span>© {new Date().getFullYear()} Learn With Kaustubh. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
