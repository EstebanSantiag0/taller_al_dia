# Casos de prueba · Entrega final
Fecha de ejecución: 03-12-2026  / fecha de publicación: 05-12-2026 · Probó: Jasiel
---

## 1. Criterios de aceptación (CP-001…CP-024)

| CP | Requerimiento | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|----|---------------|--------|-------|----------|-----------|---------|------|
| CP-001 | RF-001 · CA-001 | REC | Registrar 2 bicicletas válidas; registrar una tercera con el teléfono vacío. | Dos folios distintos en «Recibida»; la tercera da ERR-002 y no se registra. | Esperado | [001_2Validas](001_2Validas.png)<br>[001_ERR-002](001_ERR-002.png) | Se crearon dos órdenes distintas en «Recibida». La tercera, sin teléfono, marcó error y no se registró. |
| CP-002 | RF-002 · CA-002 | PRO, REC | PRO cambia el precio base de un servicio que ya se usó en un presupuesto aceptado. Después REC intenta editar ese servicio. | El presupuesto aceptado conserva su precio; los nuevos proponen el precio nuevo; REC recibe ERR-001. | Esperado | [002_NuevoPrecio](002_NuevoPrecio.png)<br>[002_OrdenesNuevoPrecio](002_OrdenesNuevoPrecio.png)<br>[002_PrecioAceptado](002_PrecioAceptado.png) | La orden con presupuesto aceptado conserva $150 y la nueva propone $200. Sin captura del rechazo a Recepción al intentar editar el servicio (ERR-001). |
| CP-003 | RF-003 · CA-003 | REC | En una orden «Recibida», guardar un presupuesto con mano de obra 150 y una cadena de 250. | Se ven por separado, total 400, versión pendiente, orden en «Esperando aprobación». | Esperado | [003_Presupuesto](003_Presupuesto.png) | Mano de obra ($150) y cadena ($250) aparecen por separado, con total de $400 y versión pendiente. En la captura no se ve el estado «Esperando aprobación». |
| CP-004 | RF-003 · CA-004 | REC, M1 | Presupuesto con una cámara marcada «del cliente»; aceptarlo; el mecánico confirma las piezas. | La existencia de esa cámara no cambia; solo se cobra la mano de obra. | Esperado | [004_AceptacionPiezas](004_AceptacionPiezas.png)<br>[004_ExistenciaOriginal](004_ExistenciaOriginal.png)<br>[004_SinCambios](004_SinCambios.png) | Al confirmar piezas, la cámara marcada «del cliente» no se descuenta; la existencia sigue en 12 piezas. Las dos capturas de existencia son el mismo archivo. |
| CP-005 | RF-004 · CA-005 | REC, PRO | REC pone precio 200 a un servicio de base 150 y trata de registrar la respuesta del cliente; PRO autoriza; REC la registra. | Primero ERR-009; después de autorizar, sí se puede. | Esperado | [005_PrecioAutorizado](005_PrecioAutorizado.png)<br>[005_PreciosDistintos](005_PreciosDistintos.png) | La aplicación avisa que Óscar debe autorizar el precio distinto (ERR-009; en pantalla se ve el mensaje, no el código). Ya autorizado, el presupuesto se aceptó con $200 (precio base: $150). |
| CP-006 | RF-005 · CA-006 | REC | Aceptar un presupuesto con una variante en existencia 0. Repetir con existencia suficiente. | Aviso ERR-003, versión aceptada, «Esperando refacción», inventario sin cambio. Con existencia suficiente: «En reparación». | Esperado | [006_VarianteInsuficiente](006_VarianteInsuficiente.png)<br>[006_VarianteSuficiente](006_VarianteSuficiente.png) | Sin existencia (lubricante, 0 piezas), ORD-1007 quedó en «Esperando refacción»; con existencia suficiente, ORD-1008 quedó en «En reparación». Sin captura del inventario sin cambios. |
| CP-007 | RF-005 · CA-007 | REC | Rechazar un presupuesto inicial. | Versión rechazada, orden «Cancelada» y por devolver, sin cobro. | Esperado | [007_PresupuestoRechazado](007_PresupuestoRechazado.png) | Al rechazar el presupuesto inicial, ORD-1002 quedó «Cancelada». En la captura no se ve la marca «por devolver» ni que no haya cobro. |
| CP-008 | RF-006 · CA-008 | PRO, REC | Asignar M1; reasignar a M2; REC intenta asignar. | Un solo responsable (M2); el historial guarda M1, M2, quién y cuándo; REC recibe ERR-001. | Esperado | [008_ReasignacionMecanico](008_ReasignacionMecanico.png) | El responsable final es Mateo Suárez y el historial muestra el cambio de M1 a M2, hecho por Óscar, con fecha y hora. Sin captura del rechazo a Recepción (ERR-001). |
| CP-009 | RF-007 · CA-009 | REC | Buscar por folio, por parte del nombre y por teléfono. | Aparecen las órdenes que coinciden con bicicleta, reparación, mecánico, estado y si se puede entregar. Buscar por marca no se ofrece. | Esperado | [009_BusquedaFolio](009_BusquedaFolio.png)<br>[009_BusquedaNombre](009_BusquedaNombre.png)<br>[009_BusquedaNumero](009_BusquedaNumero.png) | Se buscó por folio, nombre y teléfono. La captura de que no se puede buscar por marca está en N8. |
| CP-010 | RF-008 · CA-010 | M1, M2 | M1 consulta; M1 abre por folio una orden de M2; M1 anota una observación en la suya. | M1 solo ve las suyas; la orden de M2 responde ERR-001; la bitácora guarda fecha y autor M1. | Esperado | [010_NotaBitacora](010_NotaBitacora.png)<br>[010_OrdenesPropias](010_OrdenesPropias.png) | M1 solo ve sus órdenes y su observación queda en la bitácora con autor y fecha. El intento de abrir una orden ajena está en A2. |
| CP-011 | RF-009 · CA-011 | REC | En una orden «En reparación» con v1 aceptada por 400, crear v2 por un daño de 300; rechazarla. Repetir y aceptarla. | v1 no cambia. Al rechazar vuelve a «En reparación» con total 400. Al aceptar el total es 700. | Esperado | [011_TotalAceptado](011_TotalAceptado.png)<br>[011_V1Aceptada](011_V1Aceptada.png)<br>[011_v2Rechazado](011_v2Rechazado.png) | Se ve la versión 1 aceptada ($400), la versión 2 ($300) rechazada y, al repetir y aceptar, el total de $700. Sin captura de la orden de regreso en «En reparación» con total de $400. |
| CP-012 | RF-010 · CA-012 | M1 | Variante con existencia 5; confirmar 2 piezas; repetir la confirmación con la misma clave (Reintentar). | Existencia 3, un solo movimiento, orden «Lista para entregar». | Esperado | [012_ConfirmacionPiezas](012_ConfirmacionPiezas.png)<br>[012_ExistenciaRestante](012_ExistenciaRestante.png) | Se confirmaron 2 piezas y la existencia pasó de 5 a 3. En las capturas no se ve el movimiento único ni la repetición con «Reintentar». |
| CP-013 | RF-010 · CA-013 | M1 | Variante con existencia 1; confirmar 2 piezas. | ERR-003, existencia sigue en 1, sin movimiento, orden «Esperando refacción». | Esperado | [013_Existencia1Necesario2](013_Existencia1Necesario2.png) | ORD-1015 quedó en «Esperando refacción»: se necesitaban 2 llantas r26 ancho 18 y solo había 1. Sin captura de la existencia sin cambios ni de que no se registró movimiento. |
| CP-014 | RF-011 · CA-014 | PRO | En una orden «Esperando refacción», registrar la llegada de 2 piezas de la variante faltante. | Existencia +2 con un movimiento de entrada; la orden pasa a «En reparación». | Esperado | [014_EnReparacion](014_EnReparacion.png)<br>[014_EsperandoRefaccion](014_EsperandoRefaccion.png)<br>[014_RegistrarLlegada](014_RegistrarLlegada.png) | ORD-1014 estaba en «Esperando refacción» (0 piezas); se registró la llegada y pasó a «En reparación». Sin captura de la nueva existencia ni del movimiento de entrada. |
| CP-015 | RF-012 · CA-015 | PRO | Dar de alta cámaras R26 y R29 (FICTICIO), una sin mínimo. | Cada variante con su existencia y marca FICTICIO; se guarda la que no tiene mínimo. | Esperado | [015_r26](015_r26.png)<br>[015_r29](015_r29.png) | Se dieron de alta las cámaras R26 (con mínimo) y R29 (sin mínimo), ambas marcadas FICTICIO. |
| CP-016 | RF-013 · CA-016 | PRO, M1 | Variante con mínimo 3: llevar la existencia a 4, luego a 3 y luego a 2. Probar una variante sin mínimo. | Sin aviso en 4; aviso de reposición en 3 y en 2. Sin mínimo nunca avisa y dice «pendiente». | Esperado | [016_AvisoMinimo](016_AvisoMinimo.png)<br>[016_Existencia4](016_Existencia4.png)<br>[016_Minimo3](016_Minimo3.png)<br>[016_SinMinimo](016_SinMinimo.png) | Con mínimo 3: en 4 piezas no hay aviso y al llegar al mínimo aparece «Reponer: llegó al mínimo». La variante sin mínimo dice «pendiente (sin aviso)». La captura del aviso muestra 0 piezas; no hay captura con 2. |
| CP-017 | RF-014 · CA-017 | M1, PRO | M1 solicita corregir +1 un consumo; PRO aprueba, y vuelve a aprobar. En otra solicitud, PRO rechaza. | Un solo ajuste +1; el movimiento original se conserva; aprobar otra vez no ajusta; rechazar no cambia nada. | Esperado | [017_SolicitudCorreccion](017_SolicitudCorreccion.png)<br>[017_SolicitudEspera](017_SolicitudEspera.png) | El mecánico envió la corrección (+1, «Pieza defectuosa») y quedó en espera en la bandeja de Óscar, con los botones «Aprobar» y «Rechazar»: la decisión le corresponde a él. Las capturas no incluyen la aprobación, un segundo intento ni un rechazo. |
| CP-018 | RF-015 · CA-018 | REC | Orden con total 1 000: anticipo de 400 por transferencia; intentar un pago de 700; repetir la misma clave. | Saldo 600; el pago de 700 se rechaza con ERR-002; repetir la clave no duplica el pago. | Esperado | [018_Anticipo](018_Anticipo.png)<br>[018_ERR-002](018_ERR-002.png) | Con total de $1,000 y anticipo de $400 por transferencia, el saldo quedó en $600. El pago de $700 se rechazó por exceder el saldo. Sin captura de la repetición con la misma clave. |
| CP-019 | RF-016 · CA-019 | REC | Orden «Lista para entregar» con saldo 100: intentar entregar; pagar 100; entregar. | Primero ERR-004; después «Entregada». | Esperado | [019_ERR-04](019_ERR-04.png)<br>[019_Entregada](019_Entregada.png)<br>[019_Saldo100](019_Saldo100.png) | Con saldo de $100 la aplicación impidió la entrega (captura «019_ERR-04», que corresponde a ERR-004); después la orden quedó «Entregada». Sin captura del pago de $100. |
| CP-020 | RF-017 · CA-020 | REC | Cancelar una orden con motivo y otra sin motivo; cancelar una «Entregada»; intentar borrar una orden. **Use una orden «Lista para entregar» con anticipo y piezas descontadas** (las piezas se descuentan hasta terminar; así quedó en el SRS v0.4). | Con motivo: «Cancelada», en revisión de Óscar, con pagos y movimientos intactos. Sin motivo: ERR-002. Entregada: ERR-008. Borrar: ERR-006. | Esperado | [020_ConMotivo](020_ConMotivo.png)<br>[020_SinMotivo](020_SinMotivo.png) | Con motivo, la orden quedó «Cancelada», en revisión de Óscar; sin motivo, la aplicación lo exige. Sin capturas de cancelar una orden «Entregada» (ERR-008) ni de intentar borrar (ERR-006). |
| CP-021 | RF-018 · CA-021 | REC, PRO | Registrar pagos en dos semanas distintas y órdenes abiertas y entregadas; PRO consulta las estadísticas. | Los ingresos por semana y los conteos coinciden con los registros. Si no puede preparar semanas distintas, avise a Esteban. | Esperado | [021_PagoSemana1](021_PagoSemana1.png) | Solo hay pagos en una semana (liquidación de $600); las semanas anteriores aparecen en $0 (ver E6). Falta un pago en una segunda semana para comprobar el criterio completo. |
| CP-022 | RF-019 · CA-022 | REC, PRO | REC intenta autorizar un precio y una corrección. PRO desactiva a un usuario y ese usuario intenta iniciar sesión. | REC recibe ERR-001; el usuario desactivado no entra. | Esperado | [022_UsuarioDesactivado](022_UsuarioDesactivado.png) | El usuario desactivado (jaime.reyes) intenta iniciar sesión y recibe «Esta cuenta no puede iniciar sesión. Consulte al propietario del taller.»; no entra. Sin captura del rechazo a Recepción al intentar autorizar (ERR-001). |
| CP-023 | RF-020 · CA-023 | REC, M1 | Cortar la red (modo avión o «Offline» del navegador) **justo después de enviar** una confirmación de piezas y un pago. Volver a conectar; pulsar Comprobar; pulsar Reintentar. | Se muestra «por comprobar»; Comprobar muestra el resultado real; Reintentar no duplica el efecto. | Esperado | [023_PorComprobar](023_PorComprobar.png)<br>[023_ResultadoReal](023_ResultadoReal.png) | Un pago de $190 quedó «por comprobar»; «Comprobar» informó que no se guardó y que se puede reintentar sin duplicarlo. Sin captura del caso de piezas ni del reintento. |
| CP-024 | RF-021 · CA-024 | Todas | Abrir todas las pantallas, en computadora y en celular, con tema claro y oscuro. | Logo visible en cada una. | Esperado | [024_LogoTemaClaro](024_LogoTemaClaro.png)<br>[024_LogoTemaOscuro](024_LogoTemaOscuro.png) | Se ve el logo con tema claro y oscuro. Sin capturas de las demás pantallas ni de la comparación entre computadora y celular. |

