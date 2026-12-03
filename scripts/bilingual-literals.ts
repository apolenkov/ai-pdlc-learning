export type LiteralNode = Readonly<{
  tag: 'code' | 'pre';
  text: string;
}>;

export type LiteralMismatch = Readonly<{
  index: number;
  english: LiteralNode | undefined;
  russian: LiteralNode | undefined;
}>;

const artifactPatterns = [
  /(?<![\p{L}\p{N}])(?:[\p{L}\p{N}_.-]+\/)+[\p{L}\p{N}_.-]+(?![\p{L}\p{N}])/gu,
  /(?<![\p{L}\p{N}])[\p{L}\p{N}_-]+\.(?:md|html|txt|json|docx|csv|ya?ml)(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])(?:feat|feature|fix|change|release|main|master|develop)[/-][\p{L}\p{N}_./-]+(?![\p{L}\p{N}])/giu,
];

/** Find literal file paths, filenames, and branch-like names even when prose omits code marks. */
export const extractMarkdownArtifactIdentifiers = (markdown: string): string[] =>
  artifactPatterns.flatMap((pattern) => [...markdown.matchAll(pattern)].map((match) => match[0]));

/** Compare code/pre nodes as the browser receives them, preserving their exact text. */
export const compareLiteralNodes = (
  english: readonly LiteralNode[],
  russian: readonly LiteralNode[],
): LiteralMismatch[] => {
  const mismatches: LiteralMismatch[] = [];
  for (let index = 0; index < Math.max(english.length, russian.length); index += 1) {
    const englishNode = english[index];
    const russianNode = russian[index];
    if (englishNode?.tag !== russianNode?.tag || englishNode?.text !== russianNode?.text)
      mismatches.push({ index, english: englishNode, russian: russianNode });
  }
  return mismatches;
};

/** Extract fenced blocks, inline code spans, and literal HTML code elements from Markdown. */
export const extractMarkdownLiteralRuns = (markdown: string): LiteralNode[] => {
  const result: LiteralNode[] = [];
  const lines = markdown.split(/(?<=\n)/u);
  let fence: { marker: '`' | '~'; length: number; text: string } | undefined;
  let prose = '';
  const flushProse = (): void => {
    const htmlCode = /<code\b[^>]*>([\s\S]*?)<\/code>/giu;
    let withoutHtmlCode = prose;
    for (const match of prose.matchAll(htmlCode)) {
      result.push({ tag: 'code', text: match[1] ?? '' });
      withoutHtmlCode = withoutHtmlCode.replace(match[0], '');
    }
    const spans = /(`+)([^`\n]*?)\1/gu;
    for (const match of withoutHtmlCode.matchAll(spans))
      result.push({ tag: 'code', text: match[2] ?? '' });
    prose = '';
  };

  for (const line of lines) {
    const opening = /^\s*(`{3,}|~{3,})(?:[^\n]*)?(?:\n)?$/u.exec(line);
    if (fence) {
      fence.text += line;
      const closing = new RegExp(`^\\s*${fence.marker}{${fence.length},}\\s*(?:\\n)?$`, 'u');
      if (closing.test(line)) {
        result.push({ tag: 'pre', text: fence.text });
        fence = undefined;
      }
      continue;
    }
    if (opening) {
      flushProse();
      const marker = opening[1]![0] === '`' ? '`' : '~';
      fence = { marker, length: opening[1]!.length, text: line };
      continue;
    }
    prose += line;
  }
  if (fence) result.push({ tag: 'pre', text: fence.text });
  flushProse();
  return result;
};
