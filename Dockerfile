# syntax=docker/dockerfile:1
# Two targets share the repo root because this is an npm-workspaces monorepo:
#   docker build --target backend  -t qalchemist-backend  .
#   docker build --target frontend -t qalchemist-frontend .

FROM node:26-alpine AS backend
WORKDIR /app
COPY . .
RUN npm ci \
 && npm run build --workspace @qalchemist/bug-report \
 && npm run build --workspace @qalchemist/backend
# Run from backend/ so UPLOAD_DIR (./storage/uploads) and migrations (src/database/migrations) resolve.
WORKDIR /app/backend
EXPOSE 3000
# migrate is idempotent (schema_migrations), so it is safe on every restart.
CMD ["sh", "-c", "npm run migrate && node dist/src/server.js"]

FROM node:26-alpine AS frontend
WORKDIR /app
COPY . .
# Baked at build time: Vite inlines import.meta.env.
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN npm ci && npm run build --workspace frontend

FROM nginx:alpine AS frontend-serve
COPY --from=frontend /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
