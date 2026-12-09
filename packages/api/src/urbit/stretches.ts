import type { Story } from './channel';

// %stretches wire types (desk/sur/stretches.hoon, lib/stretches-json.hoon).
// Times are @da text.

export interface StretchesMessageKey {
  id: string;
  time: string;
}

export interface StretchesStream {
  channel: string;
  parent: StretchesMessageKey | null;
}

export interface Stretch {
  stream: StretchesStream;
  group: string;
  first: StretchesMessageKey;
  last: StretchesMessageKey;
  count: number;
  authors: string[];
  start: string;
  end: string;
  preview: Story;
}

export type StretchesItem =
  | { stretch: Stretch }
  | {
      mention: {
        key: StretchesMessageKey;
        stream: StretchesStream;
        group: string;
        content: Story;
      };
    };

/** %stretches-items-1: items, each with when it was filed. */
export type StretchesFiled = { at: string; item: StretchesItem }[];

/** %stretches-update-1 */
export type StretchesUpdate =
  | { open: { at: string; stretch: Stretch } }
  | { close: { at: string; item: StretchesItem } }
  | { ready: null };
