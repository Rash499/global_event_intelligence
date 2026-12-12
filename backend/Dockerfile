FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
RUN mkdir -p /app/data && \
    addgroup --system app && adduser --system --ingroup app app && \
    chown -R app:app /app
USER app
VOLUME ["/app/data"]
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"
# Forwarded headers are trusted only from explicitly configured peers; the
# empty default disables trust. Compose/private ingress should set
# TRUSTED_PROXY_IPS to the exact proxy IPs/CIDRs when a reverse proxy is used.
ENV TRUSTED_PROXY_IPS=""
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips \"${TRUSTED_PROXY_IPS:-}\""]
