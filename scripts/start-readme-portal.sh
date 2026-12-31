#!/usr/bin/env bash
# A throwaway server in memory for the README app pictures, with one invented account. CI only; it stops with the job.
# Usage: [HTTPS=1] scripts/start-readme-portal.sh PORT
set -euo pipefail
port="$1"; scheme=http; dir="$RUNNER_TEMP/readme-portal"; mkdir -p "$dir"
export CLIENT_USERNAME=sample CLIENT_DISPLAY_NAME="Sam Sample" ADMIN_USERNAME=readme-admin
CLIENT_PASSWORD="$(openssl rand -hex 12)"; ADMIN_PASSWORD="$(openssl rand -hex 16)"; export CLIENT_PASSWORD ADMIN_PASSWORD
echo "::add-mask::$CLIENT_PASSWORD"; echo "::add-mask::$ADMIN_PASSWORD"
if [ -n "${HTTPS:-}" ]; then
  scheme=https; store="$(openssl rand -hex 16)"; echo "::add-mask::$store"
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=README pictures test CA" -keyout "$dir/ca.key" -out "$dir/ca.pem" -addext "basicConstraints=critical,CA:TRUE" 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -subj "/CN=localhost" -keyout "$dir/site.key" -out "$dir/site.csr" 2>/dev/null
  printf 'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n' > "$dir/site.ext"
  openssl x509 -req -in "$dir/site.csr" -CA "$dir/ca.pem" -CAkey "$dir/ca.key" -CAcreateserial -days 30 -sha256 -extfile "$dir/site.ext" -out "$dir/site.pem" 2>/dev/null
  openssl pkcs12 -export -in "$dir/site.pem" -inkey "$dir/site.key" -certfile "$dir/ca.pem" -passout "pass:$store" -out "$dir/site.p12"
  export SERVER_SSL_KEY_STORE="$dir/site.p12" SERVER_SSL_KEY_STORE_PASSWORD="$store" SERVER_SSL_KEY_STORE_TYPE=PKCS12
fi
export SERVER_ADDRESS=127.0.0.1 SERVER_PORT="$port" APP_BASE_URL="$scheme://localhost:$port"
[ "$scheme" = http ] && export APP_BASE_URL="http://127.0.0.1:$port"
export SPRING_DATASOURCE_URL='jdbc:h2:mem:readme;DB_CLOSE_DELAY=-1' SPRING_DATASOURCE_USERNAME=sa SPRING_DATASOURCE_PASSWORD='' SPRING_DATASOURCE_DRIVER=org.h2.Driver
nohup java -jar portal/target/remote-portal-0.1.0.jar > "$dir/server.log" 2>&1 < /dev/null &
{ echo "SAMPLE_USER=$CLIENT_USERNAME"; echo "SAMPLE_PASSWORD=$CLIENT_PASSWORD"; } >> "$GITHUB_ENV"
trust=(); [ "$scheme" = https ] && trust=(--cacert "$dir/ca.pem")
for _ in $(seq 1 60); do
  if curl -fsS ${trust[@]+"${trust[@]}"} "$APP_BASE_URL/api/public/client-health" >/dev/null 2>&1; then
    curl -fsS ${trust[@]+"${trust[@]}"} --user "$CLIENT_USERNAME:$CLIENT_PASSWORD" "$APP_BASE_URL/api/client/bootstrap" >/dev/null; echo "The sample server is ready."; exit 0
  fi
  sleep 2
done
echo "::error::The sample server did not start"; exit 1
