/** What the order of an attribute depends on. */
export interface Sortable {
  name: string;
  /** Whether the attribute has no value, as in `<input disabled />`. */
  isShorthand: boolean;
}

/**
 * How to sort the attributes that do not go first or last:
 * - `alphabetical`: `x1`, `x10`, `x2`
 * - `natural`: like `alphabetical`, but numbers count as such: `x1`, `x2`, `x10`
 * - `none`: leave them in their order
 */
export type Order = 'alphabetical' | 'natural' | 'none';

export type Compare = (a: Sortable, b: Sortable) => number;
/** Creates the function that sorts the attributes of an element. */
export type GetCompare = (element: string) => Compare;

type Test = (item: Sortable) => boolean;

/** Names that stand for a group of attributes. */
const TOKENS: Record<string, Test> = {
  '<shorthand>': ({ isShorthand }) => isShorthand,
  '<callback>': ({ name }) => /^on[A-Z]/.test(name),
};

/** An attribute of some elements only, as in `img[src]`. */
const SELECTOR = /^([^[\]]+)\[([^[\]]+)\]$/;

interface Rule {
  position: number;
  isGroup: boolean;
  isForElement: boolean;
  test: Test;
}

const toRegExp = (pattern: string) =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`);

/** Creates a function that tells whether a name matches at least one pattern. */
export function createNameMatcher(patterns: readonly string[]): (name: string) => boolean {
  const regExps = patterns.map(toRegExp);
  return (name) => regExps.some((regExp) => regExp.test(name));
}

function createTest(pattern: string): Test {
  const token = Object.hasOwn(TOKENS, pattern) ? TOKENS[pattern] : undefined;
  if (token) return token;
  if (!pattern.includes('*')) return ({ name }) => name === pattern;
  const regExp = toRegExp(pattern);
  return ({ name }) => regExp.test(name);
}

/**
 * Selects the rules about an element, from the most specific, which wins over the others. Positions
 * are negative for the first attributes.
 */
function getRules(first: readonly string[], last: readonly string[], element: string): Rule[] {
  const toRules = (patterns: readonly string[], offset: number): Rule[] =>
    patterns.flatMap((pattern, index) => {
      const [, elementPattern, attribute = pattern] = SELECTOR.exec(pattern) ?? [];
      if (elementPattern && !toRegExp(elementPattern).test(element)) return [];
      return {
        position: index + offset,
        isGroup: attribute.includes('*') || Object.hasOwn(TOKENS, attribute),
        isForElement: elementPattern !== undefined,
        test: createTest(attribute),
      };
    });

  const rules = [...toRules(first, -first.length), ...toRules(last, 1)];
  return [
    ...rules.filter(({ isGroup, isForElement }) => !isGroup && isForElement),
    ...rules.filter(({ isGroup, isForElement }) => !isGroup && !isForElement),
    ...rules.filter(({ isGroup, isForElement }) => isGroup && isForElement),
    ...rules.filter(({ isGroup, isForElement }) => isGroup && !isForElement),
  ];
}

const COLLATORS = {
  alphabetical: new Intl.Collator('en'),
  natural: new Intl.Collator('en', { numeric: true }),
};

/** Sorts attributes in the given order, except for the ones that go first or last. */
export function createGetCompare(
  first: readonly string[],
  last: readonly string[],
  order: Order,
): GetCompare {
  const hasSelectors = [...first, ...last].some((pattern) => SELECTOR.test(pattern));
  const cache = new Map<string, Compare>();

  const createCompare = (element: string): Compare => {
    const rules = getRules(first, last, element);
    const ranks = new Map<string, number>();

    // Negative for the first attributes, zero for the others, positive for the last ones
    const rank = (item: Sortable): number => {
      const key = item.isShorthand ? item.name : `${item.name}=`;
      let value = ranks.get(key);
      if (value === undefined) {
        value = rules.find(({ test }) => test(item))?.position ?? 0;
        ranks.set(key, value);
      }
      return value;
    };

    return (a, b) =>
      rank(a) - rank(b) || (order === 'none' ? 0 : COLLATORS[order].compare(a.name, b.name));
  };

  return (element) => {
    // Without selectors, the order is the same for every element
    const key = hasSelectors ? element : '';
    let compare = cache.get(key);
    if (!compare) {
      compare = createCompare(key);
      cache.set(key, compare);
    }
    return compare;
  };
}
