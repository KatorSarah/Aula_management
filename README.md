# Aula Management

Aplicación de escritorio para administrar un curso. Funciona sin conexión y guarda toda la información en SQLite dentro de la carpeta local de datos de Electron.

## Requisitos

- Node.js LTS y npm
- Windows para generar el instalador `.exe` de esta configuración

## Desarrollo

```sh
npm ci --ignore-scripts
npm run setup
npm run electron:dev
```

`npm run setup` prepara Electron y recompila `better-sqlite3` para la versión de Electron instalada. `npm run dev` inicia solo Vite. La aplicación de escritorio no necesita conexión a internet.

## Verificación y distribución

```sh
npm test
npm run build
npm run pack
npm run dist:win
```

El instalador de Windows se genera en `release/`. Los recursos de la interfaz se empaquetan con la aplicación; los datos permanecen en `app.getPath('userData')/database.db` y no se guardan en la carpeta de instalación.

## Funciones

- Lista de estudiantes con importación de Excel/CSV, búsqueda y edición de datos de contacto.
- Asistencia diaria e informe por estudiante.
- Calificaciones de 0 a 5, promedios y participación con puntos.
- Grupos manuales y aleatorios.
- Exportación Excel de asistencia, calificaciones y grupos.
- Respaldo JSON y restauración con validación transaccional.
- Temporizador, selector aleatorio de estudiantes y ruleta personalizable.
- Resumen del curso y datos del aula configurables.

Toda comunicación entre la interfaz y SQLite pasa por el puente IPC aislado de Electron. No se requiere servidor ni se cargan recursos remotos.
