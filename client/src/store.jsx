import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, flattenLessons } from './lib.js';

const GUEST_KEY = 'hb_guest_v1';
const emptyGuest = () => ({ completed: [], quizzes: [], words: [], lastLessonId: null });

function readGuest() {
  try {
    return { ...emptyGuest(), ...JSON.parse(localStorage.getItem(GUEST_KEY) || '{}') };
  } catch {
    return emptyGuest();
  }
}
const writeGuest = (g) => localStorage.setItem(GUEST_KEY, JSON.stringify(g));

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState(null);
  const [passwordReset, setPasswordReset] = useState(false);
  const [progress, setProgress] = useState({ completed: [], words: [], lastLessonId: null });

  const loadProgress = useCallback(async (u) => {
    if (u) {
      const p = await api('/me/progress');
      setProgress({ completed: p.completed, words: p.words, lastLessonId: p.lastLessonId });
    } else {
      const g = readGuest();
      setProgress({ completed: g.completed, words: g.words, lastLessonId: g.lastLessonId });
    }
  }, []);

  const loadCatalog = useCallback(() => {
    setCatalogError(null);
    return api('/levels').then(setCatalog).catch((e) => setCatalogError(e.message));
  }, []);

  useEffect(() => {
    loadCatalog();
    api('/auth/me')
      .then(async ({ user: u, passwordReset: pr }) => {
        setPasswordReset(Boolean(pr));
        setUser(u);
        await loadProgress(u);
      })
      .catch(() => {
        setUser(null);
        loadProgress(null);
      });
  }, [loadCatalog, loadProgress]);

  const lessons = useMemo(() => flattenLessons(catalog?.levels), [catalog]);
  const completedMap = useMemo(() => new Map(progress.completed.map((c) => [c.lessonId, c.score])), [progress.completed]);
  const savedSet = useMemo(() => new Set(progress.words.map((w) => w.he)), [progress.words]);

  /** 'open' | 'locked' | 'account' */
  const accessOf = useCallback((lessonId) => {
    const i = lessons.findIndex((l) => l.id === lessonId);
    if (i < 0) return 'locked';
    const cur = lessons[i];
    if (!user && cur.level_number > 1) return 'account';
    if (user?.role === 'admin' || completedMap.has(cur.id)) return 'open';
    const prev = lessons[i - 1];
    if (!prev || prev.level_number !== cur.level_number) return 'open';
    return completedMap.has(prev.id) ? 'open' : 'locked';
  }, [lessons, completedMap, user]);

  /** The lesson the learner should open next. */
  const nextLesson = useMemo(() => {
    if (!lessons.length) return null;
    const lastIdx = lessons.findIndex((l) => l.id === progress.lastLessonId);
    if (lastIdx >= 0 && !completedMap.has(lessons[lastIdx].id) && accessOf(lessons[lastIdx].id) === 'open') return lessons[lastIdx];
    const pick = (l) => !completedMap.has(l.id) && accessOf(l.id) === 'open';
    return lessons.slice(lastIdx + 1).find(pick) || lessons.find(pick) || null;
  }, [lessons, progress.lastLessonId, completedMap, accessOf]);

  const auth = useCallback(async (path, body) => {
    const guest = readGuest();
    const { user: u } = await api(path, { method: 'POST', body: { ...body, guest } });
    localStorage.removeItem(GUEST_KEY);
    setUser(u);
    await loadProgress(u);
    return u;
  }, [loadProgress]);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
    await loadProgress(null);
  }, [loadProgress]);

  const visit = useCallback((lessonId) => {
    setProgress((p) => ({ ...p, lastLessonId: lessonId }));
    if (user) api(`/me/lessons/${lessonId}/visit`, { method: 'POST' }).catch(() => {});
    else writeGuest({ ...readGuest(), lastLessonId: lessonId });
  }, [user]);

  /** Called after the server graded a quiz. Signed-in results are already stored server-side. */
  const recordQuiz = useCallback((lessonId, { score, total, passed }) => {
    const pct = Math.round((score / total) * 100);
    if (passed) {
      setProgress((p) => {
        const prev = p.completed.find((c) => c.lessonId === lessonId);
        const completed = prev
          ? p.completed.map((c) => (c.lessonId === lessonId ? { ...c, score: Math.max(c.score, pct) } : c))
          : [...p.completed, { lessonId, score: pct }];
        return { ...p, completed };
      });
    }
    if (!user) {
      const g = readGuest();
      g.quizzes = [...g.quizzes, { lessonId, score, total, at: new Date().toISOString() }].slice(-200);
      if (passed) {
        const prev = g.completed.find((c) => c.lessonId === lessonId);
        if (prev) prev.score = Math.max(prev.score, pct);
        else g.completed.push({ lessonId, score: pct });
      }
      writeGuest(g);
    }
  }, [user]);

  const toggleWord = useCallback(async (word, lessonId) => {
    const saved = savedSet.has(word.he);
    const entry = { he: word.he, tr: word.tr || '', ar: word.ar || '', lessonId };
    if (user) {
      if (saved) await api(`/me/words?he=${encodeURIComponent(word.he)}`, { method: 'DELETE' });
      else await api('/me/words', { method: 'POST', body: entry });
    } else {
      const g = readGuest();
      g.words = saved ? g.words.filter((w) => w.he !== word.he) : [entry, ...g.words];
      writeGuest(g);
    }
    setProgress((p) => ({ ...p, words: saved ? p.words.filter((w) => w.he !== word.he) : [entry, ...p.words] }));
  }, [user, savedSet]);

  const guestQuizzes = useCallback(() => readGuest().quizzes, []);

  /** Used after a password reset, which signs the user in server-side. */
  const signedIn = useCallback(async (u) => {
    setUser(u);
    await loadProgress(u);
  }, [loadProgress]);

  const value = {
    user, setUser, signedIn, passwordReset, catalog, catalogError, loadCatalog, lessons, progress, completedMap, savedSet,
    accessOf, nextLesson, auth, logout, visit, recordQuiz, toggleWord, guestQuizzes,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
