import { useEffect } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useClassroomStore } from './store/classroomStore.js';
import { useSettingsStore } from './store/settingsStore.js';
import StudentsPage from './modules/students/StudentsPage.jsx';
import AttendancePage from './modules/attendance/AttendancePage.jsx';
import GradesPage from './modules/grades/GradesPage.jsx';
import GroupsPage from './modules/groups/GroupsPage.jsx';
import ClassToolsPage from './modules/tools/ClassToolsPage.jsx';
import OptionsPage from './modules/options/OptionsPage.jsx';

const navItems = [
  { to: '/', label: 'Overview', icon: '◫' },
  { to: '/students', label: 'Students', icon: '♧' },
  { to: '/attendance', label: 'Attendance', icon: '✓' },
  { to: '/grades', label: 'Grades', icon: '▤' },
  { to: '/groups', label: 'Groups', icon: '◉' },
  { to: '/tools', label: 'Class Tools', icon: '✳' }
];

function Overview() {
  const students = useClassroomStore((state) => state.students);
  return (
    <section className="welcome-panel">
      <div className="eyebrow">YOUR CLASSROOM</div>
      <h2>A calmer way to run class.</h2>
      <p>Your classroom data stays on this computer. Start by adding your students, then take attendance for today.</p>
      <div className="overview-metrics">
        <div><strong>{students.length}</strong><span>Students</span></div>
        <div><strong>—</strong><span>Attendance today</span></div>
        <div><strong>Local</strong><span>Data storage</span></div>
      </div>
    </section>
  );
}

export default function App() {
  const loadStudents = useClassroomStore((state) => state.loadStudents);
  const error = useClassroomStore((state) => state.error);
  const theme = useSettingsStore((state) => state.theme);
  const themeError = useSettingsStore((state) => state.error);
  const loadTheme = useSettingsStore((state) => state.loadTheme);
  const { pathname } = useLocation();
  const pageTitle = pathname === '/options' ? 'Options' : navItems.find((item) => item.to === pathname)?.label || 'Classroom';

  useEffect(() => {
    loadStudents();
    loadTheme();
  }, [loadStudents, loadTheme]);

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">A</span><span>Aula<span className="brand-light">Classroom</span></span></div>
        <div className="class-switcher"><span className="class-dot" /><span><b>My classroom</b><small>Class management</small></span><span className="chevron">⌄</span></div>
        <div className="nav-caption">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navItems.map((item) => (
            <NavLink className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} to={item.to} key={item.to} end={item.to === '/'}>
              <span className="nav-icon">{item.icon}</span>{item.label}
            </NavLink>
          ))}
        </nav>
        <NavLink className={({ isActive }) => `nav-item options-link${isActive ? ' active' : ''}`} to="/options">
          <span className="nav-icon">⚙</span>Options
        </NavLink>
        <div className="sidebar-footer"><span className="offline-dot" /> Offline mode <span className="version">v0.1</span></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Classroom <span>/</span> <strong>{pageTitle}</strong></div>
          <div className="local-badge"><span className="offline-dot" /> Saved on this device</div>
        </header>
        <div className="content">
          {(error || themeError) && <div className="message error global-error" role="alert">{error || themeError}</div>}
          <Routes>
            <Route path="/" element={<><PageHeading title="Overview" subtitle="Your class at a glance." /><Overview /></>} />
            <Route path="/students" element={<StudentsPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/grades" element={<GradesPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/tools" element={<ClassToolsPage />} />
            <Route path="/options" element={<OptionsPage />} />
            <Route path="*" element={<><PageHeading title="Not found" subtitle="This page is not available." /></>} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export function PageHeading({ title, subtitle, children }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{children}</div>;
}
