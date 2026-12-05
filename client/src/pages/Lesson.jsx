import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { api, normalizeHebrew, playSequence, sectionLabels, shuffle, speakHebrew, useHebrewVoice } from '../lib.js';
import { getPrefs } from '../prefs.js';
import { ErrorBox, He, HebrewKeyboard, Loading, Mcq, Speak, VoiceNotice } from '../components.jsx';

function Phrase({ item, showTr }) {
  return (
    <div className="phrase">
      <div className="phrase-he"><He>{item.he}</He><Speak text={item.say || item.he} audio={item.audio} /></div>
      {showTr && item.tr && <div className="translit">{item.tr}</div>}
      {showTr && item.ar && <div className="translation">{item.ar}</div>}
    </div>
  );
}

function Vocabulary({ content, lessonId, showTr }) {
  const { savedSet, toggleWord } = useApp();
  const [err, setErr] = useState(null);
  const save = (w) => toggleWord(w, lessonId).catch((e) => setErr(e.message));
  return (
    <>
      {content.objectives?.length > 0 && (
        <div className="card objectives">
          <h3>في هذا الدرس ستتعلّم:</h3>
          <ul className="checklist">{content.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
        </div>
      )}
      {err && <ErrorBox message={err} />}
      <div className="vocab-grid">
        {content.vocabulary.map((w) => {
          const saved = savedSet.has(w.he);
          return (
            <div className="vocab-card" key={w.he}>
              <div className="vocab-top">
                <He big>{w.he}</He>
                <div className="row tight">
                  <Speak text={w.say || w.he} audio={w.audio} />
                  <button type="button" className={`icon-btn ${saved ? 'is-saved' : ''}`} onClick={() => save(w)}
                    aria-pressed={saved} title={saved ? 'إزالة من مفرداتي' : 'حفظ في مفرداتي'}>
                    {saved ? '★' : '☆'}
                  </button>
                </div>
              </div>
              <div className="translit">{w.tr}</div>
              {showTr && <div className="translation">{w.ar}</div>}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Grammar({ content, showTr }) {
  return content.grammar.map((g) => (
    <article className="card grammar" key={g.title}>
      <h3>{g.title}</h3>
      {g.body.map((b, i) => <p key={i}>{b}</p>)}
      {g.table && (
        <div className="table-wrap">
          <table>
            <thead><tr>{g.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {g.table.rows.map((row, i) => (
                <tr key={i}>{row.map((c, j) => <td key={j}>{/[א-ת]/.test(c) ? <He>{c}</He> : c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {g.examples?.length > 0 && (
        <div className="examples">
          <h4>أمثلة</h4>
          {g.examples.map((e) => <Phrase key={e.he} item={e} showTr={showTr} />)}
        </div>
      )}
    </article>
  ));
}

function BuildSentence({ item }) {
  const words = useMemo(() => item.he.trim().split(/\s+/), [item.he]);
  const [pool, setPool] = useState(() => shuffle(words.map((w, i) => ({ w, i }))));
  const [picked, setPicked] = useState([]);
  const [result, setResult] = useState(null);
  const pick = (t) => { setPool((p) => p.filter((x) => x !== t)); setPicked((p) => [...p, t]); setResult(null); };
  const unpick = (t) => { setPicked((p) => p.filter((x) => x !== t)); setPool((p) => [...p, t]); setResult(null); };
  const check = () => setResult(normalizeHebrew(picked.map((t) => t.w).join(' ')) === normalizeHebrew(item.he));
  const reset = () => { setPool(shuffle(words.map((w, i) => ({ w, i })))); setPicked([]); setResult(null); };
  return (
    <div className="card build">
      <p>رتّب الكلمات لتكوّن جملة بمعنى: <strong>«{item.ar}»</strong></p>
      <div className="chips answer-line" dir="rtl" aria-label="جملتك">
        {picked.length === 0 && <span className="muted small">اضغط على الكلمات بالترتيب (من اليمين).</span>}
        {picked.map((t) => <button type="button" key={t.i} className="chip chip-picked" onClick={() => unpick(t)} lang="he">{t.w}</button>)}
      </div>
      <div className="chips" dir="rtl">
        {pool.map((t) => <button type="button" key={t.i} className="chip" onClick={() => pick(t)} lang="he">{t.w}</button>)}
      </div>
      <div className="row">
        <button type="button" className="btn btn-small" disabled={picked.length !== words.length} onClick={check}>تحقّق</button>
        <button type="button" className="btn btn-small btn-ghost" onClick={reset}>إعادة</button>
      </div>
      {result !== null && (
        <p className={`feedback ${result ? 'ok' : 'bad'}`} role="status">
          {result ? 'أحسنت! الجملة صحيحة.' : <>ليست صحيحة بعد. الترتيب الصحيح: <He>{item.he}</He></>}
        </p>
      )}
    </div>
  );
}

function Sentences({ content, showTr }) {
  const { items = [], build = [] } = content.sentences;
  return (
    <>
      {items.length > 0 && <div className="card">{items.map((s) => <Phrase key={s.he} item={s} showTr={showTr} />)}</div>}
      {build.length > 0 && <h3>تمرين: كوّن الجملة</h3>}
      {build.map((b) => <BuildSentence key={b.he} item={b} />)}
    </>
  );
}

function Dialogue({ content, showTr }) {
  const voice = useHebrewVoice();
  const d = content.dialogue;
  return (
    <div className="card">
      <div className="row space-between">
        <div>
          {d.title && <h3>{d.title}</h3>}
          {d.context && <p className="muted">{d.context}</p>}
        </div>
        {d.lines.every((l) => l.audio)
          ? <button type="button" className="btn btn-small btn-ghost" onClick={() => playSequence(d.lines.map((l) => l.audio))}>استمع إلى المحادثة كاملة</button>
          : voice && <button type="button" className="btn btn-small btn-ghost" onClick={() => speakHebrew(d.lines.map((l) => l.he), voice)}>استمع إلى المحادثة كاملة</button>}
      </div>
      <div className="dialogue">
        {d.lines.map((l, i) => (
          <div key={i} className={`bubble ${i % 2 ? 'bubble-b' : 'bubble-a'}`}>
            <span className="speaker"><He>{l.s}</He></span>
            <div className="phrase-he"><He>{l.he}</He><Speak text={l.he} audio={l.audio} /></div>
            {showTr && l.tr && <div className="translit">{l.tr}</div>}
            {showTr && <div className="translation">{l.ar}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Reading({ content, showTr }) {
  const r = content.reading;
  const [showAr, setShowAr] = useState(false);
  return (
    <>
      <article className="card reading">
        <div className="row space-between">
          {r.title ? <h3>{r.title}</h3> : <span />}
          {r.audio && <span className="row tight"><span className="muted small">استمع إلى النص</span><Speak text={r.he.join(' ')} audio={r.audio} /></span>}
        </div>
        <div className="reading-text" lang="he" dir="rtl">{r.he.map((p, i) => <p key={i}>{p}</p>)}</div>
        {r.ar?.length > 0 && (
          <>
            {!showTr && <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowAr((s) => !s)}>{showAr ? 'إخفاء الترجمة' : 'إظهار الترجمة العربية'}</button>}
            {(showTr || showAr) && <div className="reading-ar">{r.ar.map((p, i) => <p key={i}>{p}</p>)}</div>}
          </>
        )}
      </article>
      {r.questions?.length > 0 && <h3>أسئلة الفهم</h3>}
      {r.questions?.map((q, i) => <Mcq key={i} index={i} {...q} />)}
    </>
  );
}

function ListeningItem({ item, index }) {
  const voice = useHebrewVoice();
  const canPlay = Boolean(item.audio || voice);
  const [reveal, setReveal] = useState(false);
  return (
    <div className="card listening">
      <div className="row">
        <span className="q-num">{index + 1}.</span>
        {canPlay
          ? <Speak text={item.he} audio={item.audio} label="شغّل التسجيل" />
          : <span className="muted small">لا يتوفّر صوت؛ اعرض النص واقرأه بدلاً من ذلك.</span>}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => setReveal((r) => !r)}>
          {reveal ? 'إخفاء النص' : 'عرض النص'}
        </button>
      </div>
      {reveal && <Phrase item={item} showTr />}
      <Mcq q={item.q} options={item.options} answer={item.answer} />
    </div>
  );
}

function Listening({ content }) {
  return (
    <>
      {content.listening.intro && <p>{content.listening.intro}</p>}
      {content.listening.items.map((it, i) => <ListeningItem key={i} item={it} index={i} />)}
    </>
  );
}

function WritingItem({ item, index }) {
  const [value, setValue] = useState('');
  const [result, setResult] = useState(null);
  const [kb, setKb] = useState(false);
  const ref = useRef(null);
  const insert = (ch) => {
    const el = ref.current;
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? value.length;
    const next = value.slice(0, s) + ch + value.slice(e);
    setValue(next);
    setResult(null);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + ch.length, s + ch.length); });
  };
  const backspace = () => {
    const el = ref.current;
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? value.length;
    const from = s === e ? Math.max(0, s - 1) : s;
    setValue(value.slice(0, from) + value.slice(e));
    setResult(null);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(from, from); });
  };
  const check = (e) => {
    e.preventDefault();
    setResult(item.answers.some((a) => normalizeHebrew(a) === normalizeHebrew(value)));
  };
  return (
    <form className="card writing" onSubmit={check}>
      <label htmlFor={`w-${index}`}><span className="q-num">{index + 1}.</span> {item.prompt}</label>
      <div className="row">
        <input id={`w-${index}`} ref={ref} className="input he-input" lang="he" dir="rtl" value={value}
          onChange={(e) => { setValue(e.target.value); setResult(null); }} autoComplete="off" spellCheck="false" />
        <button type="submit" className="btn btn-small" disabled={!value.trim()}>تحقّق</button>
      </div>
      <div className="row">
        <button type="button" className="link-btn small" onClick={() => setKb((k) => !k)}>{kb ? 'إخفاء لوحة المفاتيح العبرية' : 'إظهار لوحة المفاتيح العبرية'}</button>
        {item.hint && <span className="muted small">تلميح: {item.hint}</span>}
      </div>
      {kb && <HebrewKeyboard onKey={insert} onBackspace={backspace} />}
      {result !== null && (
        <p className={`feedback ${result ? 'ok' : 'bad'}`} role="status">
          {result ? 'إجابة صحيحة!' : <>ليست صحيحة. الإجابة المتوقّعة: <He>{item.answers[0]}</He></>}
        </p>
      )}
    </form>
  );
}

function Writing({ content }) {
  return (
    <>
      <p className="muted">اكتب الإجابة بالحروف العبرية. لا تُحتسب الحركات وعلامات الترقيم عند التصحيح.</p>
      {content.writing.map((w, i) => <WritingItem key={i} item={w} index={i} />)}
    </>
  );
}

function Quiz({ lesson, nav }) {
  const { recordQuiz, user } = useApp();
  const quiz = lesson.content.quiz;
  const [answers, setAnswers] = useState(() => quiz.map(() => null));
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api(`/lessons/${lesson.id}/quiz`, { method: 'POST', body: { answers } });
      recordQuiz(lesson.id, r);
      setResult(r);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const retry = () => { setAnswers(quiz.map(() => null)); setResult(null); };
  const nextNeedsAccount = !user && nav.next && nav.next.level_number > 1;

  return (
    <>
      <p className="muted">أجب عن جميع الأسئلة ثم اضغط «إنهاء الاختبار». يُعدّ الدرس مكتملاً عند الحصول على 60% أو أكثر.</p>
      {quiz.map((q, i) => (
        <fieldset className="mcq" key={i}>
          <legend><span className="q-num">{i + 1}.</span> {q.q}</legend>
          <div className="options">
            {q.options.map((o, j) => {
              let cls = 'option';
              if (result) {
                if (j === result.correct[i]) cls += ' correct';
                else if (j === answers[i]) cls += ' wrong';
              } else if (answers[i] === j) cls += ' selected';
              return (
                <button type="button" key={j} className={cls} disabled={Boolean(result)} aria-pressed={answers[i] === j}
                  onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))}>
                  {/[א-ת]/.test(o) ? <He>{o}</He> : o}
                </button>
              );
            })}
          </div>
          {result?.explain[i] && <p className="muted small">{result.explain[i]}</p>}
        </fieldset>
      ))}
      {err && <ErrorBox message={err} />}
      {!result && (
        <button type="button" className="btn" disabled={busy || answers.some((a) => a === null)} onClick={submit}>
          {busy ? 'جارٍ التصحيح…' : 'إنهاء الاختبار'}
        </button>
      )}
      {result && (
        <div className={`card result ${result.passed ? 'result-ok' : 'result-bad'}`} role="status">
          <h3>نتيجتك: {result.score} من {result.total} ({Math.round((result.score / result.total) * 100)}%)</h3>
          {result.passed ? (
            <>
              <p>أحسنت! أكملت هذا الدرس{user ? ' وحُفظت النتيجة في حسابك.' : '. حُفظ تقدّمك على هذا الجهاز.'}</p>
              <div className="row">
                {nav.next && !nextNeedsAccount && <Link className="btn" to={`/lessons/${nav.next.id}`}>الدرس التالي: {nav.next.title}</Link>}
                {nextNeedsAccount && <Link className="btn" to="/register?reason=level2">أكملت المستوى الأول! أنشئ حساباً مجانياً للمتابعة</Link>}
                {!nav.next && <Link className="btn" to="/levels">أكملت المنهج كاملاً — إلى المستويات</Link>}
                <button type="button" className="btn btn-ghost" onClick={retry}>أعد الاختبار</button>
              </div>
            </>
          ) : (
            <>
              <p>تحتاج إلى 60% على الأقل لإكمال الدرس. راجع الأقسام السابقة ثم أعد المحاولة.</p>
              <button type="button" className="btn" onClick={retry}>أعد المحاولة</button>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** True when some Hebrew item in the lesson has no recording, so the browser voice would be needed. */
function needsVoice(c) {
  const items = [
    ...(c.vocabulary || []), ...(c.sentences?.items || []), ...(c.dialogue?.lines || []),
    ...(c.listening?.items || []), ...(c.grammar || []).flatMap((g) => g.examples || []),
  ];
  return items.some((i) => !i.audio);
}

const ORDER = ['vocabulary', 'grammar', 'sentences', 'dialogue', 'reading', 'listening', 'writing', 'quiz'];

function hasSection(c, key) {
  const v = c[key];
  if (!v) return false;
  if (key === 'sentences') return (v.items?.length || 0) + (v.build?.length || 0) > 0;
  if (key === 'dialogue') return v.lines?.length > 0;
  if (key === 'reading') return v.he?.length > 0;
  if (key === 'listening') return v.items?.length > 0;
  return Array.isArray(v) ? v.length > 0 : true;
}

export default function LessonPage() {
  const { id } = useParams();
  const lessonId = Number(id);
  const { visit, completedMap, user, catalog, accessOf } = useApp();
  const [state, setState] = useState({ loading: true });
  const [tab, setTab] = useState(null);
  const [showTr, setShowTr] = useState(true);
  const topRef = useRef(null);

  useEffect(() => {
    if (user === undefined) return undefined; // wait for session check
    let alive = true;
    setState({ loading: true });
    api(`/lessons/${lessonId}`)
      .then((data) => {
        if (!alive) return;
        setState({ data });
        const pref = getPrefs().showTr;
        setShowTr(pref === 'auto' ? data.lesson.level_number <= 3 : pref === 'on');
        setTab(ORDER.find((k) => hasSection(data.lesson.content, k)) || null);
        visit(lessonId);
      })
      .catch((e) => alive && setState({ error: e }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, user]);

  if (state.loading) return <Loading />;
  if (state.error) {
    const e = state.error;
    return (
      <div className="container section narrow center">
        {e.data?.lesson && <p className="muted">المستوى {e.data.lesson.level_number} · {e.data.lesson.title}</p>}
        <h1 className="h2">{e.code === 'account_required' ? 'هذا الدرس يتطلّب حساباً' : e.code === 'locked' ? 'الدرس مقفل' : 'تعذّر فتح الدرس'}</h1>
        <p>{e.message}</p>
        <div className="row center">
          {e.code === 'account_required' && <><Link className="btn" to="/register?reason=level2">إنشاء حساب مجاني</Link><Link className="btn btn-ghost" to="/login">تسجيل الدخول</Link></>}
          {e.code === 'locked' && e.data?.lesson && <Link className="btn" to={`/levels/${e.data.lesson.level_number}`}>العودة إلى المستوى</Link>}
          {!e.code && <Link className="btn" to="/levels">المستويات</Link>}
        </div>
      </div>
    );
  }

  const { lesson, nav } = state.data;
  const c = lesson.content;
  const sections = ORDER.filter((k) => hasSection(c, k));
  const idx = sections.indexOf(tab);
  const go = (k) => { setTab(k); topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const score = completedMap.get(lesson.id);

  return (
    <div className="container section lesson">
      <nav className="breadcrumbs">
        <Link to="/levels">المستويات</Link> <span>›</span>
        <Link to={`/levels/${lesson.level_number}`}>المستوى {lesson.level_number}: {lesson.level_name}</Link> <span>›</span>
        <span>{lesson.unit_title}</span>
      </nav>
      <header className="lesson-head">
        <div>
          <h1>{lesson.title}</h1>
          <p className="section-lead">{lesson.summary}</p>
          <div className="row tight">
            {lesson.track !== 'core' && catalog && <span className="tag">{catalog.tracks[lesson.track]}</span>}
            {score !== undefined && <span className="tag tag-ok">مكتمل · أفضل نتيجة {score}%</span>}
          </div>
        </div>
        <label className="switch">
          <input type="checkbox" checked={showTr} onChange={(e) => setShowTr(e.target.checked)} />
          <span>إظهار النطق والترجمة</span>
        </label>
      </header>
      <VoiceNotice needed={needsVoice(c)} />

      <div ref={topRef} className="lesson-layout">
        <nav className="section-nav" aria-label="أقسام الدرس">
          {sections.map((k, i) => (
            <button type="button" key={k} className={k === tab ? 'active' : ''} aria-current={k === tab ? 'step' : undefined} onClick={() => go(k)}>
              <span className="step-num">{i + 1}</span>{sectionLabels[k]}
            </button>
          ))}
        </nav>

        <section className="lesson-body" aria-live="polite">
          {!sections.length && <p className="muted">لا يحتوي هذا الدرس على محتوى بعد.</p>}
          {tab && <h2 className="h3 section-title">{sectionLabels[tab]}</h2>}
          {tab === 'vocabulary' && <Vocabulary content={c} lessonId={lesson.id} showTr={showTr} />}
          {tab === 'grammar' && <Grammar content={c} showTr={showTr} />}
          {tab === 'sentences' && <Sentences content={c} showTr={showTr} />}
          {tab === 'dialogue' && <Dialogue content={c} showTr={showTr} />}
          {tab === 'reading' && <Reading content={c} showTr={showTr} />}
          {tab === 'listening' && <Listening content={c} />}
          {tab === 'writing' && <Writing content={c} />}
          {tab === 'quiz' && <Quiz key={lesson.id} lesson={lesson} nav={nav} />}

          <div className="row space-between section-pager">
            {idx > 0 ? <button type="button" className="btn btn-ghost" onClick={() => go(sections[idx - 1])}>→ {sectionLabels[sections[idx - 1]]}</button> : <span />}
            {idx < sections.length - 1 && <button type="button" className="btn" onClick={() => go(sections[idx + 1])}>التالي: {sectionLabels[sections[idx + 1]]} ←</button>}
          </div>
        </section>
      </div>

      <div className="row space-between lesson-nav">
        {nav.prev ? <Link to={`/lessons/${nav.prev.id}`} className="muted">→ الدرس السابق: {nav.prev.title}</Link> : <span />}
        {nav.next && accessOf(nav.next.id) === 'open' && <Link to={`/lessons/${nav.next.id}`} className="muted">الدرس التالي: {nav.next.title} ←</Link>}
      </div>
    </div>
  );
}
