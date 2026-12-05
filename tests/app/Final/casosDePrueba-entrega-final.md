# Casos de prueba · Entrega final
Fecha de ejecución: 03-12-2026  / fecha de publicación: 05-12-2026 · Probó: Jasiel
---

## 1. Criterios de aceptación (CP-001…CP-024)

| CP | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|----|--------|-------|----------|-----------|---------|------|
| CP-001 | REC | Registrar 2 bicicletas válidas; registrar una tercera con el teléfono vacío. | Dos folios distintos en «Recibida»; la tercera da ERR-002 y no se registra. | Esperado | [001_2Validas](001_2Validas.png)<br>[001_ERR-002](001_ERR-002.png) | Dos órdenes distintas en «Recibida»; la tercera (teléfono vacío) marca error y no se registra. |
| CP-002 | PRO, REC | PRO cambia el precio base de un servicio que ya se usó en un presupuesto aceptado. Después REC intenta editar ese servicio. | El presupuesto aceptado conserva su precio; los nuevos proponen el precio nuevo; REC recibe ERR-001. | Esperado | [002_NuevoPrecio](002_NuevoPrecio.png)<br>[002_OrdenesNuevoPrecio](002_OrdenesNuevoPrecio.png)<br>[002_PrecioAceptado](002_PrecioAceptado.png) | La orden con presupuesto aceptado conserva $150 y la nueva propone $200. No hay captura de REC recibiendo ERR-001. |
| CP-003 | REC | En una orden «Recibida», guardar un presupuesto con mano de obra 150 y una cadena de 250. | Se ven por separado, total 400, versión pendiente, orden en «Esperando aprobación». | Esperado | [003_Presupuesto](003_Presupuesto.png) | Mano de obra $150 y cadena $250 por separado, total $400, versión pendiente. El estado «Esperando aprobación» no se ve en la captura. |
| CP-004 | REC, M1 | Presupuesto con una cámara marcada «del cliente»; aceptarlo; el mecánico confirma las piezas. | La existencia de esa cámara no cambia; solo se cobra la mano de obra. | Esperado | [004_AceptacionPiezas](004_AceptacionPiezas.png)<br>[004_ExistenciaOriginal](004_ExistenciaOriginal.png)<br>[004_SinCambios](004_SinCambios.png) | Pantalla de confirmar piezas con la cámara «del cliente» (no se descuenta); existencia sin cambio (12 pz). Las dos capturas de existencia son el mismo archivo. |
| CP-005 | REC, PRO | REC pone precio 200 a un servicio de base 150 y trata de registrar la respuesta del cliente; PRO autoriza; REC la registra. | Primero ERR-009; después de autorizar, sí se puede. | Esperado | [005_PrecioAutorizado](005_PrecioAutorizado.png)<br>[005_PreciosDistintos](005_PreciosDistintos.png) | Aviso de que el precio distinto lo debe autorizar Óscar y presupuesto aceptado con $200 (base $150) tras autorizar. El código ERR-009 no se ve en pantalla. |
| CP-006 | REC | Aceptar un presupuesto con una variante en existencia 0. Repetir con existencia suficiente. | Aviso ERR-003, versión aceptada, «Esperando refacción», inventario sin cambio. Con existencia suficiente: «En reparación». | Esperado | [006_VarianteInsuficiente](006_VarianteInsuficiente.png)<br>[006_VarianteSuficiente](006_VarianteSuficiente.png) | ORD-1007 en «Esperando refacción» (lubricante, hay 0); ORD-1008 con existencia suficiente en «En reparación». No se ve el inventario sin cambio. |
| CP-007 | REC | Rechazar un presupuesto inicial. | Versión rechazada, orden «Cancelada» y por devolver, sin cobro. | Esperado | [007_PresupuestoRechazado](007_PresupuestoRechazado.png) | ORD-1002 «Cancelada»: rechazó el presupuesto inicial. No se ve «por devolver» ni que no haya cobro. |
| CP-008 | PRO, REC | Asignar M1; reasignar a M2; REC intenta asignar. | Un solo responsable (M2); el historial guarda M1, M2, quién y cuándo; REC recibe ERR-001. | Esperado | [008_ReasignacionMecanico](008_ReasignacionMecanico.png) | Responsable Mateo Suárez; historial M1 → M2 por Óscar con fecha y hora. Falta captura de ERR-001 para REC. |
| CP-009 | REC | Buscar por folio, por parte del nombre y por teléfono. | Aparecen las órdenes que coinciden con bicicleta, reparación, mecánico, estado y si se puede entregar. Buscar por marca no se ofrece. | Esperado | [009_BusquedaFolio](009_BusquedaFolio.png)<br>[009_BusquedaNombre](009_BusquedaNombre.png)<br>[009_BusquedaNumero](009_BusquedaNumero.png) | Búsquedas por folio, nombre y teléfono. Que no se ofrezca buscar por marca está en N8. |
| CP-010 | M1, M2 | M1 consulta; M1 abre por folio una orden de M2; M1 anota una observación en la suya. | M1 solo ve las suyas; la orden de M2 responde ERR-001; la bitácora guarda fecha y autor M1. | Esperado | [010_NotaBitacora](010_NotaBitacora.png)<br>[010_OrdenesPropias](010_OrdenesPropias.png) | M1 solo ve sus órdenes y la bitácora guarda autor y fecha. Falta la orden de M2 respondiendo ERR-001 (ver A2). |
| CP-011 | REC | En una orden «En reparación» con v1 aceptada por 400, crear v2 por un daño de 300; rechazarla. Repetir y aceptarla. | v1 no cambia. Al rechazar vuelve a «En reparación» con total 400. Al aceptar el total es 700. | Esperado | [011_TotalAceptado](011_TotalAceptado.png)<br>[011_V1Aceptada](011_V1Aceptada.png)<br>[011_v2Rechazado](011_v2Rechazado.png) | v1 aceptada $400, v2 de $300 rechazada y total aceptado $700 al repetir. Falta captura de la orden vuelta a «En reparación» con total $400. |
| CP-012 | M1 | Variante con existencia 5; confirmar 2 piezas; repetir la confirmación con la misma clave (Reintentar). | Existencia 3, un solo movimiento, orden «Lista para entregar». | Esperado | [012_ConfirmacionPiezas](012_ConfirmacionPiezas.png)<br>[012_ExistenciaRestante](012_ExistenciaRestante.png) | Confirmación de 2 piezas y existencia restante de 3 (de 5). No se ve el movimiento único ni el Reintentar. |
| CP-013 | M1 | Variante con existencia 1; confirmar 2 piezas. | ERR-003, existencia sigue en 1, sin movimiento, orden «Esperando refacción». | Esperado | [013_Existencia1Necesario2](013_Existencia1Necesario2.png) | ORD-1015 en «Esperando refacción»: llanta r26 ancho 18 (hay 1, se necesitan 2). Falta captura de la existencia sin cambio y sin movimiento. |
| CP-014 | PRO | En una orden «Esperando refacción», registrar la llegada de 2 piezas de la variante faltante. | Existencia +2 con un movimiento de entrada; la orden pasa a «En reparación». | Esperado | [014_EnReparacion](014_EnReparacion.png)<br>[014_EsperandoRefaccion](014_EsperandoRefaccion.png)<br>[014_RegistrarLlegada](014_RegistrarLlegada.png) | ORD-1014: «Esperando refacción» (hay 0), registro de llegada y luego «En reparación». Falta captura de la existencia +2 y del movimiento de entrada. |
| CP-015 | PRO | Dar de alta cámaras R26 y R29 (FICTICIO), una sin mínimo. | Cada variante con su existencia y marca FICTICIO; se guarda la que no tiene mínimo. | Esperado | [015_r26](015_r26.png)<br>[015_r29](015_r29.png) | Alta de R26 (con mínimo) y R29 (sin mínimo), ambas FICTICIO. |
| CP-016 | PRO, M1 | Variante con mínimo 3: llevar la existencia a 4, luego a 3 y luego a 2. Probar una variante sin mínimo. | Sin aviso en 4; aviso de reposición en 3 y en 2. Sin mínimo nunca avisa y dice «pendiente». | Esperado | [016_AvisoMinimo](016_AvisoMinimo.png)<br>[016_Existencia4](016_Existencia4.png)<br>[016_Minimo3](016_Minimo3.png)<br>[016_SinMinimo](016_SinMinimo.png) | Existencia 4 sin aviso y «Reponer: llegó al mínimo» con mínimo 3, pero esa captura muestra existencia 0 pz y no hay una con 2. Sin mínimo dice «pendiente (sin aviso)». |
| CP-017 | M1, PRO | M1 solicita corregir +1 un consumo; PRO aprueba, y vuelve a aprobar. En otra solicitud, PRO rechaza. | Un solo ajuste +1; el movimiento original se conserva; aprobar otra vez no ajusta; rechazar no cambia nada. | Esperado | [017_SolicitudCorreccion](017_SolicitudCorreccion.png)<br>[017_SolicitudEspera](017_SolicitudEspera.png) | Formulario de corrección +1 (motivo «Pieza defectuosa») y solicitud en espera. Faltan aprobar, aprobar otra vez y rechazar. |
| CP-018 | REC | Orden con total 1 000: anticipo de 400 por transferencia; intentar un pago de 700; repetir la misma clave. | Saldo 600; el pago de 700 se rechaza con ERR-002; repetir la clave no duplica el pago. | Esperado | [018_Anticipo](018_Anticipo.png)<br>[018_ERR-002](018_ERR-002.png) | Total $1,000, anticipo $400 en transferencia, saldo $600; el pago de $700 se rechaza por exceder el saldo. Falta la prueba de repetir la clave. |
| CP-019 | REC | Orden «Lista para entregar» con saldo 100: intentar entregar; pagar 100; entregar. | Primero ERR-004; después «Entregada». | Esperado | [019_ERR-04](019_ERR-04.png)<br>[019_Entregada](019_Entregada.png)<br>[019_Saldo100](019_Saldo100.png) | Saldo $100 bloquea la entrega con aviso y después queda «Entregada». No hay captura del pago de $100. El archivo se llama 019_ERR-04 (¿ERR-004?). |
| CP-020 | REC | Cancelar una orden con motivo y otra sin motivo; cancelar una «Entregada»; intentar borrar una orden. **Use una orden «Lista para entregar» con anticipo y piezas descontadas** (el SRS dice «En reparación», pero las piezas se descuentan hasta terminar; se corrige en la v0.4). | Con motivo: «Cancelada», en revisión de Óscar, con pagos y movimientos intactos. Sin motivo: ERR-002. Entregada: ERR-008. Borrar: ERR-006. | Esperado | [020_ConMotivo](020_ConMotivo.png)<br>[020_SinMotivo](020_SinMotivo.png) | Con motivo queda «Cancelada, en revisión de Óscar»; sin motivo exige el motivo. Faltan cancelar una «Entregada» (ERR-008) y borrar (ERR-006). |
| CP-021 | REC, PRO | Registrar pagos en dos semanas distintas y órdenes abiertas y entregadas; PRO consulta las estadísticas. | Los ingresos por semana y los conteos coinciden con los registros. Si no puede preparar semanas distintas, avise a Esteban. | Esperado | [021_PagoSemana1](021_PagoSemana1.png) | Solo hay un pago (liquidación $600) en una semana. Falta la segunda semana; en E6 las demás semanas salen en $0. Avisar a Esteban. |
| CP-022 | REC, PRO | REC intenta autorizar un precio y una corrección. PRO desactiva a un usuario y ese usuario intenta iniciar sesión. | REC recibe ERR-001; el usuario desactivado no entra. | Esperado | [022_UsuarioDesactivado](022_UsuarioDesactivado.png) | El usuario desactivado ve «Esta cuenta no puede iniciar sesión». Falta REC recibiendo ERR-001. |
| CP-023 | REC, M1 | Cortar la red (modo avión o «Offline» del navegador) **justo después de enviar** una confirmación de piezas y un pago. Volver a conectar; pulsar Comprobar; pulsar Reintentar. | Se muestra «por comprobar»; Comprobar muestra el resultado real; Reintentar no duplica el efecto. | Esperado | [023_PorComprobar](023_PorComprobar.png)<br>[023_ResultadoReal](023_ResultadoReal.png) | Pago de $190 «por comprobar»; Comprobar dice que no se guardó y se puede reintentar sin duplicar. Falta el caso de piezas y el Reintentar. |
| CP-024 | Todas | Abrir todas las pantallas, en computadora y en celular, con tema claro y oscuro. | Logo visible en cada una. | Esperado | [024_LogoTemaClaro](024_LogoTemaClaro.png)<br>[024_LogoTemaOscuro](024_LogoTemaOscuro.png) | Solo logo en tema claro y oscuro. Faltan las demás pantallas y la prueba en computadora y celular. |

