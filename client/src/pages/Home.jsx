import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { ErrorBox, He, Loading, Logo, ProgressBar } from '../components.jsx';

export function useStartLearning() {
  const { nextLesson, user, lessons } = useApp();
  const navigate = useNavigate();
  return () => {
    if (nextLesson) navigate(`/lessons/${nextLesson.id}`);
    else if (!user && lessons.length) navigate('/register?reason=level2');
    else navigate('/levels');
  };
}

export const LEVEL_COLORS = ['#2f80ed', '#17946a', '#e8871e', '#8e44ad', '#d64550', '#0e7c86'];
export const levelColor = (n) => LEVEL_COLORS[(n - 1) % LEVEL_COLORS.length];

export function LevelCard({ level }) {
  const { completedMap, user } = useApp();
  const all = level.units.flatMap((u) => u.lessons);
  const done = all.filter((l) => completedMap.has(l.id)).length;
  const locked = !user && level.number > 1;
  return (
    <Link to={`/levels/${level.number}`} className="card level-card" style={{ '--lv': levelColor(level.number) }}>
      <div className="level-num">{level.number}</div>
      <div className="level-body">
        <h3>{level.name}</h3>
        <div className="level-meta">
          <span>{all.length} دروس · {level.units.length} وحدات</span>
          {locked ? <span className="tag">يتطلّب حساباً مجانياً</span> : done > 0 && <span className="tag tag-ok">أكملت {done} من {all.length}</span>}
        </div>
        {!locked && done > 0 && <ProgressBar value={(done / all.length) * 100} label={`تقدّم ${level.name}`} />}
      </div>
    </Link>
  );
}

export default function Home() {
  const { catalog, catalogError, loadCatalog, user, nextLesson, completedMap } = useApp();
  const start = useStartLearning();

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <Logo size={64} />
          <h1>العبرية بين يديك</h1>
          <p className="hero-sub">أكاديمية لتعلّم اللغة العبرية للناطقين بالعربية</p>
          <p className="hero-text">
            أهلاً بك. هنا تتعلّم العبرية خطوة بخطوة، من الحرف الأول حتى قراءة الأخبار والنصوص الأكاديمية،
            بشرح عربي واضح ومنهج متدرّج في ستة مستويات. يمكنك البدء فوراً دون تسجيل.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-large" onClick={start}>
              {user && completedMap.size ? 'تابع التعلّم' : 'ابدأ التعلّم'}
            </button>
            <a href="#levels" className="btn btn-ghost btn-large">استكشف المستويات</a>
          </div>
          {nextLesson && (
            <p className="muted small">
              {completedMap.size ? 'درسك التالي' : 'ستبدأ بـ'}: {nextLesson.title} (المستوى {nextLesson.level_number})
            </p>
          )}
          <p className="hero-he" aria-hidden="true"><He>שָׁלוֹם · ברוכים הבאים</He></p>
        </div>
      </section>

      <section id="levels" className="container section">
        <h2>استكشف المستويات</h2>
        <p className="section-lead">ستة مستويات متدرّجة، كل مستوى مقسّم إلى وحدات ودروس. ينتقل الطالب بين دروس المستوى بالترتيب، ويستطيع مراجعة ما أكمله في أي وقت.</p>
        {catalogError && <ErrorBox message={catalogError} onRetry={loadCatalog} />}
        {!catalog && !catalogError && <Loading />}
        <div className="grid grid-levels">
          {catalog?.levels.map((lv) => <LevelCard key={lv.id} level={lv} />)}
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <h2>كيف نتعلّم؟</h2>
          <p className="section-lead">يتّبع كل درس المنهجية نفسها، لتعرف دائماً أين أنت وماذا بعد.</p>
          <ol className="method">
            <li><strong>المفردات والنطق</strong><span>كلمات الدرس مع ترجمتها ونطقها بحروف عربية والاستماع إليها.</span></li>
            <li><strong>القواعد بالعربية</strong><span>شرح مختصر مع جداول وأمثلة، ومقارنة بالعربية حيث يفيد ذلك.</span></li>
            <li><strong>التطبيق</strong><span>تكوين الجمل، ومحادثة عملية، وتمارين القراءة والاستماع والكتابة.</span></li>
            <li><strong>الاختبار</strong><span>تقييم قصير في نهاية الدرس؛ النجاح بنسبة 60% يفتح الدرس التالي.</span></li>
          </ol>
          <p className="muted">
            تُقدَّم الترجمة العربية كاملة في المستويات الأولى، ثم تصبح اختيارية تدريجياً لتقوية الاعتماد على النص العبري.
          </p>
        </div>
      </section>

      <section className="container section">
        <h2>الأقسام المتخصّصة</h2>
        <p className="section-lead">دروس مصنّفة بحسب الغاية من التعلّم.</p>
        <div className="grid grid-tracks">
          {catalog && Object.entries(catalog.tracks).filter(([k]) => k !== 'core').map(([key, label]) => (
            <Link key={key} to={`/sections#${key}`} className="card track-card">{label}</Link>
          ))}
        </div>
      </section>

      {!user && (
        <section className="section section-alt">
          <div className="container">
            <h2>طريقتان للتعلّم</h2>
            <div className="grid grid-2">
              <div className="card">
                <h3>زائر</h3>
                <ul className="checklist">
                  <li>دروس المستوى الأول كاملة دون تسجيل.</li>
                  <li>تدريب على المفردات والتمارين.</li>
                  <li>استكشاف المستويات الستة ومحتواها.</li>
                  <li>يُحفظ تقدّمك على هذا الجهاز فقط.</li>
                </ul>
                <button type="button" className="btn btn-ghost" onClick={start}>ابدأ كزائر</button>
              </div>
              <div className="card card-accent">
                <h3>حساب طالب (مجاني)</h3>
                <ul className="checklist">
                  <li>الوصول إلى المستويات الستة.</li>
                  <li>حفظ التقدّم والمفردات ونتائج الاختبارات.</li>
                  <li>سجلّ تعلّم ولوحة متابعة شخصية.</li>
                  <li>تكمل من آخر درس وصلت إليه، ويُنقل تقدّمك كزائر إلى حسابك.</li>
                </ul>
                <div className="row">
                  <Link to="/register" className="btn">إنشاء حساب</Link>
                  <Link to="/login" className="btn btn-ghost">تسجيل الدخول</Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
