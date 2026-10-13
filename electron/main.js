const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { openDatabase } = require('./database/db');

let database;

function assertString(value, field, maxLength = 200) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new TypeError(`${field} must be a non-empty string of at most ${maxLength} characters.`);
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
    throw new TypeError('Custom student fields must be an object.');
  }
  const entries = Object.entries(fields);
  if (entries.length > 30) throw new TypeError('A student can have at most 30 custom fields.');
  return Object.fromEntries(entries.map(([rawLabel, rawValue]) => {
    const label = assertString(rawLabel, 'Custom field name', 50);
    const value = optionalString(rawValue, `Value for ${label}`, 500);
    return [label, value];
  }));
}

function parseStudent(row) {
  return { ...row, customFields: JSON.parse(row.customFields) };
}

function registerHandlers() {
  ipcMain.handle('students:list', () =>
    database.prepare(`
      SELECT id, name, code, guardian, guardian_phone AS guardianPhone,
        guardian2, guardian_phone2 AS guardianPhone2, special_condition AS specialCondition,
        custom_fields AS customFields
      FROM students ORDER BY name COLLATE NOCASE
    `).all().map(parseStudent)
  );

  ipcMain.handle('students:add', (_event, input) => {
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

  ipcMain.handle('students:addMany', (_event, names) => {
    if (!Array.isArray(names) || names.length > 500) {
      throw new TypeError('Student names must be a list of at most 500 entries.');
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

  ipcMain.handle('students:importMany', (_event, records) => {
    if (!Array.isArray(records) || records.length > 500) {
      throw new TypeError('Student records must be a list of at most 500 entries.');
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

  ipcMain.handle('students:clearAll', () => {
    const clear = database.transaction(() => {
      database.prepare('DELETE FROM groups').run();
      const result = database.prepare('DELETE FROM students').run();
      return result.changes;
    });
    return { removed: clear() };
  });

  ipcMain.handle('students:remove', (_event, studentId) => {
    const id = assertString(studentId, 'Student id', 50);
    const result = database.prepare('DELETE FROM students WHERE id = ?').run(id);
    return { removed: result.changes > 0 };
  });

  ipcMain.handle('attendance:get', (_event, date) => {
    const validDate = assertDate(date);
    return database.prepare('SELECT student_id AS studentId, status FROM attendance WHERE date = ?').all(validDate);
  });

  ipcMain.handle('attendance:save', (_event, date, entries) => {
    const validDate = assertDate(date);
    if (!Array.isArray(entries) || entries.length > 500) {
      throw new TypeError('Attendance entries must be a list of at most 500 records.');
    }
    const clearDate = database.prepare('DELETE FROM attendance WHERE date = ?');
    const insert = database.prepare('INSERT INTO attendance (date, student_id, status) VALUES (?, ?, ?)');
    const save = database.transaction((records) => {
      clearDate.run(validDate);
      for (const entry of records) {
        const studentId = assertString(entry?.studentId, 'Student id', 50);
        if (!['p', 'a', 't'].includes(entry?.status)) throw new TypeError('Invalid attendance status.');
        insert.run(validDate, studentId, entry.status);
      }
    });
    save(entries);
    return { saved: entries.length };
  });

  ipcMain.handle('attendance:dates', () =>
    database.prepare('SELECT DISTINCT date FROM attendance ORDER BY date DESC LIMIT 30').all().map((row) => row.date)
  );

  ipcMain.handle('attendance:report', (_event, studentId) => {
    const id = assertString(studentId, 'Student id', 50);
    return database.prepare(`
      SELECT date, status FROM attendance WHERE student_id = ? ORDER BY date DESC
    `).all(id);
  });

  ipcMain.handle('grades:activities', () =>
    database.prepare('SELECT id, name FROM activities ORDER BY created_at, name COLLATE NOCASE').all()
  );

  ipcMain.handle('grades:createActivity', (_event, input) => {
    const name = assertString(input?.name, 'Activity name');
    const id = randomUUID();
    database.prepare('INSERT INTO activities (id, name) VALUES (?, ?)').run(id, name);
    return { id, name };
  });

  ipcMain.handle('grades:renameActivity', (_event, activityId, rawName) => {
    const id = assertString(activityId, 'Activity id', 50);
    const name = assertString(rawName, 'Activity name');
    const result = database.prepare('UPDATE activities SET name = ? WHERE id = ?').run(name, id);
    if (!result.changes) throw new Error('Activity was not found.');
    return { id, name };
  });

  ipcMain.handle('grades:deleteActivity', (_event, activityId) => {
    const id = assertString(activityId, 'Activity id', 50);
    database.prepare('DELETE FROM activities WHERE id = ?').run(id);
    return { removed: true };
  });

  ipcMain.handle('grades:list', () =>
    database.prepare('SELECT student_id AS studentId, activity_id AS activityId, score FROM grades').all()
  );

  ipcMain.handle('grades:set', (_event, studentId, activityId, score) => {
    const student = assertString(studentId, 'Student id', 50);
    const activity = assertString(activityId, 'Activity id', 50);
    if (score === null || score === '') {
      database.prepare('DELETE FROM grades WHERE student_id = ? AND activity_id = ?').run(student, activity);
      return { saved: false };
    }
    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 5) {
      throw new TypeError('Grade must be a number from 0 to 5.');
    }
    database.prepare(`
      INSERT INTO grades (student_id, activity_id, score) VALUES (?, ?, ?)
      ON CONFLICT(student_id, activity_id) DO UPDATE SET score = excluded.score
    `).run(student, activity, numericScore);
    return { saved: true };
  });

  ipcMain.handle('groups:list', () => {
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

  ipcMain.handle('groups:save', (_event, input) => {
    const name = assertString(input?.name, 'Group name');
    if (!Array.isArray(input?.studentIds) || input.studentIds.length > 500) {
      throw new TypeError('Group members must be a list of at most 500 students.');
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

  ipcMain.handle('groups:remove', (_event, groupId) => {
    const id = assertString(groupId, 'Group id', 50);
    database.prepare('DELETE FROM groups WHERE id = ?').run(id);
    return { removed: true };
  });

  ipcMain.handle('tools:options', () =>
    database.prepare('SELECT id, value FROM roulette_options ORDER BY id').all()
  );

  ipcMain.handle('tools:addOption', (_event, rawValue) => {
    const value = assertString(rawValue, 'Roulette option', 100);
    const result = database.prepare('INSERT INTO roulette_options (value) VALUES (?)').run(value);
    return { id: Number(result.lastInsertRowid), value };
  });

  ipcMain.handle('tools:removeOption', (_event, optionId) => {
    const id = Number(optionId);
    if (!Number.isInteger(id) || id < 1) throw new TypeError('Option id is invalid.');
    database.prepare('DELETE FROM roulette_options WHERE id = ?').run(id);
    return { removed: true };
  });

  ipcMain.handle('settings:get', (_event, key) => {
    const safeKey = assertString(key, 'Setting key', 100);
    return database.prepare('SELECT value FROM classroom_config WHERE key = ?').get(safeKey)?.value ?? null;
  });

  ipcMain.handle('settings:set', (_event, key, rawValue) => {
    const safeKey = assertString(key, 'Setting key', 100);
    const value = assertString(rawValue, 'Setting value', 500);
    database.prepare(`
      INSERT INTO classroom_config (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(safeKey, value);
    return value;
  });
}

function assertDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError('Date must use YYYY-MM-DD format.');
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new TypeError('Date is invalid.');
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
  }).catch((error) => {
    dialog.showErrorBox('Aula Management could not start', error.message);
    app.quit();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (database?.open) database.close();
});
