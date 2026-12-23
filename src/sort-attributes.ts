import { parse, type ParserPlugin } from '@babel/parser';
import type { Comment, File, JSXAttribute, JSXOpeningElement, Node } from '@babel/types';

import { createCompare, type Compare } from './order.ts';

export type Dialect = 'flow' | 'typescript';

export interface SortOptions {
  jsxAttrSortFirst: readonly string[];
  jsxAttrSortLast: readonly string[];
}

interface Range {
  start: number;
  end: number;
}

/** The source text of `from` replaces what is between `start` and `end`. */
interface Move extends Range {
  from: Range;
}

/** Attributes that can be sorted, and the space around them. */
interface Segment extends Range {
  attributes: JSXAttribute[];
  sorted: JSXAttribute[];
}

const METADATA_KEYS = new Set(['loc', 'range', 'extra', 'errors', 'comments', 'tokens']);

const toRange = (node: { start?: number | null; end?: number | null }): Range => ({
  start: node.start!,
  end: node.end!,
});

const contains = (outer: Range, inner: Range) =>
  outer.start <= inner.start && inner.end <= outer.end;

/** Finds the first item that starts at `offset` or later, in a list sorted by position. */
function findFrom(items: readonly { start?: number | null }[], offset: number): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (items[middle]!.start! >= offset) high = middle;
    else low = middle + 1;
  }
  return low;
}

function parseCode(code: string, dialect: Dialect): File | undefined {
  const dialects: Dialect[] =
    dialect === 'typescript' ? ['typescript', 'flow'] : ['flow', 'typescript'];

  for (const name of dialects) {
    const plugins: ParserPlugin[] = ['jsx', name, 'decorators'];
    try {
      return parse(code, {
        sourceType: 'module',
        attachComment: false,
        allowReturnOutsideFunction: true,
        allowAwaitOutsideFunction: true,
        allowSuperOutsideMethod: true,
        allowUndeclaredExports: true,
        allowNewTargetOutsideFunction: true,
        plugins,
      });
    } catch {
      // Try the other dialect. Prettier reports the actual syntax errors.
    }
  }
  return undefined;
}

function visit(root: Node, callback: (node: Node) => void): void {
  const stack: Node[] = [root];
  const push = (value: unknown) => {
    if (typeof (value as Node | null)?.type === 'string') stack.push(value as Node);
  };

  while (stack.length > 0) {
    const node = stack.pop()!;
    callback(node);

    for (const [key, value] of Object.entries(node)) {
      if (value === null || typeof value !== 'object' || METADATA_KEYS.has(key)) continue;
      if (Array.isArray(value)) value.forEach(push);
      else push(value);
    }
  }
}

/** Finds the code that follows each `prettier-ignore` comment. */
function findIgnoredRanges(root: Node, comments: readonly Comment[]): Range[] {
  const markers = comments.filter((comment) => comment.value.trim() === 'prettier-ignore');
  if (markers.length === 0) return [];

  const next = new Map<Comment, Range>();
  visit(root, (node) => {
    if (node.type === 'JSXText') return;
    for (const marker of markers) {
      if (node.start! < marker.end!) continue;
      const current = next.get(marker);
      const isCloser = !current || node.start! < current.start;
      const isOuter = current && node.start === current.start && node.end! > current.end;
      if (isCloser || isOuter) next.set(marker, toRange(node));
    }
  });
  return [...next.values()];
}

const getName = ({ name }: JSXAttribute): string =>
  name.type === 'JSXNamespacedName' ? `${name.namespace.name}:${name.name.name}` : name.name;

/**
 * Lists the attributes that need sorting. An attribute never crosses a spread, because that could
 * change which value wins.
 */
function getSegments(element: JSXOpeningElement, compare: Compare): Segment[] {
  const segments: Segment[] = [];
  let attributes: JSXAttribute[] = [];
  let start = element.name.end!;

  const close = (end: number) => {
    // oxlint-disable-next-line unicorn/no-array-sort -- toSorted needs Node.js 20
    const sorted = [...attributes].sort((a, b) => compare(getName(a), getName(b)));
    if (sorted.some((attribute, index) => attribute !== attributes[index])) {
      segments.push({ attributes, sorted, start, end });
    }
    attributes = [];
  };

  for (const attribute of element.attributes) {
    if (attribute.type === 'JSXSpreadAttribute') {
      close(attribute.start!);
      start = attribute.end!;
    } else {
      attributes.push(attribute);
    }
  }
  close(element.end!);

  return segments;
}

/** Moving attributes around a comment would detach it from what it describes. */
function hasCommentBetweenAttributes(segment: Segment, comments: readonly Comment[]): boolean {
  for (let i = findFrom(comments, segment.start); i < comments.length; i++) {
    const comment = toRange(comments[i]!);
    if (comment.start >= segment.end) return false;
    if (!segment.attributes.some((attribute) => contains(toRange(attribute), comment))) return true;
  }
  return false;
}

function applyMoves(code: string, moves: Move[]): string {
  moves.sort((a, b) => a.start - b.start);

  // The value of an attribute can contain other elements, whose attributes move too
  const render = ({ start, end }: Range, isRoot = false): string => {
    let output = '';
    let position = start;
    for (let i = findFrom(moves, isRoot ? start : start + 1); i < moves.length; i++) {
      const move = moves[i]!;
      if (move.start >= end) break;
      if (move.start < position) continue;
      output += code.slice(position, move.start) + render(move.from);
      position = move.end;
    }
    return output + code.slice(position, end);
  };

  return render({ start: 0, end: code.length }, true);
}

/**
 * Sorts the attributes of every JSX element. Only the text of the attributes moves: everything else
 * stays exactly as it is.
 */
export function sortAttributes(code: string, dialect: Dialect, options: SortOptions): string {
  // Parsing is by far the slowest step, so skip it when there cannot be any JSX
  if (!/<[\w$]/.test(code) || !/\/>|<\//.test(code)) return code;

  const ast = parseCode(code, dialect);
  if (!ast) return code;

  const compare = createCompare(options.jsxAttrSortFirst, options.jsxAttrSortLast);
  const comments = ast.comments ?? [];
  const segments: Segment[] = [];

  visit(ast.program, (node) => {
    if (node.type === 'JSXOpeningElement' && node.attributes.length > 1) {
      segments.push(...getSegments(node, compare));
    }
  });
  if (segments.length === 0) return code;

  const ignored = findIgnoredRanges(ast.program, comments);
  const moves = segments
    .filter((segment) => !ignored.some((range) => contains(range, segment)))
    .filter((segment) => !hasCommentBetweenAttributes(segment, comments))
    .flatMap(({ attributes, sorted }) =>
      attributes.map((attribute, index) => ({
        ...toRange(attribute),
        from: toRange(sorted[index]!),
      })),
    );

  return moves.length === 0 ? code : applyMoves(code, moves);
}
