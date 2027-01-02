import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Database,
  FileText,
  Infinity as InfinityIcon,
  LayoutGrid,
  MessageCircle,
  Pause,
  Play,
  Quote,
  RefreshCw,
  Sparkles,
  Table2,
  UploadCloud,
  Users,
  User,
  Video,
} from 'lucide-react';
import { CoursesCatalogData, useAppData } from '../contexts/AppDataContext';
import { findPricingEntry, seedCoursesDataAsAdmin } from '../services/firebase';
import { CourseBenefit } from '../types/courses';
import {
  buildEnrollmentWhatsAppUrl,
  buildGeneralEnquiryWhatsAppUrl,
} from '../utils/whatsapp';
import { GmailBrandIcon, InstagramBrandIcon, WhatsAppIcon } from '../components/brand/ContactIcons';

const BENEFIT_ICON_STYLES: readonly {
  wrapper: string;
  icon: string;
  glow: string;
}[] = [
  {
    wrapper: 'border-teal-400/25 bg-teal-400/[0.08]',
    icon: 'text-teal-300',
    glow: 'group-hover:shadow-[0_0_24px_rgba(45,212,191,0.18)]',
  },
  {
    wrapper: 'border-violet-400/25 bg-violet-400/[0.08]',
    icon: 'text-violet-300',
    glow: 'group-hover:shadow-[0_0_24px_rgba(168,85,247,0.18)]',
  },
  {
    wrapper: 'border-sky-400/25 bg-sky-400/[0.08]',
    icon: 'text-sky-300',
    glow: 'group-hover:shadow-[0_0_24px_rgba(56,189,248,0.18)]',
  },
  {
    wrapper: 'border-indigo-400/25 bg-indigo-400/[0.08]',
    icon: 'text-indigo-300',
    glow: 'group-hover:shadow-[0_0_24px_rgba(129,140,248,0.18)]',
  },
  {
    wrapper: 'border-teal-400/25 bg-teal-400/[0.08]',
    icon: 'text-teal-300',
    glow: 'group-hover:shadow-[0_0_24px_rgba(45,212,191,0.18)]',
  },
  {
    wrapper: 'border-violet-400/25 bg-violet-400/[0.08]',
    icon: 'text-violet-300',
    glow: 'group-hover:shadow-[0_0_24px_rgba(168,85,247,0.18)]',
  },
];

function BenefitIcon({
  icon,
  colorClass,
}: {
  icon: CourseBenefit['icon'];
  colorClass: string;
}) {
  const cls = `h-5 w-5 ${colorClass}`;
  switch (icon) {
    case 'video':
      return <Video className={cls} strokeWidth={1.75} />;
    case 'message':
      return <MessageCircle className={cls} strokeWidth={1.75} />;
    case 'clipboard':
      return <ClipboardList className={cls} strokeWidth={1.75} />;
    case 'file':
      return <FileText className={cls} strokeWidth={1.75} />;
    case 'infinity':
      return <InfinityIcon className={cls} strokeWidth={1.75} />;
    case 'sparkles':
      return <Sparkles className={cls} strokeWidth={1.75} />;
  }
}

const PIANO_WHITE_KEYS = Array.from({ length: 52 }, (_, i) => i);
const PIANO_BLACK_AFTER = [true, true, false, true, true, true, false] as const;

const BrochurePianoBorder = React.memo(function BrochurePianoBorder() {
  // 52 white keys (full 88-key width coverage) with fixed real-world key proportions
  // so keys never stretch or distort across mobile, tablet, or desktop.
  return (
    <div aria-hidden="true" className="pointer-events-none relative w-full select-none">
      {/* Subtle ivory sheen reflection above keybed */}
      <div
        className="h-px w-full"
        style={{
          background:
            'linear-gradient(90deg, rgba(45,212,191,0.35) 0%, rgba(168,85,247,0.45) 45%, rgba(56,189,248,0.4) 80%, rgba(45,212,191,0.25) 100%)',
        }}
      />
      <div className="relative h-14 w-full overflow-hidden bg-[#09090b] sm:h-16 lg:h-[72px]">
        <div className="flex h-full min-w-max">
          {PIANO_WHITE_KEYS.map((i) => (
            <div
              key={`pk-${i}`}
              className="relative h-full w-[24px] shrink-0 border-r border-zinc-300/90 bg-gradient-to-b from-zinc-200 via-zinc-50 to-white sm:w-[27px] lg:w-[28px]"
            >
              {PIANO_BLACK_AFTER[i % 7] && (
                <div className="absolute top-0 right-0 z-10 h-[61%] w-[60%] translate-x-1/2 rounded-b-[3px] bg-gradient-to-b from-[#17171d] via-[#09090b] to-[#23232c] shadow-[0_3px_6px_rgba(0,0,0,0.55),inset_0_-1px_1px_rgba(255,255,255,0.12)]" />
              )}
            </div>
          ))}
        </div>
        {/* Gentle edge vignette so the keybed integrates into the rounded card corners */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,6,8,0.26) 0%, transparent 28%, transparent 80%, rgba(6,6,8,0.18) 100%)',
          }}
        />
      </div>
    </div>
  );
});

/** Tracks responsive items-per-slide using matchMedia so updates fire only at breakpoints. */
function useResponsivePerView(mobile = 1, tablet = 2, desktop = 3): number {
  const [perView, setPerView] = useState<number>(() => {
    if (typeof window === 'undefined') return desktop;
    if (window.innerWidth >= 1024) return desktop;
    if (window.innerWidth >= 640) return tablet;
    return mobile;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const lg = window.matchMedia('(min-width: 1024px)');
    const sm = window.matchMedia('(min-width: 640px)');
    const sync = () => {
      if (lg.matches) setPerView(desktop);
      else if (sm.matches) setPerView(tablet);
      else setPerView(mobile);
    };
    sync();
    lg.addEventListener('change', sync);
    sm.addEventListener('change', sync);
    return () => {
      lg.removeEventListener('change', sync);
      sm.removeEventListener('change', sync);
    };
  }, [mobile, tablet, desktop]);

  return perView;
}

/** Respects system reduced-motion setting for automatic carousels and reveals. */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

/** Gentle one-shot scroll reveal for sections, honoring reduced motion. */
function useScrollReveal<T extends HTMLElement>(reducedMotion: boolean) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion]);

  return { ref, visible };
}

interface SliderControlsProps {
  page: number;
  totalPages: number;
  autoPlay: boolean;
  isPlaying: boolean;
  progressDurationMs: number;
  onPrev: () => void;
  onNext: () => void;
  onGoTo: (index: number) => void;
  onToggleAuto: () => void;
  label: string;
}