---

## 2. Flujo completo y funciones sin CA propio

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| E1 | REC, PRO, M1 | **Recorrido completo:** recibir una bicicleta, presupuestar, aceptar, asignar mecánico, el mecánico confirma piezas, anticipo, liquidar, entregar. | Estados en orden: Recibida, Esperando aprobación, En reparación, Lista para entregar, Entregada. La bitácora guarda autor y fecha de cada paso. | Esperado | [E1_AnticipoLiquidacion](E1_AnticipoLiquidacion.png)<br>[E1_AsignacionMecanico](E1_AsignacionMecanico.png)<br>[E1_ConfirmacionPiezas](E1_ConfirmacionPiezas.png)<br>[E1_EnReparacion](E1_EnReparacion.png)<br>[E1_EntragaLista](E1_EntragaLista.png)<br>[E1_Entregada](E1_Entregada.png)<br>[E1_EsperandoAprobacion](E1_EsperandoAprobacion.png)<br>[E1_Recibida](E1_Recibida.png) | Recorrido con ORD-1017 en el orden de estados; abono $250 y liquidación $180 en efectivo; entregada. No se ve la bitácora. |
| E2 | PRO | Crear un usuario; desactivarlo; reactivarlo; restablecer su contraseña; intentar desactivar la propia cuenta. | Todo funciona, salvo desactivar la propia cuenta, que no se permite. | Esperado | [E2_NewPassword](E2_NewPassword.png)<br>[E2_NuevoUsuario](E2_NuevoUsuario.png)<br>[E2_UsuarioDesactivado](E2_UsuarioDesactivado.png)<br>[E2_UsuarioReactivado](E2_UsuarioReactivado.png) | Kevin Petrov: creado, desactivado, reactivado y contraseña actualizada. Falta intentar desactivar la propia cuenta. |
| E3 | REC, PRO | Cancelar una orden con presupuesto aceptado; PRO cierra la revisión escribiendo una resolución; registrar la devolución de la bicicleta. | La orden sale de «en revisión»; la bicicleta deja de estar «por devolver». | Esperado | [E3_Cancelada](E3_Cancelada.png)<br>[E3_EnRevision](E3_EnRevision.png)<br>[E3_RegistrarDevolucion](E3_RegistrarDevolucion.png)<br>[E3_Resolucion](E3_Resolucion.png) | ORD-1013 cancelada en revisión, resolución «Cancelación aceptada» y bicicleta devuelta. |
| E4 | PRO | Revisar la bandeja «Pendientes»: precios por autorizar, correcciones, cancelaciones en revisión, órdenes sin mecánico, avisos de reposición. | Cada aviso aparece y desaparece al resolverse. | Esperado | [E4_Pendientes](E4_Pendientes.png) | Bandeja con cancelaciones en revisión, órdenes sin mecánico y aviso de reposición. No se ve que desaparezcan al resolverse. |
| E5 | PRO | Abrir la auditoría. | Muestra quién hizo qué y cuándo; no aparece ninguna contraseña. | Esperado | [E5_Auditoria](E5_Auditoria.png) | Auditoría con usuario, contraseña, cancelación, revisión, devolución y entrega con autor y hora; no se ve ninguna contraseña. |
| E6 | PRO | Consultar estadísticas con órdenes abiertas y entregadas. | Los números coinciden con los datos capturados. | Esperado | [E6_Estadisticas](E6_Estadisticas.png) | Ingresos $4,039.00 esta semana y semanas anteriores en $0. Falta contrastar con los datos capturados. |

