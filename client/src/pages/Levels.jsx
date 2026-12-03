import { Link, useParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading, ProgressBar } from '../components.jsx';
import { LevelCard } from './Home.jsx';

export function LevelsPage() {
  const { catalog, catalogError, loadCatalog } = useApp();
  return (
    <div className="container section">
      <h1>المستويات التعليمية</h1>
      <p className="section-lead">من التأسيس من الصفر حتى المستوى المتقدم. اختر مستوى لترى وحداته ودروسه.</p>
      {catalogError && <ErrorBox message={catalogError} onRetry={loadCatalog} />}
      {!catalog && !catalogError && <Loading />}
      <div className="grid grid-levels">{catalog?.levels.map((lv) => <LevelCard key={lv.id} level={lv} />)}</div>
    </div>
  );
}

export function LessonRow({ lesson, index }) {
  const { accessOf, completedMap, catalog } = useApp();
  const access = accessOf(lesson.id);
  const score = completedMap.get(lesson.id);
  const done = score !== undefined;
  const status = done ? `مكتمل · ${score}%` : access === 'open' ? 'متاح' : access === 'account' ? 'يتطلّب حساباً' : 'مقفل';
  const inner = (
    <>
      <span className={`lesson-index ${done ? 'done' : ''}`}>{done ? '✓' : index}</span>
      <span className="lesson-text">
        <strong>{lesson.title}</strong>
        <span className="muted small">{lesson.summary}</span>
        {lesson.track !== 'core' && catalog && <span className="tag">{catalog.tracks[lesson.track]}</span>}
      </span>
      <span className={`lesson-status status-${done ? 'done' : access}`}>{status}</span>
    </>
  );
  if (access === 'open') return <Link to={`/lessons/${lesson.id}`} className="lesson-row">{inner}</Link>;
  if (access === 'account') return <Link to="/register?reason=level2" className="lesson-row is-locked">{inner}</Link>;
  return <div className="lesson-row is-locked" title="أكمل الدرس السابق أولاً">{inner}</div>;
}

export function LevelPage() {
  const { number } = useParams();
  const { catalog, catalogError, loadCatalog, completedMap, user } = useApp();
  if (catalogError) return <div className="container section"><ErrorBox message={catalogError} onRetry={loadCatalog} /></div>;
  if (!catalog) return <Loading />;
  const level = catalog.levels.find((l) => l.number === Number(number));
  if (!level) return <div className="container section"><h1>المستوى غير موجود</h1></div>;

  const all = level.units.flatMap((u) => u.lessons);
  const done = all.filter((l) => completedMap.has(l.id)).length;
  const prev = catalog.levels.find((l) => l.number === level.number - 1);
  const next = catalog.levels.find((l) => l.number === level.number + 1);
  let counter = 0;

  return (
    <div className="container section narrow">
      <nav className="breadcrumbs"><Link to="/levels">المستويات</Link> <span>›</span> <span>المستوى {level.number}</span></nav>
      <h1>المستوى {level.number}: {level.name}</h1>
      <p className="section-lead">{level.description}</p>

      {!user && level.number > 1 && (
        <div className="notice">
          يمكنك استعراض محتوى هذا المستوى، أما دراسة دروسه فتتطلّب حساباً مجانياً يحفظ تقدّمك.{' '}
          <Link to="/register?reason=level2">أنشئ حساباً الآن</Link>
        </div>
      )}

      <div className="card">
        <h2 className="h3">أهداف المستوى</h2>
        <ul className="checklist">{level.goals.map((g) => <li key={g}>{g}</li>)}</ul>
        {all.length > 0 && (
          <>
            <p className="muted small">أكملت {done} من {all.length} دروس</p>
            <ProgressBar value={(done / all.length) * 100} label="تقدّم المستوى" />
          </>
        )}
      </div>

      {level.units.map((u, ui) => (
        <section key={u.id} className="unit">
          <h2 className="h3">الوحدة {ui + 1}: {u.title}</h2>
          {u.description && <p className="muted">{u.description}</p>}
          <div className="lesson-list">
            {u.lessons.length === 0 && <p className="muted">لا توجد دروس منشورة في هذه الوحدة بعد.</p>}
            {u.lessons.map((l) => <LessonRow key={l.id} lesson={l} index={++counter} />)}
          </div>
        </section>
      ))}

      <div className="row space-between">
        {prev ? <Link to={`/levels/${prev.number}`} className="btn btn-ghost">→ المستوى {prev.number}</Link> : <span />}
        {next && <Link to={`/levels/${next.number}`} className="btn btn-ghost">المستوى {next.number} ←</Link>}
      </div>
    </div>
  );
}
