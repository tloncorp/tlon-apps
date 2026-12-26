import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';

import pkg from '../package.json' with { type: 'json' };

function parts(version) {
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-testing\.(0|[1-9]\d*))?$/.exec(
      version
    );
  if (!match) throw new Error(`Invalid desktop version ${version}`);
  // The stable build sorts after all testing builds of the same version.
  return match
    .slice(1)
    .map((part) => (part === undefined ? Infinity : Number(part)));
}

export function checkTag(tag, version) {
  parts(version);
  if (tag !== `desktop-v${version}`) {
    throw new Error(`Expected tag desktop-v${version}, got ${tag}`);
  }
}

export function newer(version, current) {
  const previous = parts(current);
  for (const [i, value] of parts(version).entries()) {
    if (value !== previous[i]) return value > previous[i];
  }
  return false;
}

export function feeds(version) {
  return version.includes('-testing.')
    ? ['desktop-testing']
    : ['desktop-stable', 'desktop-testing'];
}

export function manifest(repo, version, dir) {
  const asset = (target, extension) => {
    const name = `tlon-messenger-${target}-${version}.${extension}`;
    if (!statSync(`${dir}/${name}`).size)
      throw new Error(`Empty update artifact ${name}`);
    const signature = readFileSync(`${dir}/${name}.sig`, 'utf8').trim();
    if (!signature) throw new Error(`Missing signature for ${name}`);
    return {
      url: `https://github.com/${repo}/releases/download/desktop-v${version}/${name}`,
      signature,
    };
  };
  const mac = asset('mac-universal', 'app.tar.gz');
  return {
    version,
    platforms: {
      'darwin-aarch64': mac,
      'darwin-x86_64': mac,
      'windows-x86_64': asset('win-x64', 'exe'),
      'linux-x86_64': asset('linux', 'AppImage'),
    },
  };
}

function gh(...args) {
  return execFileSync('gh', ['release', ...args], { encoding: 'utf8' });
}

async function release(tag) {
  const response = await fetch(
    `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/releases/tags/${tag}`,
    {
      headers: { Authorization: `Bearer ${process.env.GH_TOKEN}` },
    }
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw new Error(`Reading ${tag} failed with HTTP ${response.status}`);
  return response.json();
}

function download(tag) {
  return JSON.parse(gh('download', tag, '--pattern', 'latest.json', '-O', '-'));
}

async function publish(tag, version) {
  const channels = feeds(version);
  const path = 'artifacts/latest.json';
  if (await release(tag)) {
    // A retry after a feed update failed must use the signatures that were
    // published with the actual installers. Rebuilding can change them.
    const existing = download(tag);
    checkTag(tag, existing.version);
    writeFileSync(path, JSON.stringify(existing));
  } else {
    writeFileSync(
      path,
      JSON.stringify(
        manifest(process.env.GITHUB_REPOSITORY, version, 'artifacts')
      )
    );
    const files = readdirSync('artifacts').map((name) => `artifacts/${name}`);
    gh(
      'create',
      tag,
      ...files,
      '--verify-tag',
      '--generate-notes',
      '--title',
      `Tlon Messenger (${tag})`,
      '--latest=false',
      `--prerelease=${!channels.includes('desktop-stable')}`
    );
  }

  for (const feed of channels) {
    const current = await release(feed);
    if (!current) {
      gh(
        'create',
        feed,
        path,
        '--title',
        `Tlon Messenger (${feed})`,
        '--notes',
        'Desktop update manifest',
        '--prerelease',
        '--latest=false'
      );
    } else {
      if (
        current.assets.some((asset) => asset.name === 'latest.json') &&
        !newer(version, download(feed).version)
      ) {
        console.log(`${feed} already contains ${version} or newer`);
        continue;
      }
      gh('upload', feed, path, '--clobber');
    }
    console.log(`Updated ${feed} to ${version}`);
  }
}

if (import.meta.main) {
  const tag = process.env.GITHUB_REF_NAME;
  checkTag(tag, pkg.version);
  if (process.argv[2] === 'publish') await publish(tag, pkg.version);
  else console.log(pkg.version);
}
