const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const XLSX = require('xlsx');
const { openDatabase } = require('./db');
const { createBackup, restoreBackup, createExportRows, createWorkbookBuffer } = require('./dataTransfer');

function makeDatabase(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aula-transfer-'));
  const database = openDatabase(path.join(folder, 'database.db'));
  t.after(() => {
    database.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  return database;
}

test('el respaldo restaura datos relacionados y deja la base anterior intacta si es inválido', (t) => {
  const database = makeDatabase(t);
  database.prepare(`INSERT INTO students (id, name, custom_fields) VALUES (?, ?, ?)`).run('s1', 'Ana Pérez', '{}');
  database.prepare(`INSERT INTO attendance (date, student_id, status) VALUES (?, ?, ?)`).run('2026-10-30', 's1', 'p');
  database.prepare(`INSERT INTO activities (id, name) VALUES (?, ?)`).run('a1', 'Lectura');
  database.prepare(`INSERT INTO grades (student_id, activity_id, score) VALUES (?, ?, ?)`).run('s1', 'a1', 4.5);
  database.prepare(`INSERT INTO participation (student_id, points) VALUES (?, ?)`).run('s1', 3);
  database.prepare(`INSERT INTO groups (id, name) VALUES (?, ?)`).run('g1', 'Equipo 1');
  database.prepare(`INSERT INTO group_members (group_id, student_id) VALUES (?, ?)`).run('g1', 's1');
  database.prepare(`INSERT INTO roulette_options (value) VALUES (?)`).run('Lectura');
  database.prepare(`INSERT INTO classroom_config (key, value) VALUES (?, ?)`).run('subject', 'Español');

  const backup = createBackup(database);
  database.prepare('DELETE FROM students').run();
  database.prepare(`INSERT INTO students (id, name, custom_fields) VALUES (?, ?, ?)`).run('s2', 'Luis Ruiz', '{}');
  restoreBackup(database, backup);

  assert.deepEqual(database.prepare('SELECT id, name FROM students').all(), [{ id: 's1', name: 'Ana Pérez' }]);
  assert.equal(database.prepare('SELECT score FROM grades WHERE student_id = ?').get('s1').score, 4.5);
  assert.equal(database.prepare('SELECT points FROM participation WHERE student_id = ?').get('s1').points, 3);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM group_members').get().count, 1);

  const brokenBackup = structuredClone(backup);
  brokenBackup.data.attendance[0].student_id = 'missing-student';
  assert.throws(() => restoreBackup(database, brokenBackup));
  assert.equal(database.prepare('SELECT status FROM attendance WHERE student_id = ?').get('s1').status, 'p');
  assert.throws(() => restoreBackup(database, { format: 'aula-management-backup', version: 1, data: { students: [] } }));
  assert.deepEqual(database.prepare('SELECT id, name FROM students').all(), [{ id: 's1', name: 'Ana Pérez' }]);
});

test('las exportaciones generan filas y un libro Excel legible', (t) => {
  const database = makeDatabase(t);
  database.prepare(`INSERT INTO students (id, name, custom_fields) VALUES (?, ?, ?)`).run('s1', 'Ana Pérez', '{}');
  database.prepare(`INSERT INTO attendance (date, student_id, status) VALUES (?, ?, ?)`).run('2026-10-30', 's1', 't');
  database.prepare(`INSERT INTO activities (id, name) VALUES (?, ?)`).run('a1', 'Lectura');
  database.prepare(`INSERT INTO grades (student_id, activity_id, score) VALUES (?, ?, ?)`).run('s1', 'a1', 4.5);
  database.prepare(`INSERT INTO groups (id, name) VALUES (?, ?)`).run('g1', 'Equipo 1');
  database.prepare(`INSERT INTO group_members (group_id, student_id) VALUES (?, ?)`).run('g1', 's1');

  assert.equal(createExportRows(database, 'attendance')[0].Estado, 'Tarde');
  assert.equal(createExportRows(database, 'groups')[0].Grupo, 'Equipo 1');
  const grades = createExportRows(database, 'grades');
  assert.equal(grades[0].Promedio, 4.5);
  const workbook = XLSX.read(createWorkbookBuffer(grades, 'calificaciones'));
  assert.deepEqual(XLSX.utils.sheet_to_json(workbook.Sheets.calificaciones)[0], grades[0]);
  assert.throws(() => createExportRows(database, 'unknown'));
});

test('abrir de nuevo una base existente conserva los datos y no repite migraciones', (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aula-migrations-'));
  const filePath = path.join(folder, 'database.db');
  let database = openDatabase(filePath);
  database.prepare(`INSERT INTO students (id, name, custom_fields) VALUES (?, ?, ?)`).run('s1', 'Ana Pérez', '{}');
  const migrationCount = database.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get().count;
  database.close();
  database = openDatabase(filePath);
  t.after(() => { database.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  assert.equal(database.prepare('SELECT name FROM students WHERE id = ?').get('s1').name, 'Ana Pérez');
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get().count, migrationCount);
});
