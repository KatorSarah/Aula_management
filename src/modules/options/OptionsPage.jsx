import { useEffect, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { classroomService } from '../../services/classroom.js';
import { useClassroomStore } from '../../store/classroomStore.js';
import { useSettingsStore } from '../../store/settingsStore.js';

const fields = [
  ['groupName', 'Nombre del curso'],
  ['subject', 'Asignatura'],
  ['period', 'Periodo académico'],
  ['teacher', 'Docente']
];

export default function OptionsPage() {
  const theme = useSettingsStore((state) => state.theme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const loadTheme = useSettingsStore((state) => state.loadTheme);
  const loadStudents = useClassroomStore((state) => state.loadStudents);
  const [classInfo, setClassInfo] = useState({ groupName: '', subject: '', period: '', teacher: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all(fields.map(([key]) => classroomService.getSetting(key)))
      .then((values) => setClassInfo(Object.fromEntries(fields.map(([key], index) => [key, values[index] || '']))))
      .catch((loadError) => setError(loadError.message || 'No se pudo cargar la configuración.'));
  }, []);

  async function changeTheme(value) {
    setError('');
    try { await setTheme(value); }
    catch (saveError) { setError(saveError.message || 'No se pudo guardar la apariencia.'); }
  }

  async function saveClassInfo(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      await Promise.all(fields.map(([key]) => classroomService.setSetting(key, classInfo[key])));
      setNotice('Datos del curso guardados en este equipo.');
    } catch (saveError) { setError(saveError.message || 'No se pudieron guardar los datos del curso.'); }
    finally { setBusy(false); }
  }

  async function exportBackup() {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await classroomService.exportBackup();
      if (!result.canceled) setNotice('Respaldo guardado correctamente.');
    } catch (backupError) { setError(backupError.message || 'No se pudo crear el respaldo.'); }
    finally { setBusy(false); }
  }

  async function restoreBackup() {
    if (!window.confirm('Al restaurar, la información actual de esta aplicación será reemplazada. Asegúrate de tener un respaldo reciente. ¿Continuar?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await classroomService.restoreBackup();
      if (result.canceled) return;
      await loadStudents();
      await loadTheme();
      const values = await Promise.all(fields.map(([key]) => classroomService.getSetting(key)));
      setClassInfo(Object.fromEntries(fields.map(([key], index) => [key, values[index] || ''])));
      setNotice('Respaldo restaurado. Los datos locales se actualizaron.');
    } catch (backupError) { setError(backupError.message || 'No se pudo restaurar el respaldo.'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeading title="Configuración" subtitle="Personaliza el curso y administra tus datos." />
      {error && <div className="message error global-error" role="alert">{error}</div>}
      {notice && <div className="message success global-error" role="status">{notice}</div>}
      <section className="panel options-panel">
        <div className="options-copy"><span className="options-symbol">◐</span><div><h2>Apariencia</h2><p>Elige un tema para esta aplicación. La preferencia se guarda localmente.</p></div></div>
        <div className="theme-options" role="group" aria-label="Tema de color">
          <button type="button" className={`theme-choice${theme === 'dark' ? ' selected' : ''}`} aria-pressed={theme === 'dark'} onClick={() => changeTheme('dark')}><span className="theme-preview preview-dark"><i /><i /><i /></span><span><b>Oscuro</b><small>Descanso visual</small></span><span className="theme-radio" /></button>
          <button type="button" className={`theme-choice${theme === 'light' ? ' selected' : ''}`} aria-pressed={theme === 'light'} onClick={() => changeTheme('light')}><span className="theme-preview preview-light"><i /><i /><i /></span><span><b>Claro</b><small>Fondo luminoso</small></span><span className="theme-radio" /></button>
        </div>
      </section>
      <section className="panel class-info-panel">
        <div className="panel-header"><div><h2>Datos del curso</h2><p>Estos datos ayudan a identificar tus reportes.</p></div></div>
        <form className="class-info-grid" onSubmit={saveClassInfo}>
          {fields.map(([key, label]) => <label className="field-label" key={key}>{label}<input className="text-input" maxLength="500" value={classInfo[key]} onChange={(event) => setClassInfo((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
          <button className="button primary" type="submit" disabled={busy}>Guardar datos</button>
        </form>
      </section>
      <section className="panel backup-panel">
        <div className="panel-header"><div><h2>Respaldo de información</h2><p>Guarda o recupera una copia local de estudiantes, asistencia, notas y configuración.</p></div></div>
        <div className="backup-actions"><button type="button" className="button secondary" onClick={exportBackup} disabled={busy}>Crear respaldo JSON</button><button type="button" className="button secondary" onClick={restoreBackup} disabled={busy}>Restaurar respaldo</button></div>
        <div className="options-footnote"><span className="offline-dot" /> Los archivos se leen y escriben en este computador.</div>
      </section>
    </>
  );
}
