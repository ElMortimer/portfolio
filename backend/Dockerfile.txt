# Imaginea oficială Microsoft vine cu Chromium și toate dependențele de
# sistem necesare pentru Playwright deja instalate — evită problema
# obișnuită pe Render, unde runtime-ul Python nativ nu permite `apt-get`
# în faza de build pentru dependențele browserului.
FROM mcr.microsoft.com/playwright/python:v1.49.0-jammy

WORKDIR /app

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .

# Render injectează automat variabila $PORT la runtime.
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
