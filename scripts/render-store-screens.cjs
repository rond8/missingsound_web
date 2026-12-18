/**
 * Renders the six 9:16 phone screenshots for the app store listing.
 *
 *   npm run screens:render
 *
 * Output: out/store-screens/*.png (1080 x 1920)
 */
const {execSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SCREENS = [
  ['map', '01-map.png'],
  ['chords', '02-chords.png'],
  ['charts', '03-charts.png'],
  ['favorites', '04-favorites.png'],
  ['chat', '05-chat.png'],
  ['discover', '06-discover.png'],
];

const outDir = path.join('out', 'store-screens');
const propsDir = path.join('out', 'props');
fs.mkdirSync(outDir, {recursive: true});
fs.mkdirSync(propsDir, {recursive: true});

for (const [screenId, file] of SCREENS) {
  const propsPath = path.join(propsDir, `screen-${screenId}.json`);
  fs.writeFileSync(propsPath, JSON.stringify({screenId}));

  console.log(`\nRendering ${file}...`);
  execSync(
    `npx remotion still src/remotion/index.ts PhoneShot "${path.join(outDir, file)}" --props="${propsPath}" --image-format=png --log=error`,
    {stdio: 'inherit'}
  );
}

console.log(`\nDone. Six 1080x1920 screenshots written to ${outDir}`);
