FROM python:3.11-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends g++ && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN python -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir setuptools -r requirements.txt
COPY engine.cpp setup.py ./
RUN /opt/venv/bin/python setup.py build_ext --inplace

FROM python:3.11-slim
WORKDIR /app
ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY --from=build /opt/venv /opt/venv
COPY --from=build /app/viva_engine*.so ./
COPY manage.py .
COPY viva/ viva/
RUN python -c "import viva_engine, tree_sitter_cpp, tree_sitter_python, tree_sitter_java, tree_sitter_javascript"
USER 10001
CMD ["sh","-c","python manage.py migrate --noinput && exec gunicorn viva.wsgi:application --bind 0.0.0.0:${PORT:-8000} --workers 2 --threads 2 --timeout 75"]
