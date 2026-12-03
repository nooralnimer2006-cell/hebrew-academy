import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './store.jsx';
import { Logo } from './components.jsx';
import Home from './pages/Home.jsx';
import { LevelsPage, LevelPage } from './pages/Levels.jsx';
import LessonPage from './pages/Lesson.jsx';
import { SectionsPage } from './pages/Sections.jsx';
import PracticePage from './pages/Practice.jsx';
import DashboardPage from './pages/Dashboard.jsx';
import { LoginPage, RegisterPage, ForgotPage, ResetPage } from './pages/Auth.jsx';
import { AdminPage, AdminLessonPage } from './pages/Admin.jsx';
import './styles.css';

function Header() {
  const { user, logout } = useApp();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="الصفحة الرئيسية">
          <Logo size={36} />
          <span>
            <strong>العبرية بين يديك</strong>
            <small>أكاديمية تعلّم اللغة العبرية</small>
          </span>
        </Link>
        <button type="button" className="menu-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          القائمة
        </button>
        <nav className={`main-nav ${open ? 'open' : ''}`}>
          <NavLink to="/levels">المستويات</NavLink>
          <NavLink to="/sections">الأقسام المتخصّصة</NavLink>
          <NavLink to="/practice">تدريب المفردات</NavLink>
          {user && <NavLink to="/dashboard">لوحتي</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">الإدارة</NavLink>}
          {user === null && (
            <>
              <NavLink to="/login">تسجيل الدخول</NavLink>
              <Link to="/register" className="btn btn-small">إنشاء حساب</Link>
            </>
          )}
          {user && <button type="button" className="link-btn" onClick={logout}>خروج</button>}
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <p><strong>العبرية بين يديك</strong> — منصة تعليمية مستقلة لتعليم اللغة العبرية للناطقين بالعربية، تستلهم المعايير الأكاديمية الجامعية في بناء مناهجها.</p>
        <p className="muted">المنصة غير تابعة رسمياً لأي جامعة أو مؤسسة. جميع النصوص التعليمية من تأليف المنصة لأغراض التعليم.</p>
      </div>
    </footer>
  );
}

function NotFound() {
  return (
    <div className="container pad center">
      <h1>الصفحة غير موجودة</h1>
      <Link className="btn" to="/">العودة إلى الرئيسية</Link>
    </div>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function App() {
  return (
    <>
      <ScrollTop />
      <a href="#main" className="skip">انتقل إلى المحتوى</a>
      <Header />
      <main id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/levels" element={<LevelsPage />} />
          <Route path="/levels/:number" element={<LevelPage />} />
          <Route path="/lessons/:id" element={<LessonPage />} />
          <Route path="/sections" element={<SectionsPage />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPage />} />
          <Route path="/reset-password" element={<ResetPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/lessons/:id" element={<AdminLessonPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
