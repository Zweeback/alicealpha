#!/bin/sh
# Downloads the German GLaDOS Piper voice (de_DE-glados-medium, ~79 MB extracted).
# Original model: https://huggingface.co/systemofapwne/piper-de-glados
# sherpa-onnx package: k2-fsa/sherpa-onnx release "tts-models".
# Usage: sh tools/fetch_glados_piper.sh [target_dir]; then set ALICE_GLADOS_PIPER_DIR=<target_dir>/vits-piper-de_DE-glados-medium
# Integrity: the archive is downloaded to a file, checked against a pinned SHA-256 and
# only then extracted with member validation (no absolute paths, no "..", no links).
set -eu
TARGET="${1:-voices}"
URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-de_DE-glados-medium.tar.bz2"
SHA256="3d2cc9b157b21cfbec6a0d66bca080860e287293d74d07e2c03d107f1af61c30"
mkdir -p "$TARGET"
[ -f "$TARGET/vits-piper-de_DE-glados-medium/de_DE-glados-medium.onnx" ] && exit 0
ARCHIVE="$(mktemp "${TMPDIR:-/tmp}/glados-piper.XXXXXX")"
trap 'rm -f "$ARCHIVE"' EXIT INT TERM
curl -fsSL "$URL" -o "$ARCHIVE"
if command -v sha256sum >/dev/null 2>&1; then
  ACTUAL="$(sha256sum "$ARCHIVE" | cut -d ' ' -f 1)"
else
  ACTUAL="$(shasum -a 256 "$ARCHIVE" | cut -d ' ' -f 1)"
fi
if [ "$ACTUAL" != "$SHA256" ]; then
  echo "glados piper archive checksum mismatch: got $ACTUAL" >&2
  exit 1
fi
python3 - "$ARCHIVE" "$TARGET" <<'PY'
import os, sys, tarfile
archive, target = sys.argv[1], sys.argv[2]
root = os.path.realpath(target)
with tarfile.open(archive, "r:bz2") as tar:
    members = tar.getmembers()
    for m in members:
        name = m.name
        dest = os.path.realpath(os.path.join(root, name))
        if name.startswith("/") or ".." in name.replace("\\", "/").split("/") or not (dest == root or dest.startswith(root + os.sep)):
            sys.exit("unsafe archive member path: " + name)
        if not (m.isfile() or m.isdir()):
            sys.exit("unsafe archive member type (link/special): " + name)
    try:
        tar.extractall(root, members=members, filter="data")
    except TypeError:  # Python < 3.12 without extraction filters; members already validated above
        tar.extractall(root, members=members)
PY
