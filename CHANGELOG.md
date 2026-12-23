# Changelog

## 1.3.0

### Added

- Rules for some elements only in `jsxAttrSortFirst` and `jsxAttrSortLast`, such as `img[src]` and `motion.*[animate]`.
- `<callback>` in the same options, for the attributes such as `onClick`. Unlike `on*`, it does not include `only`.
- `jsxAttrSortOrder`, to sort numbers by their value (`x2` before `x10`) or to leave the other attributes in their order.
- `jsx-attr-sort-ignore-file` comment, to skip a whole file.

## 1.2.0

### Added

- `jsxAttrSortComments: "move"`, to sort attributes with comments between them and move each comment together with its attribute.
- `jsxAttrSortKeepGroups`, to sort the attributes between two blank lines on their own.
- `jsxAttrSortIgnoreElements`, to leave some elements as they are.
- `<shorthand>` in `jsxAttrSortFirst` and `jsxAttrSortLast`, for the attributes without a value.
- `jsx-attr-sort-ignore` comment, to skip the sorting but not the formatting.
- Support for MDX files, `@prettier/plugin-oxc` and `@prettier/plugin-hermes`.

### Fixed

- An exact name in one list now wins over a wildcard in the other one.

## 1.1.0

### Added

- Works together with `prettier-plugin-tailwindcss` and other plugins that change the same parsers: list this one last.
- `jsxAttrSortFirst` and `jsxAttrSortLast` options, with wildcards such as `on*`.
- Support for the `acorn`, `babel-flow`, `espree`, `flow` and `meriyah` parsers.

### Changed

- Files that cannot contain JSX are no longer parsed twice, and each parser is loaded only when it is needed.

## 1.0.5

### Fixed

- Namespaced attributes, such as `xlink:href`, were removed from the code.
- Blank lines were removed from the whole file ([#1](https://github.com/mattiamalonni/prettier-plugin-jsx-attr-sort/issues/1)). Now only the attributes move, and everything else reaches Prettier untouched.
- The plugin did not load unless the Babel packages were installed separately.
- Files with Flow types or decorators were not sorted.

### Changed

- Attributes with a comment between them, and code marked with `prettier-ignore`, are left as they are.
