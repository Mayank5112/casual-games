#!/bin/sh
# The server deploys GitHub's main branch by itself within a minute (ops/autodeploy.sh).
# Run this after a push or merge to deploy right away instead of waiting. ssh alias: oracle.
set -e
ssh -o BatchMode=yes oracle 'sudo -n systemctl start casual-games-deploy && sudo -n journalctl -u casual-games-deploy -n 5 --no-pager -o cat'
