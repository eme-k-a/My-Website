#!/usr/bin/env bash
# v1.3 pipeline: optimizes every public/models/**/*.glb in place, offline, with the glTF Transform
# CLI pinned in package.json devDependencies (@gltf-transform/cli 4.5.1, installed by npm ci; Emeka
# approved the dependency on 2026-12-10). Run it after a Blender script (assets-src/blender/*.py)
# exports a model, then commit the result: npm run models:optimize
#
# Steps, all readable by three's GLTFLoader with no extra decoder:
#   dedup     merge identical accessors and meshes
#   quantize  KHR_mesh_quantization: positions 14 bits (int16), normals 8 bits (int8), UVs 12 bits
#             (uint16). Positions are normalized per mesh and the scale and offset go on the
#             mesh's node, so runtime code reads the geometry through sceneGeometry(mesh) or uses
#             the node transform (src/museum/exhibits/_kit/gltf.ts).
#   reorder   vertex and index order for the GPU vertex cache; also shrinks the gzipped file
#   prune     drop anything no longer referenced
# Nothing here needs a runtime decoder: no Draco, meshopt compression or KTX2 (they need
# WebAssembly, and the self-only CSP has no 'wasm-unsafe-eval'). The AO textures are untouched.
#
# A file that already requires KHR_mesh_quantization is skipped (quantizing twice would compound
# the rounding); re-export it from Blender first. Every result is then read back with
# scripts/experiments/check-glb.mjs, which fails on anything three's loader cannot parse alone.
#
# Usage: scripts/experiments/optimize-models.sh [--dry-run] [file.glb ...]
#   With no files, every public/models/**/*.glb. --dry-run writes to a temp folder and only
#   prints the size change.
set -euo pipefail

# The locally installed binary only: never a download at run time.
GLTF_TRANSFORM="$(dirname "$0")/../../node_modules/.bin/gltf-transform"
if [ ! -x "$GLTF_TRANSFORM" ]; then
  echo "optimize-models: run npm ci first (@gltf-transform/cli is a dev dependency)" >&2
  exit 1
fi
POSITION_BITS=14
NORMAL_BITS=8
TEXCOORD_BITS=12

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"

dry_run=0
files=()
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=1 ;;
    -h | --help)
      sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) files+=("$arg") ;;
  esac
done
if [ "${#files[@]}" -eq 0 ]; then
  while IFS= read -r f; do files+=("$f"); done < <(find public/models -name '*.glb' | sort)
fi
if [ "${#files[@]}" -eq 0 ]; then
  echo 'optimize-models: no .glb files found'
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

gt() {
  # The CLI prints progress on stderr; keep it out unless a step fails.
  if ! "$GLTF_TRANSFORM" "$@" >"$work/log" 2>&1; then
    cat "$work/log" >&2
    echo "optimize-models: gltf-transform $1 failed" >&2
    exit 1
  fi
}

gz() { gzip -9c "$1" | wc -c | tr -d ' '; }

checked=()
for file in "${files[@]}"; do
  if grep -q 'KHR_mesh_quantization' "$file"; then
    echo "skip $file (already quantized; re-export it from Blender to optimize again)"
    continue
  fi
  base="$work/$(basename "$file" .glb)"
  gt dedup "$file" "$base.1.glb"
  gt quantize "$base.1.glb" "$base.2.glb" \
    --quantize-position "$POSITION_BITS" \
    --quantize-normal "$NORMAL_BITS" \
    --quantize-texcoord "$TEXCOORD_BITS" \
    --vertex-layout separate
  gt reorder "$base.2.glb" "$base.3.glb" --vertex-layout separate
  gt prune "$base.3.glb" "$base.out.glb" --vertex-layout separate
  before="$(wc -c <"$file" | tr -d ' ')"
  after="$(wc -c <"$base.out.glb" | tr -d ' ')"
  printf '%s: %s -> %s bytes (gzip %s -> %s)\n' \
    "$file" "$before" "$after" "$(gz "$file")" "$(gz "$base.out.glb")"
  if [ "$dry_run" -eq 1 ]; then
    checked+=("$base.out.glb")
  else
    cp "$base.out.glb" "$file"
    checked+=("$file")
  fi
done

if [ "${#checked[@]}" -gt 0 ]; then
  node scripts/experiments/check-glb.mjs "${checked[@]}" >"$work/check.json"
  echo "check-glb: three's GLTFLoader reads ${#checked[@]} file(s) with no extra decoder"
fi
