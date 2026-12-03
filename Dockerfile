FROM postgres:16-bookworm

# Instalar Node.js 20 LTS para ejecutar Express junto a PostgreSQL 16 (superusuario real)
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Instalar solo dependencias de producción necesarias (sin embedded-postgres)
COPY package.render.json ./package.json
RUN npm install --omit=dev

# Copiar código del backend, scripts SQL, integraciones y frontend estático
COPY server ./server
COPY db ./db
COPY integrations ./integrations
COPY public ./public
COPY docker-entrypoint.sh ./docker-entrypoint.sh

# Normalizar finales de línea LF y permisos de ejecución/lectura para usuario postgres
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh \
    && chmod -R a+rX /app/db && mkdir -p /app/backups

ENV PORT=10000
ENV SEACE_LAB_DSN=postgres://postgres:seace_lab@127.0.0.1:5433/postgres

EXPOSE 10000
ENTRYPOINT ["/app/docker-entrypoint.sh"]
