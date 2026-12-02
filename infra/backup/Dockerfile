FROM alpine:3.22

# age >= 1.3 is required for post-quantum recipients (age1pq...), which age-keygen >= 1.4 creates by default.
# Alpine 3.22/3.23 still ship age 1.2.1, so install the official release binary, pinned by SHA-256.
ARG AGE_VERSION=1.3.2
# TARGETARCH is set by BuildKit; fall back to amd64 for the legacy builder.
ARG TARGETARCH
RUN set -eu; \
    TARGETARCH="${TARGETARCH:-amd64}"; \
    case "$TARGETARCH" in \
      amd64) sum=cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10 ;; \
      arm64) sum=6b8dc4333c53a5a57c9e5834e3a48f92605d7154014cd07269ff3327db5d37f4 ;; \
      *) echo "unsupported arch $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    wget -q -O /tmp/age.tgz "https://github.com/FiloSottile/age/releases/download/v${AGE_VERSION}/age-v${AGE_VERSION}-linux-${TARGETARCH}.tar.gz"; \
    echo "${sum}  /tmp/age.tgz" | sha256sum -c -; \
    tar -xzf /tmp/age.tgz -C /tmp; \
    install -m 0755 /tmp/age/age /tmp/age/age-keygen /tmp/age/age-plugin-pq /usr/local/bin/; \
    rm -rf /tmp/age /tmp/age.tgz

RUN apk add --no-cache postgresql17-client rclone curl tini bash
COPY backup.sh restore.sh entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/backup.sh /usr/local/bin/restore.sh /usr/local/bin/entrypoint.sh
ENTRYPOINT ["/sbin/tini", "--", "/usr/local/bin/entrypoint.sh"]
