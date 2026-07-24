FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY bots/shared/package.json bots/shared/package-lock.json ./bots/shared/
RUN npm ci --omit=dev --prefix bots/shared

COPY bots ./bots

USER node
