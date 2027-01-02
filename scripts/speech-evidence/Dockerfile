FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libgomp1 libstdc++6 && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/flowt-speech
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY install-models.sh ./
RUN sh install-models.sh
COPY serve.py ./
ENV FLOWT_SPEECH_HOST=0.0.0.0 \
    PORT=8080 \
    PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8080
CMD ["python", "serve.py"]