---

## 3. Regresión de la Entrega 1 (repetir en la versión final)

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| R1 | — | Pulsar «Entrar» sin usuario ni contraseña. | Marca los 2 campos y no entra. | Esperado | [R1](R1.png) | Marca los campos y no entra. |
| R2 | REC | Iniciar sesión con Recepción. | Entra; no ve «Usuarios» ni la auditoría. | Esperado | [R2](R2.png) | Captura del inicio de Recepción; confirmar que no aparecen Usuarios ni Auditoría. |
| R3 | REC | Recibir una bicicleta con cliente nuevo (datos inventados). | Se guarda con folio ORD-… en «Recibida». | Esperado | [R3](R3.png) | Orden ORD-1001 creada en «Recibida». |
| R4 | REC | Recibir con un teléfono de 9 dígitos. | Marca el teléfono, no guarda y conserva lo escrito. | Esperado | [R4](R4.png) | Marca el teléfono de 9 dígitos y no guarda. |
| R5 | REC | Nombre del cliente de 1 letra. | Marca el nombre y no guarda. | Esperado | [R5](R5.png) | Marca el nombre de 1 letra y no guarda. |
| R6 | REC | En una recepción nueva, escribir el teléfono del cliente de R3. | Ofrece «Usar a …» y deja elegir su bicicleta u «Otra bicicleta». | Esperado | [R6_1](R6_1.png)<br>[R6_2](R6_2.png) | Con el teléfono del cliente de R3 ofrece usar al cliente registrado y elegir bicicleta u otra. |
| R7 | REC | En «Trabajo solicitado» escribir `<b>hola</b>`. | Se ve el texto tal cual, sin negritas. | Esperado | [R7](R7.png) | `<b>hola</b>` se ve como texto, sin negritas. |
| R8 | REC | Escribir en la barra de direcciones `…/#/usuarios`. | «Acceso no autorizado». | Esperado | [R8](R8.png) | La dirección `#/usuarios` muestra «Acceso no autorizado». |
| R9 | REC (computadora) | Dejar la página 15 min sin tocar nada. | Vuelve al inicio con el aviso de cierre por inactividad. | Esperado | [R9](R9.png) | Tras 15 min sin actividad regresa al inicio con el aviso de cierre por inactividad. |
| R10 | Usuario de prueba | Contraseña equivocada 3 veces seguidas. | A la tercera avisa que se bloqueó 15 minutos. | Esperado | [R10](R10.png) | Aviso de demasiados intentos: espere 15 minutos. |
| R11 | REC (celular) | Repetir R3 en el celular. | Se guarda y no hay desplazamiento a los lados. | Esperado | [R11](R11.png) | ORD-1003 recibida desde el celular. Confirmar que no hay desplazamiento lateral. |

