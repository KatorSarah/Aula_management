import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { classroomService } from './services/classroom.js';
import { useClassroomStore } from './store/classroomStore.js';
import { useSettingsStore } from './store/settingsStore.js';
import StudentsPage from './modules/students/StudentsPage.jsx';
import AttendancePage from './modules/attendance/AttendancePage.jsx';
import GradesPage from './modules/grades/GradesPage.jsx';
import GroupsPage from './modules/groups/GroupsPage.jsx';
import ClassToolsPage from './modules/tools/ClassToolsPage.jsx';
import OptionsPage from './modules/options/OptionsPage.jsx';

const navItems = [
  { to: '/', label: 'Resumen', icon: '◫' },
  { to: '/students', label: 'Estudiantes', icon: '♧' },
  { to: '/attendance', label: 'Asistencia', icon: '✓' },
  { to: '/grades', label: 'Calificaciones', icon: '▤' },
  { to: '/groups', label: 'Grupos', icon: '◉' },
  { to: '/tools', label: 'Herramientas', icon: '✳' }
];

function Overview() {
  const students = useClassroomStore((state) => state.students);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    classroomService.getDashboard().then((data) => { if (active) setSummary(data); })
      .catch((loadError) => { if (active) setError(loadError.message || 'No se pudo cargar el resumen.'); });
    return () => { active = false; };
  }, [students.length]);

  return (
    <>
      <section className="welcome-panel">
        <div className="eyebrow">TU AULA</div>
        <h2>Todo tu curso, en un solo lugar.</h2>
        <p>La información se guarda en este computador y está disponible sin conexión.</p>
        <div className="overview-metrics">
          <div><strong>{students.length}</strong><span>Estudiantes</span></div>
          <div><strong>{summary?.attendancePercent == null ? '—' : `${summary.attendancePercent}%`}</strong><span>Asistencia de hoy</span></div>
          <div><strong>{summary?.groupAverage == null ? '—' : summary.groupAverage.toFixed(2)}</strong><span>Promedio del curso</span></div>
        </div>
      </section>
      {error && <div className="message error" role="alert">{error}</div>}
      <section className="panel overview-ranking">
        <div className="panel-header"><div><h2>Participación destacada</h2><p>Puntos acumulados por estudiante</p></div></div>
        {summary?.topStudents?.length ? <ol>{summary.topStudents.map((student) => <li key={student.id}><span>{student.name}</span><strong>{student.points} puntos</strong></li>)}</ol> : <div className="empty-state">Aún no hay puntos de participación registrados.</div>}
      </section>
    </>
  );
}

export default function App() {
  const loadStudents = useClassroomStore((state) => state.loadStudents);
  const error = useClassroomStore((state) => state.error);
  const theme = useSettingsStore((state) => state.theme);
  const themeError = useSettingsStore((state) => state.error);
  const loadTheme = useSettingsStore((state) => state.loadTheme);
  const { pathname } = useLocation();
  const pageTitle = pathname === '/options' ? 'Configuración' : navItems.find((item) => item.to === pathname)?.label || 'Aula';

  useEffect(() => {
    loadStudents();
    loadTheme();
  }, [loadStudents, loadTheme]);

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">A</span><span>Aula<span className="brand-light">Gestión</span></span></div>
        <div className="class-switcher"><span className="class-dot" /><span><b>Mi aula</b><small>Gestión del curso</small></span><span className="chevron">⌄</span></div>
        <div className="nav-caption">MI CURSO</div>
        <nav aria-label="Navegación principal">
          {navItems.map((item) => <NavLink className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} to={item.to} key={item.to} end={item.to === '/'}><span className="nav-icon">{item.icon}</span>{item.label}</NavLink>)}
        </nav>
        <NavLink className={({ isActive }) => `nav-item options-link${isActive ? ' active' : ''}`} to="/options"><span className="nav-icon">⚙</span>Configuración</NavLink>
        <div className="sidebar-footer"><span className="offline-dot" /> Sin conexión <span className="version">v0.1</span></div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div className="breadcrumb">Aula <span>/</span> <strong>{pageTitle}</strong></div><div className="local-badge"><span className="offline-dot" /> Guardado en este equipo</div></header>
        <div className="content">
          {(error || themeError) && <div className="message error global-error" role="alert">{error || themeError}</div>}
          <Routes>
            <Route path="/" element={<><PageHeading title="Resumen" subtitle="El estado de tu curso de hoy." /><Overview /></>} />
            <Route path="/students" element={<StudentsPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/grades" element={<GradesPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/tools" element={<ClassToolsPage />} />
            <Route path="/options" element={<OptionsPage />} />
            <Route path="*" element={<PageHeading title="Página no encontrada" subtitle="Esta sección no está disponible." />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export function PageHeading({ title, subtitle, children }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{children}</div>;
}
