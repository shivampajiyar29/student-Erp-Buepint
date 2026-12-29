FROM node:24-bookworm-slim AS built
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit
COPY . .
RUN npm run build
ENV NODE_ENV=production
USER node
CMD ["node","dist/main.js"]

FROM built AS checks
USER root
RUN apt-get update && apt-get install -y --no-install-recommends chromium && rm -rf /var/lib/apt/lists/*
ENV CHROME=/usr/bin/chromium TEST_FIXTURES=yes
USER node
CMD ["sh","scripts/check-container.sh"]

FROM built AS portal
