import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { api, formatDate } from '../lib.js';
import { usePrefs, useInstall } from '../prefs.js';
import { ErrorBox, Loading, ProgressBar } from '../components.jsx';
import { levelColor } from './Home.jsx';

function ProgressCard() {
  const { lessons, completedMap, nextLesson, catalog, user } = useApp();
  const done = lessons.filter((l) => completedMap.has(l.id)).length;
  const total = lessons.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const level = nextLesson?.level_number ?? (done && done === total ? lessons[total - 1].level_number : 1);
  const levelName = catalog?.levels.find((l) => l.number === level)?.name || '';

  return (
    <section className="card progress-card" style={{ '--lv': levelColor(level) }}>
      <div className="progress-ring" style={{ '--p': percent }} aria-label={`نسبة التقدّم ${percent}%`}>
        <strong>{percent}%</strong>
      </div>
      <div className="progress-info">
        <h2 className="h3">تقدّمك</h2>
        <p>أكملت <strong>{done}</strong> من {total} درساً · المستوى {level}: {levelName}</p>
        <ProgressBar value={percent} label="نسبة التقدّم" />
        <div className="row">
          {nextLesson
            ? <Link className="btn" to={`/lessons/${nextLesson.id}`}>تابع: {nextLesson.title}</Link>
            : user === null
              ? <Link className="btn" to="/register?reason=level2">أنشئ حساباً لمتابعة المستويات</Link>
              : <span className="ok-text">أكملت المنهج كاملاً. أحسنت!</span>}
        </div>
      </div>
    </section>
  );
}

function AccountCard() {
  const { user, setUser, logout } = useApp();
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [name, setName] = useState(user.name);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const [pw, setPw] = useState(null); // null = closed
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/me/dashboard').then(setInfo).catch(() => {}); }, []);

  const run = async (fn, ok) => {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const saveName = (e) => {
    e.preventDefault();
    run(async () => { const r = await api('/me/profile', { method: 'PUT', body: { name } }); setUser(r.user); }, 'تم حفظ الاسم.');
  };
  const savePw = (e) => {
    e.preventDefault();
    if (pw.next !== pw.again) { setErr('كلمتا المرور الجديدتان غير متطابقتين.'); return; }
    run(async () => { await api('/me/password', { method: 'POST', body: { current: pw.current, next: pw.next } }); setPw(null); },
      'تم تغيير كلمة المرور، وسُجّل خروجك من الأجهزة الأخرى.');
  };

  return (
    <section className="card">
      <h2 className="h3">معلومات الحساب</h2>
      <dl className="info-list">
        <div><dt>البريد الإلكتروني</dt><dd dir="ltr">{user.email}</dd></div>
        <div><dt>نوع الحساب</dt><dd>{user.role === 'admin' ? 'مدير' : 'طالب'}</dd></div>
        {info?.user?.created_at && <div><dt>عضو منذ</dt><dd>{formatDate(info.user.created_at)}</dd></div>}
        {info && <div><dt>متوسط نتائج الاختبارات</dt><dd>{info.averageScore == null ? '—' : `${info.averageScore}%`}</dd></div>}
      </dl>

      <form className="inline-form" onSubmit={saveName}>
        <label>الاسم
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} autoComplete="name" />
        </label>
        <button type="submit" className="btn btn-small" disabled={busy || name.trim() === user.name}>حفظ</button>
      </form>

      {pw ? (
        <form className="form-grid sub-form" onSubmit={savePw}>
          <label>كلمة المرور الحالية
            <input className="input" type="password" dir="ltr" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />
          </label>
          <label>كلمة المرور الجديدة
            <input className="input" type="password" dir="ltr" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" minLength={8} required />
            <small className="muted">8 أحرف على الأقل.</small>
          </label>
          <label>أعد كتابة كلمة المرور الجديدة
            <input className="input" type="password" dir="ltr" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} autoComplete="new-password" required />
          </label>
          <div className="row">
            <button type="submit" className="btn btn-small" disabled={busy}>تغيير كلمة المرور</button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setPw(null)}>إلغاء</button>
          </div>
        </form>
      ) : null}

      {msg && <p className="notice notice-ok">{msg}</p>}
      {err && <ErrorBox message={err} />}

      <div className="row">
        {!pw && <button type="button" className="btn btn-small btn-ghost" onClick={() => { setPw({ current: '', next: '', again: '' }); setMsg(null); }}>تغيير كلمة المرور</button>}
        <button type="button" className="btn btn-small btn-ghost" onClick={async () => { await logout(); navigate('/'); }}>تسجيل الخروج</button>
      </div>
    </section>
  );
}

