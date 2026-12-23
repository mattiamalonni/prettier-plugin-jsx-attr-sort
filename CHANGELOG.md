# Changelog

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
