# Concurrencia de cinco cuentas

## Entorno y reproducción

El cliente de prueba usa la biblioteca estándar de Python, cinco conexiones HTTP independientes por ronda y un almacén de cookies por cuenta. Cada ronda sincroniza el inicio de los cinco hilos mediante una barrera. El script fija el destino en `127.0.0.1`. El acceso se prueba en la API que consume la interfaz web.

1. Desde la raíz, con Docker, Node 22 o posterior y las dependencias de `app` instaladas, ejecutar `python3 tests/app/QA/laboratorio.py crear-bd` y `python3 tests/app/QA/laboratorio.py migrar`.
2. En una instalación nueva ejecutar `python3 tests/app/QA/qa-cuentas.py preparar` para generar las diez variables privadas. Este paso conserva el archivo si ya existe. Ejecutar `python3 tests/app/QA/laboratorio.py propietario` para crear el propietario en la base del laboratorio.
3. Iniciar `python3 tests/app/QA/laboratorio.py servir` y, desde otra terminal, ejecutar `python3 tests/app/QA/qa-cuentas.py probar 38462`. Este comando crea las cuatro cuentas restantes cuando hacen falta. Después de las comprobaciones de concurrencia rota las cinco contraseñas. Cada ejecución añade dos órdenes de prueba.

| Comprobación | Resultado esperado |
|---|---|
| Identidad | Cinco identificadores de usuario y cinco cookies distintas, con la misma identidad antes y después de las operaciones |
| Administración | Listado de usuarios con HTTP 200 para el propietario y 403 para recepción y los tres mecánicos |
| Búsqueda de clientes | HTTP 200 para propietario y recepción y 403 para los tres mecánicos |
| Trabajo concurrente | Propietario y recepción registran bicicletas ficticias con teléfonos diferentes mientras los tres mecánicos consultan sus órdenes |
| Contador de folios | Dos respuestas HTTP 201 con folios diferentes y con el teléfono correspondiente al alta de cada cuenta. Cada folio aparece una sola vez para propietario y recepción |
| Ámbito del mecánico | Cada listado de mecánico devuelve HTTP 200 y omite las dos órdenes pendientes de asignación |

La coincidencia temporal de solicitudes se controla al iniciar los hilos. El intercalado de transacciones dentro de PostgreSQL depende de su planificador. Este ejercicio cubre el contador compartido de folios en dos altas y la visibilidad posterior. El cliente HTTP carece de motor gráfico.

## Resultado obtenido

El 8 de diciembre de 2026 se ejecutó el cliente contra el puerto local 38462. La orden del propietario recibió el folio `ORD-1002` y la de recepción, `ORD-1001`.

| Comprobación | Observado |
|---|---|
| Identidad y sesión | 5 identificadores y 5 cookies distintos. Las 5 consultas finales mantuvieron el identificador inicial |
| Listado de usuarios | 1 respuesta 200 (PRO) y 4 respuestas 403 (REC y MEC) |
| Búsqueda de clientes | 2 respuestas 200 (PRO y REC) y 3 respuestas 403 (MEC) |
| Escrituras y lecturas en la misma ronda | 2 altas con HTTP 201 y 3 listados con HTTP 200 |
| Datos y visibilidad posterior | 2 folios distintos con el teléfono de prueba esperado. Cada cuenta administrativa vio ambos una vez. Los tres mecánicos vieron cero de los dos |

La ejecución terminó con código 0. En esta ronda se conservaron la identidad, los permisos consultados y las dos altas concurrentes. Un par de escrituras sobre el contador da cobertura a este escenario concreto. Permanecen fuera de la medición las escrituras en pagos e inventario y otras intercalaciones de transacciones.

## Regresión de operaciones de negocio

Tras la carga se ejecutó la suite existente de Entrega 2 en una segunda base temporal del contenedor de QA. Pasaron **35 de 35 pruebas**, distribuidas en siete grupos, en 5,72 s. Entre ellas, dos respuestas simultáneas al mismo presupuesto produjeron un solo efecto. Dos mecánicos que solicitaron la misma variante respetaron la existencia disponible. Los casos de reintento de pago y de consumo conservaron un solo registro por operación.

Para repetir esta comprobación sin mezclar sus datos con las cinco cuentas, ejecutar `python3 tests/app/QA/laboratorio.py regresion`. La salida del ejecutor se conserva en [regresion-entrega2.txt](regresion-entrega2.txt).
