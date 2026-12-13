#!/bin/sh
# Rebuilds vendor/three.min.js: three.js and the few addons the 3D renderer uses, in one
# minified ES module, so the game stays static files with no build step.
# Usage: scripts/vendor-three.sh   (needs node and network access to npm)
set -eu
THREE=0.187.0
ESBUILD=0.25.12
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$THREE" "esbuild@$ESBUILD"
cat > entry.js <<'JS'
export * from 'three';
export { Sky } from 'three/addons/objects/Sky.js';
export { Water } from 'three/addons/objects/Water.js';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
JS
npx esbuild entry.js --bundle --minify --format=esm --target=es2020 --legal-comments=none --outfile="$root/vendor/three.min.js"
cp node_modules/three/LICENSE "$root/vendor/LICENSE-three.txt"
echo "three $THREE" > "$root/vendor/VERSIONS.txt"
