# Casos de prueba

Pruebas manuales de la aplicación publicada hechas el 28 de noviembre de 2026.
Todos los datos (nombres, teléfonos, bicicletas) son ficitcios. 

| # | Caso | Esperado | Resultado | Captura | Nota |
|---|------|----------|-----------|---------|------|
| 1 | Pulsar «Entrar» sin usuario ni contraseña | Marca los 2 campos y no entra |  Esperado | [Caso1.png](Caso1.png) | Ambos campos en rojo con «Capture su usuario» y «Capture su contraseña», y aviso «Revise los campos indicados». |
| 2 | Iniciar sesión con la cuenta de Recepción | Entra y ve «Reparaciones»; no ve «Usuarios» |  Esperado | [Caso2.png](Caso2.png) | El menú solo muestra «Reparaciones». Cuenta: `@recepcion`. |
| 3 | Recibir una bicicleta con cliente nuevo (datos inventados) | Se guarda con folio ORD-… en «Recibida» |  Esperado | [Caso3.png](Caso3.png) | Se creó la **ORD-1001** en estado «Recibida», con su entrada en la bitácora. |
| 4 | Recibir una bicicleta con un número de teléfono de 9 dígitos | Marca el teléfono, no guarda y conserva lo escrito |  Esperado | [Caso4.png](Caso4.png) | Mensaje «El teléfono debe tener 10 dígitos». El resto del formulario quedó intacto. |
| 5 | Nombre del cliente de 1 letra | Marca el nombre y no guarda |  Esperado | [Caso5.png](Caso5.png) | Mensaje mostrado «Use al menos 2 caracteres». El resto del formulario se mantiene. |
| 6 | En una recepción nueva, escribir el teléfono del caso 3 | Ofrece «Usar a …» y deja elegir su bicicleta |  Esperado | [Caso6_1.png](Caso6_1.png) · [Caso6_2.png](Caso6_2.png) | Aparece «Este teléfono ya está registrado» con el botón «Usar a …». Al aceptar, ofrece su bicicleta registrada u «Otra bicicleta». |
| 7 | En «Trabajo solicitado» escribir `<b>hola</b>` | Se ve el texto tal cual, sin negritas |  Esperado | [Caso7.png](Caso7.png) | Se muestra literalmente `<b>hola</b>`, sin interpretarse como HTML. |
| 8 | Escribir en la barra de direcciones `…/#/usuarios` | «Acceso no autorizado» |  Esperado | [Caso8.png](Caso8.png) | Pantalla «Acceso no autorizado» con el botón «Volver al inicio». |
| 9 | En computadora, dejar la página 15 min sin tocar | Vuelve al inicio con «Por seguridad, la sesión se cerró…» |  Esperado | [Caso9.png](Caso9.png) | Regresó al inicio de sesión con el aviso de cierre por inactividad. |
| 10 | Usuario «prueba.bloqueo» con contraseña equivocada 3 veces | A la tercera avisa que se bloqueó 15 minutos |  Esperado | [Caso10.png](Caso10.png) | Aviso «Demasiados intentos. Espere 15 minutos…». |
| 11 | Repetir el caso 3 en tu celular | Se guarda y no hay desplazamiento a los lados |  Esperado | [Caso11.png](Caso11.png) | Se creó la **ORD-1003** en estado «Recibida». Ningún contenido se corta por los lados y no existe desplazamiento lateral. |

## Evidencias

### Caso 1 · Entrar sin datos
![Caso 1](Caso1.png)

### Caso 2 · Sesión de Recepción
![Caso 2](Caso2.png)

### Caso 3 · Cliente nuevo
![Caso 3](Caso3.png)

### Caso 4 · Teléfono de 9 dígitos
![Caso 4](Caso4.png)

### Caso 5 · Nombre de 1 letra
![Caso 5](Caso5.png)

### Caso 6 · Cliente ya registrado
![Caso 6, parte 1](Caso6_1.png)

![Caso 6, parte 2](Caso6_2.png)

### Caso 7 · Texto con etiquetas HTML
![Caso 7](Caso7.png)

### Caso 8 · Acceso directo a /#/usuarios
![Caso 8](Caso8.png)

### Caso 9 · Cierre por inactividad
![Caso 9](Caso9.png)

### Caso 10 · Bloqueo por intentos fallidos
![Caso 10](Caso10.png)

### Caso 11 · Recepción desde el celular
![Caso 11](Caso11.png)
