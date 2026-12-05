import { Router } from 'express';
import crypto from 'node:crypto';
import { db, tx, orderedLessons, isUnlocked } from '../db.js';
import { mailConfigured, sendMail } from '../mailer.js';
import {
  hashPassword, verifyPassword, startSession, endSession, requireUser, rateLimit, validateEmail,
} from '../auth.js';
import { completedSet } from './public.js';

const r = Router();
const authLimit = rateLimit(10, 15 * 60 * 1000);

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, last_lesson_id: u.last_lesson_id ?? null });

/**
 * Carry a guest's local progress into the account. Guests can only open
 * level-1 lessons, so only those completions are accepted.
 */
function mergeGuest(userId, guest) {
  if (!guest || typeof guest !== 'object') return;
  const levelOne = new Set(orderedLessons().filter((l) => l.level_number === 1).map((l) => l.id));
  const allIds = new Set(orderedLessons().map((l) => l.id));
  tx(() => {
    for (const c of Array.isArray(guest.completed) ? guest.completed.slice(0, 500) : []) {
      const id = Number(c?.lessonId);
      const score = Math.max(0, Math.min(100, Number(c?.score) || 0));
      if (!levelOne.has(id)) continue;
      const existed = db.prepare('SELECT 1 FROM progress WHERE user_id = ? AND lesson_id = ?').get(userId, id);
      db.prepare(`INSERT INTO progress (user_id, lesson_id, best_score) VALUES (?, ?, ?)
        ON CONFLICT (user_id, lesson_id) DO UPDATE SET best_score = MAX(best_score, excluded.best_score)`).run(userId, id, score);
      if (!existed) db.prepare('INSERT INTO activity (user_id, type, lesson_id, detail) VALUES (?, ?, ?, ?)').run(userId, 'complete', id, 'guest');
    }
    const ts = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v) ? v.slice(0, 19).replace('T', ' ') : new Date().toISOString().slice(0, 19).replace('T', ' '));
    for (const q of Array.isArray(guest.quizzes) ? guest.quizzes.slice(0, 500) : []) {
      const id = Number(q?.lessonId);
      const total = Number(q?.total);
      const score = Number(q?.score);
      if (!levelOne.has(id) || !(total > 0) || !(score >= 0 && score <= total)) continue;
      db.prepare('INSERT INTO quiz_results (user_id, lesson_id, score, total, created_at) VALUES (?, ?, ?, ?, ?)').run(userId, id, score, total, ts(q.at));
      db.prepare('INSERT INTO activity (user_id, type, lesson_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(userId, 'quiz', id, `${score}/${total}`, ts(q.at));
    }
    for (const w of Array.isArray(guest.words) ? guest.words.slice(0, 2000) : []) {
      if (typeof w?.he !== 'string' || !w.he.trim()) continue;
      const info = db.prepare('INSERT OR IGNORE INTO saved_words (user_id, he, tr, ar, lesson_id) VALUES (?, ?, ?, ?, ?)')
        .run(userId, w.he.slice(0, 200), String(w.tr || '').slice(0, 200), String(w.ar || '').slice(0, 300), allIds.has(Number(w.lessonId)) ? Number(w.lessonId) : null);
      if (info.changes) db.prepare('INSERT INTO activity (user_id, type, lesson_id, detail) VALUES (?, ?, ?, ?)').run(userId, 'word', allIds.has(Number(w.lessonId)) ? Number(w.lessonId) : null, w.he.slice(0, 200));
    }
    const last = Number(guest.lastLessonId);
    if (allIds.has(last)) db.prepare('UPDATE users SET last_lesson_id = COALESCE(last_lesson_id, ?) WHERE id = ?').run(last, userId);
  });
}

r.post('/auth/register', authLimit, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'أدخل اسماً من حرفين على الأقل.' });
  if (!validateEmail(email)) return res.status(400).json({ error: 'البريد الإلكتروني غير صالح.' });
  if (password.length < 8 || password.length > 200) return res.status(400).json({ error: 'كلمة المرور يجب أن تتكوّن من 8 أحرف على الأقل.' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'هذا البريد مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك.' });

  const id = Number(db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, hashPassword(password)).lastInsertRowid);
  db.prepare('INSERT INTO activity (user_id, type) VALUES (?, ?)').run(id, 'register');
  mergeGuest(id, req.body?.guest);
  startSession(res, id);
  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
});

