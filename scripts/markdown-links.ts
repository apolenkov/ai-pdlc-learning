/**
 * Targets of Markdown links: inline `[t](target)`, with or without a title, and reference
 * definitions `[ref]: target`. Fenced blocks (backticks or tildes) and inline code are code, not links.
 */
const PARTS =
  /(^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\2[`~]*[ \t]*$|`[^`\n]*`)|(\]\(\s*<?)([^)\s>]+)|(^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*<?)([^\s>]+)/gmu;

/** Rewrite the target of every link outside code; `map` gets the target with its fragment. */
const mapTargets = (markdown: string, map: (target: string) => string): string =>
  markdown.replaceAll(
    PARTS,
    (
      match,
      code?: string,
      _fence?: string,
      inlineHead?: string,
      inline?: string,
      refHead?: string,
      ref?: string,
    ) => (code ? match : `${inlineHead ?? refHead ?? ''}${map((inlineHead ? inline : ref) ?? '')}`),
  );

const hasScheme = (target: string): boolean => /^[a-z][a-z\d+.-]*:/iu.test(target);

/** Paths (without fragment) of the links to `.md` files that are not URLs. */
export const markdownTargets = (markdown: string): string[] => {
  const targets: string[] = [];
  mapTargets(markdown, (target) => {
    const path = target.split('#')[0] ?? '';
    if (path.endsWith('.md') && !hasScheme(path)) targets.push(path);
    return target;
  });
  return targets;
};

/**
 * The site serves an English `X.en.md` as `X.md` in its own tree, so a link to `Y.en.md` inside it
 * must name `Y.md` there; on GitHub the same file keeps the link to `Y.en.md`.
 */
export const siteMarkdownLinks = (markdown: string): string =>
  mapTargets(markdown, (target) =>
    hasScheme(target) || target.startsWith('/')
      ? target
      : target.replace(/^(.*?)\.en\.md(?=#|$)/u, '$1.md'),
  );
