import { describe, it, expect } from 'vitest';
import { sortAttributes, type SortOptions } from '../src/sort-attributes.ts';

const sort = (code: string, options: Partial<SortOptions> = {}) =>
  sortAttributes(code, 'typescript', {
    jsxAttrSortFirst: ['key', 'ref'],
    jsxAttrSortLast: [],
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
