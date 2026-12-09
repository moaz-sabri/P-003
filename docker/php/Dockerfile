# Managed by Foundation (kit/full-stack/docker/php/Dockerfile) — do not edit in the project.
FROM php:8.2-fpm-alpine
RUN apk add --no-cache libwebp-dev libjpeg-turbo-dev libpng-dev sqlite-dev tzdata git unzip $PHPIZE_DEPS \
 && docker-php-ext-configure gd --with-webp --with-jpeg \
 && docker-php-ext-install -j"$(nproc)" gd pdo_mysql pdo_sqlite opcache exif \
 && pecl install redis && docker-php-ext-enable redis \
 && apk del $PHPIZE_DEPS
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/php/php.ini /usr/local/etc/php/conf.d/app.ini
COPY docker/php/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
WORKDIR /var/www/html
ENTRYPOINT ["/entrypoint.sh"]
CMD ["php-fpm"]
