#!/usr/bin/env bash
set -euo pipefail

PGDATA="/tmp/seace_pgdata"
PGBIN="/usr/lib/postgresql/16/bin"

echo "[SEACE-Render] Inicializando PostgreSQL 16 (UTF-8) en ${PGDATA}..."
mkdir -p "${PGDATA}" /var/run/postgresql
chown -R postgres:postgres "${PGDATA}" /var/run/postgresql

if [ ! -f "${PGDATA}/PG_VERSION" ]; then
  su - postgres -c "${PGBIN}/initdb -D ${PGDATA} --encoding=UTF8 --locale=C -U postgres"
  cat >> "${PGDATA}/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = 5433
password_encryption = 'scram-sha-256'
shared_buffers = 128MB
max_connections = 40
EOF
  cat > "${PGDATA}/pg_hba.conf" <<EOF
local   all             all                                     trust
host    all             all             127.0.0.1/32            scram-sha-256
host    all             all             ::1/128                 scram-sha-256
EOF
fi

echo "[SEACE-Render] Iniciando motor PostgreSQL 16 en puerto 5433..."
su - postgres -c "${PGBIN}/pg_ctl -D ${PGDATA} -l /tmp/pg.log start"

for i in $(seq 1 30); do
  if su - postgres -c "${PGBIN}/pg_isready -h 127.0.0.1 -p 5433 -U postgres" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

su - postgres -c "psql -p 5433 -U postgres -c \"ALTER USER postgres WITH PASSWORD 'seace_lab';\""

# Cargar Anexo 1 (semilla 0.2026) y estructura de los 10 ejes si el esquema aún no existe
HAS_LAB=$(su - postgres -c "psql -p 5433 -U postgres -tAc \"SELECT count(*) FROM information_schema.schemata WHERE schema_name='seace_lab';\"")
if [ "${HAS_LAB}" = "0" ]; then
  echo "[SEACE-Render] Cargando 01_esquema_y_datos.sql (semilla 0.2026)..."
  su - postgres -c "psql -p 5433 -U postgres -v ON_ERROR_STOP=1 -f /app/db/01_esquema_y_datos.sql" >/dev/null
  echo "[SEACE-Render] Cargando 05_estructura_10_auditorias.sql (10 ejes)..."
  su - postgres -c "psql -p 5433 -U postgres -v ON_ERROR_STOP=1 -f /app/db/05_estructura_10_auditorias.sql" >/dev/null
  echo "[SEACE-Render] Base de datos inicializada con 5,018 contratos."
fi

echo "[SEACE-Render] Iniciando servidor Express en puerto ${PORT:-10000}..."
exec node /app/server/index.js
