import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';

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

// The functions below take a map of release tags to commits. Tags from the
// Electron app can have four parts. Skip them.
function released(commits) {
  return [...commits.keys()]
    .map((tag) => tag.replace('desktop-v', ''))
    .filter((version) => /^\d+\.\d+\.\d+(-testing\.\d+)?$/.test(version));
}

function latestStable(commits) {
  return released(commits)
    .filter((version) => !version.includes('-'))
    .reduce((a, b) => (newer(b, a) ? b : a), '0.0.0');
}

// Testing builds lead up to the version in package.json or, once that has
// shipped, to the next patch. Releases never need a version bump commit.
export function testingVersion(base, commits) {
  const stable = latestStable(commits);
  const [major, minor, patch] = parts(stable);
  const target = newer(base, stable) ? base : `${major}.${minor}.${patch + 1}`;
  const last = released(commits)
    .filter((version) => version.startsWith(`${target}-testing.`))
    .reduce((n, version) => Math.max(n, parts(version)[3]), 0);
  const version = `${target}-testing.${last + 1}`;
  parts(version);
  return version;
}

export function promotedVersion(tag, commits) {
  const version = /^desktop-v(\d+\.\d+\.\d+)-testing\.\d+$/.exec(tag)?.[1];
  if (!version || !commits.has(tag)) {
    throw new Error(`${tag} is not a desktop testing release`);
  }
  const shipped = commits.get(`desktop-v${version}`);
  // The same commit means an earlier attempt at this release stopped midway.
  if (
    shipped
      ? shipped !== commits.get(tag)
      : !newer(version, latestStable(commits))
  ) {
    throw new Error(`Stable ${version} or newer already shipped`);
  }
  return version;
}

export function feeds(version) {
  return version.includes('-testing.')
    ? ['desktop-testing']
    : ['desktop-stable', 'desktop-testing'];
}

export function manifest(repo, version, dir) {
  const asset = (target, extension) => {
    const name = `sato-${target}-${version}.${extension}`;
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
      `Sato (${tag})`,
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
        `Sato (${feed})`,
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

function tagCommits() {
  const refs = execFileSync(
    'git',
    ['ls-remote', '--tags', 'origin', 'desktop-v*'],
    { encoding: 'utf8' }
  );
  // An annotated tag's commit follows it on a line ending in ^{}.
  const lines = refs.matchAll(/^(\w+)\trefs\/tags\/(.+?)(?:\^\{\})?$/gm);
  return new Map([...lines].map(([, sha, tag]) => [tag, sha]));
}

async function plan(promote) {
  const commits = tagCommits();
  if (!promote) {
    return {
      version: testingVersion(pkg.version, commits),
      sha: process.env.GITHUB_SHA,
    };
  }
  if (process.env.GITHUB_REF !== 'refs/heads/develop') {
    throw new Error('Run this workflow from develop');
  }
  const version = promotedVersion(promote, commits);
  // The tag is pushed before the release is published.
  if (!(await release(promote))) {
    throw new Error(`${promote} was tagged but never published`);
  }
  return { version, sha: commits.get(promote) };
}

if (import.meta.main) {
  if (process.argv[2] === 'publish') {
    const version = process.env.VERSION;
    await publish(`desktop-v${version}`, version);
  } else {
    const { version, sha } = await plan(process.env.PROMOTE);
    console.log(`Building ${version} from ${sha}`);
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `version=${version}\nsha=${sha}\n`
    );
  }
}
