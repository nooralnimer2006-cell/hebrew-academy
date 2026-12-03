import { useState } from 'react';
import { playAudio, speakHebrew, useHebrewVoice } from './lib.js';

export function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="var(--primary)" />
      <path d="M14 46 L32 40 L50 46" stroke="var(--accent-light)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <text x="32" y="37" fontFamily="Noto Sans Hebrew, Arial" fontSize="26" fontWeight="600" fill="#f6f3ec" textAnchor="middle">א</text>
    </svg>
  );
}

export function He({ children, big, className = '' }) {
  return <span lang="he" dir="rtl" className={`he ${big ? 'he-big' : ''} ${className}`}>{children}</span>;
}

/** Pronunciation button: plays an uploaded recording, else the browser's Hebrew voice. */
export function Speak({ text, audio, label = 'استمع' }) {
  const voice = useHebrewVoice();
  const available = Boolean(audio || voice);
  const onClick = () => (audio ? playAudio(audio).catch(() => {}) : speakHebrew(text, voice));
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={onClick}
      disabled={!available}
      title={available ? label : 'لا يتوفّر صوت عبري في هذا المتصفح'}
      aria-label={`${label}: ${Array.isArray(text) ? '' : text}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 10v4h4l5 4V6L7 10H3zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" /></svg>
    </button>
  );
}

export function VoiceNotice({ needed = true }) {
  const voice = useHebrewVoice();
  if (voice || !needed) return null;
  return (
    <div className="notice">
      لا يتوفّر صوت عبري في متصفحك، لذلك ستعمل أزرار الاستماع فقط مع التسجيلات المرفوعة. لتفعيل النطق الآلي على Windows:
      الإعدادات ← الوقت واللغة ← اللغة والمنطقة ← أضف «العبرية» مع ميزة «الكلام»، ثم أعد فتح المتصفح. في تمارين الاستماع يمكنك عرض النص بدلاً من ذلك.
    </div>
  );
}

const ROWS = [
  ['ק', 'ר', 'א', 'ט', 'ו', 'ן', 'ם', 'פ'],
  ['ש', 'ד', 'ג', 'כ', 'ע', 'י', 'ח', 'ל', 'ך', 'ף'],
  ['ז', 'ס', 'ב', 'ה', 'נ', 'מ', 'צ', 'ת', 'ץ'],
];

/** On-screen Hebrew keyboard (standard Israeli layout) for learners without one. */
export function HebrewKeyboard({ onKey, onBackspace }) {
  return (
    <div className="keyboard" dir="ltr" aria-label="لوحة مفاتيح عبرية">
      {ROWS.map((row, i) => (
        <div className="kb-row" key={i}>
          {row.map((ch) => (
            <button type="button" key={ch} className="kb-key" lang="he" onClick={() => onKey(ch)}>{ch}</button>
          ))}
        </div>
      ))}
      <div className="kb-row">
        <button type="button" className="kb-key kb-wide" onClick={onBackspace}>حذف ⌫</button>
        <button type="button" className="kb-key kb-space" onClick={() => onKey(' ')}>مسافة</button>
      </div>
    </div>
  );
}

const hasHebrew = (s) => /[א-ת]/.test(s);

/** Self-checking multiple-choice question. */
export function Mcq({ q, options, answer, explain, index }) {
  const [chosen, setChosen] = useState(null);
  const done = chosen !== null;
  return (
    <fieldset className="mcq">
      <legend>{index != null && <span className="q-num">{index + 1}.</span>} {hasHebrew(q) ? <He>{q}</He> : q}</legend>
      <div className="options">
        {options.map((o, i) => {
          let cls = 'option';
          if (done && i === answer) cls += ' correct';
          else if (done && i === chosen) cls += ' wrong';
          return (
            <button type="button" key={i} className={cls} disabled={done} onClick={() => setChosen(i)}>
              {hasHebrew(o) ? <He>{o}</He> : o}
            </button>
          );
        })}
      </div>
      {done && (
        <p className={chosen === answer ? 'feedback ok' : 'feedback bad'} role="status">
          {chosen === answer ? 'إجابة صحيحة.' : 'إجابة غير صحيحة، والصحيحة مظلّلة بالأخضر.'} {explain}
        </p>
      )}
    </fieldset>
  );
}

export function ProgressBar({ value, label }) {
  const v = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div className="progress" role="progressbar" aria-valuenow={v} aria-valuemin="0" aria-valuemax="100" aria-label={label}>
      <div className="progress-fill" style={{ width: `${v}%` }} />
    </div>
  );
}

export function Loading() {
  return <p className="muted center pad">جارٍ التحميل…</p>;
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="notice notice-bad">
      {message}
      {onRetry && <button type="button" className="btn btn-small" onClick={onRetry}>إعادة المحاولة</button>}
    </div>
  );
}
