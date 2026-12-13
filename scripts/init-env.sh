#!/bin/sh
# For a fresh Compose database only. Never replace an existing configuration.
set -euC
cd "$(dirname "$0")/.."
umask 077
password=$(openssl rand -hex 32)
while IFS= read -r line; do
    if [ "$line" = "POSTGRES_PASSWORD=" ]; then
        line="POSTGRES_PASSWORD=$password"
    fi
    printf '%s\n' "$line"
done < .env.example > .env
