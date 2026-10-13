# Aula Management

An offline-first classroom management desktop app built with Electron, React, Vite, and SQLite. All classroom data is stored locally in the operating system's Electron `userData` directory.

## Development

```sh
npm install --ignore-scripts
npm run setup
npm run electron:dev
```

The setup step downloads the Electron runtime and rebuilds `better-sqlite3` for Electron. `npm run dev` starts only the Vite renderer. `npm run build` builds the production renderer; `npm start` opens the built app in Electron.

## Current implementation

- Student roster: add individual students, paste a newline-delimited list, search, remove students, clear a roster with confirmation, and import Excel/CSV lists with automatic column mapping and preview for student name, ID, two guardians and their phones, and custom fields.
- Attendance: mark present, absent, or late for a selected date; save and revisit recent attendance dates.
- Grades: create activities and maintain a 0–5 gradebook with per-student averages.
- Groups: manually assign students or generate randomized groups by size.
- Class Tools: countdown timer, random student picker, and a locally persisted roulette.
- Appearance: dark by default, with a light theme option saved in the local database.
- SQLite initial schema includes students, attendance, grades, activities, participation, roulette options, classroom settings, and groups.
- The renderer accesses data only through the context-isolated preload IPC bridge.
- SQLite migrations run once and preserve existing classroom data when adding the second guardian and custom fields.
- Re-importing a matching student updates provided values, including the second guardian; blank cells preserve previously saved values.

The database is created at `app.getPath('userData')/database.db`, not in the installation directory. No remote server or network-hosted assets are required.
