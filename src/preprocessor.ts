import { parse, type ParserPlugin } from "@babel/parser";
import type { JSXOpeningElement, Node } from "@babel/types";

import { getSortableSegments } from "./utils/sort-jsx-attributes";

type Range = { start: number; end: number };

/** Write the source text of `from` in the place currently occupied by `start`..`end`. */
type Move = Range & { from: Range };

// JSX is ambiguous between dialects, so the first set of plugins that can parse the file wins.
const DIALECTS: ParserPlugin[][] = [
  ["jsx", "typescript", "decorators"],
  ["jsx", "flow", "decorators"],
];

const IGNORED_KEYS = new Set(["loc", "extra", "errors", "comments", "tokens", "leadingComments", "innerComments", "trailingComments"]);

function parseCode(code: string) {
  for (const plugins of DIALECTS) {
    try {
      return parse(code, {
        sourceType: "module",
        attachComment: false,
        allowReturnOutsideFunction: true,
        allowAwaitOutsideFunction: true,
        allowSuperOutsideMethod: true,
        allowUndeclaredExports: true,
        allowNewTargetOutsideFunction: true,
        plugins,
      });
    } catch {
      // Try the next dialect. Real syntax errors are reported by Prettier itself.
    }
  }
}

const isNode = (value: unknown): value is Node => typeof (value as Node | null)?.type === "string";

function childrenOf(node: Node): Node[] {
  return Object.entries(node).flatMap(([key, value]) => (IGNORED_KEYS.has(key) ? [] : [value].flat().filter(isNode)));
}

const toRange = (node: { start?: number | null; end?: number | null }): Range => ({ start: node.start!, end: node.end! });
const contains = (outer: Range, inner: Range) => outer.start <= inner.start && inner.end <= outer.end;

/** Find the outermost node following each `prettier-ignore` comment. */
function findIgnoredRanges(nodes: Node[], comments: Range[]): Range[] {
  return comments.flatMap((comment) => {
    let next: Range | undefined;
    for (const node of nodes) {
      if (node.type === "JSXText" || node.start! < comment.end) continue;
      if (!next || node.start! < next.start) next = toRange(node);
    }
    return next ? [next] : [];
  });
}

/**
 * Sorts JSX attributes by swapping their source text in place, so that nothing else in the file changes.
 */
export default function preprocessor(code: string): string {
  if (!/<[\w$]/.test(code)) return code;

  const ast = parseCode(code);
  if (!ast) return code;

  // Parents always come before their children
  const nodes: Node[] = [];
  const stack: Node[] = [ast.program];
  while (stack.length) {
    const node = stack.pop()!;
    nodes.push(node);
    stack.push(...childrenOf(node));
  }

  const comments = ast.comments ?? [];
  const ignored = findIgnoredRanges(nodes, comments.filter((comment) => comment.value.trim() === "prettier-ignore").map(toRange));

  const moves: Move[] = [];

  for (const element of nodes.filter((node): node is JSXOpeningElement => node.type === "JSXOpeningElement")) {
    if (ignored.some((range) => contains(range, toRange(element)))) continue;

    for (const { attributes, sorted, start, end } of getSortableSegments(element)) {
      // Moving attributes around a comment would detach it from what it describes
      const hasComments = comments.some(
        (comment) => contains({ start, end }, toRange(comment)) && !attributes.some((attr) => contains(toRange(attr), toRange(comment))),
      );
      if (hasComments) continue;

      attributes.forEach((attr, i) => moves.push({ ...toRange(attr), from: toRange(sorted[i]) }));
    }
  }

  if (!moves.length) return code;
  moves.sort((a, b) => a.start - b.start);

  // Attribute values can contain JSX, so the text of a moved attribute may need moves of its own
  const render = ({ start, end }: Range): string => {
    let low = 0;
    let high = moves.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (moves[middle].start > start) high = middle;
      else low = middle + 1;
    }

    let output = "";
    let position = start;
    for (let i = low; i < moves.length && moves[i].start < end; i++) {
      const move = moves[i];
      if (move.start < position) continue;
      output += code.slice(position, move.start) + render(move.from);
      position = move.end;
    }
    return output + code.slice(position, end);
  };

  return render({ start: 0, end: code.length });
}
