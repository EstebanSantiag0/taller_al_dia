#!/usr/bin/env bash
# Ejecuta las pruebas contra una base PostgreSQL temporal en Docker, que se borra al terminar.
# Nunca usa la base de datos de .env.
set -euo pipefail
cd "$(dirname "$0")/.."

contenedor="taller-pg-prueba-$$"
docker run -d --rm --name "$contenedor" -e POSTGRES_HOST_AUTH_METHOD=trust \
  -p 127.0.0.1::5432 postgres:17-alpine >/dev/null
trap 'docker stop "$contenedor" >/dev/null' EXIT

puerto=$(docker port "$contenedor" 5432/tcp | head -n1 | sed 's/.*://')
for _ in $(seq 1 60); do
  docker exec "$contenedor" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break
  sleep 0.5
done
export DATABASE_URL="postgres://postgres@127.0.0.1:${puerto}/postgres"

node scripts/preparar-bd.js
node scripts/preparar-bd.js >/dev/null # repetirlo no debe fallar
if [ "${1:-}" = "navegador" ]; then
  node test/navegador.mjs
else
  # Uno tras otro: los archivos comparten la base temporal.
  node --test --test-concurrency=1 --test-reporter=spec test/*.test.js
fi
