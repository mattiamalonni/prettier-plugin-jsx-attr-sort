// Runs on the oldest supported version of Node.js, where the development tools do not work
import assert from 'node:assert/strict';

import { format } from 'prettier';

import * as plugin from '../dist/index.js';

for (const parser of ['babel', 'typescript', 'flow']) {
  const output = await format('<A b a={<B d c />} />;', { parser, plugins: [plugin] });
  assert.equal(output, '<A a={<B c d />} b />;\n');
}
const options = { jsxAttrSortFirst: ['img[src]'], jsxAttrSortOrder: 'natural' };
const output = await format('<img x10 x9 src />;', {
  parser: 'babel',
  plugins: [plugin],
  ...options,
});
assert.equal(output, '<img src x9 x10 />;\n');
console.log(`OK on Node.js ${process.version}`);
