#!/bin/bash
set -euo pipefail
mkdir -p Oskyn-Builder/app
cp desktop/portable/{package*.json,BUILD.cmd,build.mjs,LASI-MANI.txt} Oskyn-Builder/
cp desktop/{main,preload,font-resolver}.cjs desktop/portable/oskyn.ico oskyn.html LICENSE THIRD-PARTY.md CREDITS.md Oskyn-Builder/app/
cp -r licenses Oskyn-Builder/app/
cp source/src/vendor/opentype.min.js Oskyn-Builder/app/opentype.cjs
sed -i "s/title:'oskyn',/title:'oskyn',icon:path.join(__dirname,'oskyn.ico'),/" Oskyn-Builder/app/main.cjs
echo '{"name":"oskyn","version":"1.0.4","main":"main.cjs"}' > Oskyn-Builder/app/package.json
zip -qr Oskyn-Builder.zip Oskyn-Builder
(cd Oskyn-Builder && npm ci --ignore-scripts && node build.mjs)
mv Oskyn-Builder/Oskyn-Windows-x64 .
cp Oskyn-Builder/LASI-MANI.txt Oskyn-Windows-x64/
zip -qr Oskyn-Windows-x64.zip Oskyn-Windows-x64
curl -fsSL --retry 3 https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-linux-x64.zip -o linux.zip
echo 'fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3  linux.zip'|sha256sum -c -
unzip -q linux.zip -d Oskyn-Linux-x64 -x resources/default_app.asar
mkdir -p Oskyn-Linux-x64/resources
cp -r Oskyn-Builder/app Oskyn-Linux-x64/resources/
cp desktop/portable/oskyn.png Oskyn-Linux-x64/resources/app/
cp desktop/portable/README.txt Oskyn-Linux-x64/
mv Oskyn-Linux-x64/electron Oskyn-Linux-x64/oskyn
mv Oskyn-Linux-x64/LICENSE Oskyn-Linux-x64/LICENSE.electron.txt
sed -i 's/oskyn.ico/oskyn.png/g' Oskyn-Linux-x64/resources/app/main.cjs
chmod 755 Oskyn-Linux-x64/{oskyn,chrome-sandbox,chrome_crashpad_handler}
tar -czf Oskyn-Linux-x64.tar.gz Oskyn-Linux-x64
sha256sum Oskyn-*.zip Oskyn-*.tar.gz > SHA256SUMS
