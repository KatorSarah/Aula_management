import { useEffect, useMemo, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { classroomService } from '../../services/classroom.js';
import { useClassroomStore } from '../../store/classroomStore.js';

const statuses = [
  { key: 'p', label: 'Presente' },
  { key: 'a', label: 'Ausente' },
  { key: 't', label: 'Tarde' }
];

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function AttendancePage() {
  const students = useClassroomStore((state) => state.students);
  const [date, setDate] = useState(todayString);
  const [records, setRecords] = useState({});
  const [dates, setDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reportStudentId, setReportStudentId] = useState('');
  const [report, setReport] = useState([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!reportStudentId) { setReport([]); return undefined; }
    let active = true;
    classroomService.getStudentAttendance(reportStudentId).then((items) => { if (active) setReport(items); })
      .catch((loadError) => { if (active) setError(loadError.message || 'No se pudo cargar el informe.'); });
    return () => { active = false; };
  }, [reportStudentId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([classroomService.getAttendance(date), classroomService.getAttendanceDates()])
      .then(([entries, savedDates]) => {
        if (!active) return;
        setRecords(Object.fromEntries(entries.map((entry) => [entry.studentId, entry.status])));
        setDates(savedDates);
        setLoading(false);
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError.message || 'No se pudo cargar la asistencia.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [date]);

  const totals = useMemo(() => students.reduce((summary, student) => {
    const status = records[student.id] || '';
    if (status) summary[status] += 1;
    return summary;
  }, { p: 0, a: 0, t: 0 }), [students, records]);

  function setStatus(studentId, status) {
    setRecords((current) => ({ ...current, [studentId]: current[studentId] === status ? '' : status }));
    setNotice('');
  }

  async function saveAttendance() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const entries = Object.entries(records)
        .filter(([, status]) => status)
        .map(([studentId, status]) => ({ studentId, status }));
      await classroomService.saveAttendance(date, entries);
      setDates((current) => [date, ...current.filter((item) => item !== date)].sort().reverse().slice(0, 30));
      setNotice('Asistencia guardada en este equipo.');
    } catch (saveError) {
      setError(saveError.message || 'No se pudo guardar la asistencia.');
    } finally {
      setSaving(false);
    }
  }

  async function exportAttendance() {
    setExporting(true);
    setError('');
    try {
      const result = await classroomService.exportAttendance();
      if (!result.canceled) setNotice(`Se exportaron ${result.rows} registros de asistencia.`);
    } catch (exportError) {
      setError(exportError.message || 'No se pudo exportar la asistencia.');
    } finally { setExporting(false); }
  }

  return (
    <>
      <PageHeading title="Asistencia" subtitle="Registra y consulta la asistencia diaria.">
        <div className="page-actions"><button className="button secondary" onClick={exportAttendance} disabled={exporting}>{exporting ? 'Exportando…' : 'Exportar Excel'}</button><button className="button primary" onClick={saveAttendance} disabled={saving || loading}>{saving ? 'Guardando…' : 'Guardar asistencia'} <span>✓</span></button></div>
      </PageHeading>
      <section className="panel attendance-panel">
        <div className="attendance-toolbar">
          <label className="date-field"><span className="field-label">FECHA DE CLASE</span><input type="date" value={date} max={todayString()} onChange={(event) => setDate(event.target.value)} /></label>
          <div className="attendance-totals">
            <span><i className="status-dot present-dot" />{totals.p} presentes</span>
            <span><i className="status-dot absent-dot" />{totals.a} ausentes</span>
            <span><i className="status-dot late-dot" />{totals.t} tarde</span>
          </div>
        </div>
        {error && <div className="message error" role="alert">{error}</div>}
        {notice && <div className="message success" role="status">{notice}</div>}
        <div className="table-wrap attendance-table-wrap">
          <table>
            <thead><tr><th>ESTUDIANTE</th><th>ESTADO</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="2" className="empty-state">Cargando asistencia…</td></tr> :
                students.length ? students.map((student) => (
                  <tr key={student.id}>
                    <td><span className="student-avatar">{student.name.trim().charAt(0).toLocaleUpperCase()}</span><span className="student-name">{student.name}</span></td>
                    <td><div className="status-options" role="group" aria-label={`${student.name} attendance`}>
                      {statuses.map((status) => <button type="button" key={status.key} aria-pressed={records[student.id] === status.key} className={`status-button${records[student.id] === status.key ? ` selected ${status.key}` : ''}`} onClick={() => setStatus(student.id, status.key)}>{status.label}</button>)}
                    </div></td>
                  </tr>
                )) : <tr><td colSpan="2" className="empty-state">Agrega estudiantes antes de tomar asistencia.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="attendance-history">
          <span className="history-label">FECHAS RECIENTES</span>
          {dates.length ? dates.slice(0, 5).map((savedDate) =>
            <button key={savedDate} className={`date-chip${savedDate === date ? ' selected' : ''}`} onClick={() => setDate(savedDate)}>{savedDate}</button>
          ) : <span className="muted">Aún no hay asistencia guardada</span>}
        </div>
      </section>
      <section className="panel attendance-report-panel">
        <div className="panel-header"><div><h2>Informe por estudiante</h2><p>Consulta el historial de asistencia individual.</p></div>
          <label className="report-student-select"><span className="field-label">ESTUDIANTE</span><select className="text-input" value={reportStudentId} onChange={(event) => setReportStudentId(event.target.value)}><option value="">Seleccionar estudiante</option>{students.map((student) => <option value={student.id} key={student.id}>{student.name}</option>)}</select></label>
        </div>
        {reportStudentId ? <div className="attendance-report-summary"><strong>{report.length}</strong><span>registros guardados</span><div className="table-wrap"><table><thead><tr><th>FECHA</th><th>ESTADO</th></tr></thead><tbody>{report.map((entry) => <tr key={entry.date}><td>{entry.date}</td><td>{entry.status === 'p' ? 'Presente' : entry.status === 'a' ? 'Ausente' : 'Tarde'}</td></tr>)}</tbody></table></div></div> : <div className="empty-state">Selecciona un estudiante para ver su historial.</div>}
      </section>
    </>
  );
}
