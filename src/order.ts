export type Compare = (a: string, b: string) => number;

const collator = new Intl.Collator('en');

const toRegExp = (pattern: string) =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`);

/** Returns the position of a name in a list of patterns, where an exact match wins over a wildcard. */
function createFinder(patterns: readonly string[]): (name: string) => number {
  const exact = new Map(patterns.map((pattern, index) => [pattern, index]));
  const wildcards = patterns.flatMap((pattern, index) =>
    pattern.includes('*') ? [{ index, regExp: toRegExp(pattern) }] : [],
  );

  return (name) =>
    exact.get(name) ?? wildcards.find(({ regExp }) => regExp.test(name))?.index ?? -1;
}

/** Sorts names alphabetically, except for the ones that go first or last. */
export function createCompare(first: readonly string[], last: readonly string[]): Compare {
  const findFirst = createFinder(first);
  const findLast = createFinder(last);
  const ranks = new Map<string, number>();

  // Negative for the first names, zero for the others, positive for the last ones
  const rank = (name: string): number => {
    let value = ranks.get(name);
    if (value === undefined) {
      const position = findFirst(name);
      value = position === -1 ? findLast(name) + 1 : position - first.length;
      ranks.set(name, value);
    }
    return value;
  };

  return (a, b) => rank(a) - rank(b) || collator.compare(a, b);
}
