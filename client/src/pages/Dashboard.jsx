import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { api, formatDate } from '../lib.js';
import { ErrorBox, He, Loading, ProgressBar } from '../components.jsx';

const ACTIVITY = {
  register: 'أنشأت حسابك',
  visit: 'فتحت درس',
  quiz: 'أجريت اختبار',
  complete: 'أكملت درس',
  word: 'حفظت كلمة',
};

function GuestDashboard() {
  const { lessons, completedMap, progress, nextLesson, guestQuizzes } = useApp();
  const quizzes = guestQuizzes();
  const levelOne = lessons.filter((l) => l.level_number === 1);
  const done = levelOne.filter((l) => completedMap.has(l.id)).length;
  return (
    <div className="container section narrow">
      <h1>تقدّمك كزائر</h1>
      <div className="notice">
        يُحفظ تقدّمك حالياً على هذا الجهاز فقط. أنشئ حساباً مجانياً لحفظه بشكل دائم والوصول إلى المستويات الستة — وسيُنقل ما أنجزته إلى حسابك.
        <div className="row"><Link className="btn btn-small" to="/register">إنشاء حساب</Link><Link className="btn btn-small btn-ghost" to="/login">تسجيل الدخول</Link></div>
      </div>
      <div className="stats">
        <div className="stat"><span>دروس المستوى الأول</span><strong>{done} / {levelOne.length}</strong></div>
        <div className="stat"><span>اختبارات أجريتها</span><strong>{quizzes.length}</strong></div>
        <div className="stat"><span>كلمات محفوظة</span><strong>{progress.words.length}</strong></div>
      </div>
      {nextLesson && <Link className="btn" to={`/lessons/${nextLesson.id}`}>تابع: {nextLesson.title}</Link>}
    </div>
  );
}

export default function DashboardPage() {
  const { user, completedMap } = useApp();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!user) return;
    api('/me/dashboard').then(setData).catch((e) => setErr(e.message));
  }, [user, completedMap.size]);

  if (user === undefined) return <Loading />;
  if (user === null) return <GuestDashboard />;
  if (err) return <div className="container section"><ErrorBox message={err} /></div>;
  if (!data) return <Loading />;

  const percent = data.totalLessons ? Math.round((data.completedCount / data.totalLessons) * 100) : 0;

  return (
    <div className="container section">
      <h1>أهلاً، {data.user.name}</h1>

      <div className="card next-card">
        {data.nextLesson ? (
          <>
            <div>
              <span className="muted small">الدرس التالي المقترح · المستوى {data.nextLesson.level_number} · {data.nextLesson.unit_title}</span>
              <h2 className="h3">{data.nextLesson.title}</h2>
            </div>
            <Link className="btn btn-large" to={`/lessons/${data.nextLesson.id}`}>تابع التعلّم</Link>
          </>
        ) : (
          <div><h2 className="h3">أكملت جميع الدروس المتاحة. أحسنت!</h2><p className="muted">راجع الدروس السابقة أو تدرّب على المفردات.</p></div>
        )}
      </div>

      <div className="stats">
        <div className="stat"><span>المستوى الحالي</span><strong>{data.currentLevel}</strong><small>{data.levelName}</small></div>
        <div className="stat"><span>نسبة التقدّم</span><strong>{percent}%</strong><ProgressBar value={percent} label="نسبة التقدّم الكلية" /></div>
        <div className="stat"><span>الدروس المكتملة</span><strong>{data.completedCount}</strong><small>من {data.totalLessons}</small></div>
        <div className="stat"><span>متوسط النتائج</span><strong>{data.averageScore == null ? '—' : `${data.averageScore}%`}</strong></div>
        <div className="stat"><span>المفردات المحفوظة</span><strong>{data.wordsCount}</strong></div>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <h2 className="h3">التقدّم في المستويات</h2>
          {data.levels.map((lv) => (
            <Link to={`/levels/${lv.number}`} key={lv.number} className="level-progress">
              <span>المستوى {lv.number}: {lv.name}</span>
              <span className="muted small">{lv.completed} / {lv.total}</span>
              <ProgressBar value={lv.total ? (lv.completed / lv.total) * 100 : 0} label={`المستوى ${lv.number}`} />
            </Link>
          ))}
        </section>

        <section className="card">
          <h2 className="h3">نتائج الاختبارات</h2>
          {data.quizzes.length === 0 ? <p className="muted">لم تُجرِ أيّ اختبار بعد. يأتي الاختبار في نهاية كل درس.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>الدرس</th><th>النتيجة</th><th>التاريخ</th></tr></thead>
                <tbody>
                  {data.quizzes.map((q, i) => (
                    <tr key={i}>
                      <td><Link to={`/lessons/${q.lessonId}`}>{q.title}</Link></td>
                      <td className={q.score / q.total >= 0.6 ? 'ok-text' : 'bad-text'}>{q.score} / {q.total}</td>
                      <td className="muted small">{formatDate(q.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="row space-between">
            <h2 className="h3">مفرداتي</h2>
            {data.wordsCount > 0 && <Link to="/practice?source=saved" className="btn btn-small btn-ghost">تدرّب عليها</Link>}
          </div>
          {data.words.length === 0 ? <p className="muted">احفظ الكلمات من الدروس بالضغط على ☆ لتظهر هنا.</p> : (
            <ul className="word-list">{data.words.map((w) => <li key={w.he}><He>{w.he}</He> <span className="muted">— {w.ar}</span></li>)}</ul>
          )}
        </section>

        <section className="card">
          <h2 className="h3">سجلّ التعلّم</h2>
          <ul className="history">
            {data.history.map((h, i) => (
              <li key={i}>
                <span>
                  {ACTIVITY[h.type] || h.type}
                  {h.title && <> «{h.lessonId ? <Link to={`/lessons/${h.lessonId}`}>{h.title}</Link> : h.title}»</>}
                  {h.type === 'quiz' && h.detail && <> — {h.detail}</>}
                  {h.type === 'word' && h.detail && <> <He>{h.detail}</He></>}
                </span>
                <span className="muted small">{formatDate(h.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
