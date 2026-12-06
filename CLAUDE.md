# Folio — Colección Líquida

**Documento rector del portafolio:** @../PROMPT-CLAUDE-CODE-coleccion-liquida.md — este proyecto se construye bajo sus reglas (estándar de excelencia §1, Motion Spec v2 §3.2, convenciones §5 y su sección propia).

## Puertos reservados de Folio

| Superficie | Puerto |
|---|---|
| API (Spring Boot) | 8084 |
| Frontend (Angular) | 4204 |
| PostgreSQL (docker) | 5436 |
| Correo SMTP (Mailpit) | 1029 |
| Bandeja de correo (Mailpit) | 8029 |

## Regla de oro: la fundación es de SOLO LECTURA

- `frontend/projects/obsidiana-ui/` y `backend/liquid-core/` son **copias** colocadas por `sync-fundacion`. Editarlas aquí es una violación de arquitectura: toda mejora se hace en `fundacion/` del portafolio y se propaga.
- Prohibido duplicar componentes del sistema de diseño dentro de la app; prohibido reimplementar JWT, errores, idempotencia o el gateway de IA.
- Cero referencias por ruta a `../fundacion` o a otros proyectos: todo lo necesario vive DENTRO de este repo.

## Cómo correr

```powershell
cp .env.example .env          # ajustar si hace falta
docker compose up -d          # postgres (pgvector) + mailpit
cd backend; mvn -pl folio-api spring-boot:run    # API en :8084
cd frontend; npm install; npm start                     # app en :4204
```

## Convenciones fijas

- Esquema SIEMPRE por Flyway (`backend/folio-api/src/main/resources/db/migration/`); jamás `ddl-auto`.
- Errores → `ProblemDetail` (RFC 7807) con `correlationId` (lo da `liquid-core`).
- Component scan: `@SpringBootApplication(scanBasePackages = {"liquid", "folio"})`.
- Locale `es-CO`, COP sin decimales, zona `America/Bogota`, fechas `dd/MM/yyyy`.
- `DEMO_MODE=true` siembra datos al arrancar, muestra credenciales en el login y la píldora "Modo demo"; también habilita `/_lab`.
- Commits convencionales por unidad de trabajo.
- Tests de invariantes con Testcontainers en verde ANTES de cerrar la fase; `mvn test` los corre todos.
