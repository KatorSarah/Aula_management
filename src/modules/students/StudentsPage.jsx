import { useMemo, useRef, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { useClassroomStore } from '../../store/classroomStore.js';
import {
  getImportColumns,
  getImportPreview,
  getImportRecords,
  getSuggestedColumns,
  readStudentWorkbook
} from './spreadsheetImport.js';

function ColumnSelect({ label, value, columns, onChange, optional = false, placeholder = 'No importar' }) {
  return (
    <label><span>{label}</span><select className="text-input" value={value} onChange={(event) => onChange(Number(event.target.value))}>
      <option value={-1}>{optional ? placeholder : 'Seleccionar columna'}</option>
      {columns.map((column, index) => <option key={index} value={index}>{column}</option>)}
    </select></label>
  );
}

export default function StudentsPage() {
  const students = useClassroomStore((state) => state.students);
  const loading = useClassroomStore((state) => state.loading);
  const addStudent = useClassroomStore((state) => state.addStudent);
  const addStudents = useClassroomStore((state) => state.addStudents);
  const importStudents = useClassroomStore((state) => state.importStudents);
  const removeStudent = useClassroomStore((state) => state.removeStudent);
  const clearStudents = useClassroomStore((state) => state.clearStudents);
  const fileInput = useRef(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [bulkNames, setBulkNames] = useState('');
  const [sheets, setSheets] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState(0);
  const [headerRow, setHeaderRow] = useState(-1);
  const [nameColumn, setNameColumn] = useState(-1);
  const [surnameColumn, setSurnameColumn] = useState(-1);
  const [idColumn, setIdColumn] = useState(-1);
  const [guardianColumn, setGuardianColumn] = useState(-1);
  const [guardian2Column, setGuardian2Column] = useState(-1);
  const [guardianPhoneColumn, setGuardianPhoneColumn] = useState(-1);
  const [guardianPhone2Column, setGuardianPhone2Column] = useState(-1);
  const [specialConditionColumn, setSpecialConditionColumn] = useState(-1);
  const [customMappings, setCustomMappings] = useState([]);
  const [importing, setImporting] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');

  const filteredStudents = useMemo(
    () => students.filter((student) => student.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())),
    [students, search]
  );
  const customFieldNames = [...new Set(students.flatMap((student) => Object.keys(student.customFields || {})))];
  const sheet = sheets[selectedSheet];
  const columns = sheet ? getImportColumns(sheet, headerRow) : [];
  const preview = sheet ? getImportPreview(
    sheet, headerRow, nameColumn, surnameColumn, idColumn,
    guardianColumn, guardian2Column, guardianPhoneColumn, guardianPhone2Column,
    specialConditionColumn, customMappings
  ) : [];
  const headerRows = sheet ? sheet.rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.some((cell) => String(cell ?? '').trim()))
    .slice(0, 100) : [];

  function selectSheet(nextIndex) {
    const nextSheet = sheets[nextIndex];
    if (!nextSheet) return;
    setSelectedSheet(nextIndex);
    setHeaderRow(nextSheet.suggestedHeader);
    setNameColumn(nextSheet.nameColumn);
    setSurnameColumn(nextSheet.surnameColumn);
    setIdColumn(nextSheet.idColumn);
    setGuardianColumn(nextSheet.guardianColumn);
    setGuardian2Column(nextSheet.guardian2Column);
    setGuardianPhoneColumn(nextSheet.guardianPhoneColumn);
    setGuardianPhone2Column(nextSheet.guardianPhone2Column);
    setSpecialConditionColumn(nextSheet.specialConditionColumn);
    setCustomMappings([]);
  }

  function selectHeaderRow(nextHeader) {
    const parsedHeader = Number(nextHeader);
    const suggested = getSuggestedColumns(sheet, parsedHeader);
    setHeaderRow(parsedHeader);
    setNameColumn(suggested.nameColumn);
    setSurnameColumn(suggested.surnameColumn);
    setIdColumn(suggested.idColumn);
    setGuardianColumn(suggested.guardianColumn);
    setGuardian2Column(suggested.guardian2Column);
    setGuardianPhoneColumn(suggested.guardianPhoneColumn);
    setGuardianPhone2Column(suggested.guardianPhone2Column);
    setSpecialConditionColumn(suggested.specialConditionColumn);
    setCustomMappings([]);
  }

  async function selectFile(event) {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    setFormError('');
    setNotice('');
    if (!selectedFile) return;
    if (selectedFile.size > 20 * 1024 * 1024) {
      setFormError('El archivo supera el máximo permitido de 20 MB.');
      return;
    }
    try {
      const parsedSheets = await readStudentWorkbook(selectedFile);
      setSheets(parsedSheets);
      setSelectedSheet(0);
      setHeaderRow(parsedSheets[0].suggestedHeader);
      setNameColumn(parsedSheets[0].nameColumn);
      setSurnameColumn(parsedSheets[0].surnameColumn);
      setIdColumn(parsedSheets[0].idColumn);
      setGuardianColumn(parsedSheets[0].guardianColumn);
      setGuardian2Column(parsedSheets[0].guardian2Column);
      setGuardianPhoneColumn(parsedSheets[0].guardianPhoneColumn);
      setGuardianPhone2Column(parsedSheets[0].guardianPhone2Column);
      setSpecialConditionColumn(parsedSheets[0].specialConditionColumn);
      setCustomMappings([]);
    } catch (parseError) {
      setSheets([]);
      setFormError(`No se pudo leer el archivo: ${parseError.message || 'formato no válido.'}`);
    }
  }

  async function submitWorkbook() {
    setFormError('');
    setNotice('');
    try {
      const records = getImportRecords(
        sheet, headerRow, nameColumn, surnameColumn, idColumn,
        guardianColumn, guardian2Column, guardianPhoneColumn, guardianPhone2Column,
        specialConditionColumn, customMappings
      );
      if (!records.length) {
        setFormError('No se encontraron nombres válidos con la columna seleccionada.');
        return;
      }
      if (records.length > 500) {
        setFormError('El archivo contiene más de 500 filas con nombres. Divide la lista en archivos más pequeños.');
        return;
      }
      if (records.some((record) =>
        record.name.length > 200 || record.code?.length > 50 || record.guardian?.length > 200 ||
        record.guardian2?.length > 200 ||
        record.guardianPhone?.length > 40 || record.guardianPhone2?.length > 40 ||
        record.specialCondition?.length > 300 ||
        Object.entries(record.customFields).some(([label, value]) => label.length > 50 || value.length > 500)
      )) {
        setFormError('Hay valores que superan el límite de caracteres permitido. Corrige esos datos en el archivo e inténtalo de nuevo.');
        return;
      }
      const customLabels = customMappings.map((mapping) => mapping.label.trim().toLocaleLowerCase()).filter(Boolean);
      if (new Set(customLabels).size !== customLabels.length) {
        setFormError('Los nombres de campos personalizados deben ser únicos.');
        return;
      }
      if (customMappings.length > 30) {
        setFormError('Puedes importar hasta 30 campos personalizados por estudiante.');
        return;
      }
      setImporting(true);
      const result = await importStudents(records);
      setNotice(`Importación terminada: ${result.added} estudiantes nuevos y ${result.updated} registros existentes actualizados.`);
      setSheets([]);
    } catch (importError) {
      setFormError(importError.message || 'No se pudo importar la lista.');
    } finally {
      setImporting(false);
    }
  }

  async function submitStudent(event) {
    event.preventDefault();
    setFormError('');
    setNotice('');
    try {
      await addStudent({ name, code });
      setName('');
      setCode('');
      setNotice('Student added.');
    } catch (saveError) {
      setFormError(saveError.message || 'Could not add student.');
    }
  }

  async function submitBulk(event) {
    event.preventDefault();
    setFormError('');
    setNotice('');
    const names = bulkNames.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
    if (!names.length) {
      setFormError('Enter at least one student name.');
      return;
    }
    try {
      const count = await addStudents(names);
      setBulkNames('');
      setNotice(`${count} student${count === 1 ? '' : 's'} added. Duplicate names were skipped.`);
    } catch (saveError) {
      setFormError(saveError.message || 'Could not import students.');
    }
  }

  async function deleteStudent(student) {
    if (!window.confirm(`Remove ${student.name}? Their attendance and grades will also be removed.`)) return;
    setFormError('');
    try {
      await removeStudent(student.id);
      setNotice(`${student.name} removed.`);
    } catch (saveError) {
      setFormError(saveError.message || 'Could not remove student.');
    }
  }

  async function deleteRoster() {
    if (!students.length) return;
    const confirmed = window.confirm(
      `¿Borrar los ${students.length} estudiantes de la lista? También se eliminarán sus asistencias, calificaciones, puntos y grupos guardados. Esta acción no se puede deshacer.`
    );
    if (!confirmed) return;
    setFormError('');
    setNotice('');
    try {
      const removed = await clearStudents();
      setNotice(`Lista borrada. Se eliminaron ${removed} estudiantes y sus datos relacionados.`);
    } catch (clearError) {
      setFormError(clearError.message || 'No se pudo borrar la lista.');
    }
  }

  return (
    <>
      <PageHeading title="Students" subtitle="Manage your classroom roster." />
      {formError && <div className="message error global-error" role="alert">{formError}</div>}
      {notice && <div className="message success global-error" role="status">{notice}</div>}
      {sheet && <section className="panel import-preview-panel">
        <div className="import-preview-heading">
          <div><div className="panel-kicker">IMPORT PREVIEW</div><h2>Revisa y asigna las columnas</h2><p>{sheet.name} · Vista previa de hasta 8 registros</p></div>
          <button type="button" className="icon-button" aria-label="Cerrar importación" onClick={() => setSheets([])}>×</button>
        </div>
        <div className="import-mapping">
          {sheets.length > 1 && <label><span>Hoja</span><select className="text-input" value={selectedSheet} onChange={(event) => selectSheet(Number(event.target.value))}>
            {sheets.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}
          </select></label>}
          <label><span>Fila de encabezados</span><select className="text-input" value={headerRow} onChange={(event) => selectHeaderRow(event.target.value)}>
            <option value={-1}>Sin encabezados</option>
            {headerRows.map(({ row, index }) => <option key={index} value={index}>Fila {index + 1}: {row.filter(Boolean).slice(0, 4).join(' · ').slice(0, 60)}</option>)}
          </select></label>
          <ColumnSelect label="Columna de nombres" value={nameColumn} columns={columns} onChange={setNameColumn} />
          <ColumnSelect label="Columna de apellidos (opcional)" value={surnameColumn} columns={columns} onChange={setSurnameColumn} optional placeholder="No combinar apellidos" />
          <ColumnSelect label="Columna de cédula" value={idColumn} columns={columns} onChange={setIdColumn} optional placeholder="No importar cédula" />
          <ColumnSelect label="Acudiente (opcional)" value={guardianColumn} columns={columns} onChange={setGuardianColumn} optional />
          <ColumnSelect label="Acudiente 2 (opcional)" value={guardian2Column} columns={columns} onChange={setGuardian2Column} optional />
          <ColumnSelect label="Teléfono del acudiente 1" value={guardianPhoneColumn} columns={columns} onChange={setGuardianPhoneColumn} optional />
          <ColumnSelect label="Teléfono del acudiente 2" value={guardianPhone2Column} columns={columns} onChange={setGuardianPhone2Column} optional />
          <ColumnSelect label="Condición especial" value={specialConditionColumn} columns={columns} onChange={setSpecialConditionColumn} optional />
          {customMappings.map((mapping, index) => <div className="custom-mapping-row" key={mapping.id}>
            <label><span>Campo personalizado {index + 1}</span><input className="text-input" maxLength="50" placeholder="p. ej., Curso" value={mapping.label} onChange={(event) => setCustomMappings((current) => current.map((item) => item.id === mapping.id ? { ...item, label: event.target.value } : item))} /></label>
            <ColumnSelect label="Columna del Excel" value={mapping.column} columns={columns} onChange={(column) => setCustomMappings((current) => current.map((item) => item.id === mapping.id ? { ...item, column } : item))} optional />
            <button type="button" className="icon-button danger-text custom-mapping-remove" aria-label={`Quitar campo ${mapping.label || index + 1}`} onClick={() => setCustomMappings((current) => current.filter((item) => item.id !== mapping.id))}>×</button>
          </div>)}
        </div>
        <button type="button" className="button secondary add-custom-field" disabled={customMappings.length >= 30} onClick={() => setCustomMappings((current) => [
          ...current,
          { id: crypto.randomUUID(), label: '', column: -1 }
        ])}>＋ Agregar campo personalizado</button>
        <div className="table-wrap import-preview-table">
          <table><thead><tr><th>ESTUDIANTE</th><th>ID</th><th>ACUDIENTE</th><th>TELÉFONO 1</th><th>ACUDIENTE 2</th><th>TELÉFONO 2</th>{customMappings.map((item) => <th key={item.id}>{item.label || 'CAMPO NUEVO'}</th>)}</tr></thead><tbody>
            {preview.length ? preview.map((student, index) => <tr key={`${student.name}-${index}`}>
              <td>{student.name}</td><td className="mono muted">{student.code || '—'}</td>
              <td>{student.guardian || '—'}</td><td className="mono muted">{student.guardianPhone || '—'}</td>
              <td>{student.guardian2 || '—'}</td><td className="mono muted">{student.guardianPhone2 || '—'}</td>
              {customMappings.map((item) => <td key={item.id}>{student.customFields[item.label.trim()] || '—'}</td>)}
            </tr>) :
              <tr><td colSpan={6 + customMappings.length} className="empty-state">No se encontraron nombres para previsualizar. Revisa la columna seleccionada.</td></tr>}
          </tbody></table>
        </div>
        <div className="import-preview-footer"><span>Los duplicados se omiten. Máximo 500 estudiantes por importación.</span>
          <div><button className="button secondary" onClick={() => setSheets([])}>Cancelar</button><button className="button primary" onClick={submitWorkbook} disabled={importing || nameColumn < 0 || !preview.length}>{importing ? 'Importando…' : 'Importar lista'} <span>↗</span></button></div>
        </div>
      </section>}
      <div className="student-layout">
        <section className="panel roster-panel">
          <div className="panel-header">
            <div><h2>Class roster</h2><p>{students.length} student{students.length === 1 ? '' : 's'}</p></div>
            <div className="roster-toolbar">
            <button type="button" className="button danger-button" onClick={deleteRoster} disabled={!students.length}>Borrar lista</button>
            <button type="button" className="button secondary import-open-button" onClick={() => fileInput.current?.click()}>Importar lista <span>↥</span></button>
              <input ref={fileInput} className="visually-hidden" type="file" accept=".xlsx,.xls,.xlsm,.csv,.txt,.ods" aria-label="Seleccionar archivo Excel o CSV" onChange={selectFile} />
              <label className="search-box"><span>⌕</span><input aria-label="Search students" placeholder="Search students" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            </div>
          </div>
          <div className="table-wrap">
            <table className="student-roster-table">
              <thead><tr><th>ESTUDIANTE</th><th>ID</th><th>ACUDIENTE</th><th>TELÉFONO 1</th><th>ACUDIENTE 2</th><th>TELÉFONO 2</th>{customFieldNames.map((label) => <th key={label}>{label}</th>)}<th aria-label="Actions" /></tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={7 + customFieldNames.length} className="empty-state">Loading roster…</td></tr> :
                  filteredStudents.length ? filteredStudents.map((student) => (
                    <tr key={student.id}>
                      <td><span className="student-avatar">{student.name.trim().charAt(0).toLocaleUpperCase()}</span><span className="student-name">{student.name}</span></td>
                      <td className="mono muted">{student.code || '—'}</td>
                      <td>{student.guardian || '—'}</td>
                      <td className="mono muted">{student.guardianPhone || '—'}</td>
                      <td>{student.guardian2 || '—'}</td>
                      <td className="mono muted">{student.guardianPhone2 || '—'}</td>
                      {customFieldNames.map((label) => <td key={label}>{student.customFields?.[label] || '—'}</td>)}
                      <td className="actions-cell"><button className="icon-button danger-text" aria-label={`Remove ${student.name}`} title={`Remove ${student.name}`} onClick={() => deleteStudent(student)}>×</button></td>
                    </tr>
                  )) : <tr><td colSpan={7 + customFieldNames.length} className="empty-state">{search ? 'No students match your search.' : 'No students yet. Add your first student to get started.'}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="roster-actions">
          <section className="panel action-panel">
            <div className="panel-kicker">QUICK ADD</div>
            <h2>Add a student</h2>
            <form onSubmit={submitStudent}>
              <label className="field-label" htmlFor="student-name">Full name</label>
              <input id="student-name" className="text-input" autoComplete="off" maxLength="200" placeholder="e.g. Alex Morgan" value={name} onChange={(event) => setName(event.target.value)} />
              <label className="field-label student-code-label" htmlFor="student-code">Cédula <span>(optional)</span></label>
              <input id="student-code" className="text-input" autoComplete="off" maxLength="50" placeholder="Document number" value={code} onChange={(event) => setCode(event.target.value)} />
              <button className="button primary full-button" type="submit" disabled={!name.trim()}>Add student <span>＋</span></button>
            </form>
          </section>
          <section className="panel action-panel">
            <div className="panel-kicker">QUICK PASTE</div>
            <h2>Paste a name list</h2>
            <p className="help-copy">Add one student per line. Names already on the roster are skipped.</p>
            <form onSubmit={submitBulk}>
              <textarea className="text-input bulk-input" aria-label="Student names, one per line" placeholder={'Alex Morgan\nJamie Lee\nSam Taylor'} value={bulkNames} onChange={(event) => setBulkNames(event.target.value)} />
              <button className="button secondary full-button" type="submit" disabled={!bulkNames.trim()}>Import names <span>↗</span></button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