---

## 2. Flujo completo y funciones sin CA propio

| # | Requerimiento | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|---------------|--------|-------|----------|-----------|---------|------|
| E1 | RF-001, RF-003, RF-005, RF-006, RF-010, RF-015, RF-016 | REC, PRO, M1 | **Recorrido completo:** recibir una bicicleta, presupuestar, aceptar, asignar mecánico, el mecánico confirma piezas, anticipo, liquidar, entregar. | Estados en orden: Recibida, Esperando aprobación, En reparación, Lista para entregar, Entregada. La bitácora guarda autor y fecha de cada paso. | Esperado | [E1_AnticipoLiquidacion](E1_AnticipoLiquidacion.png)<br>[E1_AsignacionMecanico](E1_AsignacionMecanico.png)<br>[E1_ConfirmacionPiezas](E1_ConfirmacionPiezas.png)<br>[E1_EnReparacion](E1_EnReparacion.png)<br>[E1_EntragaLista](E1_EntragaLista.png)<br>[E1_Entregada](E1_Entregada.png)<br>[E1_EsperandoAprobacion](E1_EsperandoAprobacion.png)<br>[E1_Recibida](E1_Recibida.png) | ORD-1017 recorrió los estados en orden: abono de $250 y liquidación de $180 en efectivo, y entrega. En las capturas no se ve la bitácora. |
| E2 | RF-019 · PER-013 | PRO | Crear un usuario; desactivarlo; reactivarlo; restablecer su contraseña; intentar desactivar la propia cuenta. | Todo funciona, salvo desactivar la propia cuenta, que no se permite. | Esperado | [E2_NewPassword](E2_NewPassword.png)<br>[E2_NuevoUsuario](E2_NuevoUsuario.png)<br>[E2_UsuarioDesactivado](E2_UsuarioDesactivado.png)<br>[E2_UsuarioReactivado](E2_UsuarioReactivado.png) | La cuenta de Kevin Petrov se creó, se desactivó, se reactivó y se le cambió la contraseña. Sin captura del intento de desactivar la cuenta propia. |
| E3 | RF-017 · RN-016 | REC, PRO | Cancelar una orden con presupuesto aceptado; PRO cierra la revisión escribiendo una resolución; registrar la devolución de la bicicleta. | La orden sale de «en revisión»; la bicicleta deja de estar «por devolver». | Esperado | [E3_Cancelada](E3_Cancelada.png)<br>[E3_EnRevision](E3_EnRevision.png)<br>[E3_RegistrarDevolucion](E3_RegistrarDevolucion.png)<br>[E3_Resolucion](E3_Resolucion.png) | ORD-1013 se canceló y quedó en revisión; Óscar la cerró con la resolución «Cancelación aceptada» y se registró la devolución de la bicicleta. |
| E4 | RF-004, RF-006, RF-013, RF-014, RF-017 | PRO | Revisar la bandeja «Pendientes»: precios por autorizar, correcciones, cancelaciones en revisión, órdenes sin mecánico, avisos de reposición. | Cada aviso aparece y desaparece al resolverse. | Esperado | [E4_Pendientes](E4_Pendientes.png) | La bandeja muestra cancelaciones en revisión, órdenes sin mecánico y un aviso de reposición. Sin captura de cómo desaparece cada aviso al resolverlo. |
| E5 | CAL-004 · SRS §3.7.1 (auditoría) | PRO | Abrir la auditoría. | Muestra quién hizo qué y cuándo; no aparece ninguna contraseña. | Esperado | [E5_Auditoria](E5_Auditoria.png) | La auditoría muestra autor y hora de los cambios de usuario y contraseña, la cancelación, la revisión, la devolución y la entrega. No muestra ninguna contraseña. |
| E6 | RF-018 | PRO | Consultar estadísticas con órdenes abiertas y entregadas. | Los números coinciden con los datos capturados. | Esperado | [E6_Estadisticas](E6_Estadisticas.png) | Ingresos de la semana: $4,039.00; semanas anteriores: $0. Sin comparación con la suma de los pagos capturados. |

