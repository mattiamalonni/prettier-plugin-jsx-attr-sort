import { describe, it, expect } from 'vitest';
import { sortAttributes, type SortOptions } from '../src/sort-attributes.ts';

const sort = (code: string, options: Partial<SortOptions> = {}) =>
  sortAttributes(code, 'typescript', {
    jsxAttrSortFirst: ['key', 'ref'],
    jsxAttrSortLast: [],
    jsxAttrSortOrder: 'alphabetical',
    jsxAttrSortIgnoreElements: [],
    jsxAttrSortComments: 'skip',
    jsxAttrSortKeepGroups: false,
    ...options,
  });

describe('JSX Attribute Sorting', () => {
  it('should sort attributes alphabetically while preserving spread attributes', () => {
    const input = '<div c="c" b="b" {...props1} z="z" a="a" {...props2} q="q" m="m" />';
    const expected = '<div b="b" c="c" {...props1} a="a" z="z" {...props2} m="m" q="q" />';

    const result = sort(input);
    expect(result).toBe(expected);
  });

  it('should handle key and ref attributes with priority', () => {
    const input =
      '<Component onClick={handler} className="test" ref={myRef} key="item-1" disabled />';
    const expected =
      '<Component key="item-1" ref={myRef} className="test" disabled onClick={handler} />';

    const result = sort(input);
    expect(result).toBe(expected);
  });

  it('should handle components with no attributes', () => {
    const input = '<div></div>';
    const expected = '<div></div>';

    const result = sort(input);
    expect(result).toBe(expected);
  });

  it('should handle self-closing components with mixed attributes', () => {
    const input = '<img src="test.jpg" alt="Test" className="image" width={100} height={200} />';
    const expected = '<img alt="Test" className="image" height={200} src="test.jpg" width={100} />';

    const result = sort(input);
    expect(result).toBe(expected);
  });

  it('should preserve spread attributes position and sort around them', () => {
    const input = '<div z="last" {...spread1} b="second" a="first" {...spread2} y="end" />';
    const expected = '<div z="last" {...spread1} a="first" b="second" {...spread2} y="end" />';

    const result = sort(input);
    expect(result).toBe(expected);
  });

  it('should handle complex JSX with nested components', () => {
    const input = `
      <div className="container" id="main">
        <Button onClick={handleClick} disabled={false} type="submit" className="btn">
          Click me
        </Button>
      </div>
    `;

    const result = sort(input);

    // Check that div attributes are sorted
    expect(result).toContain('<div className="container" id="main">');
    // Check that Button attributes are sorted
    expect(result).toContain(
      '<Button className="btn" disabled={false} onClick={handleClick} type="submit">',
    );
  });

  it('should handle special attributes in correct order', () => {
    const input = '<div ref={divRef} onClick={handler} key="test-key" className="test" />';
    const expected = '<div key="test-key" ref={divRef} className="test" onClick={handler} />';

    const result = sort(input);
    expect(result).toBe(expected);
  });

  it('should handle boolean attributes', () => {
    const input = '<input disabled checked type="checkbox" name="test" />';
    const expected = '<input checked disabled name="test" type="checkbox" />';

    const result = sort(input);
    expect(result).toBe(expected);
  });
});

