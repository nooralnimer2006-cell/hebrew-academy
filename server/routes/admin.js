import { Router } from 'express';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../db.js';
import { requireAdmin } from '../auth.js';
import { validateContent, TRACKS } from '../content/schema.js';
import { queueAudio } from '../tts.js';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(import.meta.dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const AUDIO_TYPES = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a' };

const r = Router();
r.use(requireAdmin);

const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);

r.get('/overview', (_req, res) => {
  const stats = {
    students: db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'student'").get().n,
    lessons: db.prepare('SELECT COUNT(*) AS n FROM lessons').get().n,
    published: db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE published = 1').get().n,
    completions: db.prepare('SELECT COUNT(*) AS n FROM progress').get().n,
    quizzes: db.prepare('SELECT COUNT(*) AS n FROM quiz_results').get().n,
  };
  const levels = db.prepare('SELECT id, number, name, description, goals FROM levels ORDER BY number').all();
  const units = db.prepare('SELECT * FROM units ORDER BY position, id').all();
  const lessons = db.prepare('SELECT id, unit_id, title, track, position, published, updated_at FROM lessons ORDER BY position, id').all();
  res.json({
    stats,
    tracks: TRACKS,
    levels: levels.map((lv) => ({
      ...lv,
      goals: JSON.parse(lv.goals || '[]'),
      units: units.filter((u) => u.level_id === lv.id).map((u) => ({ ...u, lessons: lessons.filter((l) => l.unit_id === u.id) })),
    })),
  });
});

r.put('/levels/:id', (req, res) => {
  const goals = Array.isArray(req.body?.goals) ? req.body.goals.map((g) => str(g)).filter(Boolean) : [];
  const name = str(req.body?.name, 120);
  if (!name) return res.status(400).json({ error: 'اسم المستوى مطلوب.' });
  db.prepare('UPDATE levels SET name = ?, description = ?, goals = ? WHERE id = ?')
    .run(name, str(req.body?.description, 2000), JSON.stringify(goals), Number(req.params.id));
  res.json({ ok: true });
});

r.post('/units', (req, res) => {
  const levelId = Number(req.body?.level_id);
  const title = str(req.body?.title, 200);
  if (!title || !db.prepare('SELECT 1 FROM levels WHERE id = ?').get(levelId)) return res.status(400).json({ error: 'العنوان والمستوى مطلوبان.' });
  const pos = db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM units WHERE level_id = ?').get(levelId).p;
  const id = db.prepare('INSERT INTO units (level_id, title, description, position) VALUES (?, ?, ?, ?)').run(levelId, title, str(req.body?.description, 1000), pos).lastInsertRowid;
  res.status(201).json({ id: Number(id) });
});

r.put('/units/:id', (req, res) => {
  const title = str(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'العنوان مطلوب.' });
  db.prepare('UPDATE units SET title = ?, description = ?, position = ? WHERE id = ?')
    .run(title, str(req.body?.description, 1000), Number(req.body?.position) || 0, Number(req.params.id));
  res.json({ ok: true });
});

r.delete('/units/:id', (req, res) => {
  const n = db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE unit_id = ?').get(Number(req.params.id)).n;
  if (n) return res.status(400).json({ error: 'لا يمكن حذف وحدة تحتوي على دروس. انقل الدروس أو احذفها أولاً.' });
  db.prepare('DELETE FROM units WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

r.get('/lessons/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'الدرس غير موجود.' });
  res.json({ lesson: { ...row, content: JSON.parse(row.content) } });
});

function readLessonBody(body) {
  const unitId = Number(body?.unit_id);
  const title = str(body?.title, 200);
  const track = TRACKS[body?.track] ? body.track : 'core';
  const content = body?.content ?? {};
  const errors = [];
  if (!title) errors.push('عنوان الدرس مطلوب.');
  if (!db.prepare('SELECT 1 FROM units WHERE id = ?').get(unitId)) errors.push('اختر وحدة صحيحة.');
  errors.push(...validateContent(content));
  return {
    errors,
    data: { unitId, title, track, content, summary: str(body?.summary, 1000), published: body?.published ? 1 : 0, position: Number(body?.position) || 0 },
  };
}

r.post('/lessons', (req, res) => {
  const { errors, data } = readLessonBody(req.body);
  if (errors.length) return res.status(400).json({ error: errors[0], errors });
  const pos = data.position || db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM lessons WHERE unit_id = ?').get(data.unitId).p;
  const id = db.prepare('INSERT INTO lessons (unit_id, title, summary, track, position, published, content) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(data.unitId, data.title, data.summary, data.track, pos, data.published, JSON.stringify(data.content)).lastInsertRowid;
  queueAudio(data.content);
  res.status(201).json({ id: Number(id) });
});

r.put('/lessons/:id', (req, res) => {
  const { errors, data } = readLessonBody(req.body);
  if (errors.length) return res.status(400).json({ error: errors[0], errors });
  const info = db.prepare(`UPDATE lessons SET unit_id = ?, title = ?, summary = ?, track = ?, position = ?, published = ?, content = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(data.unitId, data.title, data.summary, data.track, data.position, data.published, JSON.stringify(data.content), Number(req.params.id));
  if (!info.changes) return res.status(404).json({ error: 'الدرس غير موجود.' });
  queueAudio(data.content);
  res.json({ ok: true });
});

r.delete('/lessons/:id', (req, res) => {
  db.prepare('DELETE FROM lessons WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

r.post('/audio', express.raw({ type: 'audio/*', limit: '15mb' }), (req, res) => {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const ext = AUDIO_TYPES[type];
  if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'صيغة الملف غير مدعومة. استخدم MP3 أو WAV أو OGG أو M4A.' });
  const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), req.body);
  res.status(201).json({ url: `/uploads/${name}` });
});

export default r;
