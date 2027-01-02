export type CourseMode = 'regular' | 'crash';
export type SessionType = 'group' | 'private';
export type ProgramId = 'beginner' | 'intermediate' | 'advanced' | 'mastery';

export interface BrandContact {
  readonly brandName: string;
  readonly tagline: string;
  readonly whatsappNumber: string;
  readonly whatsappBaseUrl: string;
  readonly instagramHandle: string;
  readonly instagramUrl: string;
  readonly email: string;
  readonly emailUrl: string;
  readonly brochurePdfUrl: string;
  readonly curriculumPdfUrl: string;
}

export interface CourseBenefit {
  id: string;
  title: string;
  description: string;
  icon: 'video' | 'message' | 'clipboard' | 'file' | 'infinity' | 'sparkles';
}

export interface CurriculumProgram {
  id: Exclude<ProgramId, 'mastery'>;
  number: string;
  title: string;
  stage: string;
  levelNote: string;
  accent: 'violet' | 'sky' | 'teal';
  curriculum: readonly string[];
}

export interface MasteryStageSummary {
  readonly label: string;
  readonly stage: string;
}

export interface CompleteMasteryProgram {
  readonly id: ProgramId;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly stages: readonly MasteryStageSummary[];
}

export interface ModeLabelInfo {
  readonly title: string;
  readonly subtitle: string;
}

export interface PricingEntry {
  programId: ProgramId;
  programTitle: string;
  mode: CourseMode;
  session: SessionType;
  duration: string;
  price: number;
  priceFormatted: string;
}

export interface StudentTestimonial {
  id: string;
  name: string;
  initials: string;
  location: string;
  quote: string;
}
