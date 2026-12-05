# Casos de prueba · Entrega final
Fecha de ejecución: ____  / fecha de publicación: ____ · Probó: Jasiel
---

## 1. Criterios de aceptación (CP-001…CP-024)

| CP | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|----|--------|-------|----------|-----------|---------|------|
| CP-001 | REC | Registrar 2 bicicletas válidas; registrar una tercera con el teléfono vacío. | Dos folios distintos en «Recibida»; la tercera da ERR-002 y no se registra. | | | |
| CP-002 | PRO, REC | PRO cambia el precio base de un servicio que ya se usó en un presupuesto aceptado. Después REC intenta editar ese servicio. | El presupuesto aceptado conserva su precio; los nuevos proponen el precio nuevo; REC recibe ERR-001. | | | |
| CP-003 | REC | En una orden «Recibida», guardar un presupuesto con mano de obra 150 y una cadena de 250. | Se ven por separado, total 400, versión pendiente, orden en «Esperando aprobación». | | | |
| CP-004 | REC, M1 | Presupuesto con una cámara marcada «del cliente»; aceptarlo; el mecánico confirma las piezas. | La existencia de esa cámara no cambia; solo se cobra la mano de obra. | | | |
| CP-005 | REC, PRO | REC pone precio 200 a un servicio de base 150 y trata de registrar la respuesta del cliente; PRO autoriza; REC la registra. | Primero ERR-009; después de autorizar, sí se puede. | | | |
| CP-006 | REC | Aceptar un presupuesto con una variante en existencia 0. Repetir con existencia suficiente. | Aviso ERR-003, versión aceptada, «Esperando refacción», inventario sin cambio. Con existencia suficiente: «En reparación». | | | |
| CP-007 | REC | Rechazar un presupuesto inicial. | Versión rechazada, orden «Cancelada» y por devolver, sin cobro. | | | |
| CP-008 | PRO, REC | Asignar M1; reasignar a M2; REC intenta asignar. | Un solo responsable (M2); el historial guarda M1, M2, quién y cuándo; REC recibe ERR-001. | | | |
| CP-009 | REC | Buscar por folio, por parte del nombre y por teléfono. | Aparecen las órdenes que coinciden con bicicleta, reparación, mecánico, estado y si se puede entregar. Buscar por marca no se ofrece. | | | |
| CP-010 | M1, M2 | M1 consulta; M1 abre por folio una orden de M2; M1 anota una observación en la suya. | M1 solo ve las suyas; la orden de M2 responde ERR-001; la bitácora guarda fecha y autor M1. | | | |
| CP-011 | REC | En una orden «En reparación» con v1 aceptada por 400, crear v2 por un daño de 300; rechazarla. Repetir y aceptarla. | v1 no cambia. Al rechazar vuelve a «En reparación» con total 400. Al aceptar el total es 700. | | | |
| CP-012 | M1 | Variante con existencia 5; confirmar 2 piezas; repetir la confirmación con la misma clave (Reintentar). | Existencia 3, un solo movimiento, orden «Lista para entregar». | | | |
| CP-013 | M1 | Variante con existencia 1; confirmar 2 piezas. | ERR-003, existencia sigue en 1, sin movimiento, orden «Esperando refacción». | | | |
| CP-014 | PRO | En una orden «Esperando refacción», registrar la llegada de 2 piezas de la variante faltante. | Existencia +2 con un movimiento de entrada; la orden pasa a «En reparación». | | | |
| CP-015 | PRO | Dar de alta cámaras R26 y R29 (FICTICIO), una sin mínimo. | Cada variante con su existencia y marca FICTICIO; se guarda la que no tiene mínimo. | | | |
| CP-016 | PRO, M1 | Variante con mínimo 3: llevar la existencia a 4, luego a 3 y luego a 2. Probar una variante sin mínimo. | Sin aviso en 4; aviso de reposición en 3 y en 2. Sin mínimo nunca avisa y dice «pendiente». | | | |
| CP-017 | M1, PRO | M1 solicita corregir +1 un consumo; PRO aprueba, y vuelve a aprobar. En otra solicitud, PRO rechaza. | Un solo ajuste +1; el movimiento original se conserva; aprobar otra vez no ajusta; rechazar no cambia nada. | | | |
| CP-018 | REC | Orden con total 1 000: anticipo de 400 por transferencia; intentar un pago de 700; repetir la misma clave. | Saldo 600; el pago de 700 se rechaza con ERR-002; repetir la clave no duplica el pago. | | | |
| CP-019 | REC | Orden «Lista para entregar» con saldo 100: intentar entregar; pagar 100; entregar. | Primero ERR-004; después «Entregada». | | | |
| CP-020 | REC | Cancelar una orden con motivo y otra sin motivo; cancelar una «Entregada»; intentar borrar una orden. **Use una orden «Lista para entregar» con anticipo y piezas descontadas** (el SRS dice «En reparación», pero las piezas se descuentan hasta terminar; se corrige en la v0.4). | Con motivo: «Cancelada», en revisión de Óscar, con pagos y movimientos intactos. Sin motivo: ERR-002. Entregada: ERR-008. Borrar: ERR-006. | | | |
| CP-021 | REC, PRO | Registrar pagos en dos semanas distintas y órdenes abiertas y entregadas; PRO consulta las estadísticas. | Los ingresos por semana y los conteos coinciden con los registros. Si no puede preparar semanas distintas, avise a Esteban. | | | |
| CP-022 | REC, PRO | REC intenta autorizar un precio y una corrección. PRO desactiva a un usuario y ese usuario intenta iniciar sesión. | REC recibe ERR-001; el usuario desactivado no entra. | | | |
| CP-023 | REC, M1 | Cortar la red (modo avión o «Offline» del navegador) **justo después de enviar** una confirmación de piezas y un pago. Volver a conectar; pulsar Comprobar; pulsar Reintentar. | Se muestra «por comprobar»; Comprobar muestra el resultado real; Reintentar no duplica el efecto. | | | |
| CP-024 | Todas | Abrir todas las pantallas, en computadora y en celular, con tema claro y oscuro. | Logo visible en cada una. | | | |

