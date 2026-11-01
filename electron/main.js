const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { openDatabase } = require('./database/db');
const { createBackup, restoreBackup, createExportRows, createWorkbookBuffer } = require('./database/dataTransfer');

let database;

function assertString(value, field, maxLength = 200) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    const labels = {
      'Student name': 'El nombre del estudiante', 'Student code': 'La cédula', 'Student id': 'El identificador del estudiante',
      'Guardian name': 'El nombre del acudiente', 'Second guardian name': 'El nombre del segundo acudiente',
      'Guardian phone': 'El teléfono del acudiente', 'Second guardian phone': 'El teléfono del segundo acudiente',
      'Special condition': 'La condición especial', 'Custom field name': 'El nombre del campo personalizado',
      'Activity name': 'El nombre de la actividad', 'Activity id': 'El identificador de la actividad',
      'Group name': 'El nombre del grupo', 'Group id': 'El identificador del grupo',
      'Roulette option': 'La opción de la ruleta', 'Setting key': 'La clave de configuración'
    };
    throw new TypeError(`${labels[field] || field} no puede estar vacío y debe tener máximo ${maxLength} caracteres.`);
  }
  return value.trim();
}

function optionalString(value, field, maxLength) {
  if (value == null || value === '') return null;
  return assertString(value, field, maxLength);
}

function studentContactFields(input) {
  return {
    guardian: optionalString(input?.guardian, 'Guardian name', 200),
    guardian2: optionalString(input?.guardian2, 'Second guardian name', 200),
    guardianPhone: optionalString(input?.guardianPhone, 'Guardian phone', 40),
    guardianPhone2: optionalString(input?.guardianPhone2, 'Second guardian phone', 40),
    specialCondition: optionalString(input?.specialCondition, 'Special condition', 300)
  };
}

function studentCustomFields(input) {
  const fields = input?.customFields ?? {};
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    throw new TypeError('Los campos personalizados deben ser un objeto.');
  }
  const entries = Object.entries(fields);
  if (entries.length > 30) throw new TypeError('Cada estudiante puede tener máximo 30 campos personalizados.');
  return Object.fromEntries(entries.map(([rawLabel, rawValue]) => {
    const label = assertString(rawLabel, 'Custom field name', 50);
    const value = optionalString(rawValue, `Valor para ${label}`, 500);
    return [label, value];
  }));
}

function parseStudent(row) {
  return { ...row, customFields: JSON.parse(row.customFields) };
}

function isTrustedUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!app.isPackaged) return url.origin === 'http://127.0.0.1:5173';
    return url.protocol === 'file:' && url.pathname.endsWith('/dist/index.html');
  } catch {
    return false;
  }
}

function assertTrustedSender(event) {
  if (!isTrustedUrl(event.senderFrame?.url || event.sender.getURL())) {
    throw new Error('Solicitud IPC rechazada: origen no confiable.');
  }
}

