export const canCorrectWord = (word: string) => /^[a-z]{5,11}$/.test(word);

// Like +one-edit in desk/lib/search.hoon. Only compare whole words, never
// apply spelling corrections to a substring of an identifier or a mention.
export function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

export const splitSearchWords = (text: string) =>
  text.split(/[^a-z0-9_~'@\u0080-\uffff-]+/);
export const isCorrectionCandidate = (token: string) =>
  /^[a-z]{4,12}$/.test(token);

function matches(word: string, token: string) {
  return (
    word === token ||
    (canCorrectWord(word) &&
      isCorrectionCandidate(token) &&
      oneEdit(word, token))
  );
}

// Among existing matches, prefer "discussed inventory" and then
// "discussed the inventory" to "discussed the poster ... inventory".
// Only compare whole words within a single field. Never supply new hits.
export function wordPairRank(text: string, words: string[]) {
  const tokens = splitSearchWords(text.toLowerCase()).filter(Boolean);
  let rank = 0;
  for (let i = 1; i < tokens.length; i++) {
    if (!matches(words[1], tokens[i])) continue;
    if (matches(words[0], tokens[i - 1])) return 2;
    if (i > 1 && matches(words[0], tokens[i - 2])) rank = 1;
  }
  return rank;
}
