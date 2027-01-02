FROM mcr.microsoft.com/devcontainers/python:1-3.12-bookworm
# The speech worker has no Yarn dependency.
RUN rm -f /etc/apt/sources.list.d/yarn.list /etc/apt/sources.list.d/yarn.sources
COPY entrypoint.sh /usr/local/bin/flowt-entrypoint
ENTRYPOINT ["bash", "/usr/local/bin/flowt-entrypoint"]
CMD ["sleep", "infinity"]
