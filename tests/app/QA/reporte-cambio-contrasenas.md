# Cambio de contraseñas por el propietario

## Método y evidencia

El script `qa-cuentas.py probar PUERTO` utiliza la API local de gestión de usuarios con la sesión del propietario. Antes del cambio abre una segunda sesión del propietario. El orden previsto es recepción, mecánicos 1 a 3 y propietario al final. Para cada cuenta comprueba el comportamiento de la sesión anterior, intenta una vez el acceso con la contraseña sustituida e inicia una sesión con la nueva. Comprueba también que el identificador devuelto corresponde a la cuenta afectada.

| Comprobación | Resultado esperado |
|---|---|
| Restablecimiento por propietario | HTTP 200 para las cinco cuentas |
| Acceso con contraseña reemplazada | HTTP 401 en cada cuenta |
| Acceso con contraseña nueva | HTTP 200 en cada cuenta |
| Sesiones previas de recepción y mecánicos | HTTP 401 |
| Sesión del propietario que inicia el cambio | HTTP 200 |
| Otra sesión previa del propietario | HTTP 401 |

Las credenciales se generan con `secrets.token_urlsafe(32)`. El script actualiza el archivo privado `.env` con sustitución atómica tras cada respuesta exitosa de restablecimiento. La regla existente de Git excluye tanto el archivo como sus temporales. La plantilla `.env.example` contiene solo nombres de variables.

## Resultado obtenido

Prueba ejecutada el 8 de diciembre de 2026 mediante el puerto local 38462. La tabla conserva el orden real y los códigos HTTP observados.

| Cuenta | Restablecimiento | Clave anterior | Clave nueva | Sesión anterior | Segunda sesión anterior |
|---|---:|---:|---:|---:|---:|
| Recepción | 200 | 401 | 200 | 401 | — |
| Mecánico 1 | 200 | 401 | 200 | 401 | — |
| Mecánico 2 | 200 | 401 | 200 | 401 | — |
| Mecánico 3 | 200 | 401 | 200 | 401 | — |
| Propietario | 200 | 401 | 200 | 200 | 401 |

El propietario pudo cambiar las cinco contraseñas por la API. Su sesión iniciadora conservó el acceso al cambiar su propia contraseña. Su segunda sesión y las sesiones anteriores probadas de las otras cuatro cuentas quedaron revocadas en la primera consulta posterior. El archivo privado contiene las cinco contraseñas definitivas del laboratorio local, junto con sus usuarios. Se verificaron los permisos 0600 y la exclusión mediante `git check-ignore`. La recuperación de cuentas compartidas en Render queda fuera del alcance de esta ejecución.
