import { PricingEntry } from '../types/courses';

export function buildEnrollmentWhatsAppMessage(entry: PricingEntry): string {
  const courseTypeLabel = entry.mode === 'regular' ? 'Regular Course' : 'Crash Course';
  const sessionTypeLabel = entry.session === 'group' ? 'Group Session' : '1:1 Private Session';
  const closingLine =
    entry.session === 'group'
      ? 'Please share the details regarding enrolment and upcoming batches.'
      : 'Please share the details regarding enrolment.';

  return [
    'Hello Kaustubh Sir,',
    '',
    `I am interested in enrolling in the ${entry.programTitle}.`,
    '',
    `Course Type: ${courseTypeLabel}`,
    `Session Type: ${sessionTypeLabel}`,
    `Duration: ${entry.duration}`,
    `Course Fee: ${entry.priceFormatted}`,
    '',
    closingLine,
    '',
    'Thank you.',
  ].join('\n');
}

export function buildEnrollmentWhatsAppUrl(
  entry: PricingEntry,
  whatsappBaseUrl: string
): string {
  const message = buildEnrollmentWhatsAppMessage(entry);
  return `${whatsappBaseUrl}?text=${encodeURIComponent(message)}`;
}

export function buildGeneralEnquiryWhatsAppUrl(whatsappBaseUrl: string): string {
  const message = [
    'Hello Kaustubh Sir,',
    '',
    'I am interested in learning Piano/Keyboard through Learn With Kaustubh.',
    '',
    'I would like to know more about the available courses and enrolment process.',
    '',
    'Thank you.',
  ].join('\n');
  return `${whatsappBaseUrl}?text=${encodeURIComponent(message)}`;
}