---

## 3. Regresión de la Entrega 1 (repetir en la versión final)

**Aviso:** las capturas de esta sección se repitieron el 5 de diciembre en la versión final (por ejemplo ORD-1020 en R3 y
ORD-1022 en R11); ya no son las de la Entrega 1.

| # | Requerimiento | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|---------------|--------|-------|----------|-----------|---------|------|
| R1 | RF-019 | — | Pulsar «Entrar» sin usuario ni contraseña. | Marca los 2 campos y no entra. | Esperado | [R1](R1.png) | Marca los campos y no entra. |
| R2 | RF-019 · PER-013 | REC | Iniciar sesión con Recepción. | Entra; no ve «Usuarios» ni la auditoría. | Esperado | [R2](R2.png) | Muestra solo Reparaciones, Inventario y Servicios. No se muestra "Usuarios" ni la auditoria |
| R3 | RF-001 | REC | Recibir una bicicleta con cliente nuevo (datos inventados). | Se guarda con folio ORD-… en «Recibida». | Esperado | [R3](R3.png) | Orden ORD-1020 creada en «Recibida». |
| R4 | RF-001 | REC | Recibir con un teléfono de 9 dígitos. | Marca el teléfono, no guarda y conserva lo escrito. | Esperado | [R4](R4.png) | Marca el teléfono de 9 dígitos y no guarda. |
| R5 | RF-001 | REC | Nombre del cliente de 1 letra. | Marca el nombre y no guarda. | Esperado | [R5](R5.png) | Marca el nombre de 1 letra y no guarda. |
| R6 | RF-001 | REC | En una recepción nueva, escribir el teléfono del cliente de R3. | Ofrece «Usar a …» y deja elegir su bicicleta u «Otra bicicleta». | Esperado | [R6_1](R6_1.png)<br>[R6_2](R6_2.png) | Al escribir el teléfono de un cliente ya registrado (Alexa Cen; no es el cliente de R3) la aplicación avisa «Este teléfono ya está registrado» y ofrece «Usar a Alexa Cen» o «Es otra persona». Al elegir al cliente, muestra su bicicleta registrada y la opción «Otra bicicleta». |
| R7 | RF-001 · CAL-004 | REC | En «Trabajo solicitado» escribir `<b>hola</b>`. | Se ve el texto tal cual, sin negritas. | Esperado | [R7](R7.png) | `<b>hola</b>` se ve como texto, sin negritas. |
| R8 | RF-019 · PER-013 | REC | Escribir en la barra de direcciones `…/#/usuarios`. | «Acceso no autorizado». | Esperado | [R8](R8.png) | La dirección `#/usuarios` muestra «Acceso no autorizado». |
| R9 | RF-019 · CAL-004 | REC (computadora) | Dejar la página 15 min sin tocar nada. | Vuelve al inicio con el aviso de cierre por inactividad. | Esperado | [R9](R9.png) | Tras 15 min sin actividad la aplicación vuelve a la pantalla de inicio de sesión con el aviso «Su sesión terminó. Inicie sesión de nuevo.», que es el aviso de la aplicación cuando la sesión se cierra por inactividad. |
| R10 | RF-019 · CAL-004 | Usuario de prueba | Contraseña equivocada 3 veces seguidas. | A la tercera avisa que se bloqueó 15 minutos. | Esperado | [R10](R10.png) | Aviso de demasiados intentos: espere 15 minutos. |
| R11 | RF-001 · CAL-006 | REC (celular) | Repetir R3 en el celular. | Se guarda y no hay desplazamiento a los lados. | Esperado | [R11](R11.png) | Se recibe correctamente, no hay desplazamiento a los lados |

