/** What the order of an attribute depends on. */
export interface Sortable {
  name: string;
  /** Whether the attribute has no value, as in `<input disabled />`. */
  isShorthand: boolean;
}

export type Compare = (a: Sortable, b: Sortable) => number;

const SHORTHAND = '<shorthand>';

const collator = new Intl.Collator('en');

const toRegExp = (pattern: string) =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`);

/** Creates a function that tells whether a name matches at least one pattern. */
export function createNameMatcher(patterns: readonly string[]): (name: string) => boolean {
  const regExps = patterns.map(toRegExp);
  return (name) => regExps.some((regExp) => regExp.test(name));
}

/** Creates two functions that return the position of an attribute in a list, or -1. */
function createFinders(patterns: readonly string[]) {
  const exact = new Map(patterns.map((pattern, index) => [pattern, index]));
  const groups = patterns.flatMap((pattern, index) => {
    if (pattern === SHORTHAND) return [{ index, test: (item: Sortable) => item.isShorthand }];
    if (!pattern.includes('*')) return [];
    const regExp = toRegExp(pattern);
    return [{ index, test: (item: Sortable) => regExp.test(item.name) }];
  });

  return {
    findExact: (item: Sortable) => exact.get(item.name) ?? -1,
    findGroup: (item: Sortable) => groups.find(({ test }) => test(item))?.index ?? -1,
  };
}

/** Sorts attributes alphabetically, except for the ones that go first or last. */
export function createCompare(first: readonly string[], last: readonly string[]): Compare {
  const firstFinders = createFinders(first);
  const lastFinders = createFinders(last);
  const ranks = new Map<string, number>();

  // Negative for the first attributes, zero for the others, positive for the last ones
  const findRank = (item: Sortable): number => {
    for (const find of ['findExact', 'findGroup'] as const) {
      const firstPosition = firstFinders[find](item);
      if (firstPosition !== -1) return firstPosition - first.length;
      const lastPosition = lastFinders[find](item);
      if (lastPosition !== -1) return lastPosition + 1;
    }
    return 0;
  };

  const rank = (item: Sortable): number => {
    const key = item.isShorthand ? item.name : `${item.name}=`;
    let value = ranks.get(key);
    if (value === undefined) {
      value = findRank(item);
      ranks.set(key, value);
    }
    return value;
  };

  return (a, b) => rank(a) - rank(b) || collator.compare(a.name, b.name);
}
