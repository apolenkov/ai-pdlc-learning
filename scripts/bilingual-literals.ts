export type LiteralNode = Readonly<{
  tag: 'code' | 'pre';
  text: string;
  marker?: string;
}>;

export type LiteralMismatch = Readonly<{
  index: number;
  english: LiteralNode | undefined;
  russian: LiteralNode | undefined;
}>;

export type LiteralCompareOptions = Readonly<{
  /** Ordinals among `pre` nodes and their required policy marker. */
  allowedPreText?: ReadonlyMap<number, 'template' | 'prompt'>;
  /** Ordinals among `code` nodes and the only allowed bilingual prompt text values. */
  allowedInlinePromptText?: ReadonlyMap<number, ReadonlySet<string>>;
  /** Treat any marked node outside the route-scoped allowlist as a mismatch. */
  rejectUnexpectedMarkers?: boolean;
}>;

const artifactPatterns = [
  /(?<![\p{L}\p{N}])(?:[\p{L}\p{N}_.-]+\/)+[\p{L}\p{N}_.-]+(?![\p{L}\p{N}])/gu,
  /(?<![\p{L}\p{N}])[\p{L}\p{N}_-]+\.(?:md|html|txt|json|docx|csv|ya?ml)(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])(?:feat|feature|fix|change|release|main|master|develop)[/-][\p{L}\p{N}_./-]+(?![\p{L}\p{N}])/giu,
];

/**
 * Find literal file paths, filenames, and branch-like names even when prose omits code marks.
 * `X.en.md` is the English file of `X.md`, so both give the same identifier.
 */
export const extractMarkdownArtifactIdentifiers = (markdown: string): string[] =>
  artifactPatterns.flatMap((pattern) =>
    // A sentence-final period is prose, not part of the path: "SKILL.md." equals "SKILL.md".
    [...markdown.replaceAll(/\.en\.md(?![\p{L}\p{N}])/gu, '.md').matchAll(pattern)].map((match) =>
      match[0].replace(/\.+$/u, ''),
    ),
  );

/** Compare code/pre nodes as the browser receives them, preserving their exact text. */
export const compareLiteralNodes = (
  english: readonly LiteralNode[],
  russian: readonly LiteralNode[],
  options: LiteralCompareOptions = {},
): LiteralMismatch[] => {
  const mismatches: LiteralMismatch[] = [];
  let preOrdinal = 0;
  let codeOrdinal = 0;
  for (let index = 0; index < Math.max(english.length, russian.length); index += 1) {
    const englishNode = english[index];
    const russianNode = russian[index];
    if (!literalPairMatches(englishNode, russianNode, preOrdinal, codeOrdinal, options))
      mismatches.push({ index, english: englishNode, russian: russianNode });
    if (englishNode?.tag === 'pre' || russianNode?.tag === 'pre') preOrdinal += 1;
    if (englishNode?.tag === 'code' || russianNode?.tag === 'code') codeOrdinal += 1;
  }
  return mismatches;
};

const literalPairMatches = (
  english: LiteralNode | undefined,
  russian: LiteralNode | undefined,
  preOrdinal: number,
  codeOrdinal: number,
  options: LiteralCompareOptions,
): boolean => {
  if (!english || !russian || english.tag !== russian.tag) return false;
  if (!markerPolicyMatches(english, russian, preOrdinal, codeOrdinal, options)) return false;
  if (english.tag === 'pre') {
    const marker = options.allowedPreText?.get(preOrdinal);
    if (marker !== undefined)
      return (
        english.marker === marker &&
        russian.marker === marker &&
        english.text !== russian.text &&
        protectedPreLiteralsMatch(english.text, russian.text)
      );
  }
  if (english.tag === 'code') {
    const allowedText = options.allowedInlinePromptText?.get(codeOrdinal);
    if (allowedText !== undefined)
      return (
        english.marker === 'prompt' &&
        russian.marker === 'prompt' &&
        english.text !== russian.text &&
        allowedText.has(english.text) &&
        allowedText.has(russian.text)
      );
  }
  return english.text === russian.text && english.marker === russian.marker;
};

const markerPolicyMatches = (
  english: LiteralNode,
  russian: LiteralNode,
  preOrdinal: number,
  codeOrdinal: number,
  options: LiteralCompareOptions,
): boolean => {
  if (!options.rejectUnexpectedMarkers || (!english.marker && !russian.marker)) return true;
  const expectedMarker =
    english.tag === 'pre'
      ? options.allowedPreText?.get(preOrdinal)
      : options.allowedInlinePromptText?.has(codeOrdinal)
        ? 'prompt'
        : undefined;
  return (
    expectedMarker !== undefined &&
    english.marker === expectedMarker &&
    russian.marker === expectedMarker
  );
};

const protectedPreLiteralsMatch = (english: string, russian: string): boolean => {
  const englishMarkdownLiterals = extractMarkdownLiteralRuns(unwrapMarkdownFence(english));
  const russianMarkdownLiterals = extractMarkdownLiteralRuns(unwrapMarkdownFence(russian));
  return (
    JSON.stringify(englishMarkdownLiterals) === JSON.stringify(russianMarkdownLiterals) &&
    JSON.stringify(extractMarkdownArtifactIdentifiers(english)) ===
      JSON.stringify(extractMarkdownArtifactIdentifiers(russian))
  );
};

const unwrapMarkdownFence = (text: string): string =>
  /^\s*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1\s*$/u.exec(text)?.[2] ?? text;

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
