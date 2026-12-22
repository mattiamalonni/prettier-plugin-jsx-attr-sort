import { describe, it, expect } from "vitest";
import { format } from "prettier";
import * as plugin from "../src";
import preprocessor from "../src/preprocessor";

describe("JSX Attribute Sorting", () => {
  it("should sort attributes alphabetically while preserving spread attributes", () => {
    const input = '<div c="c" b="b" {...props1} z="z" a="a" {...props2} q="q" m="m" />';
    const expected = '<div b="b" c="c" {...props1} a="a" z="z" {...props2} m="m" q="q" />';

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });

  it("should handle key and ref attributes with priority", () => {
    const input = '<Component onClick={handler} className="test" ref={myRef} key="item-1" disabled />';
    const expected = '<Component key="item-1" ref={myRef} className="test" disabled onClick={handler} />';

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });

  it("should handle components with no attributes", () => {
    const input = "<div></div>";
    const expected = "<div></div>";

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });

  it("should handle self-closing components with mixed attributes", () => {
    const input = '<img src="test.jpg" alt="Test" className="image" width={100} height={200} />';
    const expected = '<img alt="Test" className="image" height={200} src="test.jpg" width={100} />';

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });

  it("should preserve spread attributes position and sort around them", () => {
    const input = '<div z="last" {...spread1} b="second" a="first" {...spread2} y="end" />';
    const expected = '<div z="last" {...spread1} a="first" b="second" {...spread2} y="end" />';

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });

  it("should handle complex JSX with nested components", () => {
    const input = `
      <div className="container" id="main">
        <Button onClick={handleClick} disabled={false} type="submit" className="btn">
          Click me
        </Button>
      </div>
    `;

    const result = preprocessor(input);

    // Check that div attributes are sorted
    expect(result).toContain('<div className="container" id="main">');
    // Check that Button attributes are sorted
    expect(result).toContain('<Button className="btn" disabled={false} onClick={handleClick} type="submit">');
  });

  it("should handle special attributes in correct order", () => {
    const input = '<div ref={divRef} onClick={handler} key="test-key" className="test" />';
    const expected = '<div key="test-key" ref={divRef} className="test" onClick={handler} />';

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });

  it("should handle boolean attributes", () => {
    const input = '<input disabled checked type="checkbox" name="test" />';
    const expected = '<input checked disabled name="test" type="checkbox" />';

    const result = preprocessor(input);
    expect(result).toBe(expected);
  });
});

describe("Source preservation", () => {
  it("should keep blank lines, comments and literals untouched", () => {
    const input = `// first
const a = 0xff;

const b = 'it\\u00e9';

export function App() {
  const x = a;

  // keep me
  return <Foo b="2" a="1" />;
}
`;

    expect(preprocessor(input)).toBe(input.replace('b="2" a="1"', 'a="1" b="2"'));
  });

  it("should keep namespaced attributes", () => {
    expect(preprocessor('<use xlink:href="#a" b="2" a="1" />')).toBe('<use a="1" b="2" xlink:href="#a" />');
  });

  it("should keep the order of duplicated attributes", () => {
    expect(preprocessor("<a b={1} a b={2} />")).toBe("<a a b={1} b={2} />");
  });

  it("should sort elements nested in attribute values", () => {
    const input = "<A z={<B d={<C y x />} c />} a={() => <D f e />} />";
    expect(preprocessor(input)).toBe("<A a={() => <D e f />} z={<B c d={<C x y />} />} />");
  });

  it("should not move attributes around comments", () => {
    const input = `<A
  // about z
  z
  a
  {...props}
  c
  b
/>`;
    expect(preprocessor(input)).toBe(input.replace("c\n  b", "b\n  c"));
  });

  it("should respect prettier-ignore", () => {
    const js = "// prettier-ignore\nconst a = <A c b />;\nconst b = <A c b />;";
    expect(preprocessor(js)).toBe("// prettier-ignore\nconst a = <A c b />;\nconst b = <A b c />;");

    const jsx = "<A>\n{/* prettier-ignore */}\n<B c b />\n<B c b />\n</A>";
    expect(preprocessor(jsx)).toBe("<A>\n{/* prettier-ignore */}\n<B c b />\n<B b c />\n</A>");
  });

  it("should support Flow and decorators", () => {
    expect(preprocessor("type A = {| a: ?string |};\n<A b a />;")).toBe("type A = {| a: ?string |};\n<A a b />;");
    expect(preprocessor("@dec class A { b = <A b a />; }")).toBe("@dec class A { b = <A a b />; }");
  });

  it("should return the code unchanged when it cannot be parsed", () => {
    expect(preprocessor("<A b a")).toBe("<A b a");
  });
});

describe("Prettier integration", () => {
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

  it.each(["typescript", "babel-ts"])("should format with the %s parser and be idempotent", async (parser) => {
    const options = { parser, filepath: "a.tsx", plugins: [plugin] };
    const output = await format(input, options);
    expect(output).toBe(expected);
    expect(await format(output, options)).toBe(output);
  });

  it("should format with the babel parser", async () => {
    expect(await format("const a = <A b a />;", { parser: "babel", plugins: [plugin] })).toBe("const a = <A a b />;\n");
  });

  it("should leave files without JSX alone", async () => {
    const code = "const a = <T,>(x: T) => x;\n\nconst b = 1 < 2;\n";
    expect(await format(code, { parser: "typescript", plugins: [plugin] })).toBe(code);
  });
});