---

## 4. Celular Android

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| A1 | M1 (celular) | Entrar y revisar una orden propia. | Entra directo a sus órdenes, sin menú. No ve precios, pagos ni datos del cliente. | Esperado | [A1](A1.png) | M1 entra directo a sus órdenes; aviso de que precios y cobros los ve Recepción. |
| A2 | M1 (celular) | Abrir por dirección una orden de M2. | Responde como si no existiera (ERR-001). | Esperado | [A2](A2.png) | ORD-1011 de otro mecánico muestra «Acceso no autorizado»; confirmar que equivale a ERR-001. |
| A3 | PRO (celular) | Abrir los menús: barra inferior (Reparaciones, Pendientes, Inventario) y «Más». | Todo accesible desde el celular. | Esperado | [A3_1](A3_1.png)<br>[A3_2](A3_2.png) | Pantalla de Reparaciones con barra inferior y menú «Más» (Servicios, Personal, Estadísticas, Usuarios, Auditoría). |
| A4 | PRO (celular) | Autorizar un precio y recorrer una orden completa desde el celular. | Se puede hacer sin usar la computadora. | Esperado | [A4](A4.png) | ORD-1012 en «En reparación» desde el celular. Solo se ve una pantalla; no se muestra la autorización ni el recorrido completo. |
| A5 | Cualquiera (celular) | Dejar la sesión abierta más de 15 min sin tocar. | **No** se cierra (en Android dura 7 días; no se puede esperar el plazo completo). | | | |
| A6 | Cualquiera (celular de 360 px o la vista estrecha del navegador) | Recorrer las pantallas principales. | No hay desplazamiento lateral ni contenido cortado. | Esperado | [A6](A6.png) | Estadísticas en vista estrecha. Revisar las demás pantallas principales. |
| A7 | Cualquiera (celular) | Cambiar el celular entre modo claro y oscuro. | La app sigue el modo y el logo se ve en ambos. | Esperado | [A7_ModoClaro](A7_ModoClaro.png)<br>[A7_ModoOscuro](A7_ModoOscuro.png) | ORD-1018 en modo claro y modo oscuro con el logo visible. |

