# prettier-plugin-jsx-attr-sort

[![npm](https://img.shields.io/npm/v/prettier-plugin-jsx-attr-sort)](https://www.npmjs.com/package/prettier-plugin-jsx-attr-sort)
[![CI](https://github.com/mattiamalonni/prettier-plugin-jsx-attr-sort/actions/workflows/ci.yml/badge.svg)](https://github.com/mattiamalonni/prettier-plugin-jsx-attr-sort/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/prettier-plugin-jsx-attr-sort)](LICENSE)

A Prettier plugin that automatically sorts JSX attributes for improved code consistency and readability.

## Features

- ✅ Sorts JSX attributes alphabetically
- ✅ Keeps special attributes (`key`, `ref`) at the beginning
- ✅ Preserves spread attributes in their original position
- ✅ Lets you choose which attributes go first and last
- ✅ Works with TypeScript, JavaScript, Flow and MDX
- ✅ Works together with `prettier-plugin-tailwindcss` and other plugins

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

1. **Special attributes first**: `key` and `ref` come before the other attributes, unless you [choose others](#options)
2. **Alphabetical sorting**: All other attributes are sorted alphabetically
3. **Spread preservation**: Spread attributes (`{...props}`) remain in their original position, and attributes are never moved across them, since that could change which value wins
4. **Comments**: attributes with a comment between them are left as they are, unless you [choose to move them](#comments)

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

## Options

| Option                      | Default          | Description                                                                                        |
| --------------------------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| `jsxAttrSortFirst`          | `["key", "ref"]` | Attributes to place first, in the given order                                                      |
| `jsxAttrSortLast`           | `[]`             | Attributes to place last, in the given order                                                       |
| `jsxAttrSortOrder`          | `"alphabetical"` | How to sort the others: `"natural"` puts `x2` before `x10`, `"none"` leaves them in their order    |
| `jsxAttrSortIgnoreElements` | `[]`             | Elements to leave as they are, such as `["Trans", "motion.*"]`                                     |
| `jsxAttrSortComments`       | `"skip"`         | `"move"` also sorts attributes with [comments](#comments) between them                             |
| `jsxAttrSortKeepGroups`     | `false`          | Sort the attributes between two blank lines on their own, so that you can group them as you prefer |

In the lists, `*` matches any characters. The first two also accept:

- `<shorthand>`: the attributes without a value, such as `disabled`
- `<callback>`: the ones such as `onClick`, but not `only`
- `img[src]`: an attribute of some elements only, as in `motion.*[animate]`

An exact name wins over a group, and a rule for some elements wins over the same one for all of them.

For example, to start with `id` and the attributes without a value, and end with the event handlers:

```json
{
  "plugins": ["prettier-plugin-jsx-attr-sort"],
  "jsxAttrSortFirst": ["key", "ref", "id", "<shorthand>"],
  "jsxAttrSortLast": ["<callback>"]
}
```

To start with the most important attributes of each element:

```json
{
  "plugins": ["prettier-plugin-jsx-attr-sort"],
  "jsxAttrSortFirst": ["key", "ref", "img[src]", "img[alt]", "input[type]", "input[name]"]
}
```

### Comments

With `"jsxAttrSortComments": "move"`, the comments above an attribute and the one at the end of its line move together with it:

```jsx
// Before
<Input
  // @ts-expect-error missing in the types
  value={value}
  name="email" // must match the API
  autoFocus
/>

// After
<Input
  autoFocus
  name="email" // must match the API
  // @ts-expect-error missing in the types
  value={value}
/>
```

It is not the default because a comment can also be the title of several attributes. In that case, separate them with blank lines and use `jsxAttrSortKeepGroups`.

### Skipping some code

Put a comment before an element to leave its attributes as they are, including the ones of the elements inside it:

```jsx
<>
  {/* jsx-attr-sort-ignore */}
  <Rect y={0} x={0} height={10} width={20} />
</>
```

Prettier still formats it, unlike with `prettier-ignore`, which this plugin follows too.

To skip a whole file, write `// jsx-attr-sort-ignore-file` anywhere in it.

## Tailwind CSS and Other Plugins

Prettier uses only the last plugin that handles a language. This plugin runs the one listed before it too, so list it **last**:

```json
{
  "plugins": [
    "@ianvs/prettier-plugin-sort-imports",
    "prettier-plugin-tailwindcss",
    "prettier-plugin-jsx-attr-sort"
  ]
}
```

> [!NOTE]
> The Tailwind CSS documentation asks to list `prettier-plugin-tailwindcss` last. With this plugin, it goes second to last.
>
> Plugins that change the code before it is parsed, such as the ones that sort imports, need Prettier 3.7 or later.

[`@prettier/plugin-oxc`](https://github.com/prettier/prettier/tree/main/packages/plugin-oxc) and [`@prettier/plugin-hermes`](https://github.com/prettier/prettier/tree/main/packages/plugin-hermes) work in the same way: list them before this plugin.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

[MIT](LICENSE)
