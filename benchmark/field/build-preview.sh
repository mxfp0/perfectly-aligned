#!/bin/sh
# Reproduce the historical experiment against its frozen v4 sources.
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
archive=${1:-"$root/../history/v4-source.tgz"}
if [ ! -f "$archive" ]; then
  echo "Pass history/v4-source.tgz from the unpacked field evidence." >&2
  exit 1
fi
expected=2d02939de68c3f1abec910f830c63b8b58ba273e4db965ba777fa91382d37636
[ "$(shasum -a 256 < "$archive" | cut -d ' ' -f1)" = "$expected" ] || {
  echo "Unexpected v4 source archive" >&2
  exit 1
}
mkdir -p "$root/dist"
work=$(mktemp -d "$root/dist/preview.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
tar -xzf "$archive" -C "$work" src skills package.json tsconfig.json
mkdir "$work/test"
cd "$work"
ln -s ../../node_modules node_modules
patch -s -p1 < "$root/benchmark/field/preview.patch"
bun run check
bun test test/peers.test.ts
bun run package:skill
(
  cd skills
  # ZIP timestamps can change. Check the actual installed files.
  shasum -a 256 -c <<'HASHES'
dd9c6bcc41ef2dda18eea50adce5aac698ddcf31f70c569549e56fda00d49c14  perfectly-aligned/SKILL.md
58d397e280688cff74dae5385fabe968efe5c93247cf68e60c92fe2b78cbe076  perfectly-aligned/agents/openai.yaml
70b06550670e2d25f2e091937a51f60b0b0f62f6e17d4e3a17ec5c0b8641e31e  perfectly-aligned/scripts/measure.cjs
HASHES
)
cp dist/perfectly-aligned.zip "$root/dist/preview-rebuild.zip"
printf '%s\n' "$root/dist/preview-rebuild.zip"
