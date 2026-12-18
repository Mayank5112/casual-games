#!/bin/sh
# Build, syntax-check and deploy Mayank Enterprise to the VM (ssh alias: oracle).
set -e
cd "$(dirname "$0")"
python enterprise/build.py
node --check enterprise/dist/check.js
scp -q enterprise/dist/enterprise.html oracle:/tmp/enterprise.html
ssh -o BatchMode=yes oracle 'sudo -n install -m 644 /tmp/enterprise.html /var/www/html/enterprise.html'
echo deployed