---

## 2. Flujo completo y funciones sin CA propio

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| E1 | REC, PRO, M1 | **Recorrido completo:** recibir una bicicleta, presupuestar, aceptar, asignar mecánico, el mecánico confirma piezas, anticipo, liquidar, entregar. | Estados en orden: Recibida, Esperando aprobación, En reparación, Lista para entregar, Entregada. La bitácora guarda autor y fecha de cada paso. | | | |
| E2 | PRO | Crear un usuario; desactivarlo; reactivarlo; restablecer su contraseña; intentar desactivar la propia cuenta. | Todo funciona, salvo desactivar la propia cuenta, que no se permite. | | | |
| E3 | REC, PRO | Cancelar una orden con presupuesto aceptado; PRO cierra la revisión escribiendo una resolución; registrar la devolución de la bicicleta. | La orden sale de «en revisión»; la bicicleta deja de estar «por devolver». | | | |
| E4 | PRO | Revisar la bandeja «Pendientes»: precios por autorizar, correcciones, cancelaciones en revisión, órdenes sin mecánico, avisos de reposición. | Cada aviso aparece y desaparece al resolverse. | | | |
| E5 | PRO | Abrir la auditoría. | Muestra quién hizo qué y cuándo; no aparece ninguna contraseña. | | | |
| E6 | PRO | Consultar estadísticas con órdenes abiertas y entregadas. | Los números coinciden con los datos capturados. | | | |

---

## 3. Regresión de la Entrega 1 (repetir en la versión final)

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| R1 | — | Pulsar «Entrar» sin usuario ni contraseña. | Marca los 2 campos y no entra. | | | |
| R2 | REC | Iniciar sesión con Recepción. | Entra; no ve «Usuarios» ni la auditoría. | | | |
| R3 | REC | Recibir una bicicleta con cliente nuevo (datos inventados). | Se guarda con folio ORD-… en «Recibida». | | | |
| R4 | REC | Recibir con un teléfono de 9 dígitos. | Marca el teléfono, no guarda y conserva lo escrito. | | | |
| R5 | REC | Nombre del cliente de 1 letra. | Marca el nombre y no guarda. | | | |
| R6 | REC | En una recepción nueva, escribir el teléfono del cliente de R3. | Ofrece «Usar a …» y deja elegir su bicicleta u «Otra bicicleta». | | | |
| R7 | REC | En «Trabajo solicitado» escribir `<b>hola</b>`. | Se ve el texto tal cual, sin negritas. | | | |
| R8 | REC | Escribir en la barra de direcciones `…/#/usuarios`. | «Acceso no autorizado». | | | |
| R9 | REC (computadora) | Dejar la página 15 min sin tocar nada. | Vuelve al inicio con el aviso de cierre por inactividad. | | | |
| R10 | Usuario de prueba | Contraseña equivocada 3 veces seguidas. | A la tercera avisa que se bloqueó 15 minutos. | | | |
| R11 | REC (celular) | Repetir R3 en el celular. | Se guarda y no hay desplazamiento a los lados. | | | |

