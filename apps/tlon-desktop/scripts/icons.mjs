import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const flower = readFileSync(
  '../tlon-mobile/ios/Landscape/AppIcon.icon/Assets/sato-flower.svg',
  'utf8'
);
const output = 'src-tauri/target/icons';
const source = join(output, 'sato.svg');
mkdirSync(output, { recursive: true });

// Match the iOS flower's 78% scale inside the desktop icon's white tile.
writeFileSync(
  source,
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <rect x="100" y="100" width="824" height="824" rx="178" fill="white"/>
    <g transform="translate(191 191) scale(0.627)">${flower}</g>
  </svg>`
);

const cli = fileURLToPath(import.meta.resolve('@tauri-apps/cli/tauri.js'));
function generate(destination, sizes = []) {
  execFileSync(
    process.execPath,
    [
      cli,
      'icon',
      source,
      '--output',
      destination,
      ...sizes.flatMap((size) => ['--png', String(size)]),
    ],
    { stdio: 'inherit' }
  );
}

generate(output);
copyFileSync(join(output, 'icon.icns'), 'resources/icons/mac/icon.icns');
copyFileSync(join(output, 'icon.ico'), 'resources/icons/win/icon.ico');
generate('resources/icons/png', [16, 24, 32, 48, 64, 128, 256, 512, 1024]);
