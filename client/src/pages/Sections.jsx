import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading } from '../components.jsx';
import { LessonRow } from './Levels.jsx';

const DESCRIPTIONS = {
  daily: 'عبارات الحياة اليومية: التحية، والعائلة، والتسوّق، والتنقّل في المدينة.',
  academic: 'لغة البحث والجامعة: المصطلحات، وأدوات الربط، وقراءة الملخّصات البحثية.',
  media: 'مفردات الأخبار وأساليب الإسناد، والقراءة الناقدة للتقارير.',
  reading: 'من قراءة الحروف إلى فهم الإعلانات والتعليمات الرسمية.',
  culture: 'التعبيرات الاصطلاحية، والكلمات العربية في العبرية، وعبارات المناسبات.',
  communication: 'الكتابة الرسمية إلى المؤسسات والمحاضرين، والأسلوب الودّي مع الأصدقاء.',
};

export function SectionsPage() {
  const { catalog, catalogError, loadCatalog, lessons } = useApp();
  const { hash } = useLocation();
  useEffect(() => {
    if (hash && catalog) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash, catalog]);

  if (catalogError) return <div className="container section"><ErrorBox message={catalogError} onRetry={loadCatalog} /></div>;
  if (!catalog) return <Loading />;
  return (
    <div className="container section narrow">
      <h1>الأقسام المتخصّصة</h1>
      <p className="section-lead">دروس المنهج مصنّفة بحسب مجال الاستخدام. تبقى الدروس ضمن مستوياتها، لذلك يخضع فتحها لترتيب المستوى نفسه.</p>
      {Object.entries(catalog.tracks).filter(([k]) => k !== 'core').map(([key, label]) => {
        const items = lessons.filter((l) => l.track === key);
        return (
          <section key={key} id={key} className="unit">
            <h2 className="h3">{label}</h2>
            <p className="muted">{DESCRIPTIONS[key]}</p>
            <div className="lesson-list">
              {items.length === 0 && <p className="muted">لا توجد دروس في هذا القسم بعد.</p>}
              {items.map((l) => <LessonRow key={l.id} lesson={{ ...l, summary: `المستوى ${l.level_number} · ${l.summary}` }} index={l.level_number} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
