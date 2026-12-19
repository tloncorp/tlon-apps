// A one-shot local UI utility. No secrets are logged or passed as arguments.
import { execFileSync } from 'node:child_process';
export const base = 'http://127.0.0.1:18861';
const name = 'tlon-native-1217';
const docker = (...args) =>
  execFileSync('docker', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60000,
    encoding: 'utf-8',
  }).trim();
execFileSync(
  'python3',
  ['-B', '-c', 'from planet import isolated; isolated()'],
  {
    cwd: new URL('./', import.meta.url),
    env: { ...process.env, TLON_NATIVE_REHEARSAL: '0' },
    timeout: 30000,
  }
);
export async function signIn(ctx) {
  const password = docker(
    'exec',
    '-i',
    name,
    'bash',
    '/repo/native-demo/ship.sh',
    'login'
  );
  if (!/^[a-z-]+$/.test(password)) throw Error('Missing local login');
  const signIn = await ctx.request.post(base + '/~/login', {
    form: { password },
    maxRedirects: 0,
  });
  if (![200, 204, 302, 303, 307].includes(signIn.status()))
    throw Error('Local login failed');
}