describe('Source preservation', () => {
  it('should keep blank lines, comments and literals untouched', () => {
    const input = `// first
const a = 0xff;

const b = 'it\\u00e9';

export function App() {
  const x = a;

  // keep me
  return <Foo b="2" a="1" />;
}
`;

    expect(sort(input)).toBe(input.replace('b="2" a="1"', 'a="1" b="2"'));
  });

  it('should keep namespaced attributes', () => {
    expect(sort('<use xlink:href="#a" b="2" a="1" />')).toBe('<use a="1" b="2" xlink:href="#a" />');
  });

  it('should keep the order of duplicated attributes', () => {
    expect(sort('<a b={1} a b={2} />')).toBe('<a a b={1} b={2} />');
  });

  it('should sort elements nested in attribute values', () => {
    const input = '<A z={<B d={<C y x />} c />} a={() => <D f e />} />';
    expect(sort(input)).toBe('<A a={() => <D e f />} z={<B c d={<C x y />} />} />');
  });

  it('should not move attributes around comments', () => {
    const input = `<A
  // about z
  z
  a
  {...props}
  c
  b
/>`;
    expect(sort(input)).toBe(input.replace('c\n  b', 'b\n  c'));
  });

  it('should respect prettier-ignore', () => {
    const js = '// prettier-ignore\nconst a = <A c b />;\nconst b = <A c b />;';
    expect(sort(js)).toBe('// prettier-ignore\nconst a = <A c b />;\nconst b = <A b c />;');

    const jsx = '<A>\n{/* prettier-ignore */}\n<B c b />\n<B c b />\n</A>';
    expect(sort(jsx)).toBe('<A>\n{/* prettier-ignore */}\n<B c b />\n<B b c />\n</A>');
  });

  it('should support Flow and decorators', () => {
    expect(sort('type A = {| a: ?string |};\n<A b a />;')).toBe(
      'type A = {| a: ?string |};\n<A a b />;',
    );
    expect(sort('@dec class A { b = <A b a />; }')).toBe('@dec class A { b = <A a b />; }');
  });

  it('should return the code unchanged when it cannot be parsed', () => {
    expect(sort('<A b a')).toBe('<A b a');
  });
});

describe('Order', () => {
  it('should place the first and last attributes in the given order', () => {
    expect(
      sort('<A z ref onClick id key b />', {
        jsxAttrSortFirst: ['id', 'ref'],
        jsxAttrSortLast: ['b', 'key'],
      }),
    ).toBe('<A id ref onClick z b key />');
  });

  it('should support wildcards, and prefer exact names', () => {
    const options = { jsxAttrSortFirst: ['data-*'], jsxAttrSortLast: ['on*', 'onClick'] };
    expect(sort('<A onClick onBlur z one data-b data-a a />', options)).toBe(
      '<A data-a data-b a z onBlur one onClick />',
    );
  });

  it('should not read patterns as regular expressions', () => {
    expect(sort('<A b xlink:href a />', { jsxAttrSortFirst: ['xlink:*', '.'] })).toBe(
      '<A xlink:href a b />',
    );
  });
});

describe('Groups', () => {
  it('should place the attributes without a value where asked', () => {
    const code = '<A z b="1" disabled key="k" a="2" />';
    expect(sort(code, { jsxAttrSortFirst: ['key', '<shorthand>'] })).toBe(
      '<A key="k" disabled z a="2" b="1" />',
    );
    expect(sort(code, { jsxAttrSortLast: ['<shorthand>', 'b'] })).toBe(
      '<A key="k" a="2" disabled z b="1" />',
    );
  });

  it('should prefer an exact name over a pattern of the other list', () => {
    const options = { jsxAttrSortFirst: ['data-*'], jsxAttrSortLast: ['data-testid'] };
    expect(sort('<A data-testid z data-a />', options)).toBe('<A data-a z data-testid />');
  });
});

describe('Callbacks', () => {
  it('should not include the other names that start with "on"', () => {
    expect(sort('<A onClick z only onBlur={f} />', { jsxAttrSortLast: ['<callback>'] })).toBe(
      '<A only z onBlur={f} onClick />',
    );
  });
});

describe('Rules for some elements', () => {
  const options = {
    jsxAttrSortFirst: ['key', 'img[src]', 'img[alt]', 'motion.*[animate*]', 'id'],
    jsxAttrSortLast: ['className', 'Icon[className]', 'Icon[<shorthand>]'],
  };

  it('should apply only to them', () => {
    expect(sort('<img b alt src a key />', options)).toBe('<img key src alt a b />');
    expect(sort('<Image src alt />', options)).toBe('<Image alt src />');
    expect(sort('<motion.div id a animateX />', options)).toBe('<motion.div animateX id a />');
    expect(sort('<Icon a className="b" b="c" id />', options)).toBe(
      '<Icon id b="c" className="b" a />',
    );
  });

  it('should win over the other rules', () => {
    const rules = { jsxAttrSortFirst: ['type'], jsxAttrSortLast: ['input[type]'] };
    expect(sort('<A><button a type /><input type z /></A>', rules)).toBe(
      '<A><button type a /><input z type /></A>',
    );
  });
});

