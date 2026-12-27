import type { FillState } from '../../renderer/stencil-state';

/** A mistake in the reader's code, with the line it is on. */
export class SourceError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(message);
  }
}

const DRAWS = ['stencilFront', 'stencilBack', 'cover'] as const;
const FIELDS: Record<string, readonly string[]> = {
  compare: [
    'never',
    'less',
    'equal',
    'less-equal',
    'greater',
    'not-equal',
    'greater-equal',
    'always',
  ],
  passOp: [],
  failOp: [],
};
const OPERATIONS = [
  'keep',
  'zero',
  'replace',
  'invert',
  'increment-clamp',
  'decrement-clamp',
  'increment-wrap',
  'decrement-wrap',
];
FIELDS.passOp = FIELDS.failOp = OPERATIONS;

interface Token {
  text: string;
  line: number;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /\s+|\/\/.*|\/\*[^]*?\*\/|"[^"\n]*"|'[^'\n]*'|[\w-]+|[^]/g;
  let line = 1;
  for (const [text] of source.matchAll(pattern)) {
    if (!/^(\s|\/\/|\/\*)/.test(text)) {
      if (text === '"' || text === "'") throw new SourceError('This text needs a closing quote.', line);
      tokens.push({ text, line });
    }
    line += text.split('\n').length - 1;
  }
  tokens.push({ text: '', line });
  return tokens;
}

/**
 * Reads the exercise's three stencil states, written as `name: { field: "value" }`.
 *
 * This is a tiny parser instead of `eval` so that every mistake gets a line
 * number and a list of what is allowed there.
 */
export function parseFillState(source: string): FillState {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position]!;
  const describe = (token: Token) => (token.text ? `“${token.text}”` : 'the end of the code');
  const expect = (text: string) => {
    const token = tokens[position]!;
    if (token.text !== text) {
      throw new SourceError(`Expected “${text}” but found ${describe(token)}.`, token.line);
    }
    position++;
  };
  const key = (allowed: readonly string[]) => {
    const token = peek();
    const name = token.text.replace(/^(["'])(.*)\1$/, '$2');
    if (!allowed.includes(name)) {
      throw new SourceError(
        `Expected ${allowed.join(', ')} but found ${describe(token)}.`,
        token.line,
      );
    }
    position++;
    expect(':');
    return name;
  };

  const state: Record<string, Record<string, string>> = {};
  while (peek().text !== '') {
    const draw = key(DRAWS);
    const face: Record<string, string> = (state[draw] = {});
    expect('{');
    while (peek().text !== '}') {
      const field = key(Object.keys(FIELDS));
      const token = peek();
      const value = token.text.slice(1, -1);
      if (!/^["']/.test(token.text)) {
        throw new SourceError(`Expected a value in quotes but found ${describe(token)}.`, token.line);
      }
      if (!FIELDS[field]!.includes(value)) {
        throw new SourceError(
          `“${value}” is not a ${field}. Use one of: ${FIELDS[field]!.join(', ')}.`,
          token.line,
        );
      }
      face[field] = value;
      position++;
      if (peek().text !== '}') expect(',');
    }
    expect('}');
    if (peek().text === ',') position++;
  }
  for (const draw of DRAWS) {
    if (!state[draw]) throw new SourceError(`${draw} is missing.`, peek().line);
  }
  // Every key and value was checked against WebGPU's own names above.
  return state as unknown as FillState;
}
