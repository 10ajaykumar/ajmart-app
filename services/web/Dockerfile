# Stage 1: install, test and build the React app
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test && npm run build

# Stage 2: nginx serves the static files and proxies /api to the backend (runs as non-root)
FROM nginx:1.30-alpine
# Newest security fixes, then the changes nginx needs to run without root: it writes only to /tmp
# and to conf.d (the start script puts the filled-in template there).
RUN apk upgrade --no-cache \
 && sed -i -e '/^user /d' -e 's#^pid .*#pid /tmp/nginx.pid;#' \
    -e 's#^http {#http {\n    client_body_temp_path /tmp/client_temp;\n    proxy_temp_path /tmp/proxy_temp;\n    fastcgi_temp_path /tmp/fastcgi_temp;\n    uwsgi_temp_path /tmp/uwsgi_temp;\n    scgi_temp_path /tmp/scgi_temp;#' \
    /etc/nginx/nginx.conf \
 && chown -R nginx:nginx /etc/nginx/conf.d
ENV BACKEND_URL=http://backend:4000 BASE_PATH=/ APP_VERSION=local \
    NGINX_ENVSUBST_FILTER="^(BACKEND_URL|BASE_PATH|APP_VERSION|NGINX_LOCAL_RESOLVERS)$" NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY security-headers.conf /etc/nginx/security-headers.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
