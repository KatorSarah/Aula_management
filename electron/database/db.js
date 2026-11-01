const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

function openDatabase(databasePath) {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new Database(databasePath);
  database.pragma('foreign_keys = ON');
  database.pragma('journal_mode = WAL');

  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  const appliedMigration = database.prepare('SELECT 1 FROM schema_migrations WHERE name = ?');
  const recordMigration = database.prepare('INSERT INTO schema_migrations (name) VALUES (?)');
  const migrationsPath = path.join(__dirname, 'migrations');
  const migrations = fs.readdirSync(migrationsPath)
    .filter((fileName) => /^\d{3}-.+\.sql$/.test(fileName))
    .sort();

  for (const migration of migrations) {
    if (appliedMigration.get(migration)) continue;
    const runMigration = database.transaction(() => {
      database.exec(fs.readFileSync(path.join(migrationsPath, migration), 'utf8'));
      recordMigration.run(migration);
    });
    try {
      runMigration();
    } catch (error) {
      database.close();
      throw new Error(`No se pudo aplicar la migración ${migration}: ${error.message}`, { cause: error });
    }
  }
  const integrity = database.pragma('quick_check')[0]?.quick_check;
  if (integrity !== 'ok') {
    database.close();
    throw new Error(`La base de datos no superó la comprobación de integridad: ${integrity || 'sin resultado'}.`);
  }
  const foreignKeyErrors = database.pragma('foreign_key_check');
  if (foreignKeyErrors.length) {
    database.close();
    throw new Error(`La base de datos contiene ${foreignKeyErrors.length} relaciones inválidas.`);
  }
  return database;
}

module.exports = { openDatabase };
