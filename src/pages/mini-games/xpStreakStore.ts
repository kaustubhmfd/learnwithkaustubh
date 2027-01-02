/**
 * Local-only universal XP and Daily Streak store for Mini Games.
 *
 * - Strictly stored in browser localStorage (never Firestore or any server/shared DB).
 * - Isolated per browser profile automatically.
 * - Single shared XP account & daily streak across both Guess the Instrument and Guess the Note.
 * - Safe against missing, malformed, or partially corrupted localStorage data.
 * - Uses the student's local calendar date (YYYY-MM-DD) consistently — never UTC.
 */

export const MINI_GAMES_PROFILE_STORAGE_KEY = 'lwk_mini_games_profile_v1';

export const XP_CORRECT_REWARD = 1;
export const XP_WRONG_PENALTY = 0.25;

export type MiniGameId =
  | 'guess-instrument'
  | 'guess-note'
  | 'major-or-minor'
  | 'find-the-key'
  | 'build-the-chord';

export interface MiniGameStats {
  answered: number;
  correct: number;
  bestStreak: number;
}

export interface MiniGamesProfile {
  version: 1;
  xp: number;
  currentStreak: number;
  bestDailyStreak: number;
  /** Student's local calendar date (YYYY-MM-DD) of their last answered question. */
  lastPlayedDate: string | null;
  games: Record<MiniGameId, MiniGameStats>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RecordAnswerResult {
  profile: MiniGamesProfile;
  xpDelta: number;
  streakChanged: boolean;
  playedToday: boolean;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function roundXp(value: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.round(safe * 100) / 100);
}

function toSafeNonNegInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function sanitizeDateString(value: unknown): string | null {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return null;
  const parsed = parseLocalDateKey(value);
  if (!parsed) return null;
  return formatLocalDateKey(parsed) === value ? value : null;
}

function sanitizeGameStats(raw: unknown): MiniGameStats {
  if (!raw || typeof raw !== 'object') {
    return { answered: 0, correct: 0, bestStreak: 0 };
  }
  const obj = raw as Partial<Record<keyof MiniGameStats, unknown>>;
  const answered = toSafeNonNegInt(obj.answered);
  const correct = Math.min(answered, toSafeNonNegInt(obj.correct));
  const bestStreak = toSafeNonNegInt(obj.bestStreak);
  return { answered, correct, bestStreak };
}

export function createEmptyProfile(): MiniGamesProfile {
  return {
    version: 1,
    xp: 0,
    currentStreak: 0,
    bestDailyStreak: 0,
    lastPlayedDate: null,
    games: {
      'guess-instrument': { answered: 0, correct: 0, bestStreak: 0 },
      'guess-note': { answered: 0, correct: 0, bestStreak: 0 },
      'major-or-minor': { answered: 0, correct: 0, bestStreak: 0 },
      'find-the-key': { answered: 0, correct: 0, bestStreak: 0 },
      'build-the-chord': { answered: 0, correct: 0, bestStreak: 0 },
    },
  };
}

/** Formats a Date into the student's local calendar key: YYYY-MM-DD. */
export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDateKey(dateKey: string): Date | null {
  if (!DATE_PATTERN.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Whole calendar-day difference (later - earlier) computed at local noon
 * so Daylight Saving Time transitions never shift a day by +/- 1 hour.
 */
export function calendarDaysBetween(earlierKey: string, laterKey: string): number {
  const a = parseLocalDateKey(earlierKey);
  const b = parseLocalDateKey(laterKey);
  if (!a || !b) return Number.NaN;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function sanitizeProfile(raw: unknown): MiniGamesProfile {
  if (!raw || typeof raw !== 'object') {
    return createEmptyProfile();
  }
  const obj = raw as Record<string, unknown>;
  const rawGames =
    obj.games && typeof obj.games === 'object' ? (obj.games as Record<string, unknown>) : {};

  const lastPlayedDate = sanitizeDateString(obj.lastPlayedDate);
  const currentStreak = lastPlayedDate ? toSafeNonNegInt(obj.currentStreak) : 0;
  const bestDailyStreak = Math.max(currentStreak, toSafeNonNegInt(obj.bestDailyStreak));

  return {
    version: 1,
    xp: roundXp(typeof obj.xp === 'number' ? obj.xp : 0),
    currentStreak,
    bestDailyStreak,
    lastPlayedDate,
    games: {
      'guess-instrument': sanitizeGameStats(rawGames['guess-instrument']),
      'guess-note': sanitizeGameStats(rawGames['guess-note']),
      'major-or-minor': sanitizeGameStats(rawGames['major-or-minor']),
      'find-the-key': sanitizeGameStats(rawGames['find-the-key']),
      'build-the-chord': sanitizeGameStats(rawGames['build-the-chord']),
    },
  };
}

export function readMiniGamesProfile(storage?: StorageLike | null): MiniGamesProfile {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createEmptyProfile();
  try {
    const rawText = store.getItem(MINI_GAMES_PROFILE_STORAGE_KEY);
    if (!rawText) return createEmptyProfile();
    const parsed: unknown = JSON.parse(rawText);
    return sanitizeProfile(parsed);
  } catch {
    return createEmptyProfile();
  }
}

export function writeMiniGamesProfile(
  profile: MiniGamesProfile,
  storage?: StorageLike | null
): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    const safe = sanitizeProfile(profile);
    store.setItem(MINI_GAMES_PROFILE_STORAGE_KEY, JSON.stringify(safe));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the student's effective displayed streak without mutating storage.
 * - If they already answered today: returns currentStreak and playedToday = true.
 * - If they answered yesterday: streak is still alive (returns currentStreak, playedToday = false).
 * - If they missed one full calendar day (gap >= 2 days) or never played: returns 0.
 * Never increases streak simply by opening the page.
 */
export function getEffectiveStreakInfo(
  profile: MiniGamesProfile,
  now: Date = new Date()
): { displayStreak: number; playedToday: boolean; statusMessage: string } {
  const today = formatLocalDateKey(now);
  if (!profile.lastPlayedDate || profile.currentStreak <= 0) {
    return {
      displayStreak: 0,
      playedToday: false,
      statusMessage: 'Answer a question today to start your streak!',
    };
  }

  const gap = calendarDaysBetween(profile.lastPlayedDate, today);
  if (!Number.isFinite(gap) || gap >= 2) {
    return {
      displayStreak: 0,
      playedToday: false,
      statusMessage: 'Answer a question today to restart your streak!',
    };
  }

  if (gap === 0) {
    return {
      displayStreak: profile.currentStreak,
      playedToday: true,
      statusMessage: 'Come back tomorrow to continue your streak!',
    };
  }

  // gap === 1 (played yesterday, streak still active)
  // If clock ever jumps backwards (gap < 0), treat conservatively as active today
  if (gap < 0) {
    return {
      displayStreak: profile.currentStreak,
      playedToday: true,
      statusMessage: 'Come back tomorrow to continue your streak!',
    };
  }

  return {
    displayStreak: profile.currentStreak,
    playedToday: false,
    statusMessage: 'Play one question today to continue your streak!',
  };
}

/**
 * Atomically records ONE answered question into the shared localStorage profile:
 * - Correct: +1 XP
 * - Wrong: -0.25 XP (never drops below 0)
 * - Streak updates at most ONCE per local calendar day across BOTH games.
 * - Consecutive day increments streak by 1; missing >= 1 full calendar day resets to 1.
 */
export function recordMiniGameAnswer(params: {
  gameId: MiniGameId;
  isCorrect: boolean;
  roundStreak?: number;
  now?: Date;
  storage?: StorageLike | null;
}): RecordAnswerResult {
  const store = params.storage === undefined ? getDefaultStorage() : params.storage;
  const now = params.now ?? new Date();
  const today = formatLocalDateKey(now);
  const current = readMiniGamesProfile(store);

  const prevXp = current.xp;
  const nextXp = params.isCorrect
    ? roundXp(prevXp + XP_CORRECT_REWARD)
    : roundXp(prevXp - XP_WRONG_PENALTY);
  const xpDelta = Math.round((nextXp - prevXp) * 100) / 100;

  let nextStreak = current.currentStreak;
  let nextLastPlayed = current.lastPlayedDate;
  let streakChanged = false;

  if (!current.lastPlayedDate) {
    nextStreak = 1;
    nextLastPlayed = today;
    streakChanged = true;
  } else {
    const gap = calendarDaysBetween(current.lastPlayedDate, today);
    if (gap === 0 || gap < 0) {
      // Already counted for today (or device clock drifted backwards): do not double-increment
      nextStreak = Math.max(1, current.currentStreak);
      nextLastPlayed = gap < 0 ? current.lastPlayedDate : today;
    } else if (gap === 1) {
      nextStreak = current.currentStreak + 1;
      nextLastPlayed = today;
      streakChanged = true;
    } else {
      // Missed at least one full calendar day: restart at 1 on today's first play
      nextStreak = 1;
      nextLastPlayed = today;
      streakChanged = true;
    }
  }

  const prevGame = current.games[params.gameId];
  const updatedGame: MiniGameStats = {
    answered: prevGame.answered + 1,
    correct: prevGame.correct + (params.isCorrect ? 1 : 0),
    bestStreak: Math.max(prevGame.bestStreak, toSafeNonNegInt(params.roundStreak ?? 0)),
  };

  const nextProfile: MiniGamesProfile = {
    version: 1,
    xp: nextXp,
    currentStreak: nextStreak,
    bestDailyStreak: Math.max(current.bestDailyStreak, nextStreak),
    lastPlayedDate: nextLastPlayed,
    games: {
      ...current.games,
      [params.gameId]: updatedGame,
    },
  };

  writeMiniGamesProfile(nextProfile, store);

  return {
    profile: nextProfile,
    xpDelta,
    streakChanged,
    playedToday: true,
  };
}

/** Formats XP cleanly without awkward float tails: 0, 0.75, 1.5, 4, 12.25. */
export function formatXp(value: number): string {
  const safe = roundXp(value);
  if (Number.isInteger(safe)) return String(safe);
  return safe.toFixed(2).replace(/0$/, '');
}