---

## 4. Celular Android

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| A1 | M1 (celular) | Entrar y revisar una orden propia. | Entra directo a sus órdenes, sin menú. No ve precios, pagos ni datos del cliente. | | | |
| A2 | M1 (celular) | Abrir por dirección una orden de M2. | Responde como si no existiera (ERR-001). | | | |
| A3 | PRO (celular) | Abrir los menús: barra inferior (Reparaciones, Pendientes, Inventario) y «Más». | Todo accesible desde el celular. | | | |
| A4 | PRO (celular) | Autorizar un precio y recorrer una orden completa desde el celular. | Se puede hacer sin usar la computadora. | | | |
| A5 | Cualquiera (celular) | Dejar la sesión abierta más de 15 min sin tocar. | **No** se cierra (en Android dura 7 días; no se puede esperar el plazo completo). | | | |
| A6 | Cualquiera (celular de 360 px o la vista estrecha del navegador) | Recorrer las pantallas principales. | No hay desplazamiento lateral ni contenido cortado. | | | |
| A7 | Cualquiera (celular) | Cambiar el celular entre modo claro y oscuro. | La app sigue el modo y el logo se ve en ambos. | | | |

---

## 5. Concurrencia y casos negativos

Los de concurrencia necesitan **dos sesiones a la vez** (dos navegadores, o un navegador y un celular).

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| N1 | REC y PRO | Dos personas editan el mismo presupuesto pendiente y ambas guardan. | Gana la primera; la segunda recibe ERR-008 («la orden cambió de estado»). | | | |
| N2 | REC y PRO | Las dos aceptan o rechazan el mismo presupuesto a la vez. | Una sola respuesta cuenta; la otra recibe ERR-008. | | | |
| N3 | M1, dos pestañas | Confirmar las mismas piezas desde dos pestañas. | Se descuenta una sola vez (ERR-007 en la segunda). | | | |
| N4 | REC | Pago de $0.00; de $0.01; del saldo exacto; del saldo + $0.01; con 3 decimales. | Se aceptan de $0.01 hasta el saldo; los demás dan ERR-002. | | | |
| N5 | REC / PRO | Cantidad de piezas 0, −1, 10 001 y un decimal. | Solo se aceptan enteros de 1 a 10 000. | | | |
| N6 | REC | Presupuesto con 41 líneas. | Se rechaza (el máximo es 40). | | | |
| N7 | REC | Teléfono de 9 y de 11 dígitos. | Se rechazan (deben ser 10). | | | |
| N8 | REC | Buscar por marca; por 2 dígitos de teléfono; por nombre con y sin acento. | Marca no se ofrece; el teléfono pide al menos 3 dígitos; el nombre encuentra con y sin acento. | | | |
| N9 | REC, PRO | Intentar borrar un presupuesto aceptado y una orden con movimientos. | ERR-006; no se borra nada (PER-014). | | | |
| N10 | REC | Entregar una orden con un pago «por comprobar». | Se bloquea con ERR-005. | | | |
| N11 | REC | Doble clic rápido en Guardar y en Pagar. | Un solo registro (ERR-007 en el repetido). | | | |
| N12 | REC | Cancelar una orden «Entregada». | ERR-008, no cambia. | | | |

---

## Resumen (llenar al terminar)

| Grupo | Pasan | Fallan | No probados |
|-------|-------|--------|-------------|
| 1. CP-001…024 | | | |
| 2. E1…E6 | | | |
| 3. R1…R11 | | | |
| 4. A1…A7 | | | |
| 5. N1…N12 | | | |

Defectos críticos encontrados (los que impiden recibir, cobrar o entregar): ____

---

## Evidencias

---
## Autoría

Los criterios CA-001…CA-024 y los CP-001…CP-024 son del SRS del Equipo V (502-B). Esta tabla la armó Claude a
petición de Esteban, a partir del SRS v0.3 y del README de `app/`; Jasiel ejecuta las pruebas y es quien anota los
resultados y las capturas. Una prueba no cuenta como aprobada hasta que se ejecuta y se conserva su resultado.
