# Folio — CRM + facturación para pymes

> Clientes, pipeline de ventas, cotizaciones y facturas en PDF: el sistema operativo
> comercial de una pyme colombiana. Todo en un solo lugar, con numeración de facturas
> a prueba de concurrencia y una IA que asiste sin decidir por ti.

Proyecto 04 de la **Colección Líquida** · lenguaje visual Liquid Glass · Obsidiana.

## Qué demuestra este proyecto

- **UI densa empresarial con Obsidiana:** tablas, kanban, formularios de items y
  listados con filtros — el vidrio también sirve para trabajar (§9 del documento rector).
- **Consistencia transaccional:** la numeración de facturas usa `SELECT … FOR UPDATE`
  sobre la tabla `consecutivo` dentro de la transacción de emisión; 20 emisiones
  paralelas producen números únicos y sin huecos (test de integración con Testcontainers).
- **Roles finos:** VENDEDOR no ve facturación global; CONTADOR no muta el pipeline.
  Verificado sobre HTTP real (403) en la suite obligatoria.
- **PDF real:** facturas y cotizaciones con openhtmltopdf sobre una plantilla XHTML
  propia (Obsidiana impreso: papel claro, acento champagne profundo).
- **Patrón IA — generación asistida con contexto estructurado:** el modelo nunca toca
  la base de datos; recibe un JSON compacto de hechos dentro de la cerca anti-inyección
  de `PromptGuard` y produce salidas acotadas.

## Momento firma: el drag líquido

Arrastra una tarjeta del kanban: escala a 1.03 y **se inclina ≤ 3° según tu velocidad**
(amortiguada con lerp en `requestAnimationFrame`); la columna destino se ilumina con un
specular — luz, no movimiento — y al soltar hay **un único asentamiento** con
`--og-water-out`. Física de agua pesada, Motion Spec v2.

## Los 3 endpoints de IA

| Endpoint | Qué hace |
|---|---|
| `POST /api/ia/clientes/{id}/resumen` | Sintetiza timeline + números en 5 líneas accionables |
| `POST /api/ia/oportunidades/{id}/email-seguimiento?tono=formal\|cercano` | Borrador editable — nunca se envía solo |
| `POST /api/ia/oportunidades/{id}/score` | FRÍO/TIBIO/CALIENTE con 3 razones basadas en actividad y etapa |

Sin `AI_API_KEY` responden con `MockAiProvider` + un playbook propio de Folio que lee el
contexto estructurado: la demo funciona 100% offline. Rate limit estricto (20 req/hora
por usuario, Bucket4j) en los tres.

## Arquitectura

```mermaid
flowchart LR
  subgraph Frontend [Angular 21 :4204]
    APP[app · standalone + signals] --> OG[obsidiana-ui · copia de la fundación]
  end
  subgraph Backend [Spring Boot 3.5 :8084]
    API[folio-api] --> LC[liquid-core · copia de la fundación]
    API --> PDF[openhtmltopdf]
  end
  APP -- REST --> API
  API --> PG[(PostgreSQL 16 :5436)]
  API -- cotizaciones + PDF --> MH[MailHog :1025/8025]
  LC -- AiGateway --> IA{{mock · anthropic · openai-compatible}}
```

Modelo de dominio: `empresa`, `usuario` (ADMIN/VENDEDOR/CONTADOR), `cliente`,
`oportunidad` (6 etapas), `actividad`, `producto_servicio`, `cotizacion(+items)`,
`factura(+items)`, `consecutivo`. Esquema 100% Flyway (`V1__base.sql`, `V2__dominio_folio.sql`).

## Decisiones técnicas clave

- **Numeración `{prefijo}-{año}-{n:05d}`** con contador único por tipo (FACTURA/COTIZACION):
  el año del formato es el de emisión; el contador no se reinicia — sin huecos por diseño.
- **`VENCIDA` es un estado derivado** (EMITIDA con `vence` superado) calculado al leer:
  nada que mantener con jobs, imposible que se desincronice.
- **Precios congelados:** los items de cotización/factura copian descripción y precio;
  convertir una cotización factura los precios cotizados aunque el catálogo haya cambiado
  (test obligatorio).
- **Auth:** access token de 15 min en memoria + refresh rotativo en cookie
  `HttpOnly; Secure; SameSite=None` con detección de reuso (revoca la familia completa).
  En local (`COOKIE_SECURE=false`) la cookie viaja `SameSite=Lax` sin `Secure`.
  **Alternativa header-only** para entornos sin cookies cross-site: `POST /api/auth/refresh`
  también acepta `{"refreshToken": "..."}` en el cuerpo y devuelve el par en JSON.
- **Conversión cotización→factura exige rol facturador** (ADMIN/CONTADOR): emitir es
  facturar, aunque el clic viva en la pantalla de cotizaciones.

## Cómo correr local

```bash
cp .env.example .env
docker compose up -d                              # postgres :5436 + mailhog :8025
cd backend && mvn -pl folio-api spring-boot:run   # API :8084 (siembra demo al arrancar)
cd frontend && npm install && npm start           # app :4204 (proxy /api → :8084)
```

- API: <http://localhost:8084> · OpenAPI: <http://localhost:8084/swagger-ui/index.html>
- App: <http://localhost:4204> · Landing con scrollytelling en `/` · Playground `/_lab` (solo demo)
- MailHog (correos con PDF adjunto): <http://localhost:8025>

### Tests (los invariantes §9.5, con Testcontainers)

```bash
cd backend && mvn test
```

1. 20 emisiones paralelas → consecutivos únicos y sin huecos.
2. Subtotal/IVA/total con redondeo COP half-up.
3. VENDEDOR 403 en facturación; CONTADOR 403 en pipeline (HTTP real).
4. Conversión cotización→factura copia items y congela precios.
5. El PDF contiene número y total (texto extraído con PDFBox).

## Variables de entorno

Ver [.env.example](.env.example). Las importantes:

| Variable | Efecto |
|---|---|
| `DEMO_MODE=true` | Siembra **Cumbre Digital SAS** al arrancar, credenciales en el login, píldora "Modo demo", `/_lab` |
| `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL` | Sin key → `MockAiProvider` offline; con key → `anthropic` u `openai-compatible` |
| `COOKIE_SECURE` | `false` en local http; `true` (default de producción) exige HTTPS |
| `FRONTEND_ORIGIN` | CORS del API |

## Credenciales demo

| Rol | Email | Contraseña |
|---|---|---|
| ADMIN | `admin@cumbre.demo` | `Demo123!` |
| VENDEDOR | `ventas@cumbre.demo` | `Demo123!` |
| CONTADOR | `conta@cumbre.demo` | `Demo123!` |

La semilla trae 24 clientes del Quindío, 18 oportunidades repartidas en el embudo,
60 actividades, 15 cotizaciones, 22 facturas con vencimientos en todas las franjas de
aging y un catálogo de 10 servicios de agencia de software.

## Capturas pendientes

- [ ] GIF héroe: drag líquido en el kanban (momento firma)
- [ ] Landing con scrollytelling (3 capítulos pineados)
- [ ] Ciclo cliente → oportunidad → cotización → factura → PDF → pagada
- [ ] PDF de factura (Obsidiana impreso)
