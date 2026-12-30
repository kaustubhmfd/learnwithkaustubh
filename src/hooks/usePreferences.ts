import { useCallback, useEffect, useState } from 'react';
import { UserPreferences } from '../theory/types';

const STORAGE_KEY = 'lwk_music_theory_studio_prefs_v1';

const DEFAULT_PREFERENCES: UserPreferences = {
  notation: 'sharp',
  volume: 0.72,
  showNoteLabels: true,
  showKeyHints: false,
  pianoStartOctave: 3,
  pianoOctaveCount: 3,
  tempoBpm: 112,
  favorites: {
    chords: ['0:maj7', '9:m9', '7:7b9'],
    scales: ['0:major', '2:dorian', '0:minor_blues'],
  },
};

export function usePreferences() {
  const [prefs, setPrefs] = useState<UserPreferences>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_PREFERENCES;
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        ...DEFAULT_PREFERENCES,
        ...parsed,
        favorites: {
          chords: Array.isArray(parsed.favorites?.chords)
            ? parsed.favorites.chords
            : DEFAULT_PREFERENCES.favorites.chords,
          scales: Array.isArray(parsed.favorites?.scales)
            ? parsed.favorites.scales
            : DEFAULT_PREFERENCES.favorites.scales,
        },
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

  const toggleFavoriteChord = useCallback((chordId: string) => {
    setPrefs((prev) => {
      const exists = prev.favorites.chords.includes(chordId);
      const next = exists
        ? prev.favorites.chords.filter((id) => id !== chordId)
        : [chordId, ...prev.favorites.chords];
      return { ...prev, favorites: { ...prev.favorites, chords: next } };
    });
  }, []);

  const toggleFavoriteScale = useCallback((scaleId: string) => {
    setPrefs((prev) => {
      const exists = prev.favorites.scales.includes(scaleId);
      const next = exists
        ? prev.favorites.scales.filter((id) => id !== scaleId)
        : [scaleId, ...prev.favorites.scales];
      return { ...prev, favorites: { ...prev.favorites, scales: next } };
    });
  }, []);

  return {
    prefs,
    updatePrefs,
    toggleFavoriteChord,
    toggleFavoriteScale,
  };
}