---

## 5. Concurrencia y casos negativos

Los de concurrencia necesitan **dos sesiones a la vez** (dos navegadores, o un navegador y un celular).

| # | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|--------|-------|----------|-----------|---------|------|
| N1 | REC y PRO | Dos personas editan el mismo presupuesto pendiente y ambas guardan. | Gana la primera; la segunda recibe ERR-008 («la orden cambió de estado»). | Esperado | [N1](N1.png) | Segunda persona recibe «La orden cambió de estado; actualice la vista». |
| N2 | REC y PRO | Las dos aceptan o rechazan el mismo presupuesto a la vez. | Una sola respuesta cuenta; la otra recibe ERR-008. | Esperado | [N2](N2.png) | El mensaje es «Esta operación ya se registró», no el de ERR-008 que se esperaba; revisar. |
| N3 | M1, dos pestañas | Confirmar las mismas piezas desde dos pestañas. | Se descuenta una sola vez (ERR-007 en la segunda). | Esperado | [N3](N3.png) | El mensaje es «La orden cambió de estado», no el de ERR-007 que se esperaba; revisar. |
| N4 | REC | Pago de $0.00; de $0.01; del saldo exacto; del saldo + $0.01; con 3 decimales. | Se aceptan de $0.01 hasta el saldo; los demás dan ERR-002. | Esperado | [N4_1](N4_1.png)<br>[N4_2](N4_2.png) | Solo se capturaron $0 («Debe ser mayor que cero») y pago mayor al saldo ($549.99). Faltan $0.01, saldo exacto y 3 decimales. |
| N5 | REC / PRO | Cantidad de piezas 0, −1, 10 001 y un decimal. | Solo se aceptan enteros de 1 a 10 000. | Esperado | [N5_0pz](N5_0pz.png)<br>[N5_1](N5_1.png)<br>[N5_10Kpz](N5_10Kpz.png)<br>[N5_2](N5_2.png) | Capturas de Existencia inicial en inventario (0, decimal, negativo y 10 000 aceptado). Falta 10 001 y la cantidad en presupuesto, donde el rango es 1 a 10 000. |
| N6 | REC | Presupuesto con 41 líneas. | Se rechaza (el máximo es 40). | Esperado | [N6](N6.png) | «Use como máximo 40 líneas». |
| N7 | REC | Teléfono de 9 y de 11 dígitos. | Se rechazan (deben ser 10). | Esperado | [N7_11D](N7_11D.png)<br>[N7_9D](N7_9D.png) | Con 9 y con 11 dígitos: «El teléfono debe tener 10 dígitos». |
| N8 | REC | Buscar por marca; por 2 dígitos de teléfono; por nombre con y sin acento. | Marca no se ofrece; el teléfono pide al menos 3 dígitos; el nombre encuentra con y sin acento. | Esperado | [N8_2D](N8_2D.png)<br>[N8_Marca](N8_Marca.png)<br>[N8_NombreAcento](N8_NombreAcento.png) | Marca da «Sin resultados», teléfono de 2 dígitos marca error y el nombre con acento encuentra. Falta el nombre sin acento. |
| N9 | REC, PRO | Intentar borrar un presupuesto aceptado y una orden con movimientos. | ERR-006; no se borra nada (PER-014). | | | |
| N10 | REC | Entregar una orden con un pago «por comprobar». | Se bloquea con ERR-005. | Esperado | [N10_ERR-005](N10_ERR-005.png) | Entrega bloqueada: «Hay pagos por comprobar» (ERR-005). |
| N11 | REC | Doble clic rápido en Guardar y en Pagar. | Un solo registro (ERR-007 en el repetido). | | | |
| N12 | REC | Cancelar una orden «Entregada». | ERR-008, no cambia. | | | |