function registerHandlers() {
  const handle = (channel, callback) => ipcMain.handle(channel, (event, ...args) => {
    assertTrustedSender(event);
    return callback(event, ...args);
  });

  handle('students:list', () =>
    database.prepare(`
      SELECT id, name, code, guardian, guardian_phone AS guardianPhone,
        guardian2, guardian_phone2 AS guardianPhone2, special_condition AS specialCondition,
        custom_fields AS customFields
      FROM students ORDER BY name COLLATE NOCASE
    `).all().map(parseStudent)
  );

  handle('students:add', (_event, input) => {
    const name = assertString(input?.name, 'Student name');
    const code = input?.code == null || input.code === '' ? null : assertString(input.code, 'Student code', 50);
    const contact = studentContactFields(input);
    const id = randomUUID();
    database.prepare(`
      INSERT INTO students (id, name, code, guardian, guardian2, guardian_phone, guardian_phone2, special_condition)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, code, contact.guardian, contact.guardian2, contact.guardianPhone, contact.guardianPhone2, contact.specialCondition);
    return { id, name, code, ...contact, customFields: {} };
  });

  handle('students:addMany', (_event, names) => {
    if (!Array.isArray(names) || names.length > 500) {
      throw new TypeError('La lista debe contener máximo 500 estudiantes.');
    }
    const insert = database.prepare('INSERT OR IGNORE INTO students (id, name) VALUES (?, ?)');
    const addMany = database.transaction((values) => {
      const added = [];
      for (const rawName of values) {
        if (typeof rawName !== 'string' || !rawName.trim()) continue;
        const name = assertString(rawName, 'Student name');
        const id = randomUUID();
        const result = insert.run(id, name);
        if (result.changes) added.push({ id, name, code: null });
      }
      return added;
    });
    return addMany(names);
  });

  handle('students:importMany', (_event, records) => {
    if (!Array.isArray(records) || records.length > 500) {
      throw new TypeError('La importación debe contener máximo 500 estudiantes.');
    }
    const findByName = database.prepare('SELECT * FROM students WHERE name = ? COLLATE NOCASE');
    const findByCode = database.prepare('SELECT * FROM students WHERE code = ?');
    const insert = database.prepare(`
      INSERT INTO students
        (id, name, code, guardian, guardian2, guardian_phone, guardian_phone2, special_condition, custom_fields)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const update = database.prepare(`
      UPDATE students SET
        name = ?, code = COALESCE(?, code), guardian = COALESCE(?, guardian),
        guardian2 = COALESCE(?, guardian2), guardian_phone = COALESCE(?, guardian_phone),
        guardian_phone2 = COALESCE(?, guardian_phone2),
        special_condition = COALESCE(?, special_condition), custom_fields = ?
      WHERE id = ?
    `);
    const importMany = database.transaction((values) => {
      const added = [];
      const updated = [];
      for (const record of values) {
        const name = assertString(record?.name, 'Student name');
        const code = optionalString(record?.code, 'Student code', 50);
        const contact = studentContactFields(record);
        const customFields = studentCustomFields(record);
        const existing = findByName.get(name) || (code ? findByCode.get(code) : null);
        if (existing) {
          const existingCustomFields = JSON.parse(existing.custom_fields);
          const mergedCustomFields = { ...existingCustomFields };
          for (const [label, value] of Object.entries(customFields)) {
            if (value != null) mergedCustomFields[label] = value;
          }
          const merged = {
            id: existing.id,
            name,
            code: code || existing.code,
            guardian: contact.guardian || existing.guardian,
            guardian2: contact.guardian2 || existing.guardian2,
            guardianPhone: contact.guardianPhone || existing.guardian_phone,
            guardianPhone2: contact.guardianPhone2 || existing.guardian_phone2,
            specialCondition: contact.specialCondition || existing.special_condition,
            customFields: mergedCustomFields
          };
          update.run(
            name,
            code,
            contact.guardian,
            contact.guardian2,
            contact.guardianPhone,
            contact.guardianPhone2,
            contact.specialCondition,
            JSON.stringify(mergedCustomFields),
            existing.id
          );
          updated.push(merged);
        } else {
          const id = randomUUID();
          insert.run(
            id,
            name,
            code,
            contact.guardian,
            contact.guardian2,
            contact.guardianPhone,
            contact.guardianPhone2,
            contact.specialCondition,
            JSON.stringify(customFields)
          );
          added.push({ id, name, code, ...contact, customFields });
        }
      }
      return { added, updated };
    });
    return importMany(records);
  });

  handle('students:update', (_event, idInput, input) => {
    const id = assertString(idInput, 'Student id', 50);
    const name = assertString(input?.name, 'Student name');
    const code = optionalString(input?.code, 'Student code', 50);
    const contact = studentContactFields(input);
    const customFields = studentCustomFields(input);
    let result;
    try {
      result = database.prepare(`
        UPDATE students SET name = ?, code = ?, guardian = ?, guardian2 = ?, guardian_phone = ?,
          guardian_phone2 = ?, special_condition = ?, custom_fields = ? WHERE id = ?
      `).run(name, code, contact.guardian, contact.guardian2, contact.guardianPhone, contact.guardianPhone2,
        contact.specialCondition, JSON.stringify(customFields), id);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new Error('Ya existe un estudiante con ese nombre o cédula.');
      throw error;
    }
    if (!result.changes) throw new Error('No se encontró el estudiante.');
    return parseStudent(database.prepare(`
      SELECT id, name, code, guardian, guardian_phone AS guardianPhone,
        guardian2, guardian_phone2 AS guardianPhone2, special_condition AS specialCondition,
        custom_fields AS customFields FROM students WHERE id = ?
    `).get(id));
  });

  handle('students:clearAll', () => {
    const clear = database.transaction(() => {
      database.prepare('DELETE FROM groups').run();
      const result = database.prepare('DELETE FROM students').run();
      return result.changes;
    });
    return { removed: clear() };
  });

  handle('students:remove', (_event, studentId) => {
    const id = assertString(studentId, 'Student id', 50);
    const result = database.prepare('DELETE FROM students WHERE id = ?').run(id);
    return { removed: result.changes > 0 };
  });

  handle('attendance:get', (_event, date) => {
    const validDate = assertDate(date);
    return database.prepare('SELECT student_id AS studentId, status FROM attendance WHERE date = ?').all(validDate);
  });

  handle('attendance:save', (_event, date, entries) => {
    const validDate = assertDate(date);
    if (!Array.isArray(entries) || entries.length > 500) {
      throw new TypeError('La asistencia debe contener máximo 500 registros.');
    }
    const clearDate = database.prepare('DELETE FROM attendance WHERE date = ?');
    const insert = database.prepare('INSERT INTO attendance (date, student_id, status) VALUES (?, ?, ?)');
    const save = database.transaction((records) => {
      clearDate.run(validDate);
      for (const entry of records) {
        const studentId = assertString(entry?.studentId, 'Student id', 50);
        if (!['p', 'a', 't'].includes(entry?.status)) throw new TypeError('El estado de asistencia no es válido.');
        insert.run(validDate, studentId, entry.status);
      }
    });
    save(entries);
    return { saved: entries.length };
  });

  handle('attendance:dates', () =>
    database.prepare('SELECT DISTINCT date FROM attendance ORDER BY date DESC LIMIT 30').all().map((row) => row.date)
  );

  handle('attendance:report', (_event, studentId) => {
    const id = assertString(studentId, 'Student id', 50);
    return database.prepare(`
      SELECT date, status FROM attendance WHERE student_id = ? ORDER BY date DESC
    `).all(id);
  });

  handle('grades:activities', () =>
    database.prepare('SELECT id, name FROM activities ORDER BY created_at, name COLLATE NOCASE').all()
  );

  handle('grades:createActivity', (_event, input) => {
    const name = assertString(input?.name, 'Activity name');
    const id = randomUUID();
    database.prepare('INSERT INTO activities (id, name) VALUES (?, ?)').run(id, name);
    return { id, name };
  });

  handle('grades:renameActivity', (_event, activityId, rawName) => {
    const id = assertString(activityId, 'Activity id', 50);
    const name = assertString(rawName, 'Activity name');
    const result = database.prepare('UPDATE activities SET name = ? WHERE id = ?').run(name, id);
    if (!result.changes) throw new Error('No se encontró la actividad.');
    return { id, name };
  });

  handle('grades:deleteActivity', (_event, activityId) => {
    const id = assertString(activityId, 'Activity id', 50);
    database.prepare('DELETE FROM activities WHERE id = ?').run(id);
    return { removed: true };
  });

  handle('grades:list', () =>
    database.prepare('SELECT student_id AS studentId, activity_id AS activityId, score FROM grades').all()
  );

  handle('grades:set', (_event, studentId, activityId, score) => {
    const student = assertString(studentId, 'Student id', 50);
    const activity = assertString(activityId, 'Activity id', 50);
    if (score === null || score === '') {
      database.prepare('DELETE FROM grades WHERE student_id = ? AND activity_id = ?').run(student, activity);
      return { saved: false };
    }
    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 5) {
      throw new TypeError('La calificación debe ser un número entre 0 y 5.');
    }
    database.prepare(`
      INSERT INTO grades (student_id, activity_id, score) VALUES (?, ?, ?)
      ON CONFLICT(student_id, activity_id) DO UPDATE SET score = excluded.score
    `).run(student, activity, numericScore);
    return { saved: true };
  });

  handle('groups:list', () => {
    const groups = database.prepare('SELECT id, name FROM groups ORDER BY created_at, name').all();
    const members = database.prepare(`
      SELECT gm.group_id AS groupId, s.id, s.name
      FROM group_members gm JOIN students s ON s.id = gm.student_id
      ORDER BY s.name COLLATE NOCASE
    `).all();
    const byGroup = new Map(groups.map((group) => [group.id, { ...group, students: [] }]));
    for (const student of members) {
      byGroup.get(student.groupId)?.students.push({ id: student.id, name: student.name });
    }
    return [...byGroup.values()];
  });

  handle('groups:save', (_event, input) => {
    const name = assertString(input?.name, 'Group name');
    if (!Array.isArray(input?.studentIds) || input.studentIds.length > 500) {
      throw new TypeError('Un grupo puede tener máximo 500 estudiantes.');
    }
    const studentIds = [...new Set(input.studentIds.map((id) => assertString(id, 'Student id', 50)))];
    const id = input.id ? assertString(input.id, 'Group id', 50) : randomUUID();
    const save = database.transaction(() => {
      database.prepare(`
        INSERT INTO groups (id, name) VALUES (?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name
      `).run(id, name);
      database.prepare('DELETE FROM group_members WHERE group_id = ?').run(id);
      const addMember = database.prepare('INSERT INTO group_members (group_id, student_id) VALUES (?, ?)');
      for (const studentId of studentIds) addMember.run(id, studentId);
    });
    save();
    return { id, name, students: database.prepare(`
      SELECT id, name FROM students WHERE id IN (${studentIds.map(() => '?').join(',') || 'NULL'})
      ORDER BY name COLLATE NOCASE
    `).all(...studentIds) };
  });

  handle('groups:remove', (_event, groupId) => {
    const id = assertString(groupId, 'Group id', 50);
    database.prepare('DELETE FROM groups WHERE id = ?').run(id);
    return { removed: true };
  });

  handle('tools:options', () =>
    database.prepare('SELECT id, value FROM roulette_options ORDER BY id').all()
  );

  handle('tools:addOption', (_event, rawValue) => {
    const value = assertString(rawValue, 'Roulette option', 100);
    const result = database.prepare('INSERT INTO roulette_options (value) VALUES (?)').run(value);
    return { id: Number(result.lastInsertRowid), value };
  });

  handle('tools:removeOption', (_event, optionId) => {
    const id = Number(optionId);
    if (!Number.isInteger(id) || id < 1) throw new TypeError('El identificador de la opción no es válido.');
    database.prepare('DELETE FROM roulette_options WHERE id = ?').run(id);
    return { removed: true };
  });

  handle('settings:get', (_event, key) => {
    const safeKey = assertString(key, 'Setting key', 100);
    return database.prepare('SELECT value FROM classroom_config WHERE key = ?').get(safeKey)?.value ?? null;
  });

  handle('settings:set', (_event, key, rawValue) => {
    const safeKey = assertString(key, 'Setting key', 100);
    if (typeof rawValue !== 'string' || rawValue.length > 500) throw new TypeError('El valor de configuración no es válido.');
    const value = rawValue.trim();
    database.prepare(`
      INSERT INTO classroom_config (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(safeKey, value);
    return value;
  });

  handle('participation:list', () => database.prepare(`
    SELECT s.id AS studentId, s.name, COALESCE(p.points, 0) AS points
    FROM students s LEFT JOIN participation p ON p.student_id = s.id
    ORDER BY s.name COLLATE NOCASE
  `).all());

  handle('participation:set', (_event, studentId, rawPoints) => {
    const id = assertString(studentId, 'Student id', 50);
    const points = Number(rawPoints);
    if (!Number.isInteger(points) || points < 0 || points > 100000) {
      throw new TypeError('Los puntos deben ser un entero entre 0 y 100000.');
    }
    database.prepare(`
      INSERT INTO participation (student_id, points) VALUES (?, ?)
      ON CONFLICT(student_id) DO UPDATE SET points = excluded.points
    `).run(id, points);
    return { studentId: id, points };
  });

  handle('dashboard:get', () => {
    const totalStudents = database.prepare('SELECT COUNT(*) AS count FROM students').get().count;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const attendance = database.prepare(`
      SELECT COUNT(*) AS marked, SUM(CASE WHEN status IN ('p', 't') THEN 1 ELSE 0 END) AS attended
      FROM attendance WHERE date = ?
    `).get(today);
    const average = database.prepare('SELECT AVG(score) AS average FROM grades').get().average;
    const topStudents = database.prepare(`
      SELECT s.id, s.name, COALESCE(p.points, 0) AS points FROM students s
      LEFT JOIN participation p ON p.student_id = s.id
      WHERE COALESCE(p.points, 0) > 0 ORDER BY points DESC, s.name COLLATE NOCASE LIMIT 5
    `).all();
    return {
      totalStudents,
      attendancePercent: attendance.marked ? Math.round((attendance.attended / attendance.marked) * 100) : null,
      groupAverage: average == null ? null : Number(average.toFixed(2)),
      topStudents
    };
  });

  for (const kind of ['attendance', 'grades', 'groups']) {
    handle(`export:${kind}`, async () => {
      const labels = { attendance: 'asistencias', grades: 'calificaciones', groups: 'grupos' };
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: `Exportar ${labels[kind]}`,
        defaultPath: `aula-${labels[kind]}.xlsx`,
        filters: [{ name: 'Libro de Excel', extensions: ['xlsx'] }]
      });
      if (canceled || !filePath) return { canceled: true };
      const rows = createExportRows(database, kind);
      fs.writeFileSync(filePath, createWorkbookBuffer(rows, labels[kind]));
      return { canceled: false, filePath, rows: rows.length };
    });
  }

  handle('backup:export', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Guardar respaldo', defaultPath: 'aula-respaldo.json',
      filters: [{ name: 'Respaldo JSON', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, JSON.stringify(createBackup(database), null, 2), 'utf8');
    return { canceled: false, filePath };
  });

  handle('backup:restore', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Seleccionar respaldo', properties: ['openFile'],
      filters: [{ name: 'Respaldo JSON', extensions: ['json'] }]
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const stats = fs.statSync(filePaths[0]);
    if (stats.size > 20 * 1024 * 1024) throw new TypeError('El archivo supera el máximo permitido de 20 MB.');
    let backup;
    try { backup = JSON.parse(fs.readFileSync(filePaths[0], 'utf8')); }
    catch { throw new TypeError('El archivo JSON no se puede leer.'); }
    return { canceled: false, restored: restoreBackup(database, backup) };
  });
}

function assertDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError('La fecha debe usar el formato AAAA-MM-DD.');
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new TypeError('La fecha no es válida.');
  }
  return value;
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#171a18',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedUrl(url)) event.preventDefault();
  });

  if (!app.isPackaged) {
    window.loadURL('http://127.0.0.1:5173');
  } else {
    window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  database = openDatabase(path.join(app.getPath('userData'), 'database.db'));
  registerHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((error) => {
  dialog.showErrorBox('Aula Management no pudo iniciar', error.message || String(error));
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (database?.open) database.close();
});
