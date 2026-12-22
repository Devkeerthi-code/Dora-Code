/** Finds near-identical submissions for a person to look at. It never changes a score. */
const shingles = (text: string) => {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return new Set(words.slice(0, -2).map((_, i) => words.slice(i, i + 3).join(" ")));
};
export function similarity(a: Set<string>, b: Set<string>) {
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  let same = 0;
  for (const s of small) if (big.has(s)) same++;
  const all = a.size + b.size - same;
  return all ? same / all : 0;
}
export function similarPairs(items: { id: string; text: string }[], threshold = 0.9): [string, string][] {
  // Short answers are often alike by chance.
  const sets = items.map((i) => ({ id: i.id, set: shingles(i.text) })).filter((i) => i.set.size >= 15).sort((a, b) => a.set.size - b.set.size);
  const pairs: [string, string][] = [];
  for (let i = 0; i < sets.length; i++)
    for (let j = i + 1; j < sets.length && sets[i].set.size >= sets[j].set.size * threshold; j++)
      if (similarity(sets[i].set, sets[j].set) > threshold) pairs.push([sets[i].id, sets[j].id]);
  return pairs;
}
