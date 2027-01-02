import React from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  AudioWaveform,
  Compass,
  Gamepad2,
  GraduationCap,
  Music2,
  Search,
} from 'lucide-react';
import { SECTION_PATHS } from '../routing/router';
import { NavSection } from '../types/theory';

interface NotFoundViewProps {
  requestedPath: string;
  onNavigate: (section: NavSection) => void;
}

const APPROVED_DESTINATIONS: readonly {
  id: NavSection;
  label: string;
  description: string;
  href: string;
  icon: typeof Music2;
}[] = [
  {
    id: 'courses',
    label: 'Courses',
    description: 'Live online piano programs with Kaustubh',
    href: SECTION_PATHS.courses,
    icon: GraduationCap,
  },
  {
    id: 'chords',
    label: 'Chord Dictionary',
    description: 'Formulas, inversions, and audio playback',
    href: SECTION_PATHS.chords,
    icon: Music2,
  },
  {
    id: 'scales',
    label: 'Scale Dictionary',
    description: 'Modes, intervals, and derived chords',
    href: SECTION_PATHS.scales,
    icon: Compass,
  },
  {
    id: 'finder',
    label: 'Find by Notes',
    description: 'Identify chords and scales from notes',
    href: SECTION_PATHS.finder,
    icon: Search,
  },
  {
    id: 'utilities',
    label: 'Music Utilities',
    description: 'Key, BPM, Time Signature, and Stem Separator',
    href: SECTION_PATHS.utilities,
    icon: AudioWaveform,
  },
  {
    id: 'games',
    label: 'Mini Games',
    description: '5 ear training, key finding, and chord games',
    href: SECTION_PATHS.games,
    icon: Gamepad2,
  },
];

export const NotFoundView: React.FC<NotFoundViewProps> = ({ requestedPath, onNavigate }) => {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="mx-auto max-w-4xl py-8 sm:py-14 lg:py-16"
    >
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#08090f] px-6 py-10 text-center sm:px-10 sm:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(50% 80% at 15% 15%, rgba(124, 58, 237, 0.2), transparent 65%), radial-gradient(50% 80% at 85% 85%, rgba(20, 184, 166, 0.16), transparent 65%)',
          }}
        />

        <div className="relative">
          <p className="font-mono text-sm font-semibold tracking-[0.2em] text-teal-300 tabular-nums">
            404
          </p>
          <h1
            id="not-found-heading"
            className="mt-3 font-display text-3xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-4xl"
          >
            This page doesn&apos;t exist
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
            We couldn&apos;t find{' '}
            <code className="rounded-md border border-white/[0.1] bg-black/50 px-2 py-0.5 font-mono text-xs text-zinc-200">
              {requestedPath}
            </code>
            . Please choose one of the available sections below.
          </p>

          <div className="mt-7 flex justify-center">
            <a
              href={SECTION_PATHS.courses}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('courses');
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-[#060608] transition-colors hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Courses
            </a>
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {APPROVED_DESTINATIONS.map((dest) => {
          const Icon = dest.icon;
          return (
            <a
              key={dest.id}
              href={dest.href}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(dest.id);
              }}
              className="group flex h-full flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#0b0c12] p-5 transition-colors hover:border-white/[0.22]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04]">
                  <Icon className="h-4 w-4 text-teal-300" strokeWidth={1.8} />
                </div>
                <ArrowUpRight className="h-4 w-4 text-zinc-500 transition-colors group-hover:text-white" />
              </div>
              <div className="mt-4">
                <h2 className="font-display text-base font-semibold text-white">{dest.label}</h2>
                <p className="mt-1 text-xs text-zinc-400">{dest.description}</p>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
};
