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
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    classroomService.listGroups().then(setGroups).catch((loadError) => setError(loadError.message || 'No se pudieron cargar los grupos.'));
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
      setNotice(`Se guardó ${saved.name}.`);
      return true;
    } catch (saveError) {
      setError(saveError.message || 'No se pudo guardar el grupo.');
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
    const shuffled = [...students];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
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
      setNotice(`Se ${created.length === 1 ? 'creó' : 'crearon'} ${created.length} ${created.length === 1 ? 'grupo aleatorio' : 'grupos aleatorios'}.`);
    } catch (saveError) {
      setError(saveError.message || 'No se pudieron crear los grupos aleatorios.');
    }
  }

  async function removeGroup(group) {
    if (!window.confirm(`¿Eliminar el grupo "${group.name}"?`)) return;
    try {
      await classroomService.removeGroup(group.id);
      setGroups((current) => current.filter((item) => item.id !== group.id));
    } catch (removeError) {
      setError(removeError.message || 'No se pudo eliminar el grupo.');
    }
  }

  async function exportGroups() {
    setExporting(true);
    setError('');
    try {
      const result = await classroomService.exportGroups();
      if (!result.canceled) setNotice(`Se exportaron ${result.rows} integrantes de grupos.`);
    } catch (exportError) { setError(exportError.message || 'No se pudieron exportar los grupos.'); }
    finally { setExporting(false); }
  }

  return (
    <>
      <PageHeading title="Grupos" subtitle="Forma grupos manualmente o distribuye el curso al azar."><button className="button secondary" onClick={exportGroups} disabled={exporting}>{exporting ? 'Exportando…' : 'Exportar Excel'}</button></PageHeading>
      {error && <div className="message error global-error" role="alert">{error}</div>}
      {notice && <div className="message success global-error" role="status">{notice}</div>}
      <div className="groups-layout">
        <div className="groups-main">
          <section className="panel group-list-panel">
            <div className="panel-header"><div><h2>Grupos guardados</h2><p>{groups.length} grupos</p></div></div>
            {groups.length ? <div className="saved-groups">{groups.map((group) => <article className="group-card" key={group.id}>
              <header><div><span className="group-icon">◉</span><strong>{group.name}</strong><small>{group.students.length} estudiantes</small></div><button className="icon-button" aria-label={`Eliminar ${group.name}`} onClick={() => removeGroup(group)}>×</button></header>
              <div className="member-list">{group.students.map((student) => <span className="member-chip" key={student.id}>{student.name}</span>)}</div>
            </article>)}</div> : <div className="empty-state">Todavía no se han creado grupos.</div>}
          </section>
        </div>
        <aside className="groups-actions">
          <section className="panel action-panel">
            <div className="panel-kicker">GRUPOS ALEATORIOS</div><h2>Distribuir el curso</h2>
            <p className="help-copy">Se crearán grupos de este tamaño. El último puede quedar más pequeño.</p>
            <label className="field-label" htmlFor="group-size">Estudiantes por grupo</label>
            <input id="group-size" className="text-input" type="number" min="2" max="50" value={groupSize} onChange={(event) => setGroupSize(event.target.value)} />
            <button className="button primary full-button" onClick={randomize} disabled={!students.length}>Crear grupos <span>⤨</span></button>
          </section>
          <section className="panel action-panel">
            <div className="panel-kicker">GRUPO MANUAL</div><h2>Crear un grupo</h2>
            <form onSubmit={addManualGroup}>
              <label className="field-label" htmlFor="group-name">Nombre del grupo</label>
              <input id="group-name" className="text-input" maxLength="200" placeholder="p. ej., Equipo Alfa" value={groupName} onChange={(event) => setGroupName(event.target.value)} />
              <div className="student-picker">
                {students.map((student) => <label key={student.id}><input type="checkbox" checked={selected.includes(student.id)} onChange={() => toggleStudent(student.id)} />{student.name}</label>)}
                {!students.length && <p className="muted">Primero agrega estudiantes a la lista.</p>}
              </div>
              <button className="button secondary full-button" type="submit" disabled={!groupName.trim() || !selected.length}>Guardar grupo <span>＋</span></button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
