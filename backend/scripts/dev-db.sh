#!/usr/bin/env bash
# Local single-node MongoDB *replica set* for development (transactions need a replica set).
# Production uses MongoDB Atlas – this script is only for local work.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${DEV_DB_PORT:-27018}"
mkdir -p .data/db
if ! nc -z 127.0.0.1 "$PORT" 2>/dev/null; then nohup mongod --dbpath .data/db --port "$PORT" --bind_ip 127.0.0.1 --replSet rs0 --logpath .data/mongod.log >/dev/null 2>&1 & sleep 3; fi
node scripts/init-replset.js "$PORT"
echo "Local replica set ready: mongodb://127.0.0.1:$PORT/ladder_of_love?replicaSet=rs0"
