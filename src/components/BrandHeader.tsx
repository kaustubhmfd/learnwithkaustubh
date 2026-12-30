import { useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  Check,
  Compass,
  GraduationCap,
  Menu,
  Music2,
  Search,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SECTION_PATHS } from '../routing/router';
import { NavSection, NotationMode, UserPreferences } from '../theory/types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { BrandLogo } from './BrandLogo';
import { GmailBrandIcon, InstagramBrandIcon, WhatsAppIcon } from './ContactIcons';
import { PWAInstallButton } from './PWAInstallButton';

interface BrandHeaderProps {
  activeNav: NavSection | null;
  onNavigate: (section: NavSection, finderTab?: 'chords' | 'scales') => void;
  onOpenSearch: () => void;
  prefs: UserPreferences;
  muted: boolean;
  onToggleMute: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
}

const NAV_ITEMS: readonly {
  id: NavSection;
  label: string;
  icon: typeof Music2;
}[] = [
  { id: 'chords', label: 'Chord Dictionary', icon: Music2 },
  { id: 'scales', label: 'Scale Dictionary', icon: Compass },
  { id: 'finder', label: 'Find by Notes', icon: Search },
  { id: 'utilities', label: 'Music Utilities', icon: AudioWaveform },
  { id: 'courses', label: 'Courses', icon: GraduationCap },
];

const NOTATION_OPTIONS: readonly { value: NotationMode; label: string }[] = [
  { value: 'sharp', label: 'Sharp (#)' },
  { value: 'flat', label: 'Flat (♭)' },
  { value: 'both', label: 'Both' },
];

