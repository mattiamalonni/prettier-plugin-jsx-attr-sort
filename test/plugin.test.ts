import * as hermes from '@prettier/plugin-hermes';
import * as oxc from '@prettier/plugin-oxc';
import * as sortImports from '@ianvs/prettier-plugin-sort-imports';
import { format, type Options, type Plugin } from 'prettier';
import * as tailwind from 'prettier-plugin-tailwindcss';
import { describe, expect, it } from 'vitest';

import * as plugin from '../src/index.ts';

const run = (code: string, options: Options = {}) =>
  format(code, { parser: 'typescript', plugins: [plugin], ...options });

const input = `const a = 1;

const b = <Foo<string> onClick={() => {
  // note
  run();
}} className="x" />;
`;

const expected = `const a = 1;

const b = (
  <Foo<string>
    className="x"
    onClick={() => {
      // note
      run();
    }}
  />
);
`;

describe('formatting', () => {
  it.each(['typescript', 'babel-ts'])('sorts with the %s parser and is stable', async (parser) => {
    const output = await run(input, { parser });
    expect(output).toBe(expected);
    expect(await run(output, { parser })).toBe(output);
  });

  it.each(['acorn', 'babel', 'babel-flow', 'babel-ts', 'espree', 'flow', 'meriyah', 'typescript'])(
    'supports the %s parser',
    async (parser) => {
      expect(await run('const a = <A b a />;', { parser })).toBe('const a = <A a b />;\n');
    },
  );

  it('leaves files without JSX alone', async () => {
    const code = 'const a = <T,>(x: T) => x;\n\nconst b = 1 < 2;\n';
    expect(await run(code)).toBe(code);
    expect(await run('const a = <string>b;\n', { filepath: 'a.ts' })).toBe(
      'const a = <string>b;\n',
    );
  });

  it('sorts code embedded in other languages', async () => {
    expect(await run('```jsx\n<A b a />\n```\n', { parser: 'markdown' })).toBe(
      '```jsx\n<A a b />\n```\n',
    );
  });

  it('reports syntax errors as Prettier does', async () => {
    const code = '<A b a';
    const error = await format(code, { parser: 'typescript' }).catch(String);
    await expect(run(code)).rejects.toThrow();
    expect(await run(code).catch(String)).toBe(error);
  });

  it('sorts the JSX of MDX files', async () => {
    const code = '# Title\n\n<A b a />\n\nText <B b a />\n';
    expect(await run(code, { parser: 'mdx' })).toContain('<A a b />');
  });

  it('moves comments, and is stable', async () => {
    const options = { jsxAttrSortComments: 'move' } as const;
    const output = await run('<A c b // b\n /* a */ a />;', options);
    expect(output).toBe('<A\n  /* a */ a\n  b // b\n  c\n/>;\n');
    expect(await run(output, options)).toBe(output);
  });

  it('reads the options', async () => {
    const options = { jsxAttrSortFirst: ['id'], jsxAttrSortLast: ['on*'] };
    expect(await run('<A z onClick key a id />;', options)).toBe('<A id a key z onClick />;\n');
    const natural = { jsxAttrSortOrder: 'natural' } as const;
    expect(await run('<A x10 x9 />;', natural)).toBe('<A x9 x10 />;\n');
    await expect(run('<A />;', { jsxAttrSortOrder: 'x' as never })).rejects.toThrow();
  });
});

describe('other plugins', () => {
  const code = `import b from "b";
import a from "./a";
import c from "c";

const x = <A id="x" className="p-4 flex" b="1" />;
`;
  const jsx = '<A b="1" className="flex p-4" id="x" />';

  it('sorts classes with the Tailwind plugin', async () => {
    const output = await run(code, { plugins: [tailwind as Plugin, plugin] });
    expect(output).toContain(jsx);
  });

  it('works after several plugins', async () => {
    const plugins = [sortImports as unknown as Plugin, tailwind as Plugin, plugin];
    const output = await run(code, { plugins, parser: 'babel' });
    expect(output).toContain(jsx);

    const imports = await run(code, { plugins: [sortImports as unknown as Plugin, plugin] });
    expect(imports.indexOf('"c"')).toBeLessThan(imports.indexOf('"./a"'));
    expect(imports).toContain('<A b="1" className="p-4 flex" id="x" />');
  });

  it.each([
    ['a.jsx', oxc],
    ['a.tsx', oxc],
    ['a.jsx', hermes],
  ])('works with the default parser of other plugins for %s', async (filepath, other) => {
    const plugins = [other as unknown as Plugin, tailwind as Plugin, plugin];
    const output = await format('<A b className="p-4 flex" a />;', { filepath, plugins });
    expect(output).toBe('<A a b className="flex p-4" />;\n');
  });

  it('can be listed twice', async () => {
    expect(await run('<A b a />;', { plugins: [plugin, plugin] })).toBe('<A a b />;\n');
  });

  it.each([
    ['an object', (parser: object) => parser],
    ['a function', (parser: object) => () => parser],
    ['an async function', (parser: object) => async () => parser],
  ])('runs the preprocess step of a parser defined as %s', async (_, wrap) => {
    const { parsers } = await import('prettier/plugins/babel');
    const other = {
      parsers: {
        babel: wrap({ ...parsers.babel, preprocess: (text: string) => text.replace('old', 'new') }),
      },
    } as unknown as Plugin;
    expect(await run('<A old a />;', { parser: 'babel', plugins: [other, plugin] })).toBe(
      '<A a new />;\n',
    );
  });
});
