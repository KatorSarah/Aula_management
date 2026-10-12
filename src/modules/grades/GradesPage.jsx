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

  async function loadGrades() {
    setLoading(true);
    setError('');
    try {
      const [activityRows, gradeRows] = await Promise.all([
        classroomService.listActivities(),
        classroomService.listGrades()
      ]);
      setActivities(activityRows);
      setGrades(Object.fromEntries(gradeRows.map((grade) => [`${grade.studentId}:${grade.activityId}`, grade.score])));
    } catch (loadError) {
      setError(loadError.message || 'Could not load grades.');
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
      setNotice('Activity added.');
    } catch (saveError) {
      setError(saveError.message || 'Could not add activity.');
    }
  }

  async function updateGrade(studentId, activityId, rawValue) {
    if (rawValue !== '' && (!Number.isFinite(Number(rawValue)) || Number(rawValue) < 0 || Number(rawValue) > 5)) {
      setError('Grades must be from 0 to 5.');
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
      setNotice('Grade saved.');
    } catch (saveError) {
      setError(saveError.message || 'Could not save grade.');
    }
  }

  async function removeActivity(activity) {
    if (!window.confirm(`Delete "${activity.name}" and its grades?`)) return;
    setError('');
    try {
      await classroomService.deleteActivity(activity.id);
      setActivities((current) => current.filter((item) => item.id !== activity.id));
      setGrades((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.endsWith(`:${activity.id}`))));
    } catch (removeError) {
      setError(removeError.message || 'Could not delete activity.');
    }
  }

  return (
    <>
      <PageHeading title="Grades" subtitle="Create activities and record scores from 0 to 5." />
      <section className="panel grades-panel">
        <div className="panel-header grades-toolbar">
          <div><h2>Gradebook</h2><p>{activities.length} activities · {students.length} students</p></div>
          <form className="inline-form" onSubmit={addActivity}>
            <input className="text-input" aria-label="Activity name" maxLength="200" placeholder="New activity name" value={activityName} onChange={(event) => setActivityName(event.target.value)} />
            <button className="button primary" type="submit" disabled={!activityName.trim()}>Add activity <span>＋</span></button>
          </form>
        </div>
        {error && <div className="message error" role="alert">{error}</div>}
        {notice && <div className="message success" role="status">{notice}</div>}
        {loading ? <div className="empty-state">Loading grades…</div> : !students.length ? (
          <div className="empty-state">Add students before entering grades.</div>
        ) : (
          <div className="table-wrap">
            <table className="grade-table">
              <thead><tr><th>STUDENT</th>{activities.map((activity) => <th key={activity.id}><div className="activity-heading"><span>{activity.name}</span><button className="icon-button" aria-label={`Delete ${activity.name}`} onClick={() => removeActivity(activity)}>×</button></div></th>)}<th>AVERAGE</th></tr></thead>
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
            {!activities.length && <div className="empty-state">Add your first activity to start the gradebook.</div>}
          </div>
        )}
      </section>
    </>
  );
}
