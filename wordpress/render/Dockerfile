FROM wordpress:php8.3-apache
COPY render/staging.conf /etc/apache2/conf-available/ewb-staging.conf
COPY render/entrypoint.sh /usr/local/bin/ewb-entrypoint
COPY render/health.php /usr/local/share/ewb/health.php
COPY staging/upload-limits.ini /usr/local/etc/php/conf.d/zz-ewb-upload.ini
COPY --chown=www-data:www-data themes/electrical-workbench-savoy /usr/src/wordpress/wp-content/themes/electrical-workbench-savoy
COPY --chown=www-data:www-data plugins/ewb-technical-library /usr/src/wordpress/wp-content/plugins/ewb-technical-library
RUN chmod 0755 /usr/local/bin/ewb-entrypoint \
    && a2enmod headers \
    && a2enconf ewb-staging \
    && apache2ctl configtest
ENTRYPOINT ["/usr/local/bin/ewb-entrypoint"]
CMD ["apache2-foreground"]
