const nameHeaders = [
  'nombre', 'nombres', 'nombre completo', 'nombre y apellido', 'apellidos y nombres',
  'estudiante', 'alumno', 'student', 'student name', 'full name'
];
const surnameHeaders = ['apellido', 'apellidos', 'surname', 'last name'];
const idHeaders = [
  'cedula', 'cedula de identidad', 'documento', 'documento de identidad', 'identificacion',
  'numero de documento', 'numero de identificacion', 'dni', 'identity document', 'id number',
  'student id', 'student number', 'document number', 'identification', 'codigo', 'code',
  'carnet', 'numero de cedula', 'ci', 'c i', 'id'
];
const guardianHeaders = ['acudiente', 'nombre acudiente', 'nombre del acudiente', 'responsable', 'tutor', 'nombre tutor'];
const secondGuardianHeaders = [
  'acudiente 2', 'segundo acudiente', 'nombre acudiente 2', 'nombre del acudiente 2',
  'segundo responsable', 'segundo tutor', 'second guardian', 'guardian 2'
];
const conditionHeaders = [
  'condicion especial', 'condicion', 'necesidad especial', 'observacion medica',
  'condicion medica', 'special condition', 'special needs'
];

function normalizeHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function headerKind(value) {
  const normalized = normalizeHeader(value);
  if (/\b(telefono|tel|celular|movil|phone)\b/.test(normalized) &&
      (/\b(acudiente|responsable|tutor|guardian|parent)\b/.test(normalized) || /\b(1|2|uno|dos)\b/.test(normalized))) {
    return /\b(2|dos|segundo|segunda)\b/.test(normalized) ? 'guardianPhone2' : 'guardianPhone';
  }
  if (secondGuardianHeaders.includes(normalized) ||
      /\b(segundo|segunda|2)\b.*\b(acudiente|responsable|tutor|guardian)\b/.test(normalized) ||
      /\b(acudiente|responsable|tutor|guardian)\b.*\b(2|dos)\b/.test(normalized)) return 'guardian2';
  if (guardianHeaders.includes(normalized) || /\b(acudiente|responsable|tutor)\b/.test(normalized)) return 'guardian';
  if (conditionHeaders.includes(normalized) || /\b(condicion especial|necesidad especial)\b/.test(normalized)) return 'specialCondition';
  if (surnameHeaders.includes(normalized) || /\b(apellido|apellidos)\b/.test(normalized)) return 'surname';
  if (idHeaders.includes(normalized) || /\b(cedula|documento|identificacion|dni)\b/.test(normalized)) return 'id';
  if (nameHeaders.includes(normalized) || /\b(nombre|nombres|estudiante|alumno)\b/.test(normalized)) return 'name';
  return '';
}

function getHeaderSuggestion(rows) {
  let best = { rowIndex: -1, nameColumn: -1, idColumn: -1, score: 0 };
  rows.slice(0, 100).forEach((row, rowIndex) => {
    const matches = row.map(headerKind);
    const nameColumn = matches.indexOf('name');
    const idColumn = matches.indexOf('id');
    const score = (nameColumn >= 0 ? 2 : 0) + (idColumn >= 0 ? 2 : 0) + matches.filter(Boolean).length;
    if (score > best.score) {
      best = {
        rowIndex,
        nameColumn,
        idColumn,
        surnameColumn: matches.indexOf('surname'),
        guardianColumn: matches.indexOf('guardian'),
        guardian2Column: matches.indexOf('guardian2'),
        guardianPhoneColumn: matches.indexOf('guardianPhone'),
        guardianPhone2Column: matches.indexOf('guardianPhone2'),
        specialConditionColumn: matches.indexOf('specialCondition'),
        score
      };
    }
  });
  return best.score ? best : null;
}

function normalizedName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function joinStudentName(row, nameColumn, surnameColumn) {
  return normalizedName([
    row[nameColumn],
    surnameColumn >= 0 && surnameColumn !== nameColumn ? row[surnameColumn] : ''
  ].filter(Boolean).join(' '));
}