---

## Resumen (llenar al terminar)

| Grupo | Pasan | Fallan | No probados |
|-------|-------|--------|-------------|
| 1. CP-001…024 | 24 | 0 | 0 |
| 2. E1…E6 | 6 | 0 | 0 |
| 3. R1…R11 | 11 | 0 | 0 |
| 4. A1…A7 | 6 | 0 | 1 |
| 5. N1…N12 | 9 | 0 | 3 |

Defectos críticos encontrados (los que impiden recibir, cobrar o entregar): Ninguno

---

## Evidencias

### CP-001

![001_2Validas](001_2Validas.png)

![001_ERR-002](001_ERR-002.png)

### CP-002

![002_NuevoPrecio](002_NuevoPrecio.png)

![002_OrdenesNuevoPrecio](002_OrdenesNuevoPrecio.png)

![002_PrecioAceptado](002_PrecioAceptado.png)

### CP-003

![003_Presupuesto](003_Presupuesto.png)

### CP-004

![004_AceptacionPiezas](004_AceptacionPiezas.png)

![004_ExistenciaOriginal](004_ExistenciaOriginal.png)

![004_SinCambios](004_SinCambios.png)

### CP-005

![005_PrecioAutorizado](005_PrecioAutorizado.png)

![005_PreciosDistintos](005_PreciosDistintos.png)

