#!/usr/bin/env bash
# Inspect the entire Git index, including staged content edited again on disk.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [[ -z $(git ls-files --cached) ]]; then
    echo "The index is empty. Stage the intended files first." >&2
    exit 1
fi

snapshot=$(mktemp -d)
trap 'rm -rf "$snapshot"' EXIT
git checkout-index --all --prefix="$snapshot/"
ignored=$(git --work-tree="$snapshot" ls-files --cached --ignored --exclude-per-directory=.gitignore)
if [[ -n $ignored ]]; then
    echo "These paths are tracked despite repository ignore rules:" >&2
    echo "$ignored" >&2
    exit 1
fi

git ls-files -z | (
    cd "$snapshot"
    xargs -0 uvx --from detect-secrets==1.5.0 detect-secrets-hook --no-verify --
)
echo "No ignored files or potential secrets flagged in the Git index."

for identity in GIT_AUTHOR_IDENT GIT_COMMITTER_IDENT; do
    if [[ $(git var "$identity") != *'@users.noreply.github.com>'* ]]; then
        echo "Check $identity before a public commit. It does not use GitHub's no-reply domain." >&2
    fi
done
