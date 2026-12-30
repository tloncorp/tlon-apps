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

// Auto-submit can return the cached status from before EAS waited for the build.
function refreshPendingBuild(build) {
  if (!['NEW', 'IN_QUEUE', 'IN_PROGRESS'].includes(build.status)) {
    return build;
  }
  const result = JSON.parse(
    execFileSync('eas', ['build:view', build.id, '--json'], {
      encoding: 'utf8',
    })
  );
  if (result.id !== build.id) {
    throw new Error(`Expected EAS build ${build.id}, received ${result.id}`);
  }
  return result;
}

const refs = platforms.map((os) => {
  const receipt = builds.find(
    (result) => result?.platform === os.toUpperCase()
  );
  if (!receipt?.id) {
    throw new Error(`Missing EAS build ID for ${os}`);
  }
  const build = refreshPendingBuild(receipt);
  if (
    build.platform !== receipt.platform ||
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
