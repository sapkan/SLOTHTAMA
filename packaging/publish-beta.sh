#!/usr/bin/env bash
# Copyright (c) 2026 sapkan. All rights reserved.
# Called only by the manual, beta-only job after all native launch checks.
set -euo pipefail
[[ "$GITHUB_REF" == refs/heads/main && "$GITHUB_EVENT_NAME" == workflow_dispatch ]]
version=$(node -p 'require("./package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+-beta\.[0-9]+$ ]]
tag="v$version"
title="Slothy! $tag (unsigned beta)"
[[ "$(gh api "repos/$GH_REPO/commits/main" --jq .sha)" == "$GITHUB_SHA" ]]
[[ "$(gh api "repos/$GH_REPO/git/matching-refs/tags/$tag" --jq 'length')" == 0 ]]
if gh release view "$tag" >/dev/null 2>&1; then
  echo 'The release already exists. No files were changed.' >&2
  exit 1
fi

cd candidate
assets=("Slothy-$version-win-x64.exe" "Slothy-$version-mac-universal.dmg" "Slothy-$version-linux-x64.AppImage")
for file in "${assets[@]}"; do
  [[ -s "$file" && -f "$file" && ! -L "$file" ]]
done
sha256sum "${assets[@]}" > SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
assets+=(SHA256SUMS.txt)
gh release create "$tag" "${assets[@]}" --draft --prerelease --latest=false \
  --title "$title" --target "$GITHUB_SHA" --notes-file ../packaging/beta-notes.md
draft=$(gh api "repos/$GH_REPO/releases" | jq -er --arg tag "$tag" --arg sha "$GITHUB_SHA" --arg title "$title" \
  '.[] | select(.tag_name == $tag and .name == $title and .draft and .prerelease and .target_commitish == $sha and (.assets|length) == 4) | .id')
metadata=$(gh api "repos/$GH_REPO/releases/$draft/assets")
for file in "${assets[@]}"; do
  hash=$(sha256sum "$file" | cut -d' ' -f1)
  bytes=$(stat -c %s "$file")
  jq -e --arg name "$file" --arg digest "sha256:$hash" --argjson size "$bytes" \
    'any(.[]; .name == $name and .state == "uploaded" and .size == $size and .digest == $digest)' \
    <<< "$metadata" >/dev/null
  echo "$hash  $file"
done
gh release edit "$tag" --draft=false --prerelease --latest=false
gh api "repos/$GH_REPO/releases/$draft" | jq -er 'select(.prerelease and (.draft|not)) | .html_url'
