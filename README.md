# unwreck-api

Backend API, GitHub repository sync engine, and OpenAPI 3.1 contract publisher for [unwreck.dev](https://unwreck.dev).

Paired with the frontend SPA in [`unwreck-web`](https://github.com/ejdhindsa/unwreck-web).

## Stack

- **Runtime:** Node.js + TypeScript (`pnpm`)
- **HTTP & Validation:** Fastify + Zod (`fastify-type-provider-zod`) + `@fastify/swagger`
- **Database:** PostgreSQL + Drizzle ORM
- **Linting & Formatting:** Biome
- **Testing:** Vitest

## License

[GPL-3.0-or-later](LICENSE)
