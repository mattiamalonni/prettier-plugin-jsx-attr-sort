import { parse, type ParserPlugin } from '@babel/parser';
import type {
  Comment,
  File,
  JSXAttribute,
  JSXMemberExpression,
  JSXOpeningElement,
  Node,
} from '@babel/types';

import { createGetCompare, createNameMatcher, type Compare, type Order } from './order.ts';

export type Dialect = 'flow' | 'typescript';

export interface SortOptions {
  jsxAttrSortFirst: readonly string[];
  jsxAttrSortLast: readonly string[];
  jsxAttrSortOrder: Order;
  jsxAttrSortIgnoreElements: readonly string[];
  jsxAttrSortComments: 'skip' | 'move';
  jsxAttrSortKeepGroups: boolean;
}

interface Range {
  start: number;
  end: number;
}

/** The source text of `from` replaces what is between `start` and `end`. */
interface Move extends Range {
  from: Range;
  prefix: string;
  suffix: string;
}

/** Attributes that can be sorted, and the space around them. */
interface Segment extends Range {
  attributes: JSXAttribute[];
  sorted: JSXAttribute[];
}

const BLANK_LINE = /\r?\n[ \t]*\r?\n/;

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

const IGNORE_FILE_COMMENT = 'jsx-attr-sort-ignore-file';
const IGNORE_COMMENTS = new Set(['prettier-ignore', 'jsx-attr-sort-ignore']);

/** Finds the code that follows each comment that asks to leave it as it is. */
function findIgnoredRanges(root: Node, comments: readonly Comment[]): Range[] {
  const markers = comments.filter((comment) => IGNORE_COMMENTS.has(comment.value.trim()));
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

function getElementName(name: JSXOpeningElement['name'] | JSXMemberExpression['object']): string {
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXNamespacedName') return `${name.namespace.name}:${name.name.name}`;
  return `${getElementName(name.object)}.${name.property.name}`;
}

/**
 * Lists the attributes that need sorting. An attribute never crosses a spread, because that could
 * change which value wins.
 */
function getSegments(
  code: string,
  element: JSXOpeningElement,
  compare: Compare,
  keepGroups: boolean,
): Segment[] {
  const segments: Segment[] = [];
  let attributes: JSXAttribute[] = [];
  let start = element.name.end!;

  const close = (end: number) => {
    const items = attributes.map((attribute) => ({
      attribute,
      name: getName(attribute),
      isShorthand: !attribute.value,
    }));
    items.sort(compare);
    const sorted = items.map(({ attribute }) => attribute);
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
      const previous = attributes.at(-1);
      if (keepGroups && previous) {
        const offset = code.slice(previous.end!, attribute.start!).search(BLANK_LINE);
        if (offset !== -1) {
          start = previous.end! + offset;
          close(start);
        }
      }
      attributes.push(attribute);
    }
  }
  close(element.end!);

  return segments;
}

/** Finds the comments of a segment that are not inside the value of an attribute. */
function getCommentsBetweenAttributes(segment: Segment, comments: readonly Comment[]): Comment[] {
  const found: Comment[] = [];
  for (let i = findFrom(comments, segment.start); i < comments.length; i++) {
    const comment = comments[i]!;
    if (comment.start! >= segment.end) break;
    if (!segment.attributes.some((attribute) => contains(toRange(attribute), toRange(comment)))) {
      found.push(comment);
    }
  }
  return found;
}

/**
 * Extends the range of each attribute to its comments: the ones above it, and the ones that follow
 * it on the same line. The others are about the element or a spread, so they stay where they are.
 */
function getRangesWithComments(code: string, segment: Segment, comments: Comment[]): Range[] {
  const ranges = segment.attributes.map(toRange);
  const isSameLine = (start: number, end: number) => !code.slice(start, end).includes('\n');

  for (const comment of comments) {
    const { start, end } = toRange(comment);
    const nextIndex = segment.attributes.findIndex((attribute) => attribute.start! >= end);
    const previousIndex = (nextIndex === -1 ? ranges.length : nextIndex) - 1;
    const next = ranges[nextIndex];
    const previous = ranges[previousIndex];

    const followsPrevious = isSameLine(previous?.end ?? segment.start, start);
    const precedesNext = next !== undefined && isSameLine(end, next.start);

    if (followsPrevious && !precedesNext) {
      if (previous) previous.end = end;
    } else if (next) {
      next.start = Math.min(next.start, start);
    }
  }
  return ranges;
}

function getMoves(
  code: string,
  segment: Segment,
  allComments: readonly Comment[],
  mode: SortOptions['jsxAttrSortComments'],
): Move[] {
  const comments = getCommentsBetweenAttributes(segment, allComments);
  // By default, do not guess which attribute a comment is about
  if (comments.length > 0 && mode === 'skip') return [];

  const ranges = getRangesWithComments(code, segment, comments);
  // Each attribute needs its own line, or a line comment could hide what comes after it
  const lineBreak = (start: number, end: number) =>
    comments.length === 0 || code.slice(start, end).includes('\n') ? '' : '\n';

  return ranges.map(({ start, end }, index) => ({
    start,
    end,
    from: ranges[segment.attributes.indexOf(segment.sorted[index]!)]!,
    prefix: index === 0 ? lineBreak(segment.start, start) : '',
    suffix: lineBreak(end, ranges[index + 1]?.start ?? segment.end),
  }));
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
      output += code.slice(position, move.start);
      output += move.prefix + render(move.from) + move.suffix;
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

  const comments = ast.comments ?? [];
  if (comments.some(({ value }) => value.trim() === IGNORE_FILE_COMMENT)) return code;

  const getCompare = createGetCompare(
    options.jsxAttrSortFirst,
    options.jsxAttrSortLast,
    options.jsxAttrSortOrder,
  );
  const isIgnoredElement = createNameMatcher(options.jsxAttrSortIgnoreElements);
  const segments: Segment[] = [];

  visit(ast.program, (node) => {
    if (node.type !== 'JSXOpeningElement' || node.attributes.length < 2) return;
    const name = getElementName(node.name);
    if (isIgnoredElement(name)) return;
    segments.push(...getSegments(code, node, getCompare(name), options.jsxAttrSortKeepGroups));
  });
  if (segments.length === 0) return code;

  const ignored = findIgnoredRanges(ast.program, comments);
  const moves = segments
    .filter((segment) => !ignored.some((range) => contains(range, segment)))
    .flatMap((segment) => getMoves(code, segment, comments, options.jsxAttrSortComments));

  return moves.length === 0 ? code : applyMoves(code, moves);
}
