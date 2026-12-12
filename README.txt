PROYECTO DE COMISIONES, AGENDAS Y LEGALIZACIONES
Infraestructura PostgreSQL y aplicación React + Flask.

Requisitos:
- Docker Desktop o Docker Engine con el complemento Docker Compose.

Archivos:
- docker-compose.yml: levanta PostgreSQL y Adminer.
- Dockerfile: construye una imagen sencilla basada en Adminer.
- init/01-esquema.sql: crea el esquema inicial y datos de estados/roles.

Iniciar:
1. Copia .env.template como .env.
2. Revisa y cambia los valores de .env, especialmente POSTGRES_PASSWORD.
3. Ejecuta: docker compose up -d --build
4. Entra en http://localhost:8085 para Adminer.

El archivo .env contiene credenciales locales y está excluido de Git mediante
.gitignore. Nunca lo subas al repositorio. Publica únicamente .env.template
con valores de ejemplo.

Datos de acceso en Adminer:
- Sistema: PostgreSQL
- Servidor: db
- Usuario: el valor de POSTGRES_USER en .env
- Contraseña: el valor de POSTGRES_PASSWORD en .env
- Base de datos: el valor de POSTGRES_DB en .env

IMPORTANTE:
- El SQL de init se ejecuta automáticamente solo cuando PostgreSQL inicializa un volumen vacío.
- Si ya habías iniciado la base y quieres borrar los datos y volver a crearla desde cero:
  docker compose down -v
  docker compose up -d --build
  ADVERTENCIA: down -v elimina los datos guardados en el volumen.
- Cambia POSTGRES_PASSWORD en .env antes de usarlo fuera de un entorno local.
- El esquema es una propuesta inicial; valida las relaciones y reglas de negocio con el equipo.

Ejecución integrada de la aplicación (Windows PowerShell):
1. Inicia PostgreSQL con la configuración local ya existente.
2. Desde la raíz del proyecto ejecuta:
   .\iniciar-sical.ps1
3. Abre http://localhost:5000/

El script compila frontend/ con npm.cmd run build y ejecuta backend/run.py con
backend/.venv. Flask sirve el frontend compilado y las rutas /api; no se necesita
Vite para el uso normal. Detén el servidor con Ctrl+C. Para editar React, usa
frontend/ con npm.cmd run dev; Vite conserva su proxy de desarrollo hacia Flask.

Comprobaciones desde PowerShell:
   Push-Location .\frontend
   npm.cmd test
   npm.cmd run build
   Pop-Location
   Push-Location .\backend
   & .\.venv\Scripts\python.exe -m pytest -q
   Pop-Location
