#!/usr/bin/env bash
# Convert the @fontsource woff2 files the app already uses into ttf so the
# offline SVG renderer can draw the PNG previews.
#
#   ./scripts/prepare-fonts.sh [output-dir]     # default: ./.fonts
#
# Only needed for `npm run build` PNG output. The SVG and JSON outputs — the
# ones that feed Figma — do not need fonts at all.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$HERE/.fonts}"
FRONTEND="$HERE/../../frontend/node_modules/@fontsource"
mkdir -p "$OUT"

if ! python3 -c "import fontTools" >/dev/null 2>&1; then
  echo "error: fonttools is required (pip install fonttools brotli)" >&2
  exit 1
fi
if [[ ! -d "$FRONTEND" ]]; then
  echo "error: run 'npm install' in frontend/ first (needs @fontsource/inter, @fontsource/ibm-plex-mono)" >&2
  exit 1
fi

python3 - "$FRONTEND" "$OUT" <<'PY'
import sys, os
from fontTools.ttLib import TTFont

src_root, out = sys.argv[1], sys.argv[2]
jobs = {
    "Inter": (("inter", "Inter"), (400, 500, 600, 700)),
    "ibm-plex-mono": (("ibm-plex-mono", "IBMPlexMono"), (400, 500, 600)),
}
for _dir, ((slug, family), weights) in jobs.items():
    for w in weights:
        src = os.path.join(src_root, slug, "files", f"{slug}-latin-{w}-normal.woff2")
        if not os.path.exists(src):
            print(f"missing {src}", file=sys.stderr)
            continue
        font = TTFont(src)
        font.flavor = None
        dest = os.path.join(out, f"{family}-{w}.ttf")
        font.save(dest)
        print(f"{os.path.basename(dest)}  {os.path.getsize(dest) // 1024}kB")
PY

echo "fonts written to $OUT"
