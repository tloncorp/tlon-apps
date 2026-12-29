// Keep the search vocabulary in the deferred chunk and omit unused skin variants.
declare const __TLON_EMOJI_TERMS__: Record<
  string,
  { name: string; keywords: string[] }
>;
export const searchTerms = __TLON_EMOJI_TERMS__;
