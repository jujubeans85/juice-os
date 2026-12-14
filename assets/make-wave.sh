set -eu
bin=$(mktemp)
trap 'rm -f "$bin"' EXIT
g++ -O3 assets/wave.cpp -o "$bin"
"$bin" | convert -size 2592x1728 -depth 8 rgb:- -quality 94 docs/pulse.webp
