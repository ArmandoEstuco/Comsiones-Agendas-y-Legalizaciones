# Integración React y Flask

React utiliza `src/servicios/api.js` como único cliente HTTP. En desarrollo, Vite reenvía `/api` a `http://127.0.0.1:5000`; en otros entornos, configura `VITE_API_BASE_URL` o un proxy inverso. No se requiere CORS para el proxy local.

## Endpoints disponibles y conectados

| Funcionalidad | Endpoint Flask | Método | Contrato del frontend |
| --- | --- | --- | --- |
| Salud de Flask/PostgreSQL | `/api/salud` | GET | Disponible para comprobación manual. |
| Inicio de sesión | `/api/auth/login` | POST | Envía `{ correo, contrasena }`; almacena el JWT y consulta la sesión. |
| Restaurar sesión | `/api/auth/yo` | GET | Requiere `Authorization: Bearer <JWT>`; devuelve el usuario activo desde PostgreSQL. |
| Cerrar sesión | — | — | Elimina el JWT del navegador; el backend no tiene revocación de tokens. |
| Perfil del contratista | `/api/perfil` | GET, PATCH | Lee y actualiza `nombres` y `apellidos` del titular. |
| Contratos propios | `/api/perfil/contratos` | GET | Selecciona el contrato más reciente para la vista actual. |
| Editar contrato | `/api/perfil/contratos/<id>` | PATCH | Actualiza solo los campos modificados permitidos por Flask. |
| Obligaciones propias | `/api/perfil/contratos/<id>/obligaciones` | GET, PUT | El PUT se envía solo si cambió la lista. |
| Días festivos | `/api/dias-festivos?anio=<año>` | GET | Disponible mediante `consultarDiasFestivos(anio, signal)`; requiere año válido. |
| Crear contrato | `/api/contratos` | POST | La ruta existente responde 501; no guarda datos. |
| Firma de agenda | `/api/agendas/<id>/firmas` | POST multipart | Disponible para subdirector; no equivale a firma de perfil y requiere agenda existente. |

El cliente adjunta el JWT automáticamente, conserva las señales de cancelación, convierte errores HTTP a `Error` con `status`/`detalles` y notifica sesiones 401 expiradas. Las respuestas 5xx no revelan detalles internos. Los archivos `FormData` no reciben `Content-Type` manual.

## Limitaciones respaldadas por la implementación actual

No existen rutas Flask para crear/consultar/editar agendas, borradores, configuración de agenda, liquidaciones, catálogos administrativos, revisión de comisiones ni legalizaciones. El esquema SQL por sí solo no define sus reglas de validación, permisos, transiciones o cálculos oficiales. Las pantallas existentes se conservan, pero sus solicitudes reciben el error real del servidor; no hay fallback automático a la demo ni se informa éxito local.

El perfil del backend solo autoriza al rol **Comisionado contratista**. No hay columnas para teléfono o firma de perfil; el teléfono queda de solo lectura y una firma elegida en esa pantalla solo se previsualiza. La ruta de carga existente guarda un archivo privado de firma de agenda, pero actualmente no lo asocia a PostgreSQL. La edición del perfil, contrato y obligaciones usa llamadas independientes y no constituye una única transacción.

No se ejecutaron migraciones. Los endpoints nuevos se limitaron a `GET /api/auth/yo`, requerido para restaurar una sesión y obtener rol/datos actuales desde la base, y no requieren cambios de esquema.

## Configuración

```dotenv
VITE_API_BASE_URL=/api
VITE_API_PROXY_TARGET=http://127.0.0.1:5000
VITE_MODO_DEMO=false
```

El modo demo solo se activa con `VITE_MODO_DEMO=true`. Usa datos ficticios en el navegador y no debe habilitarse en producción. Ninguna variable pública de Vite contiene secretos.
