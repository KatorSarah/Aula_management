import { useEffect, useMemo, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { classroomService } from '../../services/classroom.js';
import { useClassroomStore } from '../../store/classroomStore.js';

export default function GradesPage() {
  const students = useClassroomStore((state) => state.students);
  const [activities, setActivities] = useState([]);
  const [grades, setGrades] = useState({});
  const [activityName, setActivityName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [participation, setParticipation] = useState([]);
  const [exporting, setExporting] = useState(false);

  async function loadGrades() {
    setLoading(true);
    setError('');
    try {
      const [activityRows, gradeRows, participationRows] = await Promise.all([
        classroomService.listActivities(),
        classroomService.listGrades(),
        classroomService.listParticipation()
      ]);
      setActivities(activityRows);
      setGrades(Object.fromEntries(gradeRows.map((grade) => [`${grade.studentId}:${grade.activityId}`, grade.score])));
      setParticipation(participationRows);
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar las calificaciones.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadGrades(); }, []);

  const averages = useMemo(() => Object.fromEntries(students.map((student) => {
    const scores = activities.map((activity) => grades[`${student.id}:${activity.id}`]).filter(Number.isFinite);
    return [student.id, scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null];
  })), [students, activities, grades]);

  async function addActivity(event) {
    event.preventDefault();
    setError('');
    try {
      const activity = await classroomService.createActivity(activityName);
      setActivities((current) => [...current, activity]);
      setActivityName('');
      setNotice('Actividad agregada.');
    } catch (saveError) {
      setError(saveError.message || 'No se pudo agregar la actividad.');
    }
  }

  async function updateGrade(studentId, activityId, rawValue) {
    if (rawValue !== '' && (!Number.isFinite(Number(rawValue)) || Number(rawValue) < 0 || Number(rawValue) > 5)) {
      setError('Las calificaciones deben estar entre 0 y 5.');
      return;
    }
    setError('');
    try {
      await classroomService.setGrade(studentId, activityId, rawValue);
      const key = `${studentId}:${activityId}`;
      setGrades((current) => {
        const next = { ...current };
        if (rawValue === '') delete next[key];
        else next[key] = Number(rawValue);
        return next;
      });
      setNotice('Calificación guardada.');
    } catch (saveError) {
      setError(saveError.message || 'No se pudo guardar la calificación.');
    }
  }

  async function removeActivity(activity) {
    if (!window.confirm(`¿Eliminar "${activity.name}" y sus calificaciones?`)) return;
    setError('');
    try {
      await classroomService.deleteActivity(activity.id);
      setActivities((current) => current.filter((item) => item.id !== activity.id));
      setGrades((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.endsWith(`:${activity.id}`))));
    } catch (removeError) {
      setError(removeError.message || 'No se pudo eliminar la actividad.');
    }
  }

  async function changeParticipation(studentId, delta) {
    const current = participation.find((item) => item.studentId === studentId)?.points || 0;
    const points = Math.max(0, current + delta);
    try {
      const saved = await classroomService.setParticipation(studentId, points);
      setParticipation((items) => items.map((item) => item.studentId === studentId ? { ...item, points: saved.points } : item));
      setNotice('Puntos de participación guardados.');
      setError('');
    } catch (saveError) { setError(saveError.message || 'No se pudieron guardar los puntos.'); }
  }

  async function exportGrades() {
    setExporting(true);
    try {
      const result = await classroomService.exportGrades();
      if (!result.canceled) setNotice(`Se exportaron ${result.rows} estudiantes.`);
    } catch (exportError) { setError(exportError.message || 'No se pudieron exportar las calificaciones.'); }
    finally { setExporting(false); }
  }

  return (
    <>
      <PageHeading title="Calificaciones" subtitle="Crea actividades y registra notas de 0 a 5."><button className="button secondary" onClick={exportGrades} disabled={exporting}>{exporting ? 'Exportando…' : 'Exportar Excel'}</button></PageHeading>
      <section className="panel grades-panel">
        <div className="panel-header grades-toolbar">
          <div><h2>Libro de calificaciones</h2><p>{activities.length} actividades · {students.length} estudiantes</p></div>
          <form className="inline-form" onSubmit={addActivity}>
            <input className="text-input" aria-label="Nombre de actividad" maxLength="200" placeholder="Nueva actividad" value={activityName} onChange={(event) => setActivityName(event.target.value)} />
            <button className="button primary" type="submit" disabled={!activityName.trim()}>Agregar actividad <span>＋</span></button>
          </form>
        </div>
        {error && <div className="message error" role="alert">{error}</div>}
        {notice && <div className="message success" role="status">{notice}</div>}
        {loading ? <div className="empty-state">Cargando calificaciones…</div> : !students.length ? (
          <div className="empty-state">Agrega estudiantes antes de registrar calificaciones.</div>
        ) : (
          <div className="table-wrap">
            <table className="grade-table">
              <thead><tr><th>ESTUDIANTE</th>{activities.map((activity) => <th key={activity.id}><div className="activity-heading"><span>{activity.name}</span><button className="icon-button" aria-label={`Eliminar ${activity.name}`} onClick={() => removeActivity(activity)}>×</button></div></th>)}<th>PROMEDIO</th></tr></thead>
              <tbody>{students.map((student) => <tr key={student.id}>
                <td><span className="student-avatar">{student.name.trim().charAt(0).toLocaleUpperCase()}</span><span className="student-name">{student.name}</span></td>
                {activities.map((activity) => {
                  const key = `${student.id}:${activity.id}`;
                  return <td key={activity.id}><input className="grade-input" type="number" min="0" max="5" step="0.1" aria-label={`${student.name}, ${activity.name}`} value={grades[key] ?? ''} onChange={(event) => {
                    const value = event.target.value;
                    setGrades((current) => ({ ...current, [key]: value === '' ? '' : Number(value) }));
                  }} onBlur={(event) => updateGrade(student.id, activity.id, event.target.value)} /></td>;
                })}
                <td className="grade-average">{averages[student.id] == null ? '—' : averages[student.id].toFixed(2)}</td>
              </tr>)}</tbody>
            </table>
            {!activities.length && <div className="empty-state">Agrega tu primera actividad para comenzar.</div>}
          </div>
        )}
      </section>
      <section className="panel participation-panel">
        <div className="panel-header"><div><h2>Participación</h2><p>Reconoce la participación con puntos acumulables.</p></div></div>
        {students.length ? <div className="participation-list">{students.map((student) => {
          const points = participation.find((item) => item.studentId === student.id)?.points || 0;
          return <div className="participation-row" key={student.id}><span>{student.name}</span><div className="participation-controls"><button className="button secondary" aria-label={`Restar punto a ${student.name}`} disabled={!points} onClick={() => changeParticipation(student.id, -1)}>−</button><strong>{points}</strong><button className="button secondary" aria-label={`Sumar punto a ${student.name}`} onClick={() => changeParticipation(student.id, 1)}>＋</button></div></div>;
        })}</div> : <div className="empty-state">Agrega estudiantes para registrar participación.</div>}
      </section>
    </>
  );
}