describe('Order of the others', () => {
  it('should read numbers when asked', () => {
    const code = '<A x10 x2 key x1 />';
    expect(sort(code)).toBe('<A key x1 x10 x2 />');
    expect(sort(code, { jsxAttrSortOrder: 'natural' })).toBe('<A key x1 x2 x10 />');
  });

  it('should leave them alone when asked', () => {
    const options = { jsxAttrSortOrder: 'none', jsxAttrSortLast: ['on*'] } as const;
    expect(sort('<A z onClick b key a />', options)).toBe('<A key z b a onClick />');
  });
});

describe('Ignored files', () => {
  it('should be left alone', () => {
    const code = 'const a = <A b a />;\n/* jsx-attr-sort-ignore-file */\nconst b = <A b a />;';
    expect(sort(code)).toBe(code);
  });
});

describe('Ignored elements', () => {
  const options = { jsxAttrSortIgnoreElements: ['Trans', 'motion.*', 'svg:a'] };

  it.each(['Trans', 'motion.div', 'motion.a.b', 'svg:a'])('should leave %s alone', (name) => {
    expect(sort(`<${name} b a={<B d c />} />`, options)).toBe(`<${name} b a={<B c d />} />`);
  });

  it('should sort the others', () => {
    expect(sort('<motion b a />', options)).toBe('<motion a b />');
  });

  it('should leave the code after a comment alone', () => {
    const code = `<>
  {/* jsx-attr-sort-ignore */}
  <A b a><B b a /></A>
  <C b a />
</>`;
    expect(sort(code)).toBe(code.replace('<C b a />', '<C a b />'));
  });
});

const move = (code: string) =>
  sort(code, { jsxAttrSortComments: 'move' })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

describe('Comments', () => {
  it('should move the comments above an attribute and on its line', () => {
    const code = `<A
  // about c
  // @ts-expect-error
  c={1}
  b // about b
  /* about a */
  a
/>`;
    expect(move(code)).toEqual([
      '<A',
      '/* about a */',
      'a',
      'b // about b',
      '// about c',
      '// @ts-expect-error',
      'c={1}',
      '/>',
    ]);
  });

  it('should keep the comments about the element and the spreads', () => {
    const code = `<A // element
  c
  b
  // spread
  {...x} // spread too
  e
  d
  // end
/>`;
    expect(move(code)).toEqual([
      '<A // element',
      'b',
      'c',
      '// spread',
      '{...x} // spread too',
      'd',
      'e',
      '// end',
      '/>',
    ]);
  });

  it('should never let a line comment hide an attribute', () => {
    expect(move('<A c b // b\n a />')).toEqual(['<A', 'a', 'b // b', 'c', '/>']);
    expect(move('<A c /* b */ b a />')).toEqual(['<A', 'a', '/* b */ b', 'c', '/>']);
  });

  it('should sort inside the attributes that move', () => {
    expect(move('<A\n // b\n b={<B d c />}\n a />')).toEqual([
      '<A',
      'a',
      '// b',
      'b={<B c d />}',
      '/>',
    ]);
  });
});

describe('Blank lines', () => {
  const code = `<A
  d
  c

  // group
  b
  a
/>`;

  it('should separate groups when asked', () => {
    const options = { jsxAttrSortKeepGroups: true };
    expect(sort(code, options)).toBe(code.replace('d\n  c', 'c\n  d'));
    expect(sort(code, { ...options, jsxAttrSortComments: 'move' })).toBe(
      code.replace('d\n  c', 'c\n  d').replace('// group\n  b\n  a', 'a\n  // group\n  b'),
    );
  });

  it('should be ignored by default', () => {
    expect(sort('<A\n  b\n\n  a\n/>')).toBe('<A\n  a\n\n  b\n/>');
  });
});
