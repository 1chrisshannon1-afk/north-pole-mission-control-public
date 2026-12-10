# Two stages: the first builds the site and bundles the service; the second carries only their
# output, so the image holds no source, no dev dependencies and no node_modules.
FROM node:22-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
# The `prepare` script installs git hooks, which a container has no use for.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && npm run build:service

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /src/dist ./dist
COPY --from=build /src/dist-server/server.js ./server.js
# The base image's unprivileged user.
USER node
# Cloud Run sets PORT; the service reads it (default 8080).
EXPOSE 8080
CMD ["node", "server.js"]
