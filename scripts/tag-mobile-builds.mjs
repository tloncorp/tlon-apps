import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [, , profile, platform] = process.argv;
if (
  !['preview', 'production'].includes(profile) ||
  !['all', 'android', 'ios'].includes(platform)
) {
  throw new Error('Expected a mobile build profile and platform');
}

const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim();
const platforms = platform === 'all' ? ['android', 'ios'] : [platform];
const builds = JSON.parse(readFileSync(0, 'utf8'));
if (!Array.isArray(builds) || builds.length !== platforms.length) {
  throw new Error(
    `Expected one EAS build per platform: ${platforms.join(', ')}`
  );
}

const refs = platforms.map((os) => {
  const build = builds.find((result) => result?.platform === os.toUpperCase());
  if (
    !build ||
    build.status !== 'FINISHED' ||
    build.buildProfile !== profile ||
    build.gitCommitHash !== commit
  ) {
    throw new Error(`Expected a finished ${os} ${profile} build for ${commit}`);
  }
  if (
    typeof build.appBuildVersion !== 'string' ||
    !/^[0-9]+$/.test(build.appBuildVersion)
  ) {
    throw new Error(`Invalid appBuildVersion for ${os} build ${build.id}`);
  }

  const tag = `${os}-${profile}-${build.appBuildVersion}`;
  console.log(`EAS build ${build.id} -> ${tag} at ${commit}`);
  return `${commit}:refs/tags/${tag}`;
});

// Git accepts identical retries and rejects conflicting tags as one transaction.
execFileSync('git', ['push', '--atomic', 'origin', ...refs], {
  stdio: 'inherit',
});
