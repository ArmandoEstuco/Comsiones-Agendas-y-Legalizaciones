# SICAL · Frontend React

Módulo de agendas de desplazamiento del SENA CBI Palmira. Esta entrega reúne las pantallas de los sprints 1 a 4 en una sola aplicación React con Vite. El modo normal consume la API Flask; la demostración local está desactivada por defecto y solo se habilita explícitamente.

## Ejecución integrada (Flask sirve React)

Desde PowerShell, en la raíz del proyecto:

```powershell
.\iniciar-sical.ps1
```

El script compila con `npm.cmd run build` y después inicia Flask usando
`backend\.venv`. Abre `http://localhost:5000/`; no es necesario mantener Vite
ejecutándose. Detén Flask con `Ctrl+C`.
El script se detiene si el puerto 5000 ya está ocupado. Usa `-Puerto` para elegir otro.

## Desarrollo independiente con Vite

1. Inicia PostgreSQL y Flask siguiendo [la guía del backend](../backend/README.md).
2. Usa Node.js 22.12 o posterior y ejecuta estos comandos dentro de `frontend`.

```powershell
npm.cmd ci
npm.cmd run dev
```

Abre [SICAL en local](http://127.0.0.1:5174). Vite reenvía las peticiones
relativas `/api` a Flask en `http://127.0.0.1:5000`. Define
`VITE_API_PROXY_TARGET` solo si necesitas cambiar el destino del proxy. Usa
`npm.cmd` en PowerShell si está bloqueada la ejecución de scripts `.ps1`.

Para probar la interfaz aislada, crea `frontend/.env.local` con `VITE_MODO_DEMO=true`. La demo es explícita; un error o una desconexión de Flask nunca activa datos locales automáticamente. No uses la demo para trámites reales.

## Recorrido por los sprints

| Sprint | Pantallas y funciones | Qué probar |
| --- | --- | --- |
| 1 | Encabezado con logo SENA, pie, menú adaptable, ingreso e inicio por rol | Intenta ingresar con un correo Gmail y revisa el mensaje debajo del campo. Abre el menú en una ventana estrecha. |
| 2 | Sesión de prueba y opción Mantener sesión. Municipios, transporte y peajes, supervisores y ordenador del gasto. Pantallas 403 y 404 | Ingresa como administrador. Crea y edita un municipio. Al borrarlo, verifica la confirmación. Abre una ruta administrativa con un comisionado. |
| 3 | Perfil, vista previa de firma, obligaciones y agenda del contratista | Ingresa como contratista, modifica el perfil, busca Candelaria, selecciona hasta tres obligaciones y vuelve a abrir el borrador. |
| 4 | Agenda del funcionario, detalle por fecha y resumen de transporte | Ingresa como funcionario, elige un rango de tres días, copia actividades, cambia el medio y activa el vehículo SENA. Intenta salir con cambios pendientes. |

En modo demo, despliega **Cuentas de prueba** y elige el perfil para llenar el formulario. Esas cuentas y su contraseña `Demo2026!` son ficticias y no sirven para el backend.

| Cuenta | Acceso |
| --- | --- |
| luna@sena.edu.co | Funcionario |
| contratista@sena.edu.co | Contratista |
| admin@sena.edu.co | Administrador |
| carlos@sena.edu.co | Supervisor |
| viaticos@sena.edu.co | Viáticos |
| subdirector@sena.edu.co | Subdirección |

En la demo, perfiles y borradores se guardan en el navegador y los valores de liquidación son ficticios. En modo real, el JWT se guarda en `sessionStorage`, o en `localStorage` si se selecciona Mantener sesión; cerrar sesión elimina el token del navegador.

## Dónde editar

| Carpeta | Contenido |
| --- | --- |
| `src/paginas/` | Pantallas agrupadas por función, con sus estilos |
| `src/componentes/` | Formularios, avisos, diseño compartido y tarjetas del detalle diario |
| `src/rutas/` | Direcciones y control visual de acceso según rol y vinculación |
| `src/contexto/` | Estado de sesión que usan las pantallas |
| `src/agendas/` | Fechas, actividades y validaciones del formulario |
| `src/servicios/` | Punto de acceso a datos y simulación local |
| `src/estilos/globales.css` | Colores, tipografía y estilos base |
| `tests/` | Pruebas de fechas, validaciones, liquidación y recorridos de datos locales |

Para cambiar el título de Municipios o el encabezado de su tabla, abre `src/paginas/parametros/Parametros.css`. El color del encabezado usa `--verde-oscuro` y el del título se define en `.parametros h1`. El botón Ingresar se centra en `src/paginas/ingresar/Ingresar.css`.

Ejecuta `npm.cmd test` para las pruebas y `npm.cmd run build` para compilar. La bandeja de revisión, la firma aplicada al PDF y las legalizaciones se trabajan en etapas posteriores.

La guía de conexión para el equipo de Python está en [docs/INTEGRACION_PYTHON.md](docs/INTEGRACION_PYTHON.md).
