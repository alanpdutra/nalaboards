FROM node:22-bookworm-slim

WORKDIR /app

# better-sqlite3 may require native build tooling depending on platform/arch.
RUN apt-get update && apt-get install -y --no-install-recommends \
  python3 \
  make \
  g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY prisma ./prisma

RUN npm ci && npx prisma generate

COPY . .

EXPOSE 3016 5173
