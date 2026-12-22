import type { Parser, ParserOptions } from "prettier";
import * as babel from "prettier/plugins/babel";
import * as typescript from "prettier/plugins/typescript";

import preprocessor from "./preprocessor";

function withSortedAttributes(parser: Parser): Parser {
  return {
    ...parser,
    preprocess(code: string, options: ParserOptions) {
      const result = parser.preprocess?.(code, options) ?? code;
      // Only recent versions of Prettier wait for promises, so one is returned only if the original parser does it
      return typeof result === "string" ? preprocessor(result) : result.then(preprocessor);
    },
  };
}

export const parsers = {
  babel: withSortedAttributes(babel.parsers.babel),
  "babel-ts": withSortedAttributes(babel.parsers["babel-ts"]),
  typescript: withSortedAttributes(typescript.parsers.typescript),
};
