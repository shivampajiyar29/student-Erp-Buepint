#!/bin/sh
set -eu
umask 077
mkdir -p .local
test ! -e .env || { echo 'Existing config preserved'; exit 1; }
openssl req -x509 -newkey rsa:3072 -nodes -days 30 -subj '/CN=lotus.localhost' -addext 'subjectAltName=DNS:lotus.localhost,DNS:river.localhost' -keyout .local/key.pem -out .local/cert.pem 2>/dev/null
cat >.env <<ENV
PG_ADMIN=$(openssl rand -hex 24)
PG_APP=$(openssl rand -hex 24)
CACHE_PASS=$(openssl rand -hex 24)
MASTER=$(openssl rand -hex 32)
STORE_ID=$(openssl rand -hex 10)
STORE_SECRET=$(openssl rand -hex 24)
STORE_ROOT=$(openssl rand -hex 24)
RUN_UID=$(id -u)
RUN_GID=$(id -g)
LOTUS=$(node -p 'crypto.randomUUID()')
RIVER=$(node -p 'crypto.randomUUID()')
ENV
