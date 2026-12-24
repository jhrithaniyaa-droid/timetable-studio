FROM gcc:14-bookworm AS build
WORKDIR /build
COPY scheduler.c engine.c ./
RUN gcc -std=c11 -O2 -Wall -Wextra -Werror engine.c -o engine

FROM python:3.12-slim-bookworm
WORKDIR /app
RUN pip install --no-cache-dir gunicorn==23.0.0
COPY --from=build /build/engine ./engine
COPY web.py index.html style.css app.js ./
RUN useradd --create-home --uid 10001 timetable
USER timetable
ENV PORT=10000
EXPOSE 10000
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-10000} --workers 2 --threads 2 --timeout 30 web:app"]
