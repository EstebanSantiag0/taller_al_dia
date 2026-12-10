# Taller al Día · Evaluación automatizada local
10 de diciembre de 2026 · Base Git 35df4cb · Entrega 2

**Dos órdenes entregadas y verificadas después de recargar.** P1 y P2 son perfiles sintéticos con comprensión hipotética de 9/10 y 8/10. Ambos ejecutan el mismo guion. Las cifras son supuestos que no alteran el programa ni representan calificaciones obtenidas. No hubo participantes, testimonios ni medición de ayuda o comprensión. Sigue pendiente evaluar la meta humana de 9 de 10 tareas sin ayuda.

## Hoja de resultados
Cada tiempo en milisegundos enlaza a la captura de ese paso. Todos los pasos pasaron sus comprobaciones. La asignación es una intervención separada del propietario.

| Acción | P1 · ORD-1001 | P2 · ORD-1002 |
|---|---:|---:|
| Recepción registra la bicicleta | [309](evidencia/P1-registro.png) | [325](evidencia/P2-registro.png) |
| Recepción guarda el presupuesto y registra la aceptación | [497](evidencia/P1-presupuesto.png) | [468](evidencia/P2-presupuesto.png) |
| Propietario asigna al mecánico | [808](evidencia/P1-asignacion.png) | [1192](evidencia/P2-asignacion.png) |
| Mecánico confirma una cadena y termina | [668](evidencia/P1-reparacion.png) | [641](evidencia/P2-reparacion.png) |
| Recepción registra el cobro completo | [395](evidencia/P1-cobro.png) | [395](evidencia/P2-cobro.png) |
| Recepción entrega y verifica al recargar | [442](evidencia/P1-entrega.png) | [629](evidencia/P2-entrega.png) |

[Mediciones y registros](evidencia/mediciones.json) · Confirmación móvil de pieza [P1](evidencia/P1-pieza.png) y [P2](evidencia/P2-pieza.png).

## Alcance y errores
Playwright 1.62.1 y Chromium 151 en escritorio de 1366 × 900 y perfil Android Pixel 5 emulado de 393 × 727 píxeles CSS. Sin teléfono físico. Tres sesiones independientes. El cronómetro monotónico incluye acciones de interfaz, esperas, recargas, verificaciones de datos y la captura del diálogo móvil. Excluye preparación, acceso y captura posterior a cada paso. P2 comienza desde «Recibir otra bicicleta». Estos tiempos no predicen los de una persona.

En la primera corrida, bloquear las fuentes externas dejó iconos como texto. Las 14 capturas y tiempos publicados aquí corresponden íntegramente a la segunda ejecución, con base nueva y acceso externo limitado a los dominios de fuentes de Google. Se registraron tres GET /api/sesion con HTTP 401, uno por contexto antes de iniciar sesión, según el flujo de inicio de la aplicación. Sin otros errores HTTP, de red o excepciones de página registrados en esa ejecución.

## Efectos verificados
Se crearon tres cuentas ficticias, una variante y un servicio de prueba. Hubo dos clientes, dos bicicletas, dos órdenes, dos presupuestos aceptados y dos asignaciones. Por orden, $150 de servicio y $250 de pieza, un registro ficticio de efectivo de $400 MXN y saldo cero. Inventario de cadenas de 5 a 4 y luego a 3. Tres movimientos contando la entrada inicial y los dos consumos de una unidad. La base completa registró 14 entradas de bitácora y 17 de auditoría, incluida la preparación. El contenedor desechable se detuvo al finalizar. Sin operaciones en Render, cambios de contraseñas existentes ni pagos reales.

## Observaciones heurísticas para la sesión humana
- La pieza presupuestada aparece marcada con cantidad 1. Facilita confirmar el caso habitual, pero conviene comprobar si la persona detecta que debe desmarcarla cuando no la usó.
- El diálogo de cobro indica el saldo y pide teclear el importe. Observar si se transcribe correctamente y si se identifica el método seleccionado por defecto.
- El guion recarga la vista al cambiar de rol. Falta comprobar cómo descubren las personas que ya pueden continuar y si necesitan actualizar la pantalla.

## Repetición
Con Node 22 o superior, Docker, dependencias de app instaladas y Playwright 1.62.1 accesible a Node con Chromium instalado, ejecutar desde la raíz en una carpeta de salida nueva.

```sh
node tests/usabilidad/sintetica/recorrido.cjs /tmp/taller-evaluacion-nueva
```

El script crea PostgreSQL 17 en un puerto local aleatorio, genera credenciales efímeras y arranca la aplicación en 127.0.0.1. Los datos iniciales se crean por API. Las tareas se realizan por interfaz y se contrastan con API y SQL. Revisar el estado de cada paso y los errores del JSON junto con las imágenes.

## Revisión del informe final

Se revisó el PDF proporcionado por el equipo, 502_B_5.pdf, «Taller al Día · 3. Entregar y demostrar», fechado el 10 de diciembre de 2026.

- **Sección 2.3, pp. 4–5.** Los [informes de QA](../../app/QA/resumen-autoria.md) respaldan las cinco cuentas locales, 17 546 consultas sin errores, p95 de 9.65 ms y 12.32 ms con 5 y 100 usuarios virtuales, 35/35 casos de regresión y seis hallazgos de seguridad (uno alto, tres medios, dos bajos). El árbol de app/ coincide con cf7c56a. No se comprobó el despliegue en Render ni la reproducción posterior de cuatro hallazgos atribuida a Claude.
- **Sección 7.1, p. 23.** La atribución a Yamirt de la campaña local del 8 de diciembre con apoyo de Codex coincide con el resumen de autoría. Figma y la revisión de usabilidad se atribuyen a la entrega anterior. El repositorio conserva el informe y seis capturas de esa revisión. La autoría en Figma y la declaración personal de cada firmante requieren su propia confirmación.
- **Sección 5, pendiente 11.** CAL-003 sigue pendiente. El recorrido sintético del 10 de diciembre es evidencia automatizada adicional y no mide desempeño humano.
