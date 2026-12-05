import { useEffect, useState } from 'react';

import { getPrefs } from './prefs.js';

export async function api(path, { method = 'GET', body, raw, contentType } = {}) {
  const headers = { 'x-academy': '1' };
  if (raw) headers['content-type'] = contentType;
  else if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'تعذّر الاتصال بالخادم.');
    err.status = res.status;
    err.code = data.code;
    err.data = data;
    throw err;
  }
  return data;
}

// ---------- Hebrew text helpers ----------

/** Strip niqqud/cantillation and punctuation so answers compare fairly. */
export function normalizeHebrew(s) {
  return String(s || '')
    .replace(/[֑-ׇ]/g, '')
    .replace(/[^א-ת\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- Speech (pronunciation) ----------

const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

function findHebrewVoice() {
  if (!hasSpeech) return null;
  return window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('he')) || null;
}

/** Returns the browser's Hebrew voice, or null when none is installed. */
export function useHebrewVoice() {
  const [voice, setVoice] = useState(findHebrewVoice);
  useEffect(() => {
    if (!hasSpeech) return undefined;
    const update = () => setVoice(findHebrewVoice());
    window.speechSynthesis.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  return voice;
}

let currentAudio = null;
let sequenceToken = 0;

export function playAudio(url, fromSequence = false) {
  if (!fromSequence) sequenceToken++; // any other playback stops a running sequence
  if (hasSpeech) window.speechSynthesis.cancel();
  currentAudio?.pause();
  currentAudio = new Audio(url);
  currentAudio.playbackRate = getPrefs().audioRate || 1;
  return currentAudio.play();
}

/** Plays recordings one after another (e.g. a whole dialogue). */
export async function playSequence(urls) {
  const token = ++sequenceToken;
  for (const url of urls) {
    if (token !== sequenceToken) return;
    await playAudio(url, true).catch(() => {});
    await new Promise((resolve) => {
      currentAudio.onended = resolve;
      currentAudio.onerror = resolve;
      currentAudio.onpause = resolve;
    });
    await new Promise((r) => setTimeout(r, 350));
  }
}

export function speakHebrew(texts, voice, rate = 0.85) {
  if (!hasSpeech || !voice) return;
  currentAudio?.pause();
  window.speechSynthesis.cancel();
  for (const text of [].concat(texts)) {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = rate;
    window.speechSynthesis.speak(u);
  }
}

// ---------- Curriculum helpers ----------

export function flattenLessons(levels) {
  const out = [];
  for (const lv of levels || []) for (const u of lv.units) for (const l of u.lessons) {
    out.push({ ...l, level_number: lv.number, level_name: lv.name, unit_title: u.title });
  }
  return out;
}

export const sectionLabels = {
  vocabulary: 'المفردات والنطق',
  grammar: 'القواعد',
  sentences: 'تكوين الجمل',
  dialogue: 'المحادثة',
  reading: 'فهم المقروء',
  listening: 'فهم المسموع',
  writing: 'الكتابة',
  quiz: 'الاختبار',
};

export function formatDate(s) {
  if (!s) return '';
  const d = new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`);
  return d.toLocaleDateString('ar', { day: 'numeric', month: 'long', year: 'numeric' });
}