function looksLikeName(value) {
  const name = normalizedName(value);
  return name.length > 1 && /\p{L}/u.test(name) && !/^\d+$/.test(name);
}

function guessColumns(rows, headerRow) {
  const data = rows.slice(headerRow + 1).filter((row) => row.some((cell) => String(cell ?? '').trim()));
  const width = Math.max(0, ...data.map((row) => row.length));
  const scores = Array.from({ length: width }, (_, column) => {
    const values = data.map((row) => String(row[column] ?? '').trim()).filter(Boolean);
    if (!values.length) return { column, name: 0, id: 0 };
    const nameValues = values.filter(looksLikeName);
    const idValues = values.filter((value) => /^[\d.\-\s]{5,25}$/.test(value) || /^[a-z]{0,4}[\d-]{5,20}$/i.test(value));
    const words = nameValues.filter((value) => value.split(/\s+/).length > 1);
    return {
      column,
      name: nameValues.length / values.length + (words.length / values.length) * 0.35,
      id: idValues.length / values.length
    };
  });
  const name = [...scores].sort((a, b) => b.name - a.name)[0];
  const id = [...scores].filter((item) => item.column !== name?.column).sort((a, b) => b.id - a.id)[0];
  const usedColumns = new Set([name?.column, id?.column]);
  const phoneCandidates = scores
    .filter((item) => !usedColumns.has(item.column))
    .map((item) => {
      const values = data.map((row) => String(row[item.column] ?? '').trim()).filter(Boolean);
      const phoneCount = values.filter((value) => /^\+?[\d\s().-]{7,24}$/.test(value)).length;
      return { column: item.column, score: values.length ? phoneCount / values.length : 0 };
    })
    .filter((item) => item.score >= 0.5)
    .sort((a, b) => b.score - a.score);
  return {
    nameColumn: name && name.name >= 0.35 ? name.column : -1,
    surnameColumn: -1,
    idColumn: id && id.id >= 0.5 ? id.column : -1,
    guardianColumn: -1,
    guardian2Column: -1,
    guardianPhoneColumn: phoneCandidates[0]?.column ?? -1,
    guardianPhone2Column: phoneCandidates[1]?.column ?? -1,
    specialConditionColumn: -1
  };
}

function columnLabel(column) {
  let number = column + 1;
  let label = '';
  while (number) {
    const remainder = (number - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    number = Math.floor((number - 1) / 26);
  }
  return `Columna ${label}`;
}

export async function readStudentWorkbook(file) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), {
    type: 'array',
    cellDates: false,
    dense: true,
    bookVBA: false
  });
  if (!workbook.SheetNames.length) throw new Error('El archivo no contiene hojas de cálculo.');

  return workbook.SheetNames.map((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: true
    });
    const suggestion = getHeaderSuggestion(rows);
    const headerRow = suggestion?.rowIndex ?? -1;
    const guesses = suggestion
      ? {
          nameColumn: suggestion.nameColumn,
          idColumn: suggestion.idColumn,
          surnameColumn: suggestion.surnameColumn,
          guardianColumn: suggestion.guardianColumn,
          guardian2Column: suggestion.guardian2Column,
          guardianPhoneColumn: suggestion.guardianPhoneColumn,
          guardianPhone2Column: suggestion.guardianPhone2Column,
          specialConditionColumn: suggestion.specialConditionColumn
        }
      : guessColumns(rows, headerRow);
    return {
      name: sheetName,
      rows,
      suggestedHeader: headerRow,
      ...guesses,
    };
  });
}

export function getImportColumns(sheet, headerRow) {
  const width = Math.max(0, ...sheet.rows.map((row) => row.length));
  if (headerRow < 0) return Array.from({ length: width }, (_, index) => columnLabel(index));
  return Array.from({ length: width }, (_, index) => {
    const header = normalizedName(sheet.rows[headerRow]?.[index]);
    return header || columnLabel(index);
  });
}

