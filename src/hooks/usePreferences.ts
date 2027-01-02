import { useCallback, useEffect, useState } from 'react';
import { UserPreferences } from '../types/theory';

const STORAGE_KEY = 'lwk_music_theory_studio_prefs_v1';

const DEFAULT_PREFERENCES: UserPreferences = {
  notation: 'sharp',
  volume: 0.72,
  showNoteLabels: true,
  showKeyHints: false,
  pianoStartOctave: 3,
  pianoOctaveCount: 3,
  tempoBpm: 112,
};

export function usePreferences() {
  const [prefs, setPrefs] = useState<UserPreferences>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_PREFERENCES;
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        notation: parsed.notation ?? DEFAULT_PREFERENCES.notation,
        volume: typeof parsed.volume === 'number' ? parsed.volume : DEFAULT_PREFERENCES.volume,
        showNoteLabels:
          typeof parsed.showNoteLabels === 'boolean'
            ? parsed.showNoteLabels
            : DEFAULT_PREFERENCES.showNoteLabels,
        showKeyHints:
          typeof parsed.showKeyHints === 'boolean'
            ? parsed.showKeyHints
            : DEFAULT_PREFERENCES.showKeyHints,
        pianoStartOctave:
          typeof parsed.pianoStartOctave === 'number'
            ? parsed.pianoStartOctave
            : DEFAULT_PREFERENCES.pianoStartOctave,
        pianoOctaveCount:
          typeof parsed.pianoOctaveCount === 'number'
            ? parsed.pianoOctaveCount
            : DEFAULT_PREFERENCES.pianoOctaveCount,
        tempoBpm:
          typeof parsed.tempoBpm === 'number' ? parsed.tempoBpm : DEFAULT_PREFERENCES.tempoBpm,
      };
    } catch {
      return DEFAULT_PREFERENCES;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  return {
    prefs,
    updatePrefs,
  };
}