---

## 4. Celular Android

| # | Requerimiento | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|---------------|--------|-------|----------|-----------|---------|------|
| A1 | RF-008 · PER-006 | M1 (celular) | Entrar y revisar una orden propia. | Entra directo a sus órdenes, sin menú. No ve precios, pagos ni datos del cliente. | Esperado | [A1](A1.png) | M1 entra directo a sus órdenes; un aviso indica que los precios y cobros los ve Recepción. |
| A2 | RF-008 · PER-006 | M1 (celular) | Abrir por dirección una orden de M2. | Responde como si no existiera (ERR-001). | Esperado | [A2](A2.png) | Al abrir ORD-1011, asignada a otro mecánico, aparece «Acceso no autorizado» (ERR-001). |
| A3 | CAL-006 · RES-001 | PRO (celular) | Abrir los menús: barra inferior (Reparaciones, Pendientes, Inventario) y «Más». | Todo accesible desde el celular. | Esperado | [A3_1](A3_1.png)<br>[A3_2](A3_2.png) | Se ve «Reparaciones» con la barra inferior y el menú «Más» (Servicios, Personal, Estadísticas, Usuarios y Auditoría). |
| A4 | RF-004 · CAL-006 | PRO (celular) | Autorizar un precio y recorrer una orden completa desde el celular. | Se puede hacer sin usar la computadora. | Esperado | [A4](A4.png) | ORD-1012 en «En reparación», vista desde el celular. La captura no muestra la autorización del precio ni el recorrido completo. |
| A5 | RF-019 · CAL-004 | Cualquiera (celular) | Dejar la sesión abierta más de 15 min sin tocar. | **No** se cierra (en Android dura 7 días; no se puede esperar el plazo completo). | Esperado | [A5](A5.png) | Con la sesión abierta en el celular y sin tocarla, no se cerró (en Android dura 7 días, así que no se esperó el plazo completo). El archivo `A5.png` aún no está en el repositorio. |
| A6 | CAL-006 | Cualquiera (celular de 360 px o la vista estrecha del navegador) | Recorrer las pantallas principales. | No hay desplazamiento lateral ni contenido cortado. | Esperado | [A6](A6.png) | La captura muestra Estadísticas en pantalla angosta. Sin capturas de las demás pantallas principales. |
| A7 | RF-021 | Cualquiera (celular) | Cambiar el celular entre modo claro y oscuro. | La app sigue el modo y el logo se ve en ambos. | Esperado | [A7_ModoClaro](A7_ModoClaro.png)<br>[A7_ModoOscuro](A7_ModoOscuro.png) | ORD-1018 en modo claro y modo oscuro con el logo visible. |