export function getSuggestedColumns(sheet, headerRow) {
  if (headerRow === sheet.suggestedHeader) {
    return {
      nameColumn: sheet.nameColumn,
      surnameColumn: sheet.surnameColumn,
      idColumn: sheet.idColumn,
      guardianColumn: sheet.guardianColumn,
      guardian2Column: sheet.guardian2Column,
      guardianPhoneColumn: sheet.guardianPhoneColumn,
      guardianPhone2Column: sheet.guardianPhone2Column,
      specialConditionColumn: sheet.specialConditionColumn
    };
  }
  if (headerRow >= 0) {
    const headers = sheet.rows[headerRow] || [];
    const guesses = guessColumns(sheet.rows, headerRow);
    const headerNameColumn = headers.findIndex((value) => headerKind(value) === 'name');
    const headerIdColumn = headers.findIndex((value) => headerKind(value) === 'id');
    return {
      nameColumn: headerNameColumn >= 0 ? headerNameColumn : guesses.nameColumn,
      surnameColumn: headers.findIndex((value) => headerKind(value) === 'surname'),
      idColumn: headerIdColumn >= 0 ? headerIdColumn : guesses.idColumn,
      guardianColumn: headers.findIndex((value) => headerKind(value) === 'guardian'),
      guardian2Column: headers.findIndex((value) => headerKind(value) === 'guardian2'),
      guardianPhoneColumn: headers.findIndex((value) => headerKind(value) === 'guardianPhone'),
      guardianPhone2Column: headers.findIndex((value) => headerKind(value) === 'guardianPhone2'),
      specialConditionColumn: headers.findIndex((value) => headerKind(value) === 'specialCondition')
    };
  }
  return guessColumns(sheet.rows, headerRow);
}

function fieldValue(row, column) {
  return column < 0 ? '' : normalizedName(row[column]);
}

function importRecord(row, nameColumn, surnameColumn, idColumn, guardianColumn, guardian2Column, guardianPhoneColumn, guardianPhone2Column, specialConditionColumn, customMappings) {
  return {
    name: joinStudentName(row, nameColumn, surnameColumn),
    code: fieldValue(row, idColumn),
    guardian: fieldValue(row, guardianColumn),
    guardian2: fieldValue(row, guardian2Column),
    guardianPhone: fieldValue(row, guardianPhoneColumn),
    guardianPhone2: fieldValue(row, guardianPhone2Column),
    specialCondition: fieldValue(row, specialConditionColumn),
    customFields: Object.fromEntries(customMappings
      .filter((mapping) => mapping.label.trim() && mapping.column >= 0)
      .map((mapping) => [mapping.label.trim(), fieldValue(row, mapping.column)]))
  };
}

export function getImportPreview(sheet, headerRow, nameColumn, surnameColumn, idColumn, guardianColumn, guardian2Column, guardianPhoneColumn, guardianPhone2Column, specialConditionColumn, customMappings = []) {
  if (nameColumn < 0) return [];
  return sheet.rows
    .slice(headerRow + 1)
    .map((row) => importRecord(
      row, nameColumn, surnameColumn, idColumn, guardianColumn, guardian2Column,
      guardianPhoneColumn, guardianPhone2Column, specialConditionColumn, customMappings
    ))
    .filter((student) => looksLikeName(student.name))
    .slice(0, 8);
}

export function getImportRecords(sheet, headerRow, nameColumn, surnameColumn, idColumn, guardianColumn, guardian2Column, guardianPhoneColumn, guardianPhone2Column, specialConditionColumn, customMappings = []) {
  if (nameColumn < 0) throw new Error('Selecciona la columna que contiene los nombres.');
  return sheet.rows
    .slice(headerRow + 1)
    .map((row) => importRecord(
      row, nameColumn, surnameColumn, idColumn, guardianColumn, guardian2Column,
      guardianPhoneColumn, guardianPhone2Column, specialConditionColumn, customMappings
    ))
    .filter((student) => looksLikeName(student.name))
    .map((student) => ({
      name: student.name,
      code: student.code || null,
      guardian: student.guardian || null,
      guardian2: student.guardian2 || null,
      guardianPhone: student.guardianPhone || null,
      guardianPhone2: student.guardianPhone2 || null,
      specialCondition: student.specialCondition || null,
      customFields: student.customFields
    }));
}
