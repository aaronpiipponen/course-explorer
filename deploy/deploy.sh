#!/usr/bin/env bash
# Deploy one admitted commit to this checkout's containers.
#
# Usage: deploy/deploy.sh <tested-commit> [--skip-artifacts]
# <tested-commit> must be the full lowercase commit SHA of this checkout's HEAD. The script prints
# that commit as deployed only after the body succeeds.
# --skip-artifacts leaves the current serving artifacts and their prune alone, for a change that
# touches neither the artifact build nor the data.
#
# The script admits the checkout before the body starts: the argument must be a full lowercase
# 40-hex commit, HEAD must equal it and `git status --porcelain` must be empty. A refused admission
# prints one line and starts no build, migration or container. The body then runs the checkout's own
# deploy verb inside the administration image. That sequence refuses while a stage is busy, builds
# the database and embedding images, starts those services, enrolls the served dataset, migrates it
# and builds its serving artifacts, upgrades the feedback application store, builds and starts the
# site and administration containers, a sender that already runs and the worker container on a
# same-machine host, proves both HTML shells and prunes the superseded artifact builds. A failure
# prints the deploy command's step line and its own content-free error and guidance.
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo "usage: deploy/deploy.sh <tested-commit> [--skip-artifacts]" >&2
  exit 2
fi
tested_commit="$1"
flag=()
if [[ $# -eq 2 ]]; then
  if [[ "$2" != "--skip-artifacts" ]]; then
    echo "usage: deploy/deploy.sh <tested-commit> [--skip-artifacts]" >&2
    exit 2
  fi
  flag=(--skip-artifacts)
fi
checkout="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ ! "$tested_commit" =~ ^[0-9a-f]{40}$ ]]; then
  echo "not deployed: invalid tested commit" >&2
  exit 2
fi
head_commit="$(git -C "$checkout" rev-parse HEAD)"
if [[ "$head_commit" != "$tested_commit" ]]; then
  echo "not deployed: checkout is not at tested commit" >&2
  exit 1
fi
if [[ -n "$(git -C "$checkout" status --porcelain)" ]]; then
  echo "not deployed: checkout is dirty" >&2
  exit 1
fi

"$checkout/scripts/self-host.sh" deploy ${flag[@]+"${flag[@]}"}

printf 'deployed %s\n' "$head_commit"
