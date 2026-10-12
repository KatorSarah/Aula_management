import { useEffect, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { classroomService } from '../../services/classroom.js';
import { useClassroomStore } from '../../store/classroomStore.js';

export default function GroupsPage() {
  const students = useClassroomStore((state) => state.students);
  const [groups, setGroups] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [selected, setSelected] = useState([]);
  const [groupSize, setGroupSize] = useState(4);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    classroomService.listGroups().then(setGroups).catch((loadError) => setError(loadError.message || 'Could not load groups.'));
  }, []);

  function toggleStudent(studentId) {
    setSelected((current) => current.includes(studentId)
      ? current.filter((id) => id !== studentId)
      : [...current, studentId]);
  }

  async function saveGroup(name, studentIds) {
    setError('');
    try {
      const saved = await classroomService.saveGroup({ name, studentIds });
      setGroups((current) => [...current.filter((group) => group.id !== saved.id), saved]);
      setNotice(`${saved.name} saved.`);
      return true;
    } catch (saveError) {
      setError(saveError.message || 'Could not save group.');
      return false;
    }
  }

  async function addManualGroup(event) {
    event.preventDefault();
    if (!selected.length) {
      setError('Select at least one student for the group.');
      return;
    }
    if (await saveGroup(groupName, selected)) {
      setGroupName('');
      setSelected([]);
    }
  }

  async function randomize() {
    if (!students.length) return;
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    const size = Math.max(2, Math.min(50, Number(groupSize) || 2));
    const chunks = Array.from({ length: Math.ceil(shuffled.length / size) }, (_, index) =>
      shuffled.slice(index * size, (index + 1) * size)
    );
    setError('');
    try {
      const created = await Promise.all(chunks.map((chunk, index) =>
        classroomService.saveGroup({ name: `Random group ${index + 1}`, studentIds: chunk.map((student) => student.id) })
      ));
      setGroups((current) => [...current.filter((group) => !created.some((item) => item.id === group.id)), ...created]);
      setNotice(`${created.length} random group${created.length === 1 ? '' : 's'} created.`);
    } catch (saveError) {
      setError(saveError.message || 'Could not create random groups.');
    }
  }

  async function removeGroup(group) {
    if (!window.confirm(`Delete "${group.name}"?`)) return;
    try {
      await classroomService.removeGroup(group.id);
      setGroups((current) => current.filter((item) => item.id !== group.id));
    } catch (removeError) {
      setError(removeError.message || 'Could not delete group.');
    }
  }

  return (
    <>
      <PageHeading title="Groups" subtitle="Create groups by hand or shuffle your class." />
      {error && <div className="message error global-error" role="alert">{error}</div>}
      {notice && <div className="message success global-error" role="status">{notice}</div>}
      <div className="groups-layout">
        <div className="groups-main">
          <section className="panel group-list-panel">
            <div className="panel-header"><div><h2>Your groups</h2><p>{groups.length} saved groups</p></div></div>
            {groups.length ? <div className="saved-groups">{groups.map((group) => <article className="group-card" key={group.id}>
              <header><div><span className="group-icon">◉</span><strong>{group.name}</strong><small>{group.students.length} students</small></div><button className="icon-button" aria-label={`Delete ${group.name}`} onClick={() => removeGroup(group)}>×</button></header>
              <div className="member-list">{group.students.map((student) => <span className="member-chip" key={student.id}>{student.name}</span>)}</div>
            </article>)}</div> : <div className="empty-state">No groups created yet.</div>}
          </section>
        </div>
        <aside className="groups-actions">
          <section className="panel action-panel">
            <div className="panel-kicker">RANDOM GROUPS</div><h2>Shuffle the class</h2>
            <p className="help-copy">Students are distributed into groups of this size. The last group may be smaller.</p>
            <label className="field-label" htmlFor="group-size">Students per group</label>
            <input id="group-size" className="text-input" type="number" min="2" max="50" value={groupSize} onChange={(event) => setGroupSize(event.target.value)} />
            <button className="button primary full-button" onClick={randomize} disabled={!students.length}>Generate groups <span>⤨</span></button>
          </section>
          <section className="panel action-panel">
            <div className="panel-kicker">MANUAL GROUP</div><h2>Build a group</h2>
            <form onSubmit={addManualGroup}>
              <label className="field-label" htmlFor="group-name">Group name</label>
              <input id="group-name" className="text-input" maxLength="200" placeholder="e.g. Team Alpha" value={groupName} onChange={(event) => setGroupName(event.target.value)} />
              <div className="student-picker">
                {students.map((student) => <label key={student.id}><input type="checkbox" checked={selected.includes(student.id)} onChange={() => toggleStudent(student.id)} />{student.name}</label>)}
                {!students.length && <p className="muted">Add students to your roster first.</p>}
              </div>
              <button className="button secondary full-button" type="submit" disabled={!groupName.trim() || !selected.length}>Save group <span>＋</span></button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