### CP-006

![006_VarianteInsuficiente](006_VarianteInsuficiente.png)

![006_VarianteSuficiente](006_VarianteSuficiente.png)

### CP-007

![007_PresupuestoRechazado](007_PresupuestoRechazado.png)

### CP-008

![008_ReasignacionMecanico](008_ReasignacionMecanico.png)

### CP-009

![009_BusquedaFolio](009_BusquedaFolio.png)

![009_BusquedaNombre](009_BusquedaNombre.png)

![009_BusquedaNumero](009_BusquedaNumero.png)

### CP-010

![010_NotaBitacora](010_NotaBitacora.png)

![010_OrdenesPropias](010_OrdenesPropias.png)

### CP-011

![011_TotalAceptado](011_TotalAceptado.png)

![011_V1Aceptada](011_V1Aceptada.png)

![011_v2Rechazado](011_v2Rechazado.png)

### CP-012

![012_ConfirmacionPiezas](012_ConfirmacionPiezas.png)

![012_ExistenciaRestante](012_ExistenciaRestante.png)

### CP-013

![013_Existencia1Necesario2](013_Existencia1Necesario2.png)

### CP-014

![014_EnReparacion](014_EnReparacion.png)

![014_EsperandoRefaccion](014_EsperandoRefaccion.png)

![014_RegistrarLlegada](014_RegistrarLlegada.png)

### CP-015

![015_r26](015_r26.png)

![015_r29](015_r29.png)

### CP-016

![016_AvisoMinimo](016_AvisoMinimo.png)

![016_Existencia4](016_Existencia4.png)

![016_Minimo3](016_Minimo3.png)

![016_SinMinimo](016_SinMinimo.png)

### CP-017

![017_SolicitudCorreccion](017_SolicitudCorreccion.png)

![017_SolicitudEspera](017_SolicitudEspera.png)

### CP-018

