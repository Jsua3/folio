# Folio

> Pitch de 3 líneas — se escribe al construir el proyecto (Fases 1–5).

## Qué demuestra este proyecto

_Pendiente: se completa con la sección correspondiente del documento rector._

## Arquitectura

```mermaid
flowchart LR
  subgraph Frontend [Angular :4204]
    APP[app] --> OG[obsidiana-ui · copia de la fundación]
  end
  subgraph Backend [Spring Boot :8084]
    API[folio-api] --> LC[liquid-core · copia de la fundación]
  end
  APP -- REST + SSE --> API
  API --> PG[(PostgreSQL 16 + pgvector :5436)]
  API --> MH[MailHog :1025]
```

## Cómo correr local

```bash
cp .env.example .env
docker compose up -d
cd backend && mvn -pl folio-api spring-boot:run
cd frontend && npm install && npm start
```

- API: <http://localhost:8084> · OpenAPI: `/swagger-ui`
- App: <http://localhost:4204> · Playground: `/_lab` (solo demo)
- MailHog: <http://localhost:8025>

## Variables de entorno

Ver [.env.example](.env.example). Sin `AI_API_KEY`, la IA corre con `MockAiProvider` (determinista, offline). Para proveedor real: `AI_PROVIDER=anthropic|openai-compatible` + `AI_API_KEY` + `AI_MODEL`.

## Credenciales demo

_Se definen con las semillas del proyecto._

## Capturas pendientes

- [ ] Momento firma (GIF héroe)
- [ ] Landing con scrollytelling
- [ ] Flujo principal completo
