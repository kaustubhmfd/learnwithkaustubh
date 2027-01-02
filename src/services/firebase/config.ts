import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';

export const COLLECTION_NAMES = {
  siteConfig: 'site_config',
  chordTemplates: 'chord_templates',
  scaleTemplates: 'scale_templates',
  courseBenefits: 'course_benefits',
  curriculumPrograms: 'curriculum_programs',
  pricingEntries: 'pricing_entries',
  testimonials: 'testimonials',
  admins: 'admins',
  stemJobs: 'stem_jobs',
} as const;

export const SITE_CONFIG_DOCS = {
  brandContact: 'brand_contact',
  catalogMetadata: 'catalog_metadata',
} as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

let connectionChecked = false;

export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
