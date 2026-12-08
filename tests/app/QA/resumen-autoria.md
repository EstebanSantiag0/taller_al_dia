# Aportación para la tabla de autoría

| Integrante | Actividad | Aportación y evidencia |
|---|---|---|
| Ruiz Santos Yamirt Jared | QA de Taller al Día, con asistencia de Codex | Preparación de una instancia local con cinco cuentas ficticias. Evaluación de sesiones, permisos y asignación concurrente de folios. Verificación del cambio de contraseñas y la revocación de sesiones. Medición de lecturas autenticadas bajo carga progresiva y auditoría defensiva del código y las dependencias. Entrega de scripts reproducibles e informes con resultados y limitaciones. |

La fila corresponde a la campaña de QA solicitada por el integrante y ejecutada con agentes de Codex el 8 de diciembre de 2026. Las suites de la aplicación y los casos de aceptación previos pertenecen al trabajo existente del equipo.

## Entorno y evidencia

La rama local `codex/qa-local` parte de `919ffa0`. El árbol de trabajo estaba limpio. La aplicación usa Node.js, el controlador pg, dos migraciones SQL y una interfaz HTML/CSS/JavaScript. La instancia de esta campaña usa Node 24.22.3 y PostgreSQL 17.12 en Docker con un máximo de 2 CPU y 512 MiB para la base. La aplicación y la base escuchan en loopback, en los puertos 38462 y 38461 respectivamente. Las dependencias se instalaron desde el archivo de bloqueo del proyecto.

- [Concurrencia de cinco cuentas e instrucciones de arranque](reporte-concurrencia.md)
- [Restablecimiento de contraseñas y estado de las sesiones](reporte-cambio-contrasenas.md)
- [Rendimiento por escalón de carga](reporte-rendimiento.md)
- [Revisión de seguridad y prioridades de corrección](reporte-seguridad.md)

El archivo privado `.env` de esta carpeta contiene las credenciales vigentes. `.env.postgres` contiene la clave de la base de QA. Ambos tienen permisos 0600 y quedan excluidos por las reglas de Git existentes. La plantilla pública es [.env.example](.env.example).

Para volver a usar las cuentas, conservar el contenedor `taller-qa-919ffa0` y los dos archivos privados. Si el contenedor está detenido, ejecutar `docker start taller-qa-919ffa0`. Si la aplicación está detenida, ejecutar `python3 tests/app/QA/laboratorio.py servir` desde la raíz con Node ≥22 en PATH o indicando el ejecutable mediante `QA_NODE`. Abrir [la instancia local](http://127.0.0.1:38462). El subcomando `propietario` se usa al preparar el laboratorio y, sobre un propietario existente, restablece su contraseña.

## Resultados para la entrega

Cinco identidades conservaron su rol y sus permisos en la ronda concurrente. Las cinco contraseñas se cambiaron y verificaron. En los cinco escalones de carga se completaron 17 546 lecturas sin error. A 100 usuarios virtuales, el p95 fue de 12,32 ms. La regresión existente de Entrega 2 pasó sus 35 casos en una base independiente. La auditoría identificó seis observaciones de código, incluida una de prioridad alta sobre revocación de sesiones. Su validación tras una corrección queda pendiente. La suite de navegador y la suite completa de Entrega 1 quedaron fuera de esta ejecución.
