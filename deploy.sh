#!/bin/sh
# Deploys what is on GitHub main to the server. Nothing deploys until you run this.
# ssh alias: oracle.
set -e
ssh -o BatchMode=yes oracle 'sudo -n systemctl start casual-games-deploy && sudo -n journalctl -u casual-games-deploy -n 5 --no-pager -o cat'
