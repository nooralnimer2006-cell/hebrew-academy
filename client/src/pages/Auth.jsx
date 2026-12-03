import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { ErrorBox } from '../components.jsx';
import { api } from '../lib.js';

function AuthForm({ mode }) {
  const { auth, user, progress, passwordReset } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const isRegister = mode === 'register';

  if (user) return <Navigate to="/dashboard" replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await auth(isRegister ? '/auth/register' : '/auth/login', isRegister ? form : { email: form.email, password: form.password });
      navigate('/dashboard');
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };
  const guestDone = progress.completed.length;

  return (
    <div className="container section auth">
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1 className="h2">{isRegister ? 'إنشاء حساب طالب' : 'تسجيل الدخول'}</h1>
        {params.get('reason') === 'level2' && isRegister && (
          <p className="notice">دروس المستويات من الثاني إلى السادس متاحة لأصحاب الحسابات. إنشاء الحساب مجاني.</p>
        )}
        {user === null && guestDone > 0 && (
          <p className="notice">سيُنقل تقدّمك الحالي ({guestDone} دروس مكتملة) ومفرداتك المحفوظة إلى حسابك.</p>
        )}
        {isRegister && (
          <label>الاسم
            <input className="input" value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" />
          </label>
        )}
        <label>البريد الإلكتروني
          <input className="input" type="email" dir="ltr" value={form.email} onChange={set('email')} required autoComplete="email" />
        </label>
        <label>كلمة المرور
          <input className="input" type="password" dir="ltr" value={form.password} onChange={set('password')} required
            minLength={isRegister ? 8 : undefined} autoComplete={isRegister ? 'new-password' : 'current-password'} />
          {isRegister && <small className="muted">8 أحرف على الأقل.</small>}
        </label>
        {!isRegister && passwordReset && <Link className="small" to="/forgot-password">نسيت كلمة المرور؟</Link>}
        {err && <ErrorBox message={err} />}
        <button type="submit" className="btn btn-block" disabled={busy}>{busy ? 'لحظة…' : isRegister ? 'إنشاء الحساب' : 'دخول'}</button>
        <p className="center small">
          {isRegister ? <>لديك حساب؟ <Link to="/login">سجّل الدخول</Link></> : <>ليس لديك حساب؟ <Link to="/register">أنشئ حساباً مجانياً</Link></>}
        </p>
      </form>
    </div>
  );
}

export const LoginPage = () => <AuthForm mode="login" />;
export const RegisterPage = () => <AuthForm mode="register" />;

export function ForgotPage() {
  const { passwordReset } = useApp();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api('/auth/forgot', { method: 'POST', body: { email } });
      setMsg(r.message);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="container section auth">
      <form className="card auth-card" onSubmit={submit}>
        <h1 className="h2">استرجاع كلمة المرور</h1>
        {!passwordReset && <p className="notice">خدمة الاسترجاع عبر البريد غير مفعّلة حالياً. تواصل مع إدارة المنصة.</p>}
        {msg ? <p className="notice notice-ok" role="status">{msg}</p> : (
          <>
            <p className="muted">أدخل بريدك المسجّل، وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.</p>
            <label>البريد الإلكتروني
              <input className="input" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </label>
            {err && <ErrorBox message={err} />}
            <button type="submit" className="btn btn-block" disabled={busy || !passwordReset || !email.trim()}>{busy ? 'جارٍ الإرسال…' : 'أرسل الرابط'}</button>
          </>
        )}
        <p className="center small"><Link to="/login">العودة إلى تسجيل الدخول</Link></p>
      </form>
    </div>
  );
}

export function ResetPage() {
  const { signedIn } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) { setErr('كلمتا المرور غير متطابقتين.'); return; }
    setBusy(true);
    setErr(null);
    try {
      const { user } = await api('/auth/reset', { method: 'POST', body: { token, password } });
      await signedIn(user);
      navigate('/dashboard');
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="container section auth">
      <form className="card auth-card" onSubmit={submit}>
        <h1 className="h2">تعيين كلمة مرور جديدة</h1>
        {!token && <p className="notice notice-bad">الرابط ناقص. افتح الرابط كما وصلك في البريد. <Link to="/forgot-password">اطلب رابطاً جديداً</Link></p>}
        <label>كلمة المرور الجديدة
          <input className="input" type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" />
          <small className="muted">8 أحرف على الأقل.</small>
        </label>
        <label>تأكيد كلمة المرور
          <input className="input" type="password" dir="ltr" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
        </label>
        {err && <ErrorBox message={err} />}
        <button type="submit" className="btn btn-block" disabled={busy || !token}>{busy ? 'لحظة…' : 'حفظ كلمة المرور'}</button>
      </form>
    </div>
  );
}