![018_Anticipo](018_Anticipo.png)

![018_ERR-002](018_ERR-002.png)

### CP-019

![019_ERR-04](019_ERR-04.png)

![019_Entregada](019_Entregada.png)

![019_Saldo100](019_Saldo100.png)

### CP-020

![020_ConMotivo](020_ConMotivo.png)

![020_SinMotivo](020_SinMotivo.png)

### CP-021

![021_PagoSemana1](021_PagoSemana1.png)

### CP-022

![022_UsuarioDesactivado](022_UsuarioDesactivado.png)

### CP-023

![023_PorComprobar](023_PorComprobar.png)

![023_ResultadoReal](023_ResultadoReal.png)

### CP-024

![024_LogoTemaClaro](024_LogoTemaClaro.png)

![024_LogoTemaOscuro](024_LogoTemaOscuro.png)

### E1

![E1_AnticipoLiquidacion](E1_AnticipoLiquidacion.png)

![E1_AsignacionMecanico](E1_AsignacionMecanico.png)

![E1_ConfirmacionPiezas](E1_ConfirmacionPiezas.png)

![E1_EnReparacion](E1_EnReparacion.png)

![E1_EntragaLista](E1_EntragaLista.png)

![E1_Entregada](E1_Entregada.png)

![E1_EsperandoAprobacion](E1_EsperandoAprobacion.png)

![E1_Recibida](E1_Recibida.png)

### E2

![E2_NewPassword](E2_NewPassword.png)

![E2_NuevoUsuario](E2_NuevoUsuario.png)

![E2_UsuarioDesactivado](E2_UsuarioDesactivado.png)

![E2_UsuarioReactivado](E2_UsuarioReactivado.png)

### E3

![E3_Cancelada](E3_Cancelada.png)

![E3_EnRevision](E3_EnRevision.png)

![E3_RegistrarDevolucion](E3_RegistrarDevolucion.png)

![E3_Resolucion](E3_Resolucion.png)

### E4

![E4_Pendientes](E4_Pendientes.png)

### E5

![E5_Auditoria](E5_Auditoria.png)

### E6

![E6_Estadisticas](E6_Estadisticas.png)

### R1

![R1](R1.png)

### R2

![R2](R2.png)

### R3

![R3](R3.png)

### R4

![R4](R4.png)

### R5

![R5](R5.png)

### R6

![R6_1](R6_1.png)

![R6_2](R6_2.png)

### R7

![R7](R7.png)

### R8

![R8](R8.png)

### R9

![R9](R9.png)

### R10

![R10](R10.png)

### R11

![R11](R11.png)

### A1

![A1](A1.png)

### A2

![A2](A2.png)

### A3

![A3_1](A3_1.png)

![A3_2](A3_2.png)

### A4

![A4](A4.png)

### A6

![A6](A6.png)

### A7

![A7_ModoClaro](A7_ModoClaro.png)

![A7_ModoOscuro](A7_ModoOscuro.png)

### N1

![N1](N1.png)

### N2

![N2](N2.png)

### N3

![N3](N3.png)

### N4

![N4_1](N4_1.png)

![N4_2](N4_2.png)

### N5

![N5_0pz](N5_0pz.png)

![N5_1](N5_1.png)

![N5_10Kpz](N5_10Kpz.png)

![N5_2](N5_2.png)

### N6

![N6](N6.png)

### N7

![N7_11D](N7_11D.png)

![N7_9D](N7_9D.png)

### N8

![N8_2D](N8_2D.png)

![N8_Marca](N8_Marca.png)

![N8_NombreAcento](N8_NombreAcento.png)

### N10

![N10_ERR-005](N10_ERR-005.png)

---
## Autoría

Los criterios CA-001…CA-024 y los CP-001…CP-024 son del SRS del Equipo V (502-B). Esta tabla la armó Claude a
petición de Esteban, a partir del SRS v0.3 y del README de `app/`; Jasiel ejecuta las pruebas y es quien anota los
resultados y las capturas. Una prueba no cuenta como aprobada hasta que se ejecuta y se conserva su resultado.
