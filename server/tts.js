// Pre-generated Hebrew audio (Azure Neural TTS). Files live in server/audio and are
// served at /audio/<file>. The lesson API attaches them to items that have no
// uploaded recording, so pronunciation works on every device.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AUDIO_DIR = process.env.AUDIO_DIR || path.join(import.meta.dirname, 'audio');
fs.mkdirSync(AUDIO_DIR, { recursive: true });

export const VOICES = { f: 'he-IL-HilaNeural', m: 'he-IL-AvriNeural' };
const { AZURE_SPEECH_KEY, AZURE_SPEECH_REGION } = process.env;
export const ttsConfigured = Boolean(AZURE_SPEECH_KEY && AZURE_SPEECH_REGION);

const stripNiqqud = (s) => String(s).replace(/[֑-ׇ]/g, '');

// Speaker names used in the bundled dialogues → voice gender. Lines may also set g: 'f' | 'm'.
const FEMALE = new Set(['דנה', 'אמא', 'מאיה', 'רונית', 'אישה', 'ליאור', 'יעל', 'נועה', 'כתבת', 'מנהלת', 'שירה', 'סטודנטית', 'פקידה', 'ריים']);

export function fileFor(text, gender) {
  const voice = VOICES[gender] || VOICES.f;
  const hash = crypto.createHash('sha1').update(`${voice}|${text.trim()}`).digest('hex').slice(0, 20);
  return `${gender === 'm' ? 'm' : 'f'}-${hash}.mp3`;
}

const exists = (file) => fs.existsSync(path.join(AUDIO_DIR, file));

/** Every Hebrew text in a lesson that should have audio, with the voice gender to use. */
export function audioItems(content) {
  const out = [];
  const add = (obj, text, gender, setter) => {
    if (obj && typeof text === 'string' && text.trim()) out.push({ obj, text: text.trim(), gender, setter });
  };
  for (const v of content.vocabulary || []) add(v, v.say || v.he, 'f');
  for (const g of content.grammar || []) for (const e of g.examples || []) add(e, e.he, 'f');
  for (const s of content.sentences?.items || []) add(s, s.he, 'f');
  for (const l of content.dialogue?.lines || []) {
    add(l, l.he, l.g || (FEMALE.has(stripNiqqud(l.s || '')) ? 'f' : 'm'));
  }
  if (content.reading?.he?.length) add(content.reading, content.reading.he.join('\n'), 'f');
  for (const it of content.listening?.items || []) add(it, it.he, 'm');
  return out;
}

/** Returns a copy of the content with `audio` URLs filled in where a generated file exists. */
export function attachAudio(content) {
  const copy = structuredClone(content);
  for (const item of audioItems(copy)) {
    if (item.obj.audio) continue;
    const file = fileFor(item.text, item.gender);
    if (exists(file)) item.obj.audio = `/audio/${file}`;
  }
  return copy;
}

const escapeXml = (s) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function synthesize(text, gender) {
  const voice = VOICES[gender] || VOICES.f;
  const ssml = `<speak version="1.0" xml:lang="he-IL"><voice name="${voice}"><prosody rate="-8%">${escapeXml(text).replace(/\n/g, '<break time="600ms"/>')}</prosody></voice></speak>`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://${AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': AZURE_SPEECH_KEY,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'hebrew-academy',
      },
      body: ssml,
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 429 || res.status >= 500) {
      await sleep((Number(res.headers.get('retry-after')) || 2 ** attempt * 3) * 1000);
      continue;
    }
    throw new Error(`Azure TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error('Azure TTS: too many retries');
}

/** Generates missing audio files for the given lesson contents. */
export async function generateAudio(contents, { log = () => {}, spacingMs = 3100 } = {}) {
  if (!ttsConfigured) throw new Error('AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are not set.');
  const todo = new Map();
  for (const c of contents) for (const it of audioItems(c)) {
    const file = fileFor(it.text, it.gender);
    if (!exists(file)) todo.set(file, it);
  }
  let done = 0;
  for (const [file, it] of todo) {
    const audio = await synthesize(it.text, it.gender);
    fs.writeFileSync(path.join(AUDIO_DIR, file), audio);
    log(`${++done}/${todo.size} ${it.text.slice(0, 40)}`);
    if (done < todo.size) await sleep(spacingMs); // free tier: ~20 requests per minute
  }
  return { generated: done };
}

let queue = Promise.resolve();
/** Background generation after an admin edits a lesson (no-op when Azure is not configured). */
export function queueAudio(content) {
  if (!ttsConfigured) return;
  queue = queue.then(() => generateAudio([content])).catch((e) => console.error('Audio generation failed:', e.message));
}
