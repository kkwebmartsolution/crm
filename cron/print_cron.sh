#!/usr/bin/env bash
# Run on the Ubuntu VPS from any directory. Prints configuration; changes nothing.
set -euo pipefail
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
php_bin="$(command -v php)"
if [[ "$project_dir" == *"'"* || "$project_dir" == *'%'* || "$project_dir" == *$'\n'* ]]; then
    echo 'Use a deployment path without quotes, percent signs or newlines.' >&2
    exit 1
fi
printf '%s\n' 'Install this line in the dedicated, non-root CRM service user crontab:'
printf '* * * * * /usr/bin/flock -n /var/lib/kkwebmart-crm/followup.lock %s %s >> /var/log/kkwebmart-crm/followup.log 2>&1\n' "\"$php_bin\"" "\"$project_dir/cron/followup_reminder.php\""
