import type { JSXAttribute, JSXOpeningElement } from "@babel/types";

const SPECIAL_ATTRS = ["key", "ref"];

export interface AttributeSegment {
  attributes: JSXAttribute[];
  sorted: JSXAttribute[];
  start: number;
  end: number;
}

export function getAttributeName({ name }: JSXAttribute): string {
  return name.type === "JSXNamespacedName" ? `${name.namespace.name}:${name.name.name}` : name.name;
}

export function compareAttributes(a: JSXAttribute, b: JSXAttribute): number {
  const nameA = getAttributeName(a);
  const nameB = getAttributeName(b);
  const specialA = SPECIAL_ATTRS.indexOf(nameA);
  const specialB = SPECIAL_ATTRS.indexOf(nameB);

  if (specialA !== -1 || specialB !== -1) {
    if (specialA === -1) return 1;
    if (specialB === -1) return -1;
    return specialA - specialB;
  }

  return nameA.localeCompare(nameB, "en");
}

/**
 * Splits the attributes of an element at every spread, since moving an attribute across a spread
 * can change which value wins, and returns only the segments that are not sorted yet.
 */
export function getSortableSegments(element: JSXOpeningElement): AttributeSegment[] {
  const segments: AttributeSegment[] = [];
  let attributes: JSXAttribute[] = [];
  let start = element.name.end!;

  const flush = (end: number) => {
    const sorted = [...attributes].sort(compareAttributes);
    if (sorted.some((attr, i) => attr !== attributes[i])) segments.push({ attributes, sorted, start, end });
    attributes = [];
  };

  for (const attr of element.attributes) {
    if (attr.type === "JSXSpreadAttribute") {
      flush(attr.start!);
      start = attr.end!;
    } else {
      attributes.push(attr);
    }
  }

  flush(element.end!);
  return segments;
}
