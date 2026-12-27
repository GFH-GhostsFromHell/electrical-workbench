FROM wordpress:php8.3-apache
COPY render/staging.conf /etc/apache2/conf-available/ewb-staging.conf
COPY render/entrypoint.sh /usr/local/bin/ewb-entrypoint
COPY render/gate.conf /etc/apache2/ewb-gate.conf
COPY render/gate.html /usr/local/share/ewb/gate/index.html
COPY render/ewb-backup render/ewb-restore /usr/local/bin/
COPY render/health.php /usr/local/share/ewb/health.php
COPY staging/upload-limits.ini /usr/local/etc/php/conf.d/zz-ewb-upload.ini
COPY --chown=www-data:www-data themes/electrical-workbench-savoy /usr/src/wordpress/wp-content/themes/electrical-workbench-savoy
COPY --chown=www-data:www-data plugins/ewb-technical-library /usr/src/wordpress/wp-content/plugins/ewb-technical-library
RUN apt-get update && apt-get install -y --no-install-recommends mariadb-client \
    && rm -rf /var/lib/apt/lists/* \
    && chmod 0755 /usr/local/bin/ewb-entrypoint /usr/local/bin/ewb-backup /usr/local/bin/ewb-restore \
    && a2enmod headers auth_form request session session_cookie session_crypto \
    && a2enconf ewb-staging \
    && echo build-check-only > /run/ewb-gate.key \
    && apache2ctl configtest \
    && apache2ctl -DEWB_PUBLIC -t \
    && rm /run/ewb-gate.key
ENTRYPOINT ["/usr/local/bin/ewb-entrypoint"]
CMD ["apache2-foreground"]