---

## 5. Concurrencia y casos negativos

Los de concurrencia necesitan **dos sesiones a la vez** (dos navegadores, o un navegador y un celular).

| # | Requerimiento | Cuenta | Pasos | Esperado | Resultado | Captura | Nota |
|---|---------------|--------|-------|----------|-----------|---------|------|
| N1 | RF-003 · ERR-008 | REC y PRO | Dos personas editan el mismo presupuesto pendiente y ambas guardan. | Gana la primera; la segunda recibe ERR-008 («la orden cambió de estado»). | Esperado | [N1](N1.png) | La primera persona guardó; la segunda recibió «La orden cambió de estado; actualice la vista». |
| N2 | RF-005 · ERR-007 | REC y PRO | Las dos aceptan o rechazan el mismo presupuesto a la vez. | Una sola respuesta cuenta; la otra recibe «Esta operación ya se registró» (ERR-007). | Esperado | [N2](N2.png) | Solo cuenta la primera respuesta; la segunda persona recibe «Esta operación ya se registró», que es el aviso previsto para este caso. El esperado se corrigió el 5 dic (decía ERR-008), igual que el SRS v0.4 (§3.7.2). |
| N3 | RF-010 · RN-003 | M1, dos pestañas | Confirmar las mismas piezas desde dos pestañas. | Se descuenta una sola vez; la segunda pestaña recibe «La orden cambió de estado» (ERR-008). | Esperado | [N3](N3.png) | La segunda pestaña, que seguía abierta, recibe «La orden cambió de estado; actualice la vista», porque la orden ya se había terminado desde la primera. El esperado se corrigió el 5 dic (decía ERR-007, que aplica al repetir el mismo envío). Sin captura de la existencia posterior. |
| N4 | RF-015 · RN-018 | REC | Pago de $0.00; de $0.01; del saldo exacto; del saldo + $0.01; con 3 decimales. | Se aceptan de $0.01 hasta el saldo; los demás dan ERR-002. | Esperado | [N4_1](N4_1.png)<br>[N4_2](N4_2.png) | Se rechazan $0 («Debe ser mayor que cero») y un pago mayor que el saldo ($549.99). Sin capturas de $0.01, del saldo exacto ni de un importe con 3 decimales. |
| N5 | RF-003, RF-012 | REC / PRO | Cantidad de piezas 0, −1, 10 001 y un decimal. | Solo se aceptan enteros de 1 a 10 000. | Esperado | [N5_0pz](N5_0pz.png)<br>[N5_1](N5_1.png)<br>[N5_10Kpz](N5_10Kpz.png)<br>[N5_2](N5_2.png) | Capturas de la existencia inicial en inventario con 0, decimal, negativo y 10 000 (aceptado). Sin capturas de 10 001 ni de la cantidad en un presupuesto (de 1 a 10 000). |
| N6 | RF-003 | REC | Presupuesto con 41 líneas. | Se rechaza (el máximo es 40). | Esperado | [N6](N6.png) | La aplicación responde «Use como máximo 40 líneas». |
| N7 | RF-001 | REC | Teléfono de 9 y de 11 dígitos. | Se rechazan (deben ser 10). | Esperado | [N7_11D](N7_11D.png)<br>[N7_9D](N7_9D.png) | Con 9 y con 11 dígitos aparece «El teléfono debe tener 10 dígitos». |
| N8 | RF-007 · RN-017 | REC | Buscar por marca; por 2 dígitos de teléfono; por nombre con y sin acento. | Marca no se ofrece; el teléfono pide al menos 3 dígitos; el nombre encuentra con y sin acento. | Esperado | [N8_2D](N8_2D.png)<br>[N8_Marca](N8_Marca.png)<br>[N8_NombreAcento](N8_NombreAcento.png) | Buscar por marca da «Sin resultados», un teléfono de 2 dígitos marca error y el nombre con acento encuentra la orden. Sin captura del nombre sin acento. |
| N9 | RF-017 · RN-001 | REC, PRO | Intentar borrar un presupuesto aceptado y una orden con movimientos. | ERR-006; no se borra nada (PER-014). | Esperado | [N9](N9.png) | El presupuesto v1 aceptado de ORD-1020 no se puede modificar: la aplicación responde «Este presupuesto ya no se puede modificar». La interfaz no ofrece botón para borrar el presupuesto ni la orden; el borrado solo existe en la API y responde ERR-006 («Este registro no puede borrarse; puede cancelar la orden con un motivo»). La captura muestra solo el primer aviso. |
| N10 | RF-016, RF-020 · ERR-005 | REC | Entregar una orden con un pago «por comprobar». | Se bloquea con ERR-005. | Esperado | [N10_ERR-005](N10_ERR-005.png) | La entrega se bloquea con el aviso «Hay pagos por comprobar» (ERR-005). |
| N11 | RF-015, RF-020 · ERR-007 | REC | Doble clic rápido en Guardar y en Pagar. | Un solo registro (ERR-007 en el repetido). | Esperado | [N11](N11.png) | Al pulsar «Guardar pago» otra vez con el saldo ya cubierto, la aplicación no registra un segundo pago: avisa «Esta orden no tiene saldo por cobrar». La captura muestra ese aviso y no el texto de ERR-007 («Esta operación ya se registró»), y solo cubre Pagar, no Guardar. |
| N12 | RF-017 · ERR-008 | REC | Cancelar una orden «Entregada». | ERR-008, no cambia. | Esperado | [N12](N12.png) | Al intentar cancelar ORD-1021, que ya está «Entregada», la aplicación responde «La orden cambió de estado; actualice la vista» (ERR-008) y la orden no se cancela. |

