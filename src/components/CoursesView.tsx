import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  Infinity as InfinityIcon,
  MessageCircle,
  Pause,
  Play,
  Quote,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  BRAND_CONTACT,
  COURSE_BENEFITS,
  CURRICULUM_PROGRAMS,
  CourseBenefit,
  PRICING_ENTRIES,
  ProgramId,
  STUDENT_TESTIMONIALS,
  buildEnrollmentWhatsAppUrl,
  buildGeneralEnquiryWhatsAppUrl,
  getPricingEntry,
} from '../data/coursesData';
import { GmailBrandIcon, InstagramBrandIcon, WhatsAppIcon } from './ContactIcons';

function BenefitIcon({ icon }: { icon: CourseBenefit['icon'] }) {
  const cls = 'h-5 w-5 text-teal-300';
  switch (icon) {
    case 'video':
      return <Video className={cls} strokeWidth={1.7} />;
    case 'message':
      return <MessageCircle className={cls} strokeWidth={1.7} />;
    case 'clipboard':
      return <ClipboardList className={cls} strokeWidth={1.7} />;
    case 'file':
      return <FileText className={cls} strokeWidth={1.7} />;
    case 'infinity':
      return <InfinityIcon className={cls} strokeWidth={1.7} />;
    case 'sparkles':
      return <Sparkles className={cls} strokeWidth={1.7} />;
  }
}

