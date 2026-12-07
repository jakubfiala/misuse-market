#!/usr/bin/env bash
# Makes one QR code image per guest card from the CSV that Admin -> CMS -> Guest cards downloads.
# Files are named <username>.<format>, e.g. guest0001.svg, for print data merge.
#
# Usage: scripts/guest-card-qr.sh guest-cards.csv out-dir [svg|png]
# Needs qrencode (zypper/apt/brew install qrencode).
set -euo pipefail

csv=${1:?usage: $0 guest-cards.csv out-dir [svg|png]}
out=${2:?usage: $0 guest-cards.csv out-dir [svg|png]}
format=${3:-svg}

command -v qrencode >/dev/null || { echo "qrencode is required: install it with your package manager" >&2; exit 1; }
case $format in
  svg) type=SVG ;;
  png) type=PNG ;;
  *) echo "format must be svg or png" >&2; exit 1 ;;
esac

mkdir -p "$out"
count=0
while IFS=, read -r username code url; do
  [[ $username == username ]] && continue # header
  if [[ ! $username =~ ^[a-z0-9]+$ || ! $code =~ ^[a-z0-9]+$ || $url != http*"/onboard?id=$code" ]]; then
    echo "skipping malformed row: $username" >&2
    continue
  fi
  # Level M error correction survives small print smudges; -s sets PNG pixels per module.
  qrencode -t "$type" -l M -m 2 -s 12 -o "$out/$username.$format" "$url"
  count=$((count + 1))
done < "$csv"
echo "Wrote $count QR codes to $out"
