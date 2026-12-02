FROM nginxinc/nginx-unprivileged:stable-alpine
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY app /usr/share/nginx/html
EXPOSE 8080
