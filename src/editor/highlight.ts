type TokenKind = 'comment' | 'string' | 'number' | 'attribute' | 'keyword' | 'type' | 'function';

/** Tried in order at each position. Covers WGSL, and the JavaScript that the exercises use. */
const TOKEN = new RegExp(
  [
    /(?<comment>\/\/.*|\/\*[^]*?(?:\*\/|$))/,
    /(?<string>"[^"\n]*"?|'[^'\n]*'?)/,
    /(?<attribute>@\w+)/,
    /(?<number>\b(?:0[xX][\da-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?)[iufh]?(?!\w)|\.\d+(?:[eE][+-]?\d+)?[fh]?(?!\w))/,
    /(?<keyword>\b(?:alias|async|await|break|case|const|const_assert|continue|continuing|default|diagnostic|discard|else|enable|false|fn|for|function|if|let|loop|new|override|requires|return|struct|switch|true|var|while)\b)/,
    /(?<type>\b(?:bool|[fiu]32|f16|vec[234][fhiu]?|mat[234]x[234][fh]?|array|atomic|ptr|sampler|sampler_comparison|texture_\w+)\b)/,
    /(?<function>\b[a-zA-Z_]\w*(?=\s*\())/,
    // Takes other words whole, so that nothing matches in the middle of one.
    /\w+/,
  ]
    .map((part) => part.source)
    .join('|'),
  'g',
);

/** Splits code into text and `<span class="token-…">` nodes. Their text adds up to `source`. */
export function highlight(source: string): (string | HTMLSpanElement)[] {
  const nodes: (string | HTMLSpanElement)[] = [];
  let end = 0;
  for (const match of source.matchAll(TOKEN)) {
    const kind = Object.entries(match.groups!).find(([, text]) => text !== undefined)?.[0] as
      | TokenKind
      | undefined;
    if (!kind) continue;
    const span = document.createElement('span');
    span.className = `token-${kind}`;
    span.textContent = match[0];
    nodes.push(source.slice(end, match.index), span);
    end = match.index + match[0].length;
  }
  nodes.push(source.slice(end));
  return nodes;
}
