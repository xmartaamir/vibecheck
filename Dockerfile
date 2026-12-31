# VibeCheck single-service image for Render free tier:
# stage 1 builds the React frontend, stage 2 runs FastAPI which serves
# the built frontend (./static) and /api on the same origin/port.
# Scans run inline (VIBECHECK_INLINE_SCANS=1) — no Redis/worker needed.

FROM node:20-alpine AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Empty VITE_API_URL = same origin (api.js defaults to '' in production).
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/worker.py .
COPY --from=frontend /build/dist ./static
# Render injects $PORT (10000 on free tier); default 8000 locally.
ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
