# prettier-plugin-jsx-attr-sort

[![npm](https://img.shields.io/npm/v/prettier-plugin-jsx-attr-sort)](https://www.npmjs.com/package/prettier-plugin-jsx-attr-sort)
[![CI](https://github.com/mattiamalonni/prettier-plugin-jsx-attr-sort/actions/workflows/ci.yml/badge.svg)](https://github.com/mattiamalonni/prettier-plugin-jsx-attr-sort/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/prettier-plugin-jsx-attr-sort)](LICENSE)

A Prettier plugin that automatically sorts JSX attributes for improved code consistency and readability.

## Features

- ✅ Sorts JSX attributes alphabetically
- ✅ Keeps special attributes (`key`, `ref`) at the beginning
- ✅ Preserves spread attributes in their original position
- ✅ Works with TypeScript and JavaScript
- ✅ Seamlessly integrates with your existing Prettier configuration

## Installation

```bash
npm install --save-dev prettier-plugin-jsx-attr-sort
```

or with yarn:

```bash
yarn add --dev prettier-plugin-jsx-attr-sort
```

or with pnpm:

```bash
pnpm add --save-dev prettier-plugin-jsx-attr-sort
```

## Usage

Add the plugin to your Prettier configuration:

```json
{
  "plugins": ["prettier-plugin-jsx-attr-sort"]
}
```

### Before

```jsx
<Button
  onClick={handleClick}
  disabled={isDisabled}
  className="btn-primary"
  type="button"
  ref={buttonRef}
  key="submit-btn"
  aria-label="Submit form"
  data-testid="submit-button"
>
  Submit
</Button>
```

### After

```jsx
<Button
  key="submit-btn"
  ref={buttonRef}
  aria-label="Submit form"
  className="btn-primary"
  data-testid="submit-button"
  disabled={isDisabled}
  onClick={handleClick}
  type="button"
>
  Submit
</Button>
```

## How it works

The plugin follows these sorting rules:

1. **Special attributes first**: `key` and `ref` come before the other attributes
2. **Alphabetical sorting**: All other attributes are sorted alphabetically
3. **Spread preservation**: Spread attributes (`{...props}`) remain in their original position, and attributes are never moved across them, since that could change which value wins
4. **Comments**: attributes with a comment between them are left as they are, and so is code marked with `prettier-ignore`

Only the attributes move: the rest of the file is passed to Prettier untouched.

### Example with spread attributes

```jsx
// Before
<Component
  onClick={handleClick}
  {...commonProps}
  className="example"
  disabled={true}
  {...moreProps}
  aria-label="Example"
  key="example"
/>

// After
<Component
  onClick={handleClick}
  {...commonProps}
  className="example"
  disabled={true}
  {...moreProps}
  key="example"
  aria-label="Example"
/>
```

## Requirements

- Node.js >= 18.0.0
- Prettier >= 3.0.0

## Tailwind CSS Compatibility

This plugin and `prettier-plugin-tailwindcss` cannot be active in the same Prettier run: both replace the same parsers, so only the one listed last in `plugins` has an effect. The [pull request](https://github.com/tailwindlabs/prettier-plugin-tailwindcss/pull/383) that would have made them work together was closed.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

[MIT](LICENSE)
