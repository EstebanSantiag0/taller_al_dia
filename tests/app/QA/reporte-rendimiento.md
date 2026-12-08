# Rendimiento de lecturas autenticadas

## Metodología

Desde la raíz del repositorio, con la instancia de QA en ejecución y las cinco cuentas activas en `tests/app/QA/.env`, ejecutar en Linux el siguiente comando. Sustituir las variables por el puerto TCP del servidor de QA y el PID de su proceso Node. El PID es opcional. El script fija la dirección a `127.0.0.1` y utiliza módulos estándar de Node.

```sh
node tests/app/QA/rendimiento.mjs "$PUERTO_QA" "$PID_NODE_QA" > tests/app/QA/rendimiento.json
```

El generador aumenta la concurrencia a 5, 10, 20, 50 y 100 usuarios virtuales (VU). Distribuye los VU por igual entre las cinco cuentas y abre una sesión distinta por VU. Antes de medir comprueba la identidad y hace una lectura inicial del listado de órdenes. Cada VU mantiene como máximo una petición en curso, alterna `GET /api/sesion` y `GET /api/ordenes`, valida el JSON y espera 100 ms tras cada respuesta. Cada escalón dura 10 segundos, con un segundo de descanso entre escalones. Los inicios y cierres de sesión quedan fuera de las métricas. Las dos lecturas renuevan la actividad de la sesión en PostgreSQL.

Se esperaba HTTP 200, identidad correcta y una lista de órdenes válida. Un error HTTP, de contenido o de transporte, o cualquier respuesta de al menos 2 segundos, detiene el envío de nuevas lecturas. Las solicitudes en curso pueden terminar hasta su plazo de 3 segundos. Un p95 superior a 500 ms detiene el ascenso al finalizar el escalón. Estos umbrales operativos se definieron para el ensayo.

La latencia abarca desde el envío hasta la lectura y validación de la respuesta completa. Los percentiles usan el rango más próximo. Las solicitudes/s y el porcentaje de error incluyen todos los intentos de la ventana. Si se proporciona un PID, `/proc` aporta el tiempo de CPU acumulado del proceso Node y su memoria residente muestreada cada 250 ms. Un 100 % de CPU equivale al uso de un núcleo. La memoria entre muestras puede alcanzar valores mayores. PostgreSQL y el generador quedan fuera de estas dos métricas.

## Ejecución y alcance

Ejecución del 8 de diciembre de 2026, 01:04 h de Ciudad de México, sobre la revisión `919ffa0`. Cliente y servidor Node 24.22.3 en Linux, Intel Core Ultra 7 155H, 22 procesadores lógicos visibles y 15,1 GiB de memoria del host. PostgreSQL 17.12 se ejecutó en Docker con límite de 2 CPU y 512 MiB. El pool de la aplicación admite 5 conexiones. El propietario y recepción veían dos órdenes ficticias cada uno. Los tres mecánicos tenían el listado vacío.

| VU | Solicitudes | Solicitudes/s | p50 (ms) | p95 (ms) | p99 (ms) | Error (%) | CPU Node (% de un núcleo) | RSS máx. Node (MiB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 471 | 47,06 | 5,95 | 9,65 | 17,27 | 0 | 5,5 | 191,53 |
| 10 | 947 | 94,61 | 6,19 | 10,59 | 11,22 | 0 | 6,19 | 193,14 |
| 20 | 1906 | 190,48 | 5,45 | 9,96 | 11,46 | 0 | 10,29 | 193,93 |
| 50 | 4729 | 472,46 | 5,54 | 11,25 | 20,51 | 0 | 21,68 | 199,31 |
| 100 | 9493 | 948,68 | 5,02 | 12,32 | 22,28 | 0 | 34,98 | 209,32 |

Se completaron 17 546 lecturas medidas y los 100 cierres de sesión. Todos los escalones cumplieron los criterios. Una muestra puntual de `docker stats` durante la ejecución registró 5,38 % de CPU y 44,91 MiB de memoria en PostgreSQL. La tabla contiene los recursos del proceso Node. El desglose por ruta y la duración de cada ventana se conservan en [rendimiento.json](rendimiento.json).

## Capacidad observada y límites

El mayor escalón ejecutado mantuvo 100 sesiones virtuales y 948,68 solicitudes/s durante 10,01 s, con p95 de 12,32 ms y cero errores. La pausa programada permite un máximo teórico aproximado de 1 000 solicitudes/s a 100 VU si la respuesta fuera instantánea. La capacidad máxima del servidor queda sin determinar.

Cada escalón tuvo una sola repetición. El ensayo cubre lecturas breves con un conjunto mínimo de datos. La capacidad sostenida durante horas, escrituras, navegación completa, dispositivos físicos y tráfico real de producción requieren mediciones específicas.
