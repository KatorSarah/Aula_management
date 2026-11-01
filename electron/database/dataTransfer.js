const XLSX = require('xlsx');

const TABLES = [
  'students',
  'attendance',
  'activities',
  'grades',
  'participation',
  'roulette_options',
  'classroom_config',
  'groups',
  'group_members'
];

function createBackup(database) {
  const data = Object.fromEntries(TABLES.map((table) => [
    table,
    database.prepare(`SELECT * FROM ${table}`).all()
  ]));
  return { format: 'aula-management-backup', version: 1, createdAt: new Date().toISOString(), data };
}

function validateBackup(backup) {
  if (!backup || backup.format !== 'aula-management-backup' || backup.version !== 1 || !backup.data) {
    throw new TypeError('El archivo no es un respaldo compatible de Aula Management.');
  }
  for (const table of TABLES) {
    if (!Array.isArray(backup.data[table]) || backup.data[table].length > 100000) {
      throw new TypeError(`El respaldo no contiene una lista válida para ${table}.`);
    }
  }
  for (const student of backup.data.students) {
    if (!student || typeof student.id !== 'string' || typeof student.name !== 'string') {
      throw new TypeError('El respaldo contiene estudiantes inválidos.');
    }
    if (student.custom_fields != null) JSON.parse(student.custom_fields);
  }
  return backup.data;
}

function restoreBackup(database, backup) {
  const data = validateBackup(backup);
  const columns = Object.fromEntries(TABLES.map((table) => [
    table,
    new Set(database.pragma(`table_info(${table})`).map((column) => column.name))
  ]));

  const restore = database.transaction(() => {
    for (const table of [...TABLES].reverse()) database.prepare(`DELETE FROM ${table}`).run();
    for (const table of TABLES) {
      for (const row of data[table]) {
        const keys = Object.keys(row).filter((key) => columns[table].has(key));
        if (!keys.length) continue;
        const placeholders = keys.map(() => '?').join(', ');
        const query = `INSERT INTO ${table} (${keys.map((key) => `"${key}"`).join(', ')}) VALUES (${placeholders})`;
        database.prepare(query).run(...keys.map((key) => row[key]));
      }
    }
  });
  restore();
  return Object.fromEntries(TABLES.map((table) => [table, data[table].length]));
}

function createExportRows(database, kind) {
  if (kind === 'attendance') {
    return database.prepare(`
      SELECT a.date AS Fecha, s.name AS Estudiante,
        CASE a.status WHEN 'p' THEN 'Presente' WHEN 'a' THEN 'Ausente' ELSE 'Tarde' END AS Estado
      FROM attendance a JOIN students s ON s.id = a.student_id
      ORDER BY a.date DESC, s.name COLLATE NOCASE
    `).all();
  }
  if (kind === 'groups') {
    return database.prepare(`
      SELECT g.name AS Grupo, s.name AS Estudiante
      FROM groups g LEFT JOIN group_members gm ON gm.group_id = g.id
      LEFT JOIN students s ON s.id = gm.student_id
      ORDER BY g.created_at, g.name, s.name COLLATE NOCASE
    `).all();
  }
  if (kind === 'grades') {
    const students = database.prepare('SELECT id, name FROM students ORDER BY name COLLATE NOCASE').all();
    const activities = database.prepare('SELECT id, name FROM activities ORDER BY created_at, name COLLATE NOCASE').all();
    const grades = database.prepare('SELECT student_id, activity_id, score FROM grades').all();
    const scores = new Map(grades.map((grade) => [`${grade.student_id}:${grade.activity_id}`, grade.score]));
    const nameCounts = new Map();
    const activityColumns = activities.map((activity) => {
      const count = (nameCounts.get(activity.name) || 0) + 1;
      nameCounts.set(activity.name, count);
      return { ...activity, exportName: count === 1 ? activity.name : `${activity.name} (${count})` };
    });
    return students.map((student) => {
      const row = { Estudiante: student.name };
      const values = [];
      for (const activity of activityColumns) {
        const value = scores.get(`${student.id}:${activity.id}`);
        row[activity.exportName] = value ?? '';
        if (Number.isFinite(value)) values.push(value);
      }
      row.Promedio = values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : '';
      return row;
    });
  }
  throw new TypeError('Tipo de exportación no válido.');
}

function createWorkbookBuffer(rows, sheetName) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName.slice(0, 31));
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = { TABLES, createBackup, validateBackup, restoreBackup, createExportRows, createWorkbookBuffer };