export function BrandHeader({
  activeNav,
  onNavigate,
  onOpenSearch,
  prefs,
  muted,
  onToggleMute,
  onUpdatePrefs,
}: BrandHeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  useBodyScrollLock(mobileMenuOpen);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    section: NavSection,
    closeMobile = false
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate(section);
    if (closeMobile) setMobileMenuOpen(false);
  };

  const effectiveVolume = muted ? 0 : prefs.volume;

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? 'border-b border-white/[0.1] bg-[#060608]/90 backdrop-blur-xl'
            : 'border-b border-white/[0.07] bg-[#060608]/75 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:h-[68px] sm:px-6 lg:px-8">
          {/* Left: Official Brand Logo */}
          <div className="flex min-w-0 flex-1 items-center justify-start">
            <a
              href={SECTION_PATHS.chords}
              onClick={(e) => handleLinkClick(e, 'chords')}
              aria-label="Learn With Kaustubh — Go to Chord Dictionary"
              className="group inline-flex items-center rounded-md py-1 opacity-95 transition-opacity duration-200 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            >
              <span className="hidden sm:inline-flex">
                <BrandLogo size="header" />
              </span>
              <span className="inline-flex sm:hidden">
                <BrandLogo size="mobile" />
              </span>
            </a>
          </div>

          {/* Center: 5 Main Navigation Sections (Desktop) */}
          <nav
            aria-label="Main navigation"
            className="hidden h-full items-center justify-center gap-0.5 lg:flex xl:gap-1.5"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={SECTION_PATHS[item.id]}
                  onClick={(e) => handleLinkClick(e, item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative inline-flex h-full items-center px-2.5 text-[13px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-200 focus:outline-none focus-visible:text-white xl:px-3.5 xl:text-[13.5px] ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {/* Active / Hover subtle bottom indicator */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute right-3 bottom-0 left-3 h-[2px] rounded-full transition-all duration-200 ${
                      active
                        ? 'scale-x-100 opacity-100 bg-gradient-to-r from-violet-400 via-sky-400 to-teal-400'
                        : 'scale-x-75 opacity-0 bg-white/30 group-hover:scale-x-100 group-hover:opacity-60'
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          {/* Right: Install App, Search, Settings & Mobile Menu Trigger */}
          <div className="flex flex-1 items-center justify-end gap-1 sm:gap-1.5">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search chords, scales, and notes"
              title="Search (⌘K)"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-300 transition-colors duration-150 hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </button>

            <div className="relative" ref={settingsRef}>
              <button
                type="button"
                onClick={() => setSettingsOpen((open) => !open)}
                aria-label="Studio settings"
                aria-expanded={settingsOpen}
                aria-haspopup="dialog"
                title="Settings"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                  settingsOpen
                    ? 'bg-white/[0.08] text-white'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Settings
                  className={`h-[18px] w-[18px] transition-transform duration-200 ${
                    settingsOpen ? 'rotate-45' : ''
                  }`}
                  strokeWidth={1.8}
                />
              </button>

              {settingsOpen && (
                <div
                  role="dialog"
                  aria-label="Display and audio settings"
                  className="lwk-popover-in fixed right-4 left-4 top-[72px] z-50 rounded-xl border border-white/[0.14] bg-[#0d0f17] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.9)] sm:absolute sm:top-[calc(100%+10px)] sm:right-0 sm:left-auto sm:w-[300px]"
                >
                  <div className="mb-3.5 flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                    <span className="font-display text-sm font-semibold text-white">
                      Studio Settings
                    </span>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      aria-label="Close settings"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Notation Mode */}
                  <div className="mb-4">
                    <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-400">
                      Notation
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-black/40 p-1">
                      {NOTATION_OPTIONS.map((opt) => {
                        const selected = prefs.notation === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => onUpdatePrefs({ notation: opt.value })}
                            className={`rounded-md py-1.5 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                              selected
                                ? 'bg-white/[0.12] text-white'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Master Audio */}
                  <div className="mb-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-400">
                        Master Volume
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-300">
                        {Math.round(effectiveVolume * 100)}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={onToggleMute}
                        aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        {muted || prefs.volume === 0 ? (
                          <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 text-teal-300" />
                        )}
                      </button>
                      <input
                        type="range"
                        aria-label="Master volume"
                        min={0}
                        max={1}
                        step={0.02}
                        value={effectiveVolume}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (muted && val > 0) onToggleMute();
                          onUpdatePrefs({ volume: val });
                        }}
                        className="h-1.5 flex-1 cursor-pointer accent-violet-400"
                      />
                    </div>
                  </div>

                  {/* Playback Tempo */}
                  <div className="mb-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-400">
                        Playback Tempo
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-300">
                        {prefs.tempoBpm} BPM
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Playback tempo in BPM"
                      min={60}
                      max={200}
                      step={2}
                      value={prefs.tempoBpm}
                      onChange={(e) => onUpdatePrefs({ tempoBpm: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-teal-400"
                    />
                  </div>

                  {/* Display Toggles */}
                  <div className="space-y-2 border-t border-white/[0.08] pt-3">
                    {(
                      [
                        {
                          id: 'settings-note-labels',
                          label: 'Show piano note labels',
                          checked: prefs.showNoteLabels,
                          onChange: (checked: boolean) => onUpdatePrefs({ showNoteLabels: checked }),
                        },
                        {
                          id: 'settings-key-hints',
                          label: 'Show keyboard shortcuts',
                          checked: prefs.showKeyHints,
                          onChange: (checked: boolean) => onUpdatePrefs({ showKeyHints: checked }),
                        },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        htmlFor={opt.id}
                        className="group flex cursor-pointer select-none items-center justify-between gap-3 rounded-lg border border-transparent px-2 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-white/[0.04] hover:text-white"
                      >
                        <span>{opt.label}</span>
                        <input
                          id={opt.id}
                          type="checkbox"
                          checked={opt.checked}
                          onChange={(e) => opt.onChange(e.target.checked)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-400/70 ${
                            opt.checked
                              ? 'border-violet-400 bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-[0_0_10px_rgba(139,92,246,0.35)]'
                              : 'border-white/[0.24] bg-black/50 text-transparent group-hover:border-white/[0.42]'
                          }`}
                        >
                          <Check className="h-3 w-3" strokeWidth={2.8} />
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-200 transition-colors duration-150 hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {/* Restrained ambient hairline under sticky header */}
        <div
          aria-hidden="true"
          className="pointer-events-none h-px w-full bg-gradient-to-r from-transparent via-violet-500/20 to-transparent"
        />
      </header>

      {/* Mobile Slide-Out Navigation Panel */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="lwk-fade-in fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="lwk-drawer-in relative z-10 flex h-full w-[300px] max-w-[85vw] flex-col border-l border-white/[0.1] bg-[#08090e]">
            {/* Drawer Header */}
            <div className="flex h-16 items-center justify-between border-b border-white/[0.07] px-5">
              <a
                href={SECTION_PATHS.chords}
                onClick={(e) => handleLinkClick(e, 'chords', true)}
                aria-label="Learn With Kaustubh"
                className="inline-flex items-center"
              >
                <BrandLogo size="mobile" />
              </a>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-5 w-5" strokeWidth={1.8} />
              </button>
            </div>

            {/* Mobile Search Shortcut */}
            <div className="px-4 pt-4 pb-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSearch();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3.5 text-sm text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-white"
              >
                <Search className="h-4 w-4 text-zinc-400" />
                <span>Search chords, scales, notes</span>
              </button>
            </div>

            {/* Main Navigation Links */}
            <nav aria-label="Mobile navigation" className="flex-1 space-y-1 overflow-y-auto px-4 py-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <a
                    key={item.id}
                    href={SECTION_PATHS[item.id]}
                    onClick={(e) => handleLinkClick(e, item.id, true)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[48px] w-full items-center justify-between rounded-lg px-3.5 text-[15px] font-medium transition-colors duration-150 ${
                      active
                        ? 'border border-white/[0.1] bg-gradient-to-r from-violet-500/[0.14] via-sky-500/[0.08] to-transparent text-white'
                        : 'border border-transparent text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3.5">
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? 'text-teal-300' : 'text-zinc-500'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-violet-400 to-teal-300"
                      />
                    )}
                  </a>
                );
              })}
              <div className="pt-3 empty:hidden">
                <PWAInstallButton variant="drawer" />
              </div>
            </nav>

            {/* Mobile Drawer Contact Details */}
            <div className="border-t border-white/[0.07] px-5 py-4">
              <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">
                Contact
              </div>
              <div className="space-y-2.5 text-[13px]">
                <a
                  href="https://wa.me/919196100886"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[38px] items-center gap-3 text-zinc-300 transition-colors hover:text-white"
                >
                  <WhatsAppIcon className="h-[18px] w-[18px] shrink-0" />
                  <span className="font-mono tabular-nums">+91 9196 100886</span>
                </a>
                <a
                  href="https://www.instagram.com/itskaustubh.wav/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[38px] items-center gap-3 text-zinc-300 transition-colors hover:text-white"
                >
                  <InstagramBrandIcon className="h-[18px] w-[18px] shrink-0" />
                  <span>@itskaustubh.wav</span>
                </a>
                <a
                  href="mailto:official.kaustubhs@gmail.com"
                  className="flex min-h-[38px] items-center gap-3 text-zinc-300 transition-colors hover:text-white"
                >
                  <GmailBrandIcon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">official.kaustubhs@gmail.com</span>
                </a>
              </div>
              <p className="mt-4 text-[11px] text-zinc-500">For musicians, by a musician.</p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