function Choice({ label, value, options, onChange }) {
  return (
    <div className="setting-row">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

function LearningCard() {
  const [prefs, set] = usePrefs();
  const { progress } = useApp();
  return (
    <section className="card">
      <h2 className="h3">إعدادات التعلّم</h2>
      <Choice label="سرعة الصوت" value={prefs.audioRate} onChange={(v) => set('audioRate', v)}
        options={[[0.75, 'بطيئة'], [1, 'عادية']]} />
      <Choice label="حجم الخط العبري" value={prefs.heSize} onChange={(v) => set('heSize', v)}
        options={[['normal', 'عادي'], ['large', 'كبير']]} />
      <Choice label="النطق والترجمة في الدروس" value={prefs.showTr} onChange={(v) => set('showTr', v)}
        options={[['auto', 'تلقائي'], ['on', 'دائماً'], ['off', 'مخفية']]} />
      <p className="muted small">«تلقائي»: تظهر في المستويات 1–3 وتُخفى بعدها لتتعوّد على القراءة دون مساعدة.</p>
      <div className="setting-row">
        <span>مفرداتي المحفوظة: <strong>{progress.words.length}</strong></span>
        {progress.words.length > 0 && <Link className="btn btn-small btn-ghost" to="/practice?source=saved">تدرّب عليها</Link>}
      </div>
    </section>
  );
}

function AppCard() {
  const { mode, install } = useInstall();
  return (
    <section className="card">
      <h2 className="h3">التطبيق على جهازك</h2>
      {mode === 'installed' && <p className="ok-text">المنصّة مثبّتة على هذا الجهاز.</p>}
      {mode === 'prompt' && (
        <div className="setting-row">
          <span>ثبّت المنصّة لتفتحها كتطبيق من شاشة جهازك.</span>
          <button type="button" className="btn btn-small" onClick={install}>⤓ تثبيت</button>
        </div>
      )}
      {mode === 'ios' && <p>على iPhone: اضغط زر المشاركة <strong>⎋</strong> في Safari، ثم اختر «إضافة إلى الشاشة الرئيسية».</p>}
      {mode === 'none' && <p className="muted">افتح المنصّة في Chrome أو Edge، ثم اختر «تثبيت التطبيق» من قائمة المتصفّح. وعلى iPhone استخدم Safari ← مشاركة ← «إضافة إلى الشاشة الرئيسية».</p>}
    </section>
  );
}

function DangerCard() {
  const { setUser, signedIn } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const del = async (e) => {
    e.preventDefault();
    if (!window.confirm('سيُحذف حسابك وكل تقدّمك نهائياً. هل أنت متأكّد؟')) return;
    try {
      await api('/me/delete', { method: 'POST', body: { password } });
      setUser(null);
      await signedIn(null);
      navigate('/');
    } catch (ex) { setErr(ex.message); }
  };
  return (
    <section className="card danger-card">
      <h2 className="h3">حذف الحساب</h2>
      {!open ? (
        <div className="setting-row">
          <span className="muted">يحذف حسابك وتقدّمك ومفرداتك نهائياً، ولا يمكن التراجع عنه.</span>
          <button type="button" className="btn btn-small btn-danger" onClick={() => setOpen(true)}>حذف الحساب</button>
        </div>
      ) : (
        <form className="inline-form" onSubmit={del}>
          <label>اكتب كلمة المرور للتأكيد
            <input className="input" type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <button type="submit" className="btn btn-small btn-danger">حذف نهائياً</button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
        </form>
      )}
      {err && <ErrorBox message={err} />}
    </section>
  );
}

export default function SettingsPage() {
  const { user } = useApp();
  if (user === undefined) return <Loading />;
  return (
    <div className="container section narrow settings">
      <h1>الإعدادات</h1>
      <ProgressCard />
      {user ? <AccountCard /> : (
        <div className="notice">
          تقدّمك محفوظ على هذا الجهاز فقط. أنشئ حساباً مجانياً لحفظه دائماً وفتح المستويات الستة.
          <div className="row"><Link className="btn btn-small" to="/register">إنشاء حساب</Link><Link className="btn btn-small btn-ghost" to="/login">تسجيل الدخول</Link></div>
        </div>
      )}
      <LearningCard />
      <AppCard />
      <section className="card about-card">
        <h2 className="h3">عن المنصّة</h2>
        <p className="muted small">منهج من ستة مستويات (A1–C1) و60 درساً، مبني على الإطار الأوروبي المرجعي للغات. بياناتك تُستخدم لحفظ تقدّمك فقط ولا تُشارك مع أي جهة.</p>
      </section>
      {user && <DangerCard />}
    </div>
  );
}
