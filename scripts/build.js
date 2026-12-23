/**
 * Builds every edition into dist/<browser>/ and zips each one for its store.
 * The version comes from the Chrome manifest, the only place to change it.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ICONS = ['icon16.png', 'icon48.png', 'icon128.png'];
const LITE = [
  'workspaces.js', 'sites.js', 'fill.js', 'prompts.js', 'prompt-list.js', 'sidepanel.css', ...ICONS,
  'lite/host.js', 'lite/auto-fill.js', 'lite/ai-prompt.js', 'lite/background.js',
  'lite/launcher.html', 'lite/launcher.css', 'lite/launcher.js',
];

const EDITIONS = {
  chrome: {
    manifest: 'manifest.json',
    files: [
      'background.js', 'psl.js', 'frame-rules.js', 'workspaces.js', 'sites.js',
      'fill.js', 'panel-fill.js', 'prompts.js', 'prompt-list.js', 'sidepanel.html', 'sidepanel.css', 'sidepanel.js',
      'onboarding.html', 'onboarding.js', ...ICONS,
    ],
  },
  firefox: { manifest: 'lite/manifest.firefox.json', files: LITE },
  safari: { manifest: 'lite/manifest.safari.json', files: LITE },
};

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const { version } = readJson('manifest.json');

fs.rmSync(DIST, { recursive: true, force: true });
for (const [name, { manifest, files }] of Object.entries(EDITIONS)) {
  const out = path.join(DIST, name);
  fs.mkdirSync(out, { recursive: true });
  for (const file of files) fs.copyFileSync(path.join(ROOT, file), path.join(out, path.basename(file)));
  const { manifest_version, name: title, ...rest } = readJson(manifest);
  fs.writeFileSync(
    path.join(out, 'manifest.json'),
    JSON.stringify({ manifest_version, name: title, ...rest, version }, null, 2) + '\n',
  );
  const zip = `ai-sidekick-${name}-${version}.zip`;
  execFileSync('zip', ['-q', '-r', '-X', path.join('..', zip), '.'], { cwd: out });
  console.log(`dist/${zip}`);
}