r.post('/auth/login', authLimit, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
  }
  mergeGuest(user.id, req.body?.guest);
  startSession(res, user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

r.post('/auth/logout', (req, res) => {
  endSession(req, res);
  res.json({ ok: true });
});

r.get('/auth/me', (req, res) => res.json({ user: req.user ? publicUser(req.user) : null, passwordReset: mailConfigured }));

// ---------- Password reset by email ----------

const RESET_MS = 60 * 60 * 1000;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const resetLimit = rateLimit(5, 15 * 60 * 1000);

r.post('/auth/forgot', resetLimit, async (req, res) => {
  if (!mailConfigured) return res.status(503).json({ error: 'خدمة استرجاع كلمة المرور غير مفعّلة. تواصل مع إدارة المنصة.' });
  const email = String(req.body?.email || '').trim().toLowerCase();
  const done = () => res.json({ ok: true, message: 'إذا كان البريد مسجّلاً لدينا فستصلك رسالة فيها رابط لتعيين كلمة مرور جديدة خلال دقائق. تحقّق من مجلد الرسائل غير المرغوب فيها أيضاً.' });
  const user = validateEmail(email) && db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(email);
  if (!user) return done();

  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?').run(user.id, Date.now());
  db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), user.id, Date.now() + RESET_MS);
  const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const link = `${base.replace(/\/$/, '')}/reset-password?token=${token}`;
  try {
    await sendMail({
      to: user.email,
      subject: 'تعيين كلمة مرور جديدة — العبرية بين يديك',
      text: `مرحباً ${user.name}،\n\nطلبتَ تعيين كلمة مرور جديدة لحسابك في منصة «العبرية بين يديك». افتح الرابط التالي خلال ساعة:\n${link}\n\nإذا لم تطلب ذلك فتجاهل هذه الرسالة، وستبقى كلمة مرورك كما هي.`,
      html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.8;color:#1d2731">
        <p>مرحباً ${user.name.replace(/[<>&"]/g, '')}،</p>
        <p>طلبتَ تعيين كلمة مرور جديدة لحسابك في منصة «العبرية بين يديك». الرابط صالح لمدة ساعة واحدة:</p>
        <p><a href="${link}" style="background:#1f3a4d;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none">تعيين كلمة مرور جديدة</a></p>
        <p style="color:#5e6872">إذا لم تطلب ذلك فتجاهل هذه الرسالة، وستبقى كلمة مرورك كما هي.</p></div>`,
    });
  } catch (e) {
    console.error('Password reset email failed:', e.message);
    return res.status(502).json({ error: 'تعذّر إرسال الرسالة الآن. حاول مرة أخرى بعد قليل.' });
  }
  done();
});

r.post('/auth/reset', resetLimit, (req, res) => {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  if (password.length < 8 || password.length > 200) return res.status(400).json({ error: 'كلمة المرور يجب أن تتكوّن من 8 أحرف على الأقل.' });
  const row = db.prepare('SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?').get(sha256(token));
  if (!row || row.expires_at < Date.now()) return res.status(400).json({ error: 'الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.' });
  tx(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), row.user_id);
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(row.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
  });
  startSession(res, row.user_id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id)) });
});

// ---------- Student data ----------

r.get('/me/progress', requireUser, (req, res) => {
  const completed = db.prepare('SELECT lesson_id AS lessonId, best_score AS score FROM progress WHERE user_id = ?').all(req.user.id);
  const words = db.prepare('SELECT he, tr, ar, lesson_id AS lessonId FROM saved_words WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({ completed, words, lastLessonId: req.user.last_lesson_id });
});

r.post('/me/lessons/:id/visit', requireUser, (req, res) => {
  const id = Number(req.params.id);
  const lessons = orderedLessons();
  if (!lessons.some((l) => l.id === id)) return res.status(404).json({ error: 'الدرس غير موجود.' });
  if (req.user.role !== 'admin' && !isUnlocked(id, completedSet(req.user.id), lessons)) return res.status(403).json({ error: 'الدرس مقفل.' });
  db.prepare('UPDATE users SET last_lesson_id = ? WHERE id = ?').run(id, req.user.id);
  const last = db.prepare('SELECT type, lesson_id FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(req.user.id);
  if (!(last?.type === 'visit' && last.lesson_id === id)) {
    db.prepare('INSERT INTO activity (user_id, type, lesson_id) VALUES (?, ?, ?)').run(req.user.id, 'visit', id);
  }
  res.json({ ok: true });
});

r.post('/me/words', requireUser, (req, res) => {
  const { he, tr = '', ar = '', lessonId = null } = req.body || {};
  if (typeof he !== 'string' || !he.trim() || he.length > 200) return res.status(400).json({ error: 'كلمة غير صالحة.' });
  const info = db.prepare('INSERT OR IGNORE INTO saved_words (user_id, he, tr, ar, lesson_id) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, he, String(tr).slice(0, 200), String(ar).slice(0, 300), Number(lessonId) || null);
  if (info.changes) db.prepare('INSERT INTO activity (user_id, type, lesson_id, detail) VALUES (?, ?, ?, ?)').run(req.user.id, 'word', Number(lessonId) || null, he);
  res.status(201).json({ ok: true });
});

r.delete('/me/words', requireUser, (req, res) => {
  const he = String(req.query.he || '');
  db.prepare('DELETE FROM saved_words WHERE user_id = ? AND he = ?').run(req.user.id, he);
  res.json({ ok: true });
});

// ---------- Account settings ----------

const passwordHashOf = (id) => db.prepare('SELECT password_hash FROM users WHERE id = ?').get(id).password_hash;

r.put('/me/profile', requireUser, (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'أدخل اسماً من حرفين على الأقل.' });
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});

r.post('/me/password', requireUser, authLimit, (req, res) => {
  const current = String(req.body?.current || '');
  const next = String(req.body?.next || '');
  if (!verifyPassword(current, passwordHashOf(req.user.id))) return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  if (next.length < 8 || next.length > 200) return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تتكوّن من 8 أحرف على الأقل.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(next), req.user.id);
  // Sign out every other device, then keep this one signed in.
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
  startSession(res, req.user.id);
  res.json({ ok: true });
});

r.post('/me/delete', requireUser, authLimit, (req, res) => {
  if (!verifyPassword(String(req.body?.password || ''), passwordHashOf(req.user.id))) return res.status(400).json({ error: 'كلمة المرور غير صحيحة.' });
  if (req.user.role === 'admin' && db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n <= 1) {
    return res.status(400).json({ error: 'لا يمكن حذف حساب المدير الوحيد.' });
  }
  endSession(req, res);
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  res.json({ ok: true });
});

r.get('/me/dashboard', requireUser, (req, res) => {
  const uid = req.user.id;
  const lessons = orderedLessons();
  const done = completedSet(uid);
  const levels = db.prepare('SELECT number, name FROM levels ORDER BY number').all().map((lv) => {
    const ls = lessons.filter((l) => l.level_number === lv.number);
    return { ...lv, total: ls.length, completed: ls.filter((l) => done.has(l.id)).length };
  });

  // Suggested next lesson: the last opened one if unfinished, otherwise the
  // first unfinished lesson after it, otherwise the first unfinished overall.
  let next = null;
  const lastIdx = lessons.findIndex((l) => l.id === req.user.last_lesson_id);
  if (lastIdx >= 0 && !done.has(lessons[lastIdx].id)) next = lessons[lastIdx];
  if (!next) next = lessons.slice(lastIdx + 1).find((l) => !done.has(l.id) && isUnlocked(l.id, done, lessons));
  if (!next) next = lessons.find((l) => !done.has(l.id) && isUnlocked(l.id, done, lessons));

  const currentLevel = next?.level_number
    ?? (lessons.length && done.size === lessons.length ? lessons[lessons.length - 1].level_number : 1);

  const quizzes = db.prepare(`SELECT q.lesson_id AS lessonId, l.title, q.score, q.total, q.created_at AS at
    FROM quiz_results q JOIN lessons l ON l.id = q.lesson_id WHERE q.user_id = ? ORDER BY q.id DESC LIMIT 10`).all(uid);
  const wordsCount = db.prepare('SELECT COUNT(*) AS n FROM saved_words WHERE user_id = ?').get(uid).n;
  const words = db.prepare('SELECT he, tr, ar FROM saved_words WHERE user_id = ? ORDER BY id DESC LIMIT 12').all(uid);
  const history = db.prepare(`SELECT a.type, a.lesson_id AS lessonId, l.title, a.detail, a.created_at AS at
    FROM activity a LEFT JOIN lessons l ON l.id = a.lesson_id WHERE a.user_id = ? ORDER BY a.id DESC LIMIT 20`).all(uid);
  const avg = db.prepare('SELECT AVG(best_score) AS a FROM progress WHERE user_id = ?').get(uid).a;

  res.json({
    user: { ...publicUser(req.user), created_at: db.prepare('SELECT created_at FROM users WHERE id = ?').get(uid).created_at },
    currentLevel,
    levelName: levels.find((l) => l.number === currentLevel)?.name || '',
    totalLessons: lessons.length,
    completedCount: [...done].filter((id) => lessons.some((l) => l.id === id)).length,
    averageScore: avg == null ? null : Math.round(avg),
    levels,
    nextLesson: next ? { id: next.id, title: next.title, level_number: next.level_number, unit_title: next.unit_title } : null,
    quizzes, wordsCount, words, history,
  });
});

export default r;
