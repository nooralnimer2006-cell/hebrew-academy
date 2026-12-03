import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { api, shuffle } from '../lib.js';
import { ErrorBox, He, Loading, Speak, VoiceNotice } from '../components.jsx';

function Flashcards({ words, onRestart }) {
  const { savedSet, toggleWord } = useApp();
  const [deck] = useState(() => shuffle(words));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [known, setKnown] = useState(0);
  const [missed, setMissed] = useState([]);

  if (i >= deck.length) {
    return (
      <div className="card center">
        <h2 className="h3">انتهت الجولة</h2>
        <p>عرفت {known} من {deck.length} كلمة.</p>
        {missed.length > 0 && (
          <>
            <p className="muted">كلمات تحتاج إلى مراجعة:</p>
            <ul className="word-list">{missed.map((w) => <li key={w.he}><He>{w.he}</He> — {w.ar}</li>)}</ul>
          </>
        )}
        <button type="button" className="btn" onClick={onRestart}>جولة جديدة</button>
      </div>
    );
  }

  const w = deck[i];
  const next = (ok) => {
    if (ok) setKnown((k) => k + 1);
    else setMissed((m) => [...m, w]);
    setFlipped(false);
    setI((x) => x + 1);
  };
  const saved = savedSet.has(w.he);

  return (
    <div className="flash-wrap">
      <div className="row space-between">
        <span className="muted small">البطاقة {i + 1} من {deck.length}</span>
        <label className="switch">
          <input type="checkbox" checked={reverse} onChange={(e) => { setReverse(e.target.checked); setFlipped(false); }} />
          <span>اعرض المعنى العربي أولاً</span>
        </label>
      </div>
      <div className="card flashcard">
        {(!reverse || flipped) && (
          <div className="row center"><He big>{w.he}</He><Speak text={w.say || w.he} audio={w.audio} /></div>
        )}
        {(reverse || flipped) && <p className="flash-ar">{w.ar}</p>}
        {flipped && w.tr && <p className="translit">{w.tr}</p>}
        {w.lessonTitle && flipped && <p className="muted small">من درس: {w.lessonTitle}</p>}
      </div>
      {!flipped ? (
        <button type="button" className="btn btn-block" onClick={() => setFlipped(true)}>{reverse ? 'أظهر الكلمة العبرية' : 'أظهر المعنى'}</button>
      ) : (
        <div className="row center">
          <button type="button" className="btn" onClick={() => next(true)}>عرفتها</button>
          <button type="button" className="btn btn-ghost" onClick={() => next(false)}>لم أعرفها</button>
          <button type="button" className="link-btn" onClick={() => toggleWord(w, w.lessonId).catch(() => {})}>{saved ? '★ محفوظة' : '☆ احفظها'}</button>
        </div>
      )}
    </div>
  );
}

export default function PracticePage() {
  const { progress, user, catalog } = useApp();
  const [params, setParams] = useSearchParams();
  const source = params.get('source') || 'level-1';
  const [state, setState] = useState({ loading: true });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (user === undefined) return;
    if (source === 'saved') {
      setState({ words: progress.words });
      return;
    }
    const level = Number(source.split('-')[1]) || 1;
    setState({ loading: true });
    api(`/vocabulary?level=${level}`).then((d) => setState({ words: d.words })).catch((e) => setState({ error: e }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, user, round]);

  return (
    <div className="container section narrow">
      <h1>تدريب المفردات</h1>
      <p className="section-lead">بطاقات تعليمية لمراجعة كلمات كل مستوى أو كلماتك المحفوظة. قل الكلمة بصوت مرتفع قبل أن تقلب البطاقة.</p>
      <div className="row">
        <label htmlFor="src">مصدر الكلمات:</label>
        <select id="src" className="input select" value={source} onChange={(e) => { setParams({ source: e.target.value }); setRound((r) => r + 1); }}>
          <option value="saved">مفرداتي المحفوظة ({progress.words.length})</option>
          {catalog?.levels.map((lv) => (
            <option key={lv.number} value={`level-${lv.number}`} disabled={!user && lv.number > 1}>
              المستوى {lv.number}: {lv.name}{!user && lv.number > 1 ? ' (يتطلّب حساباً)' : ''}
            </option>
          ))}
        </select>
      </div>
      <VoiceNotice needed={!state.words || state.words.some((w) => !w.audio)} />
      {state.loading && <Loading />}
      {state.error && <ErrorBox message={state.error.message} />}
      {state.words && state.words.length === 0 && (
        <div className="notice">
          {source === 'saved'
            ? <>لم تحفظ أيّ كلمة بعد. اضغط على النجمة ☆ بجانب أيّ مفردة داخل الدروس لإضافتها هنا. <Link to="/levels/1">ابدأ من المستوى الأول</Link></>
            : 'لا توجد مفردات في هذا المستوى بعد.'}
        </div>
      )}
      {state.words?.length > 0 && <Flashcards key={`${source}-${round}`} words={state.words} onRestart={() => setRound((r) => r + 1)} />}
    </div>
  );
}
