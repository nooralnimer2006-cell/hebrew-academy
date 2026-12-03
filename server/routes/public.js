import { Router } from 'express';
import { db, orderedLessons, isUnlocked } from '../db.js';
import { TRACKS } from '../content/schema.js';
import { attachAudio } from '../tts.js';

const r = Router();

export function completedSet(userId) {
  return new Set(db.prepare('SELECT lesson_id FROM progress WHERE user_id = ?').all(userId).map((x) => x.lesson_id));
}

function levelRows() {
  return db.prepare('SELECT id, number, name, description, goals FROM levels ORDER BY number').all()
    .map((l) => ({ ...l, goals: JSON.parse(l.goals || '[]') }));
}

/** Levels with their units and published lessons (no lesson content). */
r.get('/levels', (_req, res) => {
  const lessons = orderedLessons();
  const units = db.prepare('SELECT id, level_id, title, description, position FROM units ORDER BY position, id').all();
  const levels = levelRows().map((lv) => ({
    ...lv,
    units: units.filter((u) => u.level_id === lv.id).map((u) => ({
      ...u,
      lessons: lessons.filter((l) => l.unit_id === u.id).map(({ id, title, summary, track }) => ({ id, title, summary, track })),
    })),
  }));
  res.json({ levels, tracks: TRACKS });
});

r.get('/lessons/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`
    SELECT l.*, u.title AS unit_title, v.number AS level_number, v.name AS level_name
    FROM lessons l JOIN units u ON u.id = l.unit_id JOIN levels v ON v.id = u.level_id
    WHERE l.id = ?`).get(id);
  const isAdmin = req.user?.role === 'admin';
  if (!row || (!row.published && !isAdmin)) return res.status(404).json({ error: 'الدرس غير موجود.' });

  const meta = { id: row.id, title: row.title, level_number: row.level_number, level_name: row.level_name };
  if (!req.user && row.level_number > 1) {
    return res.status(403).json({ code: 'account_required', error: 'دروس هذا المستوى متاحة لأصحاب الحسابات. إنشاء الحساب مجاني.', lesson: meta });
  }
  const lessons = orderedLessons();
  if (req.user && !isAdmin && !isUnlocked(id, completedSet(req.user.id), lessons)) {
    return res.status(403).json({ code: 'locked', error: 'أكمل الدرس السابق في هذا المستوى أولاً.', lesson: meta });
  }

  const i = lessons.findIndex((l) => l.id === id);
  const navItem = (l) => (l ? { id: l.id, title: l.title, level_number: l.level_number } : null);
  res.json({
    lesson: {
      id: row.id, title: row.title, summary: row.summary, track: row.track,
      unit_title: row.unit_title, level_number: row.level_number, level_name: row.level_name,
      content: attachAudio(JSON.parse(row.content)),
    },
    nav: { prev: navItem(lessons[i - 1]), next: navItem(lessons[i + 1]) },
  });
});

/** Grade a lesson's final quiz on the server; record it for signed-in students. */
r.post('/lessons/:id/quiz', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT l.content, l.published, v.number AS level_number FROM lessons l
    JOIN units u ON u.id = l.unit_id JOIN levels v ON v.id = u.level_id WHERE l.id = ?`).get(id);
  if (!row || !row.published) return res.status(404).json({ error: 'الدرس غير موجود.' });
  if (!req.user && row.level_number > 1) return res.status(403).json({ code: 'account_required', error: 'يلزم حساب.' });

  const quiz = JSON.parse(row.content).quiz || [];
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  if (!quiz.length) return res.status(400).json({ error: 'لا يوجد اختبار في هذا الدرس.' });
  const score = quiz.reduce((s, q, i) => s + (answers[i] === q.answer ? 1 : 0), 0);
  const total = quiz.length;
  const passed = score / total >= 0.6;

  if (req.user) {
    db.prepare('INSERT INTO quiz_results (user_id, lesson_id, score, total) VALUES (?, ?, ?, ?)').run(req.user.id, id, score, total);
    db.prepare('INSERT INTO activity (user_id, type, lesson_id, detail) VALUES (?, ?, ?, ?)').run(req.user.id, 'quiz', id, `${score}/${total}`);
    if (passed) {
      const pct = Math.round((score / total) * 100);
      const existed = db.prepare('SELECT best_score FROM progress WHERE user_id = ? AND lesson_id = ?').get(req.user.id, id);
      if (!existed) {
        db.prepare('INSERT INTO progress (user_id, lesson_id, best_score) VALUES (?, ?, ?)').run(req.user.id, id, pct);
        db.prepare('INSERT INTO activity (user_id, type, lesson_id) VALUES (?, ?, ?)').run(req.user.id, 'complete', id);
      } else if (pct > existed.best_score) {
        db.prepare('UPDATE progress SET best_score = ? WHERE user_id = ? AND lesson_id = ?').run(pct, req.user.id, id);
      }
    }
  }
  res.json({ score, total, passed, correct: quiz.map((q) => q.answer), explain: quiz.map((q) => q.explain || null) });
});

/** Vocabulary of a level, for flashcard practice. */
r.get('/vocabulary', (req, res) => {
  const level = Number(req.query.level) || 1;
  if (!req.user && level > 1) return res.status(403).json({ code: 'account_required', error: 'التدرّب على مفردات هذا المستوى متاح لأصحاب الحسابات.' });
  const rows = db.prepare(`SELECT l.id, l.title, l.content FROM lessons l JOIN units u ON u.id = l.unit_id
    JOIN levels v ON v.id = u.level_id WHERE v.number = ? AND l.published = 1 ORDER BY u.position, l.position`).all(level);
  const words = [];
  for (const row of rows) {
    for (const w of attachAudio(JSON.parse(row.content)).vocabulary || []) {
      words.push({ he: w.he, tr: w.tr || '', ar: w.ar, say: w.say, audio: w.audio, lessonId: row.id, lessonTitle: row.title });
    }
  }
  res.json({ words });
});

export default r;
