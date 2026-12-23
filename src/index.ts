import {
  version,
  type Parser,
  type ParserOptions,
  type Plugin,
  type SupportOption,
} from 'prettier';

import { sortAttributes, type Dialect } from './sort-attributes.ts';

type MaybeLazyParser = Parser | (() => Parser | Promise<Parser>);

export interface JsxAttrSortOptions {
  /** Attributes to place first, in this order. `*` matches any characters, as in `data-*`. */
  jsxAttrSortFirst: string[];
  /** Attributes to place last, in this order. `*` matches any characters, as in `on*`. */
  jsxAttrSortLast: string[];
}

declare module 'prettier' {
  interface Options extends Partial<JsxAttrSortOptions> {}
}

export const options: Record<keyof JsxAttrSortOptions, SupportOption> = {
  jsxAttrSortFirst: {
    type: 'string',
    category: 'JSX',
    array: true,
    default: [{ value: ['key', 'ref'] }],
    description: 'Attributes to place first, in this order. "*" matches any characters.',
  },
  jsxAttrSortLast: {
    type: 'string',
    category: 'JSX',
    array: true,
    default: [{ value: [] }],
    description: 'Attributes to place last, in this order. "*" matches any characters.',
  },
};

// Prettier 3.7 is the first version that waits for `preprocess`
const [major = 0, minor = 0] = version.split('.').map(Number);
const canPreprocessAsync = major > 3 || (major === 3 && minor >= 7);

const TYPESCRIPT_WITHOUT_JSX = /\.[cm]?ts$/i;

/**
 * Prettier uses only the last plugin that defines a parser. Looking up the one before this plugin,
 * which can be Prettier itself, lets the other plugins do their work too.
 */
function findPreviousParser(
  name: string,
  { plugins }: ParserOptions<unknown>,
): MaybeLazyParser | undefined {
  const candidates = plugins.filter(
    (plugin): plugin is Plugin => typeof plugin === 'object' && 'parsers' in plugin,
  );
  const position = candidates.findLastIndex((plugin) => plugin.parsers === parsers);
  const previous = candidates
    .slice(0, Math.max(position, 0))
    .findLast((plugin) => plugin.parsers !== parsers && Object.hasOwn(plugin.parsers ?? {}, name));

  return previous?.parsers?.[name];
}

const load = (parser: MaybeLazyParser) => (typeof parser === 'function' ? parser() : parser);

function withSortedAttributes(name: string, dialect: Dialect, original: Parser): Parser {
  return {
    ...original,

    preprocess(text, parserOptions) {
      const sort = (code: string) =>
        dialect === 'typescript' && TYPESCRIPT_WITHOUT_JSX.test(parserOptions.filepath ?? '')
          ? code
          : sortAttributes(code, dialect, parserOptions as ParserOptions & JsxAttrSortOptions);

      const previous = findPreviousParser(name, parserOptions) ?? original;

      if (typeof previous === 'function') {
        if (!canPreprocessAsync) return sort(text);
        return (async () => {
          const parser = await previous();
          return sort((await parser.preprocess?.(text, parserOptions)) ?? text);
        })();
      }

      const result = previous.preprocess?.(text, parserOptions) ?? text;
      return typeof result === 'string' ? sort(result) : result.then(sort);
    },

    async parse(text, parserOptions) {
      const parser = await load(findPreviousParser(name, parserOptions) ?? original);
      return parser.parse(text, parserOptions);
    },
  };
}

const lazy =
  (
    name: string,
    dialect: Dialect,
    loadPlugin: () => Promise<{ parsers: Record<string, Parser> }>,
  ) =>
  async (): Promise<Parser> =>
    withSortedAttributes(name, dialect, (await loadPlugin()).parsers[name]!);

const babel = () => import('prettier/plugins/babel');
const acorn = () => import('prettier/plugins/acorn');

// Prettier loads its own parsers in the same way, but its types do not mention it
export const parsers = {
  acorn: lazy('acorn', 'flow', acorn),
  babel: lazy('babel', 'flow', babel),
  'babel-flow': lazy('babel-flow', 'flow', babel),
  'babel-ts': lazy('babel-ts', 'typescript', babel),
  espree: lazy('espree', 'flow', acorn),
  flow: lazy('flow', 'flow', () => import('prettier/plugins/flow')),
  meriyah: lazy('meriyah', 'flow', () => import('prettier/plugins/meriyah')),
  typescript: lazy('typescript', 'typescript', () => import('prettier/plugins/typescript')),
} as unknown as Record<string, Parser>;
