# Observaciones de usabilidad · Taller al Día

**Fecha:** 27 de noviembre de 2026 (Ciudad de México). **Alcance:** Entrega 1, cuenta de prueba de Óscar, navegador de escritorio a 1440 × 900 y vista móvil a 390 × 844. La prueba móvil se hizo redimensionando el navegador, sin Android físico. Se recorrió la [app publicada](https://taller-al-dia-1.onrender.com/) y se consultaron las capas del [prototipo de Figma](https://www.figma.com/design/D4YlSJRdkRQHBvZmJzIBzf/Taller-al-D%C3%ADa-%C2%B7-Prototipo--Equipo-V-?node-id=0-1&p=f). El código revisado corresponde a [`8ddccc9`](https://github.com/EstebanSantiag0/taller_al_dia/commit/8ddccc96c30395a7b9ea4fe509d4deb1742fecd6). No se guardaron órdenes ni se cambió la contraseña.

## Hallazgos observados

| Hallazgo | Cómo reproducirlo | Efecto y ajuste propuesto | Captura |
| --- | --- | --- | --- |
| U-01 · El cierre manual no muestra confirmación | En escritorio, pulsar «Cerrar sesión». En móvil, pulsar «Salir». | El formulario de acceso aparece de inmediato sin un mensaje de resultado. Si el equipo espera confirmación para este flujo, mostrar «Su sesión se cerró correctamente» al volver al acceso. El aviso de expiración es un flujo distinto. | [Escritorio después de salir](escritorio-cierre-manual.jpg) |
| U-02 · El aviso de contraseña deja implícito qué se bloquea | Abrir «Usuarios» y elegir «Cambiar contraseña» en la fila de la cuenta de prueba. | «Si estaba bloqueada por intentos fallidos, podrá entrar» deja implícito que se trata de la cuenta. Texto propuesto: «Se cerrarán las demás sesiones de esta cuenta. Si la cuenta estaba bloqueada por intentos fallidos, la persona podrá volver a iniciar sesión». | [Diálogo móvil](movil-dialogo-contrasena.jpg) |
| U-03 · La flecha superior solo aparece en móvil | Abrir «Recibir una bicicleta» a 390 px y a 1440 px. | En móvil la flecha regresa a Reparaciones. En escritorio la alternativa es «Cancelar» al pie del formulario o «Reparaciones» en la barra lateral. Si la flecha forma parte del requisito de escritorio, hacerla visible junto al título. | [Móvil](movil-recibir-bicicleta.jpg) · [Escritorio](escritorio-recibir-bicicleta.jpg) |

Las instrucciones dirigidas a la persona usuaria mantuvieron el tratamiento formal en el recorrido revisado: «Inicie sesión con su propia cuenta», «Pida al propietario del taller que la restablezca» y «Registre la primera bicicleta». Se comprobó que el menú móvil permanecía fijo en la parte inferior y que Reparaciones y Usuarios eran accesibles. No se observó desplazamiento horizontal en el panel móvil revisado.

## Diferencias y guía para actualizar Figma

En la revisión del 27 de noviembre, el marco M-07 contenía una capa «Barra lateral» y un velo «uxNavShade», mientras que la app mostraba navegación inferior persistente. El 29 de noviembre se agregaron los estados editables en la sección [Entrega 1 · Actualización de interfaz](https://www.figma.com/design/D4YlSJRdkRQHBvZmJzIBzf/Taller-al-D%C3%ADa-%C2%B7-Prototipo--Equipo-V-?node-id=32-2).

| Elemento | Marco de partida y actualización | Comprobación |
| --- | --- | --- |
| Menú inferior móvil | Actualizar M-02 y M-06 con una barra inferior fija, icono y texto para «Reparaciones» y «Usuarios» y estado activo en cada pantalla. Sustituir en el flujo vigente la navegación lateral de M-07. | [Menú inferior](movil-menu-inferior.jpg) |
| Cambiar contraseña | Agregar el estado de diálogo a partir de M-06 o E1-12. Incluir el nombre de la cuenta seleccionada, «Contraseña nueva», control para mostrarla, mínimo de ocho caracteres, «Cancelar» y «Guardar contraseña». | [Diálogo móvil](movil-dialogo-contrasena.jpg). Apertura verificada, guardado sin ejecutar. |
| Bloqueo por intentos | Duplicar el marco de inicio de sesión M-01 o E1-01 y agregar el mensaje «Demasiados intentos. Espere 15 minutos o pida al propietario del taller que cambie su contraseña». | El código establece un bloqueo de 15 minutos al tercer intento fallido. Sin provocar un bloqueo en la cuenta publicada. |
| Logo sin recuadro | Sustituir la marca del inicio de sesión y los encabezados por `app/public/logo.png`, sobre fondo transparente. En oscuro, la bicicleta se muestra en blanco. | [Inicio de sesión](escritorio-cierre-manual.jpg) · [Encabezado móvil](movil-menu-inferior.jpg) |
| Flecha de regreso | En M-03, colocar la flecha antes de «Recibir una bicicleta» y enlazarla a Reparaciones. El nombre accesible observado es «Cancelar y volver a Reparaciones». | [Móvil](movil-recibir-bicicleta.jpg). Se pulsó y devolvió al listado. |
| Modo oscuro | Duplicar el panel de Reparaciones como referencia oscura, con fondos cálidos, botón activo claro y logo blanco. Conservar el sistema tipográfico de la app. | [Reparaciones en oscuro](escritorio-modo-oscuro.jpg). El tema sigue la preferencia del dispositivo. |
| Aviso de cierre de sesión | Agregar un estado al marco de acceso que conserve el formulario y muestre encima de los campos «Por seguridad, la sesión se cerró tras 15 minutos sin actividad. Inicie sesión de nuevo». Para el flujo móvil, el código usa «7 días». | Mensajes y plazos revisados en código. Vencimiento por inactividad pendiente de comprobar en ejecución. El cierre voluntario se comprobó por separado en ambos tamaños. |

## Entrega en GitHub

**Mensaje del commit:** Documentar revisión de usabilidad de la Entrega 1.

**Cambios:** incorporar este informe y sus seis capturas en `tests/usabilidad/` de `main`. La entrega se limita a documentación y evidencia. Los ajustes a la aplicación se describen para que el equipo pueda evaluarlos por separado.

**Texto para la tabla de autoría:** Comparación de la Entrega 1 entre la aplicación y Figma. Pruebas de usabilidad con la cuenta de Óscar en escritorio y vista móvil, revisión de tratamiento formal y documentación de tres observaciones con seis capturas. Actualización de siete elementos del prototipo en Figma.