---

## Resumen (llenar al terminar)

| Grupo | Pasan | Fallan | No probados |
|-------|-------|--------|-------------|
| 1. CP-001…024 | 24 | 0 | 0 |
| 2. E1…E6 | 6 | 0 | 0 |
| 3. R1…R11 | 11 | 0 | 0 |
| 4. A1…A7 | 6 | 0 | 1 |
| 5. N1…N12 | 12 | 0 | 0 |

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

### N9

![N9](N9.png)

### N11

![N11](N11.png)

### N12

![N12](N12.png)

---
## Autoría

Los criterios CA-001…CA-024 y los CP-001…CP-024 son del SRS del Equipo V (502-B). Esta tabla la armó Claude a
petición de Esteban, a partir del SRS v0.3 y del README de `app/`; Jasiel ejecuta las pruebas y es quien anota los
resultados y las capturas. Una prueba no cuenta como aprobada hasta que se ejecuta y se conserva su resultado.
El 5 de diciembre, a petición de Esteban, Claude agregó la columna «Requerimiento», redactó de nuevo las notas y corrigió
el esperado de N2 y N3; no cambió la columna «Resultado», las capturas ni el resumen. El 6 de diciembre, a petición de Esteban,
Claude volvió a redactar las notas de R6, R9, A5, N9, N11, N12 y CP-022…024, actualizó el aviso de la sección 3 y agregó N9, N11 y
N12 a «Evidencias»; tampoco cambió «Resultado», las capturas ni el resumen.
