import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { api } from '../lib.js';
import { ErrorBox, Loading } from '../components.jsx';

function Guard({ children }) {
  const { user } = useApp();
  if (user === undefined) return <Loading />;
  if (!user) return <div className="container section center"><h1 className="h2">يلزم تسجيل الدخول</h1><Link className="btn" to="/login">تسجيل الدخول</Link></div>;
  if (user.role !== 'admin') return <div className="container section center"><h1 className="h2">هذه الصفحة مخصّصة للمشرفين</h1></div>;
  return children;
}

function LevelEditor({ level, onSaved }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: level.name, description: level.description, goals: level.goals.join('\n') });
  const [err, setErr] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      await api(`/admin/levels/${level.id}`, { method: 'PUT', body: { ...form, goals: form.goals.split('\n') } });
      setOpen(false);
      onSaved();
    } catch (ex) { setErr(ex.message); }
  };
  if (!open) return <button type="button" className="link-btn small" onClick={() => setOpen(true)}>تعديل بيانات المستوى</button>;
  return (
    <form className="card form-grid" onSubmit={save}>
      <label>اسم المستوى<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label>الوصف<textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label>الأهداف (هدف في كل سطر)<textarea className="input" rows={4} value={form.goals} onChange={(e) => setForm({ ...form, goals: e.target.value })} /></label>
      {err && <ErrorBox message={err} />}
      <div className="row"><button className="btn btn-small" type="submit">حفظ</button><button className="btn btn-small btn-ghost" type="button" onClick={() => setOpen(false)}>إلغاء</button></div>
    </form>
  );
}

export function AdminPage() {
  return <Guard><AdminOverview /></Guard>;
}