function BrochurePianoBorder() {
  // 52 white keys (full 88-key width coverage) with fixed real-world key proportions
  // so keys never stretch or distort across mobile, tablet, or desktop.
  const whiteKeys = 52;
  const blackAfter = [true, true, false, true, true, true, false];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative h-14 w-full overflow-hidden border-t border-white/[0.14] bg-[#09090b] sm:h-16 lg:h-[72px]"
    >
      <div className="flex h-full min-w-max">
        {Array.from({ length: whiteKeys }).map((_, i) => (
          <div
            key={`pk-${i}`}
            className="relative h-full w-[24px] shrink-0 border-r border-zinc-300 bg-gradient-to-b from-zinc-100 to-white sm:w-[27px] lg:w-[28px]"
          >
            {blackAfter[i % 7] && (
              <div className="absolute top-0 right-0 z-10 h-[61%] w-[60%] translate-x-1/2 rounded-b-[3px] bg-gradient-to-b from-[#17171c] via-[#09090b] to-[#1f1f26] shadow-[0_2px_4px_rgba(0,0,0,0.45)]" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tracks responsive items-per-slide for clean page-balanced carousels. */
function useResponsivePerView(mobile = 1, tablet = 2, desktop = 3): number {
  const [perView, setPerView] = useState<number>(() => {
    if (typeof window === 'undefined') return desktop;
    if (window.innerWidth >= 1024) return desktop;
    if (window.innerWidth >= 640) return tablet;
    return mobile;
  });

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setPerView(desktop);
      else if (window.innerWidth >= 640) setPerView(tablet);
      else setPerView(mobile);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [mobile, tablet, desktop]);

  return perView;
}

/** Respects system reduced-motion setting for automatic carousels. */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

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

interface SliderControlsProps {
  page: number;
  totalPages: number;
  autoPlay: boolean;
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
              className={`h-2 rounded-full transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                active ? 'w-7 bg-white' : 'w-2 bg-white/25 hover:bg-white/50'
              }`}
            />
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleAuto}
          aria-label={autoPlay ? `Pause ${label} autoplay` : `Play ${label} autoplay`}
          title={autoPlay ? 'Pause autoplay' : 'Resume autoplay'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b0c12] text-zinc-300 transition-colors hover:border-white/[0.25] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onPrev}
          aria-label={`Previous ${label} slide`}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b0c12] text-zinc-200 transition-colors hover:border-white/[0.25] hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label={`Next ${label} slide`}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.12] bg-[#0b0c12] text-zinc-200 transition-colors hover:border-white/[0.25] hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const ACCENT_TOKENS = {
  violet: { text: 'text-violet-300', check: 'text-violet-300' },
  sky: { text: 'text-sky-300', check: 'text-sky-300' },
  teal: { text: 'text-teal-300', check: 'text-teal-300' },
} as const;

const PROGRAM_ORDER: readonly ProgramId[] = ['beginner', 'intermediate', 'advanced', 'mastery'];

const PLAN_COLUMNS = [
  { mode: 'regular' as const, session: 'group' as const, title: 'Regular', subtitle: 'Group Session' },
  { mode: 'regular' as const, session: 'private' as const, title: 'Regular', subtitle: '1:1 Private' },
  { mode: 'crash' as const, session: 'group' as const, title: 'Crash', subtitle: 'Group Session' },
  { mode: 'crash' as const, session: 'private' as const, title: 'Crash', subtitle: '1:1 Private' },
] as const;

export const CoursesView: React.FC = () => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const generalEnquiryUrl = useMemo(() => buildGeneralEnquiryWhatsAppUrl(), []);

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

  useEffect(() => {
    if (!benefitAutoPlay || benefitPausedByUser || prefersReducedMotion || benefitPages <= 1) return;
    const timer = window.setInterval(nextBenefitPage, 4200);
    return () => window.clearInterval(timer);
  }, [benefitAutoPlay, benefitPausedByUser, prefersReducedMotion, benefitPages, nextBenefitPage]);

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

  useEffect(() => {
    if (!testimonialAutoPlay || testimonialPausedByUser || prefersReducedMotion) return;
    const timer = window.setInterval(nextTestimonial, 5200);
    return () => window.clearInterval(timer);
  }, [testimonialAutoPlay, testimonialPausedByUser, prefersReducedMotion, nextTestimonial]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-14 pb-8 sm:space-y-16 lg:space-y-20">
      {/* 1. HERO LANDING SECTION */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#08090f]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 80% at 88% 12%, rgba(124, 58, 237, 0.25), transparent 62%), radial-gradient(50% 75% at 12% 85%, rgba(20, 184, 166, 0.18), transparent 60%), radial-gradient(45% 65% at 62% 88%, rgba(59, 130, 246, 0.2), transparent 62%)',
          }}
        />

        <div className="relative grid grid-cols-1 items-center gap-8 px-5 py-9 sm:px-9 sm:py-12 lg:grid-cols-12 lg:gap-10 lg:px-12 lg:py-14">
          <div className="lg:col-span-8">
            <p className="text-xs font-medium tracking-[0.03em] text-teal-300 sm:text-[13px]">
              {BRAND_CONTACT.tagline}
            </p>

            <h1
              className="mt-2.5 font-display font-bold tracking-tight text-white [text-wrap:balance]"
              style={{ fontSize: 'clamp(2rem, 4.1vw, 3.6rem)', lineHeight: 1.08 }}
            >
              Learn Piano With Kaustubh
            </h1>

            <p className="mt-3.5 max-w-2xl font-display text-base font-medium leading-snug text-zinc-100 sm:text-xl">
              Start your musical journey with structured, practical and personalised piano lessons.
            </p>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
              Whether you are starting from scratch or looking to improve your piano skills, Learn
              With Kaustubh offers structured learning programs designed to help you develop musical
              understanding, technique and creativity.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => scrollToSection('courses-pricing')}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold whitespace-nowrap text-[#060608] transition-colors hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:w-auto"
              >
                Explore Courses
                <ArrowDown className="h-4 w-4" />
              </button>

              <a
                href={generalEnquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.18] bg-white/[0.06] px-6 py-3 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:border-emerald-400/50 hover:bg-emerald-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:w-auto"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                Enquire on WhatsApp
              </a>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400">
              <a
                href={BRAND_CONTACT.brochurePdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/70"
              >
                Course Brochure PDF
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <span aria-hidden="true" className="text-zinc-600">
                ·
              </span>
              <a
                href={BRAND_CONTACT.curriculumPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/70"
              >
                Curriculum PDF
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Right Quick Stage Overview */}
          <div className="rounded-2xl border border-white/[0.1] bg-black/45 p-5 sm:p-6 lg:col-span-4">
            <p className="text-xs font-medium text-zinc-400">Learning Pathway</p>
            <ol className="mt-3.5 divide-y divide-white/[0.08]">
              {CURRICULUM_PROGRAMS.map((prog) => (
                <li key={prog.id} className="py-3 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => scrollToSection('courses-curriculum')}
                    className="group flex w-full items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-semibold text-white transition-colors group-hover:text-teal-300">
                        <span className="mr-1.5 font-mono text-xs tabular-nums text-zinc-500">
                          {prog.number}.
                        </span>
                        {prog.title}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-400">{prog.stage}</div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500 transition-colors group-hover:text-white" />
                  </button>
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-white/[0.08] pt-3.5 text-xs leading-relaxed text-zinc-300">
              Regular Course: 2 months per stage (16 classes per stage) · Crash Course: 1 month per
              stage (8 classes per stage)
            </p>
          </div>
        </div>

        <BrochurePianoBorder />
      </section>

      {/* 2. WHY LEARN WITH KAUSTUBH? (AUTO + MANUAL SLIDER) */}
      <section
        aria-labelledby="why-heading"
        className="space-y-6"
        onMouseEnter={() => setBenefitPausedByUser(true)}
        onMouseLeave={() => setBenefitPausedByUser(false)}
        onFocusCapture={() => setBenefitPausedByUser(true)}
        onBlurCapture={() => setBenefitPausedByUser(false)}
      >
        <div className="space-y-2">
          <h2
            id="why-heading"
            className="font-display text-2xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-3xl"
          >
            Why Learn With Kaustubh?
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
            I believe music isn&apos;t just learned, it&apos;s experienced. My goal is to help you
            understand, create, and express music like a true artist — no matter where you start
            from.
          </p>
        </div>

        <div
          className="overflow-hidden"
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
                  className="grid w-full shrink-0 gap-4"
                  style={{ gridTemplateColumns: `repeat(${benefitPerView}, minmax(0, 1fr))` }}
                >
                  {slice.map((benefit) => {
                    const globalIdx = COURSE_BENEFITS.findIndex((b) => b.id === benefit.id);
                    return (
                      <article
                        key={benefit.id}
                        className="flex h-full min-h-[190px] flex-col rounded-2xl border border-white/[0.1] bg-[#0b0c12] p-6"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04]">
                            <BenefitIcon icon={benefit.icon} />
                          </div>
                          <span className="font-mono text-xs tabular-nums text-zinc-500">
                            {String(globalIdx + 1).padStart(2, '0')}
                          </span>
                        </div>
                        <h3 className="mt-5 font-display text-lg font-semibold text-white">
                          {benefit.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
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
          onPrev={prevBenefitPage}
          onNext={nextBenefitPage}
          onGoTo={setBenefitPage}
          onToggleAuto={() => setBenefitAutoPlay((v) => !v)}
          label="benefits"
        />
      </section>

      {/* 3. COMPLETE PIANO CURRICULUM (PURE SYLLABUS — NO PRICING) */}
      <section id="courses-curriculum" aria-labelledby="curriculum-heading" className="space-y-6">
        <div className="space-y-2 border-b border-white/[0.08] pb-5">
          <h2
            id="curriculum-heading"
            className="font-display text-2xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-3xl"
          >
            Complete Piano Curriculum
          </h2>
          <p className="max-w-4xl text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
            The same structured syllabus is taught in both Group Sessions and 1:1 Private Sessions —
            only the pace changes:{' '}
            <strong className="font-semibold text-zinc-200">
              Regular Course: 2 months per stage (16 classes per stage)
            </strong>{' '}
            ·{' '}
            <strong className="font-semibold text-zinc-200">
              Crash Course: 1 month per stage (8 classes per stage)
            </strong>
            .
          </p>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
          {CURRICULUM_PROGRAMS.map((program) => {
            const tokens = ACCENT_TOKENS[program.accent];
            return (
              <article
                key={program.id}
                className="flex h-full flex-col rounded-2xl border border-white/[0.1] bg-[#0b0c12] p-6"
              >
                <div className="text-xs">
                  <span className={`font-semibold ${tokens.text}`}>
                    {program.number}. {program.stage}
                  </span>
                </div>

                <h3 className="mt-3 font-display text-xl font-bold text-white">{program.title}</h3>
                <p className="mt-2 min-h-[40px] text-sm leading-relaxed text-zinc-400">
                  {program.levelNote}
                </p>

                <ul className="mt-5 flex-1 space-y-3 border-t border-white/[0.08] pt-5 text-sm text-zinc-200">
                  {program.curriculum.map((topic) => (
                    <li key={topic} className="flex items-start gap-2.5 leading-snug">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${tokens.check}`}
                        strokeWidth={2.4}
                      />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 space-y-1 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-zinc-400">
                  <div>
                    Regular Course:{' '}
                    <span className="font-medium text-zinc-200">
                      2 months per stage (16 classes per stage)
                    </span>
                  </div>
                  <div>
                    Crash Course:{' '}
                    <span className="font-medium text-zinc-200">
                      1 month per stage (8 classes per stage)
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 4. COMPARE ALL 16 OFFICIAL PLANS */}
      <section id="courses-pricing" aria-labelledby="compare-heading" className="space-y-6">
        <div className="space-y-2">
          <h2
            id="compare-heading"
            className="font-display text-2xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-3xl"
          >
            Compare All 16 Official Plans
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
            Official fees and durations for every Regular, Crash, Group, and 1:1 Private option.
            The <strong className="font-semibold text-white">Complete Piano Mastery Program</strong>{' '}
            combines Beginner, Intermediate, and Advanced stages together. Click{' '}
            <strong className="font-semibold text-zinc-200">Enroll</strong> on any plan to message
            Kaustubh directly on WhatsApp with your details pre-filled.
          </p>
        </div>

        {/* All Viewports (Mobile, Tablet, Laptop): Full 16-Plan Comparison Table */}
        <div className="overflow-x-auto rounded-2xl border border-white/[0.1] bg-[#0b0c12]">
          <table className="w-full min-w-[760px] table-fixed border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.1] bg-[#10121a]">
                <th className="sticky left-0 z-10 w-[175px] border-r border-white/[0.08] bg-[#10121a] px-3.5 py-4 font-display text-xs font-semibold text-zinc-300 sm:w-[26%] sm:px-5">
                  Program
                </th>
                {PLAN_COLUMNS.map((col) => (
                  <th
                    key={`${col.mode}-${col.session}`}
                    className="px-4 py-4 align-top"
                  >
                    <div className="font-display text-xs font-semibold text-white">
                      {col.title} Course
                    </div>
                    <div className="mt-0.5 text-xs font-normal text-zinc-400">{col.subtitle}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08]">
              {PROGRAM_ORDER.map((programId) => {
                const sample = PRICING_ENTRIES.find((e) => e.programId === programId)!;
                const isMastery = programId === 'mastery';
                const stageMeta = isMastery
                  ? 'Beginner → Intermediate → Advanced'
                  : CURRICULUM_PROGRAMS.find((p) => p.id === programId)?.stage;

                return (
                  <tr
                    key={`plan-row-${programId}`}
                    className={
                      isMastery
                        ? 'bg-gradient-to-r from-violet-500/[0.1] via-sky-500/[0.06] to-teal-500/[0.09]'
                        : 'transition-colors hover:bg-white/[0.02]'
                    }
                  >
                    <td
                      className={`sticky left-0 z-10 border-r border-white/[0.08] px-4 py-5 align-middle sm:px-5 ${
                        isMastery ? 'bg-[#121122]' : 'bg-[#0b0c12]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[14.5px] font-semibold leading-snug text-white sm:text-[15px]">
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
                          isMastery ? 'text-teal-300' : 'text-zinc-400'
                        }`}
                      >
                        {stageMeta}
                      </div>
                    </td>

                    {PLAN_COLUMNS.map((col) => {
                      const cell = getPricingEntry(programId, col.mode, col.session);
                      return (
                        <td
                          key={`${programId}-${col.mode}-${col.session}`}
                          className="px-4 py-5 align-middle"
                        >
                          <div className="font-display text-[21px] font-bold tracking-tight tabular-nums text-white sm:text-[22px]">
                            {cell.priceFormatted}
                          </div>
                          <div className="mt-0.5 text-xs text-zinc-400">{cell.duration}</div>
                          <a
                            href={buildEnrollmentWhatsAppUrl(cell)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:border-emerald-400/50 hover:bg-emerald-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                          >
                            Enroll
                            <ArrowUpRight className="h-3 w-3" />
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
          Swipe horizontally to compare all 4 plan columns.
        </p>
      </section>

      {/* 5. HEAR FROM MY STUDENTS (AUTO + MANUAL SLIDER) */}
      <section
        aria-labelledby="testimonials-heading"
        className="space-y-6"
        onMouseEnter={() => setTestimonialPausedByUser(true)}
        onMouseLeave={() => setTestimonialPausedByUser(false)}
        onFocusCapture={() => setTestimonialPausedByUser(true)}
        onBlurCapture={() => setTestimonialPausedByUser(false)}
      >
        <div>
          <h2
            id="testimonials-heading"
            className="font-display text-2xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-3xl"
          >
            Hear From My Students
          </h2>
        </div>

        <div
          className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0c12]"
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
          <div
            className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(-${testimonialIdx * 100}%)` }}
          >
            {STUDENT_TESTIMONIALS.map((item) => (
              <figure
                key={item.id}
                className="flex min-h-[270px] w-full shrink-0 flex-col items-center justify-between px-6 py-8 text-center sm:min-h-[250px] sm:px-10 sm:py-10 lg:min-h-[260px] lg:px-16 lg:py-12"
              >
                <div className="flex w-full flex-1 flex-col items-center justify-center">
                  <Quote
                    className="h-7 w-7 text-violet-400/75"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <blockquote className="mt-5 w-full max-w-3xl font-display text-[17px] font-medium leading-relaxed text-zinc-100 [text-wrap:balance] sm:text-xl lg:text-[22px] lg:leading-[1.55]">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </div>

                <figcaption className="mt-7 flex w-full max-w-3xl items-center justify-center gap-3.5 border-t border-white/[0.08] pt-5">
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-gradient-to-br from-violet-500/25 via-sky-500/20 to-teal-500/25 font-display text-sm font-bold text-white"
                  >
                    {item.initials}
                  </div>
                  <div className="text-left">
                    <div className="font-display text-sm font-semibold text-white sm:text-[15px]">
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
          onPrev={prevTestimonial}
          onNext={nextTestimonial}
          onGoTo={setTestimonialIdx}
          onToggleAuto={() => setTestimonialAutoPlay((v) => !v)}
          label="testimonials"
        />
      </section>

      {/* 6. GENERAL ENQUIRY CTA & OFFICIAL CONTACT */}
      <section
        aria-labelledby="enquiry-heading"
        className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#08090f] px-5 py-9 sm:px-9 sm:py-11 lg:px-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(50% 90% at 92% 15%, rgba(124, 58, 237, 0.22), transparent 62%), radial-gradient(45% 90% at 8% 90%, rgba(20, 184, 166, 0.16), transparent 62%)',
          }}
        />

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium tracking-[0.04em] text-teal-300">
              Learn. Play. Master.
            </p>
            <h2
              id="enquiry-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-white [text-wrap:balance] sm:text-3xl"
            >
              Ready to Begin Your Musical Journey?
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
              Have questions about the courses, curriculum or the right program for your level? Get
              in touch and let&apos;s find the right learning path for you.
            </p>

            <a
              href={generalEnquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl bg-white px-6 py-3 text-sm font-semibold whitespace-nowrap text-[#060608] transition-colors hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:w-auto"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              Talk to Kaustubh
            </a>
          </div>

          <div className="rounded-2xl border border-white/[0.1] bg-black/45 p-5 sm:p-6 lg:col-span-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
              Official Contact — {BRAND_CONTACT.brandName}
            </h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={BRAND_CONTACT.whatsappBaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] items-center gap-3 text-zinc-200 transition-colors hover:text-white"
                >
                  <WhatsAppIcon className="h-5 w-5 shrink-0" />
                  <span className="font-mono tabular-nums">{BRAND_CONTACT.whatsappNumber}</span>
                </a>
              </li>
              <li>
                <a
                  href={BRAND_CONTACT.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] items-center gap-3 text-zinc-200 transition-colors hover:text-white"
                >
                  <InstagramBrandIcon className="h-5 w-5 shrink-0" />
                  <span>{BRAND_CONTACT.instagramHandle}</span>
                </a>
              </li>
              <li>
                <a
                  href={BRAND_CONTACT.emailUrl}
                  className="flex min-h-[40px] items-center gap-3 text-zinc-200 transition-colors hover:text-white"
                >
                  <GmailBrandIcon className="h-5 w-5 shrink-0" />
                  <span className="truncate">{BRAND_CONTACT.email}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
