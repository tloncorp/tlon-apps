import type { BotTaskWorkspace, VirtualBots } from '@tloncorp/api';
import { da, render, tryParse } from '@urbit/aura';

type Source = VirtualBots['sources'][number];

export function formatBotTimestamp(value: string) {
  const parsed = tryParse('da', value);
  if (parsed === null) return value;
  const date = new Date(da.toUnix(parsed));
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : value;
}

const decimal = (value: string) =>
  /^[0-9]+$/.test(value) ? BigInt(value) : tryParse('ud', value);

function postTime(raw: string) {
  if (!raw || raw.length > 80) return null;
  const date = decimal(raw) ?? tryParse('da', raw);
  if (date === null || date <= 0n || date >= 1n << 128n) return null;
  const stamp = render('da', date);
  return !raw.startsWith('~') || raw === stamp ? stamp : null;
}

// Parse a copied Tlon citation, Messenger link or exact grant locally. Never
// fetch the pasted URL. Only a current directory entry can become a grant.
export function itemGrant(directory: Source[], input: string): Source | null {
  if (!input || input.length > 4096) return null;
  let path: string;
  try {
    path = decodeURIComponent(input.trim().split(/[?#]/, 1)[0]).replace(
      /\/$/,
      ''
    );
  } catch {
    return null;
  }
  for (const source of directory) {
    const key = `/${source.id}/`;
    const index = `/${path}`.lastIndexOf(key);
    if (index < 0) continue;
    const suffix = `/${path}`.slice(index + key.length);
    const note = source.kind === 'notes';
    const file = source.kind === 'buckets';
    if (!suffix || suffix.length > 180) return null;
    if (note || file) {
      const prefix = note ? 'note/' : 'bucket/file/';
      const raw = suffix.startsWith(prefix)
        ? suffix.slice(prefix.length)
        : suffix;
      if (!raw || raw.length > 80 || raw.includes('/')) return null;
      const number = decimal(raw);
      if (number === null) return null;
      return {
        id: `${source.id}/${render('ud', number)}`,
        title: source.title || source.id,
        kind: `${note ? 'Note' : 'File'} ${number}`,
      };
    }
    // /msg/<post>/<reply> is a citation. The thread screen uses
    // /post/<author>/<post>. A reply grant must retain its parent ID.
    const raw = suffix.replace(/^(?:msg\/|post\/~[a-z-]+\/)/, '');
    const parts = raw.split('/');
    if (parts.length > 2) return null;
    const stamps = parts.map(postTime);
    const last = stamps.at(-1);
    if (!last || !stamps[0]) return null;
    const exact = stamps.join('/');
    if (exact.length > 160) return null;
    return {
      id: `${source.id}/${exact}`,
      title: source.title || source.id,
      kind: `${parts.length === 2 ? 'Reply' : 'Message'} · ${formatBotTimestamp(last)}`,
    };
  }
  return null;
}

export function chatTitle(sources: Source[], id: string) {
  const source = sources.find((s) => s.id === id);
  return [source?.workspace, source?.title].filter(Boolean).join(' · ') || id;
}

export function taskDestination(
  sources: Source[],
  { id, threadId }: BotTaskWorkspace
) {
  const title = chatTitle(sources, id);
  if (!threadId) return title;
  const sent = tryParse('ud', threadId);
  return sent === null
    ? `${title} · Thread`
    : `${title} · Thread ${formatBotTimestamp(render('da', sent))}`;
}

// Copied replies target their parent. Check the chat's current
// enrollment before offering a thread, even for well-formed links.
export function taskDestinations(
  sources: Source[],
  slots: BotTaskWorkspace[],
  query: string
) {
  const q = query.trim().toLowerCase();
  const refs = slots.map(({ id }) => ({
    id,
    title: chatTitle(sources, id),
    kind: 'chat',
  }));
  const match = itemGrant(refs, query);
  return slots.flatMap<BotTaskWorkspace & { title: string; subtitle: string }>(
    ({ id, since }, i) => {
      const { title } = refs[i];
      if (!match) {
        if (q && !`${title} ${id}`.toLowerCase().includes(q)) return [];
        return [{ id, since, title, subtitle: id }];
      }
      if (!match.id.startsWith(`${id}/`)) return [];
      const raw = match.id.slice(id.length + 1).split('/')[0];
      const stamp = tryParse('da', raw);
      const cutoff = tryParse('da', since);
      if (stamp === null || cutoff === null || stamp <= cutoff) return [];
      return [
        {
          id,
          since,
          title,
          threadId: render('ud', stamp),
          subtitle: `Thread · ${formatBotTimestamp(raw)}`,
        },
      ];
    }
  );
}