function AdminOverview() {
  const { loadCatalog } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [newUnit, setNewUnit] = useState({});

  const load = useCallback(() => api('/admin/overview').then(setData).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const refresh = () => { load(); loadCatalog(); };

  const addUnit = async (levelId) => {
    const title = (newUnit[levelId] || '').trim();
    if (!title) return;
    try {
      await api('/admin/units', { method: 'POST', body: { level_id: levelId, title } });
      setNewUnit({ ...newUnit, [levelId]: '' });
      refresh();
    } catch (e) { setErr(e.message); }
  };
  const deleteUnit = async (u) => {
    if (!window.confirm(`حذف الوحدة «${u.title}»؟`)) return;
    try { await api(`/admin/units/${u.id}`, { method: 'DELETE' }); refresh(); } catch (e) { setErr(e.message); }
  };
  const addLesson = async (unitId) => {
    try {
      const { id } = await api('/admin/lessons', { method: 'POST', body: { unit_id: unitId, title: 'درس جديد', track: 'core', published: false, content: {} } });
      loadCatalog();
      navigate(`/admin/lessons/${id}`);
    } catch (e) { setErr(e.message); }
  };

  if (!data && !err) return <Loading />;
  return (
    <div className="container section">
      <h1>لوحة الإدارة</h1>
      {err && <ErrorBox message={err} />}
      {data && (
        <>
          <div className="stats">
            <div className="stat"><span>الطلاب المسجّلون</span><strong>{data.stats.students}</strong></div>
            <div className="stat"><span>الدروس</span><strong>{data.stats.lessons}</strong><small>{data.stats.published} منشورة</small></div>
            <div className="stat"><span>دروس أُكملت</span><strong>{data.stats.completions}</strong></div>
            <div className="stat"><span>اختبارات أُجريت</span><strong>{data.stats.quizzes}</strong></div>
          </div>
          {data.levels.map((lv) => (
            <section className="card admin-level" key={lv.id}>
              <div className="row space-between">
                <h2 className="h3">المستوى {lv.number}: {lv.name}</h2>
                <LevelEditor level={lv} onSaved={refresh} />
              </div>
              {lv.units.map((u) => (
                <div className="admin-unit" key={u.id}>
                  <div className="row space-between">
                    <strong>{u.title}</strong>
                    <div className="row tight">
                      <button type="button" className="btn btn-small btn-ghost" onClick={() => addLesson(u.id)}>+ درس جديد</button>
                      {u.lessons.length === 0 && <button type="button" className="link-btn small bad-text" onClick={() => deleteUnit(u)}>حذف الوحدة</button>}
                    </div>
                  </div>
                  <ul className="admin-lessons">
                    {u.lessons.map((l) => (
                      <li key={l.id}>
                        <Link to={`/admin/lessons/${l.id}`}>{l.title}</Link>
                        <span className="muted small">{data.tracks[l.track]}</span>
                        {!l.published && <span className="tag">مسودّة</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="row">
                <input className="input" placeholder="عنوان وحدة جديدة" value={newUnit[lv.id] || ''} onChange={(e) => setNewUnit({ ...newUnit, [lv.id]: e.target.value })} />
                <button type="button" className="btn btn-small" onClick={() => addUnit(lv.id)}>إضافة وحدة</button>
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

const TEMPLATE = {
  objectives: ['هدف تعليمي'],
  grammar: [{ title: 'عنوان القاعدة', body: ['فقرة الشرح'], table: { head: ['العمود 1', 'العمود 2'], rows: [['', '']] }, examples: [{ he: '', tr: '', ar: '' }] }],
  sentences: { items: [{ he: '', tr: '', ar: '' }], build: [{ ar: 'المعنى', he: 'جملة عبرية' }] },
  dialogue: { title: '', context: '', lines: [{ s: 'اسم المتحدث', he: '', tr: '', ar: '' }] },
  reading: { title: '', he: ['فقرة عبرية'], ar: ['الترجمة'], questions: [{ q: 'السؤال', options: ['أ', 'ب', 'ج'], answer: 0 }] },
  listening: { intro: '', items: [{ he: '', tr: '', ar: '', q: 'السؤال', options: ['أ', 'ب'], answer: 0 }] },
  writing: [{ prompt: 'اكتب…', answers: [''], hint: '' }],
  quiz: [{ q: 'السؤال', options: ['أ', 'ب', 'ج'], answer: 0, explain: '' }],
};

function AudioField({ value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const { url } = await api('/admin/audio', { method: 'POST', raw: file, contentType: file.type || 'audio/mpeg' });
      onChange(url);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="audio-field">
      {value ? (
        <span className="row tight">
          <audio src={value} controls preload="none" />
          <button type="button" className="link-btn small" onClick={() => onChange('')}>إزالة</button>
        </span>
      ) : (
        <label className="link-btn small">{busy ? 'جارٍ الرفع…' : 'رفع تسجيل'}<input type="file" accept="audio/*" hidden onChange={(e) => upload(e.target.files[0])} /></label>
      )}
      {err && <span className="bad-text small">{err}</span>}
    </div>
  );
}

export function AdminLessonPage() {
  return <Guard><LessonEditor /></Guard>;
}

function LessonEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { loadCatalog } = useApp();
  const [meta, setMeta] = useState(null);
  const [vocab, setVocab] = useState([]);
  const [json, setJson] = useState('');
  const [units, setUnits] = useState([]);
  const [tracks, setTracks] = useState({});
  const [msg, setMsg] = useState(null);
  const [errors, setErrors] = useState([]);
  const [uploadUrl, setUploadUrl] = useState('');

  useEffect(() => {
    Promise.all([api(`/admin/lessons/${id}`), api('/admin/overview')]).then(([{ lesson }, ov]) => {
      const { vocabulary = [], ...rest } = lesson.content;
      setMeta({ title: lesson.title, summary: lesson.summary, track: lesson.track, unit_id: lesson.unit_id, position: lesson.position, published: Boolean(lesson.published) });
      setVocab(vocabulary);
      setJson(JSON.stringify(rest, null, 2));
      setTracks(ov.tracks);
      setUnits(ov.levels.flatMap((lv) => lv.units.map((u) => ({ id: u.id, label: `المستوى ${lv.number} — ${u.title}` }))));
    }).catch((e) => setErrors([e.message]));
  }, [id]);

  if (!meta && !errors.length) return <Loading />;
  if (!meta) return <div className="container section"><ErrorBox message={errors[0]} /></div>;

  const setV = (i, k, v) => setVocab((list) => list.map((w, j) => (j === i ? { ...w, [k]: v } : w)));
  const missing = Object.keys(TEMPLATE).filter((k) => { try { return !(k in JSON.parse(json || '{}')); } catch { return false; } });

  const addSection = (k) => {
    try {
      const obj = JSON.parse(json || '{}');
      obj[k] = TEMPLATE[k];
      setJson(JSON.stringify(obj, null, 2));
    } catch { setErrors(['صيغة JSON الحالية غير صحيحة؛ صحّحها أولاً.']); }
  };

  const save = async () => {
    setMsg(null);
    setErrors([]);
    let rest;
    try { rest = JSON.parse(json || '{}'); } catch (e) { setErrors([`خطأ في صيغة JSON: ${e.message}`]); return; }
    const vocabulary = vocab.filter((w) => w.he?.trim()).map((w) => {
      const o = { he: w.he.trim(), tr: w.tr || '', ar: w.ar || '' };
      if (w.say) o.say = w.say;
      if (w.audio) o.audio = w.audio;
      return o;
    });
    const content = vocabulary.length ? { vocabulary, ...rest } : rest;
    try {
      await api(`/admin/lessons/${id}`, { method: 'PUT', body: { ...meta, content } });
      setMsg('تم الحفظ.');
      loadCatalog();
    } catch (e) {
      setErrors(e.data?.errors || [e.message]);
    }
  };

  const remove = async () => {
    if (!window.confirm('حذف هذا الدرس نهائياً؟ سيُحذف معه تقدّم الطلاب في هذا الدرس.')) return;
    await api(`/admin/lessons/${id}`, { method: 'DELETE' });
    loadCatalog();
    navigate('/admin');
  };

  return (
    <div className="container section">
      <nav className="breadcrumbs"><Link to="/admin">الإدارة</Link> <span>›</span> <span>تحرير درس</span></nav>
      <div className="row space-between">
        <h1 className="h2">{meta.title}</h1>
        <div className="row tight">
          <Link className="btn btn-ghost btn-small" to={`/lessons/${id}`}>معاينة</Link>
          <button type="button" className="btn btn-small" onClick={save}>حفظ</button>
        </div>
      </div>
      {msg && <p className="notice notice-ok" role="status">{msg}</p>}
      {errors.length > 0 && <div className="notice notice-bad"><ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}

      <section className="card form-grid">
        <label>العنوان<input className="input" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></label>
        <label>الملخّص<textarea className="input" rows={2} value={meta.summary} onChange={(e) => setMeta({ ...meta, summary: e.target.value })} /></label>
        <div className="grid grid-3">
          <label>الوحدة
            <select className="input select" value={meta.unit_id} onChange={(e) => setMeta({ ...meta, unit_id: Number(e.target.value) })}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </label>
          <label>القسم
            <select className="input select" value={meta.track} onChange={(e) => setMeta({ ...meta, track: e.target.value })}>
              {Object.entries(tracks).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>الترتيب داخل الوحدة<input className="input" type="number" min="0" value={meta.position} onChange={(e) => setMeta({ ...meta, position: Number(e.target.value) })} /></label>
        </div>
        <label className="switch"><input type="checkbox" checked={meta.published} onChange={(e) => setMeta({ ...meta, published: e.target.checked })} /><span>منشور (ظاهر للطلاب)</span></label>
      </section>

      <section className="card">
        <h2 className="h3">المفردات ({vocab.length})</h2>
        <p className="muted small">«النطق» نقل صوتي بحروف عربية. «نص النطق الآلي» اختياري (مثلاً الكلمة مع الحركات). التسجيل المرفوع يُقدَّم على النطق الآلي.</p>
        <div className="table-wrap">
          <table className="vocab-editor">
            <thead><tr><th>العبرية</th><th>النطق</th><th>المعنى</th><th>نص النطق الآلي</th><th>التسجيل</th><th /></tr></thead>
            <tbody>
              {vocab.map((w, i) => (
                <tr key={i}>
                  <td><input className="input he-input" lang="he" dir="rtl" value={w.he || ''} onChange={(e) => setV(i, 'he', e.target.value)} /></td>
                  <td><input className="input" value={w.tr || ''} onChange={(e) => setV(i, 'tr', e.target.value)} /></td>
                  <td><input className="input" value={w.ar || ''} onChange={(e) => setV(i, 'ar', e.target.value)} /></td>
                  <td><input className="input he-input" lang="he" dir="rtl" value={w.say || ''} onChange={(e) => setV(i, 'say', e.target.value)} /></td>
                  <td><AudioField value={w.audio} onChange={(url) => setV(i, 'audio', url)} /></td>
                  <td><button type="button" className="link-btn bad-text" onClick={() => setVocab((l) => l.filter((_, j) => j !== i))} aria-label="حذف المفردة">حذف</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="btn btn-small btn-ghost" onClick={() => setVocab((l) => [...l, { he: '', tr: '', ar: '' }])}>+ إضافة مفردة</button>
      </section>

      <section className="card">
        <h2 className="h3">بقية أقسام الدرس (JSON)</h2>
        <p className="muted small">
          الأقسام: objectives، grammar، sentences، dialogue، reading، listening، writing، quiz. في أسئلة الاختيار من متعدد يشير
          <code> answer </code> إلى رقم الخيار الصحيح بدءاً من 0. يُتحقّق من البنية عند الحفظ.
        </p>
        {missing.length > 0 && (
          <div className="row tight">
            <span className="small">إضافة قسم من قالب:</span>
            {missing.map((k) => <button type="button" key={k} className="chip" onClick={() => addSection(k)}>{k}</button>)}
          </div>
        )}
        <textarea className="input code" rows={24} dir="ltr" spellCheck="false" value={json} onChange={(e) => setJson(e.target.value)} />
        <div className="row">
          <span className="small">لإضافة تسجيل إلى جملة أو سطر محادثة أو تمرين استماع، ارفعه هنا وانسخ الرابط في الحقل <code>"audio"</code>:</span>
          <AudioField value={uploadUrl} onChange={setUploadUrl} />
          {uploadUrl && <code dir="ltr">{uploadUrl}</code>}
        </div>
      </section>

      <div className="row space-between">
        <button type="button" className="btn btn-ghost bad-text" onClick={remove}>حذف الدرس</button>
        <button type="button" className="btn" onClick={save}>حفظ التغييرات</button>
      </div>
      <p className="muted small">نصيحة: تستطيع معاينة الدرس كما يراه الطالب من زر «معاينة»، حتى لو كان مسودّة.</p>
    </div>
  );
}
