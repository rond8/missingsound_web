/**
 * Renders the six square "new features" promo slides.
 *
 *   npm run slides:render
 *
 * Output: out/new-features/*.png (1080 x 1080)
 */
const {execSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SLIDES = [
  ['map', '01-musician-map.png'],
  ['chords', '02-chords-library.png'],
  ['charts', '03-song-charts.png'],
  ['favorites', '04-favorite-artists.png'],
  ['chat', '05-community-chat.png'],
  ['discover', '06-discover.png'],
];

const outDir = path.join('out', 'new-features');
const propsDir = path.join('out', 'props');
fs.mkdirSync(outDir, {recursive: true});
fs.mkdirSync(propsDir, {recursive: true});

for (const [featureId, file] of SLIDES) {
  const propsPath = path.join(propsDir, `${featureId}.json`);
  fs.writeFileSync(propsPath, JSON.stringify({featureId}));

  console.log(`\nRendering ${file}...`);
  execSync(
    `npx remotion still src/remotion/index.ts FeatureSlide "${path.join(outDir, file)}" --props="${propsPath}" --image-format=png --log=error`,
    {stdio: 'inherit'}
  );
}

console.log(`\nDone. Six slides written to ${outDir}`);
