# Stage 1: install dependencies, run the tests, then drop the test-only packages
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test && npm prune --omit=dev

# Stage 2: small runtime image, runs as a non-root user
FROM node:22-alpine
ENV NODE_ENV=production PORT=4000 IMAGE_STORAGE=local IMAGE_DIR=/data/images
WORKDIR /app
# Newest security fixes. npm is only needed to build, and its own packages often fail the Trivy scan.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
RUN mkdir -p /data/images && chown node /data/images
# AWS certificates for RDS in us-east-1. Used only when NODE_EXTRA_CA_CERTS points to this file.
ADD https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem /etc/ssl/rds/us-east-1-bundle.pem
RUN chmod 755 /etc/ssl/rds && chmod 644 /etc/ssl/rds/us-east-1-bundle.pem
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/src ./src
COPY --from=build /app/starter_images ./starter_images
USER node
EXPOSE 4000
VOLUME ["/data/images"]
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "src/server.js"]
