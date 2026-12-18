#!/bin/sh
# Bundles src3d/thor3d.js + three.js into out/thor3d.js. Needs three@0.160.0 and esbuild in a node_modules
# folder: NODE_MODS=/path/to/node_modules sh tools/build3d.sh
set -e
NM=${NODE_MODS:-node_modules}
NODE_PATH=$NM "$NM/.bin/esbuild" src3d/thor3d.js --bundle --minify --format=iife --target=es2020 --outfile=out/thor3d.js