function SliderControls({
  page,
  totalPages,
  autoPlay,
  isPlaying,
  progressDurationMs,
  onPrev,
  onNext,
  onGoTo,
  onToggleAuto,
  label,
}: SliderControlsProps) {
  return (
    <div className="flex items-center justify-between gap-4 pt-1">
      <div className="flex items-center gap-2" role="tablist" aria-label={`${label} slides`}>
        {Array.from({ length: totalPages }).map((_, idx) => {
          const active = idx === page;
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`Go to ${label} slide ${idx + 1} of ${totalPages}`}
              onClick={() => onGoTo(idx)}
              className={`relative h-2 overflow-hidden rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                active
                  ? 'w-10 bg-white/20'
                  : 'w-2 bg-white/25 hover:bg-white/50'
              }`}
            >
              {active &&
                (isPlaying ? (
                  <span
                    key={`progress-${page}`}
                    className="lwk-progress-fill block h-full w-full rounded-full bg-gradient-to-r from-violet-300 via-sky-300 to-teal-300"
                    style={
                      {
                        '--lwk-progress-duration': `${progressDurationMs}ms`,
                      } as React.CSSProperties
                    }
                  />
                ) : (
                  <span className="block h-full w-full rounded-full bg-white" />
                ))}
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onToggleAuto}
          aria-label={autoPlay ? `Pause ${label} autoplay` : `Play ${label} autoplay`}
          title={autoPlay ? 'Pause autoplay' : 'Resume autoplay'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b0d16]/90 text-zinc-300 transition-all duration-200 hover:border-white/[0.28] hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:h-10 sm:w-10"
        >
          {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onPrev}
          aria-label={`Previous ${label} slide`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b0d16]/90 text-zinc-200 transition-all duration-200 hover:border-white/[0.28] hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:h-10 sm:w-10"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label={`Next ${label} slide`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b0d16]/90 text-zinc-200 transition-all duration-200 hover:border-white/[0.28] hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:h-10 sm:w-10"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const ACCENT_TOKENS = {
  violet: {
    text: 'text-violet-300',
    check: 'text-violet-300',
    checkBg: 'bg-violet-400/[0.12] ring-violet-400/20',
    topBar: 'from-violet-400/80 via-violet-500/40 to-transparent',
    radial: 'radial-gradient(85% 65% at 12% 0%, rgba(139, 92, 246, 0.14), transparent 70%)',
    hoverBorder: 'hover:border-violet-400/35',
    hoverShadow: 'hover:shadow-[0_24px_60px_-24px_rgba(139,92,246,0.28)]',
    numColor: 'text-violet-300/90',
  },
  sky: {
    text: 'text-sky-300',
    check: 'text-sky-300',
    checkBg: 'bg-sky-400/[0.12] ring-sky-400/20',
    topBar: 'from-sky-400/80 via-sky-500/40 to-transparent',
    radial: 'radial-gradient(85% 65% at 12% 0%, rgba(56, 189, 248, 0.13), transparent 70%)',
    hoverBorder: 'hover:border-sky-400/35',
    hoverShadow: 'hover:shadow-[0_24px_60px_-24px_rgba(56,189,248,0.26)]',
    numColor: 'text-sky-300/90',
  },
  teal: {
    text: 'text-teal-300',
    check: 'text-teal-300',
    checkBg: 'bg-teal-400/[0.12] ring-teal-400/20',
    topBar: 'from-teal-400/80 via-teal-500/40 to-transparent',
    radial: 'radial-gradient(85% 65% at 12% 0%, rgba(45, 212, 191, 0.13), transparent 70%)',
    hoverBorder: 'hover:border-teal-400/35',
    hoverShadow: 'hover:shadow-[0_24px_60px_-24px_rgba(45,212,191,0.26)]',
    numColor: 'text-teal-300/90',
  },
} as const;

const PLAN_COLUMN_SPECS = [
  {
    mode: 'regular' as const,
    session: 'group' as const,
    accentLine: 'bg-teal-400/70',
    accentText: 'text-teal-300',
  },
  {
    mode: 'regular' as const,
    session: 'private' as const,
    accentLine: 'bg-sky-400/70',
    accentText: 'text-sky-300',
  },
  {
    mode: 'crash' as const,
    session: 'group' as const,
    accentLine: 'bg-indigo-400/70',
    accentText: 'text-indigo-300',
  },
  {
    mode: 'crash' as const,
    session: 'private' as const,
    accentLine: 'bg-violet-400/70',
    accentText: 'text-violet-300',
  },
] as const;

const BENEFIT_AUTO_MS = 4200;
const TESTIMONIAL_AUTO_MS = 5200;

function formatSyncTime(timestamp: number | null): string | null {
  if (!timestamp) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return null;
  }
}

interface CoursePdfLinksProps {
  brochureUrl: string;
  curriculumUrl: string;
  className?: string;
}

/**
 * Always renders Course Brochure PDF and Curriculum PDF side by side
 * in two equal-width columns spanning 100% of the available container width
 * across mobile, tablet, laptop, and desktop.
 */
function CoursePdfLinks({ brochureUrl, curriculumUrl, className = '' }: CoursePdfLinksProps) {
  return (
    <div className={`grid w-full grid-cols-2 items-stretch gap-2.5 sm:gap-4 lg:gap-5 ${className}`}>
      <a
        href={brochureUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex h-full min-h-[88px] min-w-0 flex-col justify-between rounded-2xl border border-white/[0.12] bg-white/[0.04] p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-400/45 hover:bg-teal-500/[0.08] hover:shadow-[0_14px_34px_-16px_rgba(45,212,191,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 sm:min-h-[82px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4 lg:min-h-[92px] lg:px-6 lg:py-5"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 sm:flex-1 sm:justify-start sm:gap-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-400/25 bg-teal-400/[0.1] text-teal-300 transition-colors group-hover:border-teal-300/45 group-hover:bg-teal-400/[0.16] sm:h-11 sm:w-11 lg:h-12 lg:w-12">
            <FileText className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={1.85} />
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-300 sm:hidden" />
          <div className="hidden min-w-0 sm:block">
            <div className="break-words font-display text-[14.5px] font-semibold leading-snug text-white lg:text-[16.5px]">
              Course Brochure
            </div>
            <div className="mt-0.5 break-words text-[12px] font-medium text-teal-300/85 lg:text-[13px]">
              <span className="lg:hidden">PDF Guide</span>
              <span className="hidden lg:inline">Official Course Guide · PDF</span>
            </div>
          </div>
        </div>

        <div className="mt-3 min-w-0 sm:hidden">
          <div className="break-words font-display text-[13px] font-semibold leading-tight text-white">
            Course Brochure
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-teal-300/85">PDF Guide</div>
        </div>

        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-400/25 bg-teal-400/[0.08] text-teal-300 transition-colors group-hover:border-teal-300/50 group-hover:bg-teal-400/[0.16] sm:inline-flex lg:h-auto lg:w-auto lg:gap-1.5 lg:px-4 lg:py-2.5 lg:text-[13px] lg:font-semibold lg:whitespace-nowrap">
          <span className="hidden lg:inline">View PDF</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </a>

      <a
        href={curriculumUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex h-full min-h-[88px] min-w-0 flex-col justify-between rounded-2xl border border-white/[0.12] bg-white/[0.04] p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-400/45 hover:bg-violet-500/[0.08] hover:shadow-[0_14px_34px_-16px_rgba(167,139,250,0.38)] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:min-h-[82px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4 lg:min-h-[92px] lg:px-6 lg:py-5"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 sm:flex-1 sm:justify-start sm:gap-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-400/[0.1] text-violet-300 transition-colors group-hover:border-violet-300/45 group-hover:bg-violet-400/[0.16] sm:h-11 sm:w-11 lg:h-12 lg:w-12">
            <FileText className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={1.85} />
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-violet-300 sm:hidden" />
          <div className="hidden min-w-0 sm:block">
            <div className="break-words font-display text-[14.5px] font-semibold leading-snug text-white lg:text-[16.5px]">
              Curriculum PDF
            </div>
            <div className="mt-0.5 break-words text-[12px] font-medium text-violet-300/85 lg:text-[13px]">
              <span className="lg:hidden">Full Syllabus</span>
              <span className="hidden lg:inline">Complete Syllabus · PDF</span>
            </div>
          </div>
        </div>

        <div className="mt-3 min-w-0 sm:hidden">
          <div className="break-words font-display text-[13px] font-semibold leading-tight text-white">
            Curriculum PDF
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-violet-300/85">Full Syllabus</div>
        </div>

        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-400/25 bg-violet-400/[0.08] text-violet-300 transition-colors group-hover:border-violet-300/50 group-hover:bg-violet-400/[0.16] sm:inline-flex lg:h-auto lg:w-auto lg:gap-1.5 lg:px-4 lg:py-2.5 lg:text-[13px] lg:font-semibold lg:whitespace-nowrap">
          <span className="hidden lg:inline">View PDF</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </a>
    </div>
  );
}

interface CoursesContentProps {
  coursesData: CoursesCatalogData;
  coursesError: string | null;
  syncedLabel: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
}

const CoursesContent: React.FC<CoursesContentProps> = ({
  coursesData,
  coursesError,
  syncedLabel,
  isRefreshing,
  onRefresh,
}) => {
  const {
    brandContact: BRAND_CONTACT,
    courseBenefits: COURSE_BENEFITS,
    curriculumPrograms: CURRICULUM_PROGRAMS,
    completeMasteryProgram: COMPLETE_MASTERY,
    courseModeLabels: COURSE_MODE_LABELS,
    sessionTypeLabels: SESSION_TYPE_LABELS,
    pricingEntries: PRICING_ENTRIES,
    testimonials: STUDENT_TESTIMONIALS,
    allProgramIds: PROGRAM_ORDER,
  } = coursesData;

  const PLAN_COLUMNS = useMemo(
    () =>
      PLAN_COLUMN_SPECS.map((spec) => ({
        ...spec,
        title: COURSE_MODE_LABELS[spec.mode].title,
        subtitle: SESSION_TYPE_LABELS[spec.session].title,
      })),
    [COURSE_MODE_LABELS, SESSION_TYPE_LABELS]
  );

  const masteryStageNumber = String(CURRICULUM_PROGRAMS.length + 1).padStart(2, '0');
  const masteryStageMeta = useMemo(
    () => COMPLETE_MASTERY.stages.map((s) => s.label).join(' → '),
    [COMPLETE_MASTERY.stages]
  );

  const prefersReducedMotion = usePrefersReducedMotion();
  const [pricingLayout, setPricingLayout] = useState<'table' | 'cards'>('table');

  const generalEnquiryUrl = useMemo(
    () => buildGeneralEnquiryWhatsAppUrl(BRAND_CONTACT.whatsappBaseUrl),
    [BRAND_CONTACT.whatsappBaseUrl]
  );

  // Scroll-reveal hooks for calm section entrances
  const benefitsReveal = useScrollReveal<HTMLElement>(prefersReducedMotion);
  const curriculumReveal = useScrollReveal<HTMLElement>(prefersReducedMotion);
  const pricingReveal = useScrollReveal<HTMLElement>(prefersReducedMotion);
  const testimonialsReveal = useScrollReveal<HTMLElement>(prefersReducedMotion);
  const contactReveal = useScrollReveal<HTMLElement>(prefersReducedMotion);

  // --- Why Learn With Kaustubh Auto + Manual Slider ---
  const benefitPerView = useResponsivePerView(1, 2, 3);
  const benefitPages = Math.ceil(COURSE_BENEFITS.length / benefitPerView);
  const [benefitPage, setBenefitPage] = useState(0);
  const [benefitAutoPlay, setBenefitAutoPlay] = useState(true);
  const [benefitPausedByUser, setBenefitPausedByUser] = useState(false);
  const benefitTouchX = useRef<number | null>(null);

  useEffect(() => {
    setBenefitPage((prev) => (prev >= benefitPages ? 0 : prev));
  }, [benefitPages]);

  const nextBenefitPage = useCallback(
    () => setBenefitPage((prev) => (prev + 1) % benefitPages),
    [benefitPages]
  );
  const prevBenefitPage = useCallback(
    () => setBenefitPage((prev) => (prev - 1 + benefitPages) % benefitPages),
    [benefitPages]
  );

  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const benefitPlaying =
    tabVisible &&
    benefitAutoPlay &&
    !benefitPausedByUser &&
    !prefersReducedMotion &&
    benefitPages > 1;

  useEffect(() => {
    if (!benefitPlaying) return;
    const timer = window.setInterval(nextBenefitPage, BENEFIT_AUTO_MS);
    return () => window.clearInterval(timer);
  }, [benefitPlaying, nextBenefitPage]);

  // --- Student Testimonials Auto + Manual Slider ---
  const [testimonialIdx, setTestimonialIdx] = useState(0);
  const [testimonialAutoPlay, setTestimonialAutoPlay] = useState(true);
  const [testimonialPausedByUser, setTestimonialPausedByUser] = useState(false);
  const testimonialTouchX = useRef<number | null>(null);
  const totalTestimonials = STUDENT_TESTIMONIALS.length;

  const nextTestimonial = useCallback(
    () => setTestimonialIdx((prev) => (prev + 1) % totalTestimonials),
    [totalTestimonials]
  );
  const prevTestimonial = useCallback(
    () => setTestimonialIdx((prev) => (prev - 1 + totalTestimonials) % totalTestimonials),
    [totalTestimonials]
  );

  const testimonialPlaying =
    tabVisible &&
    testimonialAutoPlay &&
    !testimonialPausedByUser &&
    !prefersReducedMotion &&
    totalTestimonials > 1;

  useEffect(() => {
    if (!testimonialPlaying) return;
    const timer = window.setInterval(nextTestimonial, TESTIMONIAL_AUTO_MS);
    return () => window.clearInterval(timer);
  }, [testimonialPlaying, nextTestimonial]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1280px] space-y-14 pb-10 sm:space-y-20 lg:space-y-24">
      {coursesError && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2 leading-relaxed">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {coursesError} Showing your last cached Firestore snapshot
              {syncedLabel ? ` from ${syncedLabel}` : ''}.
            </span>
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="min-h-[38px] shrink-0 rounded-lg border border-amber-300/35 bg-amber-400/10 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-400/20 disabled:opacity-50 whitespace-nowrap"
          >
            {isRefreshing ? 'Refreshing…' : 'Retry Sync'}
          </button>
        </div>
      )}

      {/* 1. HERO LANDING SECTION */}
      <section className="relative overflow-hidden rounded-[24px] border border-white/[0.11] bg-[#080910]/94 shadow-[0_32px_90px_-32px_rgba(0,0,0,0.95)] sm:rounded-[30px]">
        {/* Top specular gradient hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />

        {/* Layered concert-hall aurora glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(62% 85% at 88% 8%, rgba(124, 58, 237, 0.28), transparent 62%), radial-gradient(52% 80% at 10% 88%, rgba(20, 184, 166, 0.2), transparent 60%), radial-gradient(45% 65% at 62% 90%, rgba(56, 189, 248, 0.18), transparent 62%)',
          }}
        />

        {/* Delicate minimalist musical stave arcs in the background */}
        <svg
          aria-hidden="true"
          viewBox="0 0 900 320"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
        >
          {[0, 12, 24, 36, 48].map((offset) => (
            <path
              key={offset}
              d={`M-40 ${220 + offset} C 220 ${130 + offset}, 500 ${290 + offset}, 960 ${90 + offset}`}
              stroke="url(#heroStaveGrad)"
              strokeWidth="1"
            />
          ))}
          <defs>
            <linearGradient id="heroStaveGrad" x1="0" y1="0" x2="900" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2dd4bf" />
              <stop offset="50%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative grid grid-cols-1 items-center gap-x-8 gap-y-6 px-4 py-8 sm:gap-x-10 sm:gap-y-8 sm:px-9 sm:py-12 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-9 lg:px-12 lg:py-14">
          <div className="order-1 lg:col-span-7 xl:col-span-8">
            <p className="inline-block bg-gradient-to-r from-teal-300 via-sky-300 to-violet-300 bg-clip-text text-xs font-semibold tracking-[0.05em] text-transparent sm:text-[13px]">
              {BRAND_CONTACT.tagline}
            </p>

            <h1
              className="mt-3.5 font-display font-bold tracking-[-0.025em] text-white [text-wrap:balance]"
              style={{ fontSize: 'clamp(2.15rem, 4.7vw, 4rem)', lineHeight: 1.05 }}
            >
              Learn Piano With{' '}
              <span className="bg-gradient-to-r from-white via-violet-100 to-teal-200 bg-clip-text text-transparent">
                Kaustubh
              </span>
            </h1>

            <p className="mt-4 max-w-2xl font-display text-base font-medium leading-snug text-zinc-100 sm:text-xl lg:text-[22px]">
              Start your musical journey with structured, practical and personalised piano lessons.
            </p>

            <p className="mt-3.5 max-w-xl text-sm leading-[1.7] text-zinc-300/95 sm:text-[15.5px]">
              Whether you are starting from scratch or looking to improve your piano skills, Learn
              With Kaustubh offers structured learning programs designed to help you develop musical
              understanding, technique and creativity.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => scrollToSection('courses-pricing')}
                className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-7 py-3 text-sm font-semibold whitespace-nowrap text-[#060608] shadow-[0_12px_32px_-8px_rgba(255,255,255,0.35)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-100 hover:shadow-[0_16px_38px_-8px_rgba(196,181,253,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:w-auto"
              >
                Explore Courses
                <ArrowDown className="h-4 w-4 transition-transform duration-200 group-hover:translate-y-0.5" />
              </button>

              <a
                href={generalEnquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.18] bg-white/[0.06] px-7 py-3 text-sm font-semibold whitespace-nowrap text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:shadow-[0_12px_30px_-10px_rgba(16,185,129,0.3)] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:w-auto"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                Enquire on WhatsApp
              </a>
            </div>
          </div>

          <CoursePdfLinks
            brochureUrl={BRAND_CONTACT.brochurePdfUrl}
            curriculumUrl={BRAND_CONTACT.curriculumPdfUrl}
            className="order-2 lg:order-3 lg:col-span-12 lg:border-t lg:border-white/[0.08] lg:pt-7"
          />

          {/* Right Quick Learning Pathway Card */}
          <div className="order-3 relative overflow-hidden rounded-2xl border border-white/[0.12] bg-[#06070d]/82 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-6 lg:order-2 lg:col-span-5 xl:col-span-4">
            <p className="text-xs font-semibold tracking-[0.06em] text-zinc-300">
              Learning Pathway
            </p>

            <ol className="mt-4 divide-y divide-white/[0.07]">
              {CURRICULUM_PROGRAMS.map((prog) => {
                const tokens = ACCENT_TOKENS[prog.accent];
                return (
                  <li key={prog.id} className="py-3 first:pt-0">
                    <button
                      type="button"
                      onClick={() => scrollToSection(`curriculum-${prog.id}`)}
                      className="group flex w-full items-center justify-between gap-3 text-left transition-transform duration-200 hover:translate-x-0.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-semibold text-white transition-colors group-hover:text-zinc-100">
                          <span className={`mr-2 font-mono text-xs tabular-nums ${tokens.numColor}`}>
                            {prog.number}
                          </span>
                          {prog.title}
                        </div>
                        <div className="mt-0.5 pl-6 text-xs text-zinc-400">{prog.stage}</div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                    </button>
                  </li>
                );
              })}
              <li className="pt-3">
                <button
                  type="button"
                  onClick={() => scrollToSection('curriculum-mastery')}
                  className="group flex w-full items-center justify-between gap-3 text-left transition-transform duration-200 hover:translate-x-0.5"
                >
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-white transition-colors group-hover:text-teal-200">
                      <span className="mr-2 bg-gradient-to-r from-violet-300 via-sky-300 to-teal-300 bg-clip-text font-mono text-xs font-semibold text-transparent">
                        {masteryStageNumber}
                      </span>
                      {COMPLETE_MASTERY.title}
                    </div>
                    <div className="mt-0.5 pl-6 text-xs text-teal-300/90">
                      {COMPLETE_MASTERY.subtitle}
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-teal-400/70 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-300" />
                </button>
              </li>
            </ol>
          </div>
        </div>

        <BrochurePianoBorder />
      </section>

      {/* 2. WHY LEARN WITH KAUSTUBH? (AUTO + MANUAL SLIDER) */}
      <section
        id="courses-benefits"
        ref={benefitsReveal.ref}
        aria-labelledby="why-heading"
        className={`lwk-reveal scroll-mt-24 space-y-7 ${benefitsReveal.visible ? 'is-visible' : ''}`}
        onMouseEnter={() => setBenefitPausedByUser(true)}
        onMouseLeave={() => setBenefitPausedByUser(false)}
        onFocusCapture={() => setBenefitPausedByUser(true)}
        onBlurCapture={() => setBenefitPausedByUser(false)}
      >
        <div className="space-y-2 border-b border-white/[0.08] pb-6">
          <h2
            id="why-heading"
            className="font-display text-2xl font-bold tracking-[-0.02em] text-white [text-wrap:balance] sm:text-3xl lg:text-[34px]"
          >
            Why Learn With Kaustubh?
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-[15.5px]">
            I believe music isn&apos;t just learned, it&apos;s experienced. My goal is to help you
            understand, create, and express music like a true artist — no matter where you start
            from.
          </p>
        </div>

        <div
          className="overflow-hidden py-1 -my-1"
          onTouchStart={(e) => {
            benefitTouchX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (benefitTouchX.current === null) return;
            const diff = e.changedTouches[0].clientX - benefitTouchX.current;
            benefitTouchX.current = null;
            if (Math.abs(diff) > 40) {
              if (diff < 0) nextBenefitPage();
              else prevBenefitPage();
            }
          }}
        >
          <div
            className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(-${benefitPage * 100}%)` }}
          >
            {Array.from({ length: benefitPages }).map((_, pageIdx) => {
              const slice = COURSE_BENEFITS.slice(
                pageIdx * benefitPerView,
                pageIdx * benefitPerView + benefitPerView
              );
              return (
                <div
                  key={`benefit-page-${pageIdx}`}
                  className="grid w-full shrink-0 gap-5"
                  style={{ gridTemplateColumns: `repeat(${benefitPerView}, minmax(0, 1fr))` }}
                >
                  {slice.map((benefit) => {
                    const globalIdx = COURSE_BENEFITS.findIndex((b) => b.id === benefit.id);
                    const iconStyle = BENEFIT_ICON_STYLES[globalIdx % BENEFIT_ICON_STYLES.length];
                    return (
                      <article
                        key={benefit.id}
                        className="lwk-card-glass group relative flex h-full min-h-[210px] flex-col overflow-hidden rounded-2xl border border-white/[0.1] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/[0.2] sm:p-7"
                      >
                        {/* Subtle radial hover highlight */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(168,85,247,0.14) 0%, transparent 70%)',
                          }}
                        />

                        <div className="relative flex items-center justify-between gap-3">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all duration-300 ${iconStyle.wrapper} ${iconStyle.glow}`}
                          >
                            <BenefitIcon icon={benefit.icon} colorClass={iconStyle.icon} />
                          </div>
                          <span className="font-mono text-xs tabular-nums text-zinc-500 transition-colors group-hover:text-zinc-300">
                            {String(globalIdx + 1).padStart(2, '0')}
                          </span>
                        </div>
                        <h3 className="relative mt-6 font-display text-lg font-semibold tracking-tight text-white">
                          {benefit.title}
                        </h3>
                        <p className="relative mt-2.5 text-sm leading-relaxed text-zinc-400 transition-colors group-hover:text-zinc-300">
                          {benefit.description}
                        </p>
                      </article>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        <SliderControls
          page={benefitPage}
          totalPages={benefitPages}
          autoPlay={benefitAutoPlay && !prefersReducedMotion}
          isPlaying={benefitPlaying}
          progressDurationMs={BENEFIT_AUTO_MS}
          onPrev={prevBenefitPage}
          onNext={nextBenefitPage}
          onGoTo={setBenefitPage}
          onToggleAuto={() => setBenefitAutoPlay((v) => !v)}
          label="benefits"
        />
      </section>

      {/* 3. COMPLETE PIANO CURRICULUM (PURE SYLLABUS — NO PRICING) */}
      <section
        id="courses-curriculum"
        ref={curriculumReveal.ref}
        aria-labelledby="curriculum-heading"
        className={`lwk-reveal scroll-mt-24 space-y-8 ${curriculumReveal.visible ? 'is-visible' : ''}`}
      >
        <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h2
              id="curriculum-heading"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-white [text-wrap:balance] sm:text-3xl lg:text-[34px]"
            >
              Complete Piano Curriculum
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-zinc-400 sm:text-[15.5px]">
              The same structured syllabus is taught in both Group Sessions and 1:1 Private Sessions
              — only the pace changes.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:shrink-0">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-xs">
              <Clock className="h-4 w-4 shrink-0 text-teal-300" />
              <div className="min-w-0 leading-snug">
                <div className="font-semibold text-white">{COURSE_MODE_LABELS.regular.title}</div>
                <div className="text-zinc-400">{COURSE_MODE_LABELS.regular.subtitle}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-xs">
              <Clock className="h-4 w-4 shrink-0 text-violet-300" />
              <div className="min-w-0 leading-snug">
                <div className="font-semibold text-white">{COURSE_MODE_LABELS.crash.title}</div>
                <div className="text-zinc-400">{COURSE_MODE_LABELS.crash.subtitle}</div>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Stage Progression Cards */}
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3 lg:gap-6">
          {CURRICULUM_PROGRAMS.map((program) => {
            const tokens = ACCENT_TOKENS[program.accent];
            return (
              <article
                id={`curriculum-${program.id}`}
                key={program.id}
                className={`lwk-card-glass group relative flex h-full scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-white/[0.1] p-6 transition-all duration-300 hover:-translate-y-1 sm:p-7 ${tokens.hoverBorder} ${tokens.hoverShadow}`}
              >
                {/* Stage accent top gradient bar */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${tokens.topBar}`}
                />
                {/* Soft stage ambient corner glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-85 transition-opacity duration-300 group-hover:opacity-100"
                  style={{ background: tokens.radial }}
                />

                <div className="relative text-xs">
                  <span className={`font-semibold tracking-[0.02em] ${tokens.text}`}>
                    {program.number}. {program.stage}
                  </span>
                </div>

                <h3 className="relative mt-3.5 font-display text-xl font-bold tracking-tight text-white sm:text-[22px]">
                  {program.title}
                </h3>
                <p className="relative mt-2 min-h-[42px] text-sm leading-relaxed text-zinc-400">
                  {program.levelNote}
                </p>

                <ul className="relative mt-5 flex-1 space-y-3 border-t border-white/[0.08] pt-5 text-sm text-zinc-200">
                  {program.curriculum.map((topic) => (
                    <li key={topic} className="flex items-start gap-3 leading-snug">
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${tokens.checkBg}`}
                      >
                        <Check className={`h-3 w-3 ${tokens.check}`} strokeWidth={2.7} />
                      </span>
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>

                <div className="relative mt-6 border-t border-white/[0.08] pt-4">
                  <button
                    type="button"
                    onClick={() => scrollToSection('courses-pricing')}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${tokens.text} hover:text-white`}
                  >
                    View fees &amp; enroll
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* 4th Featured Showcase Card: Complete Piano Mastery Program */}
        <article
          id="curriculum-mastery"
          className="relative scroll-mt-24 overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0a0c15]/94 p-6 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.9)] transition-colors duration-300 hover:border-teal-400/35 sm:p-8"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-400 via-sky-400 to-teal-400"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(50% 110% at 6% 50%, rgba(124, 58, 237, 0.14), transparent 65%), radial-gradient(45% 110% at 94% 50%, rgba(45, 212, 191, 0.12), transparent 65%)',
            }}
          />

          <div className="relative grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="space-y-2.5 lg:col-span-6">
              <p className="bg-gradient-to-r from-violet-300 via-sky-300 to-teal-300 bg-clip-text text-xs font-semibold tracking-[0.03em] text-transparent">
                {masteryStageNumber}. {COMPLETE_MASTERY.subtitle}
              </p>
              <h3 className="font-display text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                {COMPLETE_MASTERY.title}
              </h3>
              <p className="max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
                {COMPLETE_MASTERY.description}
              </p>
            </div>

            <div className="lg:col-span-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:flex-col lg:items-stretch xl:flex-row xl:items-center">
                {COMPLETE_MASTERY.stages.map((st, idx) => (
                  <React.Fragment key={st.label}>
                    <div className="flex-1 rounded-xl border border-white/[0.09] bg-black/35 px-3.5 py-2.5">
                      <div className="font-display text-xs font-semibold text-white">{st.label}</div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">{st.stage}</div>
                    </div>
                    {idx < COMPLETE_MASTERY.stages.length - 1 && (
                      <ArrowRight
                        aria-hidden="true"
                        className="hidden h-3.5 w-3.5 shrink-0 text-zinc-500 sm:block lg:hidden xl:block"
                      />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 lg:flex lg:justify-end">
              <button
                type="button"
                onClick={() => scrollToSection('courses-pricing')}
                className="group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-[#060608] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-100 hover:shadow-[0_10px_26px_-6px_rgba(45,212,191,0.4)] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 lg:w-auto"
              >
                View Plans
                <ArrowDown className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
              </button>
            </div>
          </div>
        </article>
      </section>

      {/* 4. COMPARE ALL 16 OFFICIAL PLANS */}
      <section
        id="courses-pricing"
        ref={pricingReveal.ref}
        aria-labelledby="compare-heading"
        className={`lwk-reveal scroll-mt-24 space-y-6 ${pricingReveal.visible ? 'is-visible' : ''}`}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h2
              id="compare-heading"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-white [text-wrap:balance] sm:text-3xl lg:text-[34px]"
            >
              Compare All {PRICING_ENTRIES.length} Official Plans
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-zinc-400 sm:text-[15.5px]">
              Official fees and durations for every {COURSE_MODE_LABELS.regular.title},{' '}
              {COURSE_MODE_LABELS.crash.title}, {SESSION_TYPE_LABELS.group.title}, and{' '}
              {SESSION_TYPE_LABELS.private.title} option. The{' '}
              <strong className="font-semibold text-white">{COMPLETE_MASTERY.title}</strong>{' '}
              combines {masteryStageMeta} together. Click{' '}
              <strong className="font-semibold text-zinc-200">Enroll</strong> on any plan to message
              Kaustubh directly on WhatsApp with your details pre-filled.
            </p>
          </div>

          {/* Interactive View Switcher */}
          <div
            role="group"
            aria-label="Pricing view mode"
            className="flex w-full shrink-0 items-center gap-1 rounded-xl border border-white/[0.1] bg-[#090b12]/90 p-1 sm:inline-flex sm:w-fit"
          >
            <button
              type="button"
              onClick={() => setPricingLayout('table')}
              aria-pressed={pricingLayout === 'table'}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all duration-150 sm:flex-initial sm:min-h-0 ${
                pricingLayout === 'table'
                  ? 'bg-white/[0.12] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Compare Table
            </button>
            <button
              type="button"
              onClick={() => setPricingLayout('cards')}
              aria-pressed={pricingLayout === 'cards'}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all duration-150 sm:flex-initial sm:min-h-0 ${
                pricingLayout === 'cards'
                  ? 'bg-white/[0.12] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Plan Cards
            </button>
          </div>
        </div>

        {pricingLayout === 'table' ? (
          <>
            <div className="overflow-x-auto rounded-[24px] border border-white/[0.12] bg-[#0a0c14]/95 shadow-[0_26px_80px_-32px_rgba(0,0,0,0.9)]">
              <table className="w-full min-w-[780px] table-fixed border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.1] bg-[#10131e]/95">
                    <th className="sticky left-0 z-10 w-[152px] border-r border-white/[0.08] bg-[#10131e] px-3.5 py-4 font-display text-xs font-semibold tracking-[0.04em] text-zinc-300 sm:w-[27%] sm:px-6 sm:py-5">
                      Program
                    </th>
                    {PLAN_COLUMNS.map((col) => (
                      <th key={`${col.mode}-${col.session}`} className="relative px-4 py-5 align-top sm:px-5">
                        <span
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-[2px] ${col.accentLine}`}
                        />
                        <div className="font-display text-[13px] font-semibold text-white">
                          {col.title}
                        </div>
                        <div className={`mt-0.5 flex items-center gap-1.5 text-xs font-normal ${col.accentText}`}>
                          {col.session === 'group' ? (
                            <Users className="h-3 w-3 shrink-0" />
                          ) : (
                            <User className="h-3 w-3 shrink-0" />
                          )}
                          <span>{col.subtitle}</span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {PROGRAM_ORDER.map((programId) => {
                    const sample = PRICING_ENTRIES.find((e) => e.programId === programId);
                    if (!sample) return null;
                    const isMastery = programId === 'mastery';
                    const stageMeta = isMastery
                      ? masteryStageMeta
                      : CURRICULUM_PROGRAMS.find((p) => p.id === programId)?.stage;

                    return (
                      <tr
                        key={`plan-row-${programId}`}
                        className={
                          isMastery
                            ? 'bg-gradient-to-r from-violet-500/[0.13] via-sky-500/[0.08] to-teal-500/[0.11]'
                            : 'transition-colors hover:bg-white/[0.025]'
                        }
                      >
                        <td
                          className={`sticky left-0 z-10 border-r border-white/[0.08] px-3.5 py-5 align-middle sm:px-6 sm:py-6 ${
                            isMastery ? 'bg-[#121124]' : 'bg-[#0a0c14]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="font-display text-[13.5px] font-semibold leading-snug text-white sm:text-[15.5px]">
                              {sample.programTitle}
                            </span>
                            {isMastery && (
                              <span className="inline-flex items-center rounded-md bg-teal-400/15 px-2 py-0.5 text-[10.5px] font-semibold text-teal-300 ring-1 ring-inset ring-teal-400/35">
                                Popular
                              </span>
                            )}
                          </div>
                          <div
                            className={`mt-1 text-xs leading-snug ${
                              isMastery ? 'text-teal-300/95' : 'text-zinc-400'
                            }`}
                          >
                            {stageMeta}
                          </div>
                        </td>

                        {PLAN_COLUMNS.map((col) => {
                          const cell = findPricingEntry(
                            PRICING_ENTRIES,
                            programId,
                            col.mode,
                            col.session
                          );
                          if (!cell) return null;
                          return (
                            <td
                              key={`${programId}-${col.mode}-${col.session}`}
                              className="px-4 py-6 align-middle sm:px-5"
                            >
                              <div className="font-display text-[22px] font-bold tracking-tight tabular-nums text-white sm:text-[24px]">
                                {cell.priceFormatted}
                              </div>
                              <div className="mt-0.5 text-xs text-zinc-400">{cell.duration}</div>
                              <a
                                href={buildEnrollmentWhatsAppUrl(cell, BRAND_CONTACT.whatsappBaseUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`mt-3.5 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                                  isMastery
                                    ? 'bg-white text-[#060608] shadow-[0_6px_20px_-6px_rgba(255,255,255,0.35)] hover:-translate-y-0.5 hover:bg-emerald-50 hover:text-emerald-950'
                                    : 'border border-white/[0.15] bg-white/[0.05] text-white hover:-translate-y-0.5 hover:border-emerald-400/50 hover:bg-emerald-500/15'
                                }`}
                              >
                                Enroll
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-zinc-500 md:hidden">
              Swipe horizontally to compare all 4 plan columns, or switch to Plan Cards.
            </p>
          </>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {PLAN_COLUMNS.map((col) => (
              <article
                key={`card-col-${col.mode}-${col.session}`}
                className="lwk-card-glass relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.1] p-5"
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[2px] ${col.accentLine}`}
                />
                <div className="border-b border-white/[0.08] pb-4">
                  <h3 className="font-display text-lg font-bold text-white">{col.title}</h3>
                  <p className={`mt-0.5 flex items-center gap-1.5 text-xs font-medium ${col.accentText}`}>
                    {col.session === 'group' ? (
                      <Users className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <User className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {col.subtitle}
                  </p>
                </div>

                <ul className="mt-4 flex-1 space-y-3">
                  {PROGRAM_ORDER.map((programId) => {
                    const cell = findPricingEntry(
                      PRICING_ENTRIES,
                      programId,
                      col.mode,
                      col.session
                    );
                    if (!cell) return null;
                    const isMastery = programId === 'mastery';
                    return (
                      <li
                        key={`card-${col.mode}-${col.session}-${programId}`}
                        className={`rounded-xl border p-3.5 ${
                          isMastery
                            ? 'border-teal-400/30 bg-gradient-to-br from-violet-500/[0.12] via-sky-500/[0.07] to-teal-500/[0.1]'
                            : 'border-white/[0.07] bg-black/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-[13px] font-semibold leading-snug text-white">
                              {cell.programTitle}
                            </div>
                            <div className="mt-0.5 text-[11px] text-zinc-400">{cell.duration}</div>
                          </div>
                          {isMastery && (
                            <span className="shrink-0 rounded-md bg-teal-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-300 ring-1 ring-inset ring-teal-400/30">
                              Popular
                            </span>
                          )}
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="font-display text-xl font-bold tabular-nums text-white">
                            {cell.priceFormatted}
                          </span>
                          <a
                            href={buildEnrollmentWhatsAppUrl(cell, BRAND_CONTACT.whatsappBaseUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                              isMastery
                                ? 'bg-white text-[#060608] hover:bg-emerald-50 hover:text-emerald-950'
                                : 'border border-white/[0.15] bg-white/[0.05] text-white hover:border-emerald-400/50 hover:bg-emerald-500/15'
                            }`}
                          >
                            Enroll
                            <ArrowUpRight className="h-3 w-3" />
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 5. HEAR FROM MY STUDENTS (AUTO + MANUAL SLIDER) */}
      <section
        id="courses-testimonials"
        ref={testimonialsReveal.ref}
        aria-labelledby="testimonials-heading"
        className={`lwk-reveal scroll-mt-24 space-y-6 ${testimonialsReveal.visible ? 'is-visible' : ''}`}
        onMouseEnter={() => setTestimonialPausedByUser(true)}
        onMouseLeave={() => setTestimonialPausedByUser(false)}
        onFocusCapture={() => setTestimonialPausedByUser(true)}
        onBlurCapture={() => setTestimonialPausedByUser(false)}
      >
        <div>
          <h2
            id="testimonials-heading"
            className="font-display text-2xl font-bold tracking-[-0.02em] text-white [text-wrap:balance] sm:text-3xl lg:text-[34px]"
          >
            Hear From My Students
          </h2>
        </div>

        <div
          className="relative overflow-hidden rounded-[26px] border border-white/[0.11] bg-[#0a0c15]/94 shadow-[0_24px_72px_-30px_rgba(0,0,0,0.9)]"
          onTouchStart={(e) => {
            testimonialTouchX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (testimonialTouchX.current === null) return;
            const diff = e.changedTouches[0].clientX - testimonialTouchX.current;
            testimonialTouchX.current = null;
            if (Math.abs(diff) > 40) {
              if (diff < 0) nextTestimonial();
              else prevTestimonial();
            }
          }}
        >
          {/* Ambient stage tint inside testimonials showcase */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(45% 80% at 8% 10%, rgba(124, 58, 237, 0.14), transparent 65%), radial-gradient(45% 80% at 92% 90%, rgba(45, 212, 191, 0.12), transparent 65%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/35 to-transparent"
          />

          <div
            className="relative flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(-${testimonialIdx * 100}%)` }}
          >
            {STUDENT_TESTIMONIALS.map((item) => (
              <figure
                key={item.id}
                className="flex min-h-[260px] w-full shrink-0 flex-col items-center justify-between px-5 py-8 text-center sm:min-h-[270px] sm:px-10 sm:py-12 lg:min-h-[285px] lg:px-16 lg:py-14"
              >
                <div className="flex w-full flex-1 flex-col items-center justify-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/[0.08]">
                    <Quote
                      className="h-5 w-5 text-violet-300"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                  <blockquote className="mt-6 w-full max-w-3xl font-display text-[17.5px] font-medium leading-[1.6] text-zinc-100 [text-wrap:balance] sm:text-xl lg:text-[23px] lg:leading-[1.55]">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </div>

                <figcaption className="mt-8 flex w-full max-w-3xl items-center justify-center gap-3.5 border-t border-white/[0.08] pt-6">
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/40 via-sky-500/35 to-teal-400/40 p-[1.5px]"
                  >
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-[#0d101b] font-display text-xs font-bold text-white">
                      {item.initials}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="font-display text-sm font-semibold text-white sm:text-[15.5px]">
                      {item.name}
                    </div>
                    <div className="text-xs text-zinc-400">{item.location}</div>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>

        <SliderControls
          page={testimonialIdx}
          totalPages={totalTestimonials}
          autoPlay={testimonialAutoPlay && !prefersReducedMotion}
          isPlaying={testimonialPlaying}
          progressDurationMs={TESTIMONIAL_AUTO_MS}
          onPrev={prevTestimonial}
          onNext={nextTestimonial}
          onGoTo={setTestimonialIdx}
          onToggleAuto={() => setTestimonialAutoPlay((v) => !v)}
          label="testimonials"
        />
      </section>

      {/* 6. GENERAL ENQUIRY CTA & OFFICIAL CONTACT */}
      <section
        id="courses-contact"
        ref={contactReveal.ref}
        aria-labelledby="enquiry-heading"
        className={`lwk-reveal relative scroll-mt-24 overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#080910]/95 px-4 py-8 shadow-[0_32px_90px_-32px_rgba(0,0,0,0.95)] sm:rounded-[30px] sm:px-9 sm:py-12 lg:px-12 lg:py-14 ${contactReveal.visible ? 'is-visible' : ''}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-300/45 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(52% 95% at 92% 12%, rgba(124, 58, 237, 0.25), transparent 62%), radial-gradient(48% 95% at 8% 92%, rgba(20, 184, 166, 0.19), transparent 62%), radial-gradient(35% 60% at 50% 0%, rgba(56, 189, 248, 0.1), transparent 65%)',
          }}
        />

        <div className="relative grid grid-cols-1 items-center gap-x-9 gap-y-6 sm:gap-y-8 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-9">
          <div className="order-1 lg:col-span-7">
            <p className="inline-block bg-gradient-to-r from-teal-300 to-sky-300 bg-clip-text text-xs font-semibold tracking-[0.06em] text-transparent">
              Learn. Play. Master.
            </p>
            <h2
              id="enquiry-heading"
              className="mt-2.5 font-display text-2xl font-bold tracking-[-0.02em] text-white [text-wrap:balance] sm:text-3xl lg:text-[36px] lg:leading-[1.12]"
            >
              Ready to Begin Your Musical Journey?
            </h2>
            <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-[15.5px]">
              Have questions about the courses, curriculum or the right program for your level? Get
              in touch and let&apos;s find the right learning path for you.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <a
                href={generalEnquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-white px-7 py-3 text-sm font-semibold whitespace-nowrap text-[#060608] shadow-[0_12px_32px_-8px_rgba(255,255,255,0.32)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-100 hover:shadow-[0_16px_38px_-8px_rgba(45,212,191,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:w-auto"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                Talk to Kaustubh
                <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>

          <CoursePdfLinks
            brochureUrl={BRAND_CONTACT.brochurePdfUrl}
            curriculumUrl={BRAND_CONTACT.curriculumPdfUrl}
            className="order-2 lg:order-3 lg:col-span-12 lg:border-t lg:border-white/[0.08] lg:pt-7"
          />

          <div className="order-3 min-w-0 rounded-2xl border border-white/[0.11] bg-[#06070d]/82 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] sm:p-6 lg:order-2 lg:col-span-5">
            <h3 className="text-xs font-semibold tracking-[0.06em] text-zinc-400">
              Official Contact · {BRAND_CONTACT.brandName}
            </h3>
            <ul className="mt-4 space-y-2 text-[13px] sm:text-sm">
              <li>
                <a
                  href={BRAND_CONTACT.whatsappBaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[46px] items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2 text-zinc-200 transition-all duration-150 hover:border-white/[0.1] hover:bg-white/[0.04] hover:text-white"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <WhatsAppIcon className="h-5 w-5 shrink-0" />
                    <span className="font-mono tabular-nums">{BRAND_CONTACT.whatsappNumber}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-600 transition-colors group-hover:text-emerald-300" />
                </a>
              </li>
              <li>
                <a
                  href={BRAND_CONTACT.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[46px] items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2 text-zinc-200 transition-all duration-150 hover:border-white/[0.1] hover:bg-white/[0.04] hover:text-white"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <InstagramBrandIcon className="h-5 w-5 shrink-0" />
                    <span className="truncate">{BRAND_CONTACT.instagramHandle}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-600 transition-colors group-hover:text-pink-300" />
                </a>
              </li>
              <li>
                <a
                  href={BRAND_CONTACT.emailUrl}
                  className="group flex min-h-[46px] items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2 text-zinc-200 transition-all duration-150 hover:border-white/[0.1] hover:bg-white/[0.04] hover:text-white"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <GmailBrandIcon className="h-5 w-5 shrink-0" />
                    <span className="truncate">{BRAND_CONTACT.email}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-600 transition-colors group-hover:text-sky-300" />
                </a>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};

export const CoursesView: React.FC = () => {
  const {
    coursesData,
    coursesStatus,
    coursesError,
    coursesLastSyncedAt,
    reloadCoursesCatalog,
  } = useAppData();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedProgress, setSeedProgress] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);

  const syncedLabel = formatSyncTime(coursesLastSyncedAt);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await reloadCoursesCatalog(true);
    } finally {
      setIsRefreshing(false);
    }
  }, [reloadCoursesCatalog]);

  const handleAdminSeed = useCallback(async () => {
    setIsSeeding(true);
    setSeedError(null);
    setSeedProgress('Starting verified admin upload…');
    try {
      const result = await seedCoursesDataAsAdmin((_stage, message) => {
        setSeedProgress(message);
      });
      setSeedProgress(
        `Uploaded ${result.uploaded} · Verified ${result.verified}/${result.expected} in Firestore. Reloading…`
      );
      await reloadCoursesCatalog(true);
      setSeedProgress(null);
    } catch (err) {
      setSeedProgress(null);
      setSeedError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSeeding(false);
    }
  }, [reloadCoursesCatalog]);

  if (coursesStatus === 'loading') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading courses from Firestore"
        className="mx-auto w-full max-w-[1280px] space-y-10 pb-10"
      >
        <div className="animate-pulse rounded-[24px] border border-white/[0.08] bg-[#0a0c14] p-6 sm:rounded-[30px] sm:p-10">
          <div className="h-4 w-40 rounded bg-white/[0.07]" />
          <div className="mt-4 h-12 w-3/4 max-w-md rounded-lg bg-white/[0.09]" />
          <div className="mt-4 h-5 w-full max-w-xl rounded bg-white/[0.06]" />
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <div className="h-12 w-full rounded-xl bg-white/[0.1] sm:w-44" />
            <div className="h-12 w-full rounded-xl bg-white/[0.06] sm:w-48" />
          </div>
          <div className="mt-6 grid max-w-md grid-cols-2 gap-3">
            <div className="h-20 rounded-xl bg-white/[0.05]" />
            <div className="h-20 rounded-xl bg-white/[0.05]" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-white/[0.07] bg-[#0b0d15] p-6"
            >
              <div className="h-10 w-10 rounded-xl bg-white/[0.08]" />
              <div className="mt-5 h-5 w-2/3 rounded bg-white/[0.08]" />
              <div className="mt-3 h-4 w-full rounded bg-white/[0.05]" />
              <div className="mt-2 h-4 w-4/5 rounded bg-white/[0.05]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (coursesStatus === 'error') {
    return (
      <div className="mx-auto flex w-full max-w-[1280px] flex-col items-center justify-center rounded-2xl border border-rose-400/25 bg-[#0e0c12] px-6 py-16 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-300">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="font-display text-xl font-semibold text-white">Courses Unavailable</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
          {coursesError ?? 'Unable to load courses from Firebase Firestore right now.'} No offline
          local fallback is shown so you never see outdated course or fee information.
        </p>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 disabled:opacity-55 sm:w-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          Retry Firestore Connection
        </button>
      </div>
    );
  }

  if (coursesStatus === 'empty' || !coursesData) {
    return (
      <div className="mx-auto flex w-full max-w-[1280px] flex-col items-center justify-center rounded-2xl border border-white/[0.1] bg-[#0c0d12] px-5 py-14 text-center sm:px-8">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/10 text-violet-300">
          <Database className="h-6 w-6" />
        </div>
        <h1 className="font-display text-xl font-semibold text-white">
          Courses Database Not Populated Yet
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
          The Courses page reads exclusively from Firebase Firestore (
          <span className="font-mono text-xs text-zinc-200">site_config</span>,{' '}
          <span className="font-mono text-xs text-zinc-200">course_benefits</span>,{' '}
          <span className="font-mono text-xs text-zinc-200">curriculum_programs</span>,{' '}
          <span className="font-mono text-xs text-zinc-200">pricing_entries</span>, and{' '}
          <span className="font-mono text-xs text-zinc-200">testimonials</span>), which are
          currently empty. Sign in as the verified admin to upload and verify all 30 course
          records into Firestore.
        </p>

        {seedProgress && (
          <p
            role="status"
            className="mt-4 max-w-lg rounded-lg border border-sky-400/30 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-100"
          >
            {seedProgress}
          </p>
        )}

        {seedError && (
          <p
            role="alert"
            className="mt-4 max-w-lg rounded-lg border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs leading-relaxed text-rose-100"
          >
            {seedError}
          </p>
        )}

        <div className="mt-6 flex w-full flex-col items-stretch justify-center gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            disabled={isSeeding || isRefreshing}
            onClick={handleAdminSeed}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 disabled:opacity-55 sm:w-auto"
          >
            <UploadCloud className={`h-4 w-4 ${isSeeding ? 'animate-pulse' : ''}`} />
            {isSeeding ? 'Seeding Firestore…' : 'Sign in with Google & Seed Courses (30)'}
          </button>
          <button
            type="button"
            disabled={isSeeding || isRefreshing}
            onClick={handleRefresh}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white disabled:opacity-55 sm:w-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Check Firestore Again
          </button>
        </div>

        <p className="mt-4 max-w-md text-[11px] leading-relaxed text-zinc-500">
          Admin writes are enforced by Firestore security rules (verified account:{' '}
          <span className="font-mono text-zinc-400">kaustubh.mfd@gmail.com</span>). Re-running is
          idempotent and never creates duplicate records.
        </p>
      </div>
    );
  }

  return (
    <CoursesContent
      coursesData={coursesData}
      coursesError={coursesError}
      syncedLabel={syncedLabel}
      isRefreshing={isRefreshing}
      onRefresh={handleRefresh}
    />
  );
};
