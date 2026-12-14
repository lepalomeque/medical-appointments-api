# Medical Appointments API

API REST para gestionar los pacientes, médicos y citas de una clínica. Es un proyecto de portafolio con datos
ficticios, construido con Node.js, TypeScript y PostgreSQL.

![CI](https://github.com/lepalomeque/medical-appointments-api/actions/workflows/ci.yml/badge.svg)

## Tecnologías

- **Node.js 22** y **TypeScript**, con **Express 5**
- **PostgreSQL 16** con consultas SQL parametrizadas (`pg`)
- **JWT** para la autenticación y control de acceso por roles
- **Zod** para validar los datos de entrada
- **Jest** y **Supertest** para las pruebas de integración contra PostgreSQL real
- **Docker** y **Docker Compose**
- **GitHub Actions**: pruebas, compilación e imagen Docker en cada cambio

## Funcionalidades

- Inicio de sesión con JWT y tres roles: `admin`, `receptionist` y `doctor`.
- Registro y búsqueda de pacientes, con validación de cédula (10 dígitos) y sin duplicados.
- Registro de médicos por especialidad.
- Agenda de citas:
  - No permite que un médico tenga dos citas que se solapen.
  - No permite agendar en el pasado.
  - Filtros por día, médico, paciente y estado.
  - Un médico solo ve y modifica su propia agenda.
  - Estados: `scheduled`, `completed` y `cancelled`; una cita cerrada no se puede volver a cambiar.

## Arquitectura

```
src/
├── app.ts              # Crea la app Express (recibe la base de datos por parámetro, facilita las pruebas)
├── server.ts           # Punto de entrada
├── config.ts           # Variables de entorno
├── errors.ts           # Errores HTTP
├── db/
│   ├── schema.sql      # Tablas e índices
│   └── migrate.ts      # Migración y usuario administrador inicial
├── middleware/
│   ├── auth.ts         # JWT y control de roles
│   └── error.ts        # Respuestas de error uniformes
└── routes/             # auth, patients, doctors, appointments
tests/                  # Pruebas de integración; cada archivo usa su propio esquema de PostgreSQL
```

## Cómo ejecutarlo

### Con Docker (recomendado)

```bash
docker compose up --build
```

La API queda en `http://localhost:3000`, con un administrador inicial `admin@clinica.test` / `Admin1234`.

### En local

```bash
cp .env.example .env
docker compose up -d db     # solo la base de datos
npm install
npm run migrate
npm run dev
```

### Pruebas

```bash
docker compose up -d db
npm test
```

## Endpoints

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/health` | público | Estado de la API y de la base de datos |
| POST | `/api/auth/login` | público | Devuelve un token JWT |
| POST | `/api/auth/users` | admin | Crea un usuario |
| GET | `/api/patients?search=` | todos | Lista y busca pacientes |
| GET | `/api/patients/:id` | todos | Detalle de un paciente |
| POST | `/api/patients` | admin, receptionist | Registra un paciente |
| PUT | `/api/patients/:id` | admin, receptionist | Actualiza un paciente |
| GET | `/api/doctors` | todos | Lista los médicos activos |
| POST | `/api/doctors` | admin | Registra un médico |
| GET | `/api/appointments?date=&from=&to=&doctorId=&patientId=&status=` | todos | Agenda (un médico solo ve la suya). `date` es un día UTC; `from`/`to` aceptan ISO 8601 con zona horaria |
| POST | `/api/appointments` | admin, receptionist | Agenda una cita |
| PATCH | `/api/appointments/:id/status` | todos | Marca una cita como `completed` o `cancelled` |

### Ejemplo

```bash
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@clinica.test","password":"Admin1234"}' | jq -r .token)

curl -X POST localhost:3000/api/appointments \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"patientId":1,"doctorId":1,"startsAt":"2027-01-15T14:00:00-05:00","reason":"Control anual"}'
```

## Autor

**Leiver Palomeque** · [LinkedIn](https://www.linkedin.com/in/leiver-palomeque-28a191454/) · [GitHub](https://github.com/lepalomeque)
