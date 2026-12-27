FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 studio

COPY server.mjs openapi.yaml ./
COPY public ./public

USER studio
EXPOSE 8080
CMD ["node", "server.mjs"]
