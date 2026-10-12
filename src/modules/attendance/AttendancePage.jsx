import { useEffect, useMemo, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { classroomService } from '../../services/classroom.js';
import { useClassroomStore } from '../../store/classroomStore.js';

const statuses = [
  { key: 'p', label: 'Present' },
  { key: 'a', label: 'Absent' },
  { key: 't', label: 'Late' }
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
        setError(loadError.message || 'Could not load attendance.');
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
      setNotice('Attendance saved on this device.');
    } catch (saveError) {
      setError(saveError.message || 'Could not save attendance.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeading title="Attendance" subtitle="Take and review daily attendance.">
        <button className="button primary" onClick={saveAttendance} disabled={saving || loading}>
          {saving ? 'Saving…' : 'Save attendance'} <span>✓</span>
        </button>
      </PageHeading>
      <section className="panel attendance-panel">
        <div className="attendance-toolbar">
          <label className="date-field"><span className="field-label">CLASS DATE</span><input type="date" value={date} max={todayString()} onChange={(event) => setDate(event.target.value)} /></label>
          <div className="attendance-totals">
            <span><i className="status-dot present-dot" />{totals.p} present</span>
            <span><i className="status-dot absent-dot" />{totals.a} absent</span>
            <span><i className="status-dot late-dot" />{totals.t} late</span>
          </div>
        </div>
        {error && <div className="message error" role="alert">{error}</div>}
        {notice && <div className="message success" role="status">{notice}</div>}
        <div className="table-wrap attendance-table-wrap">
          <table>
            <thead><tr><th>STUDENT</th><th>STATUS</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="2" className="empty-state">Loading attendance…</td></tr> :
                students.length ? students.map((student) => (
                  <tr key={student.id}>
                    <td><span className="student-avatar">{student.name.trim().charAt(0).toLocaleUpperCase()}</span><span className="student-name">{student.name}</span></td>
                    <td><div className="status-options" role="group" aria-label={`${student.name} attendance`}>
                      {statuses.map((status) => <button type="button" key={status.key} aria-pressed={records[student.id] === status.key} className={`status-button${records[student.id] === status.key ? ` selected ${status.key}` : ''}`} onClick={() => setStatus(student.id, status.key)}>{status.label}</button>)}
                    </div></td>
                  </tr>
                )) : <tr><td colSpan="2" className="empty-state">Add students to your roster before taking attendance.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="attendance-history">
          <span className="history-label">RECENT DATES</span>
          {dates.length ? dates.slice(0, 5).map((savedDate) =>
            <button key={savedDate} className={`date-chip${savedDate === date ? ' selected' : ''}`} onClick={() => setDate(savedDate)}>{savedDate}</button>
          ) : <span className="muted">No saved attendance yet</span>}
        </div>
      </section>
    </>
  );
}
