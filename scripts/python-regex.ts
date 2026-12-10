import { spawnSync } from 'node:child_process';

export interface PythonRegexRule {
  readonly label: string;
  readonly pattern: string;
  readonly flags: string;
}

export interface RegexMatch {
  readonly labels: string[];
  readonly redacted: string;
}

const ADAPTER = String.raw`
import json, re, sys

request = json.loads(sys.stdin.buffer.read())

def write_response(value):
    output = json.dumps(value, ensure_ascii=True).encode("utf-8") + b"\n"
    sys.stdout.buffer.write(output)

rules = []
for index, rule in enumerate(request["rules"]):
    flags = 0
    if "i" in rule["flags"]: flags |= re.IGNORECASE
    if "m" in rule["flags"]: flags |= re.MULTILINE
    if "s" in rule["flags"]: flags |= re.DOTALL
    try:
        rules.append((rule["label"], re.compile(rule["pattern"], flags)))
    except Exception:
        write_response({"invalidRule": index})
        sys.exit(2)

results = []
redact_indexes = set(request["redactIndexes"])
for index, text in enumerate(request["texts"]):
    labels = [label for label, pattern in rules if pattern.search(text)]
    redacted = text if index in redact_indexes else ""
    if index in redact_indexes:
        for _, pattern in rules:
            redacted = pattern.sub("[redacted]", redacted)
    results.append({"labels": labels, "redacted": redacted})
write_response({"results": results})
`;

interface AdapterResponse {
  readonly invalidRule?: number;
  readonly results?: RegexMatch[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseResponse(value: unknown): AdapterResponse {
  if (!isRecord(value))
    throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
  if (typeof value.invalidRule === 'number') return { invalidRule: value.invalidRule };
  if (!Array.isArray(value.results))
    throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
  const results: RegexMatch[] = [];
  for (const result of value.results) {
    if (!isRecord(result) || typeof result.redacted !== 'string' || !Array.isArray(result.labels)) {
      throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
    }
    const labels = result.labels;
    if (!labels.every((label): label is string => typeof label === 'string')) {
      throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
    }
    results.push({ labels, redacted: result.redacted });
  }
  return { results };
}

function runAdapter(
  rules: readonly PythonRegexRule[],
  texts: readonly string[],
  redactIndexes: readonly number[],
): AdapterResponse {
  const result = spawnSync('python3', ['-I', '-c', ADAPTER], {
    input: JSON.stringify({ rules, texts, redactIndexes }),
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(`corp-guard: Python 3 regex adapter could not start: ${result.error.message}`);
  }
  const exitReason = result.signal
    ? `terminated by signal ${result.signal}`
    : `exited with status ${result.status ?? 'unknown'}`;
  let response: unknown;
  try {
    response = JSON.parse(result.stdout);
  } catch {
    if (result.signal || result.status !== 0) {
      throw new Error(`corp-guard: Python 3 regex adapter ${exitReason}; see CONTRIBUTING.md`);
    }
    throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
  }
  const parsed = parseResponse(response);
  if (result.signal || (result.status !== 0 && typeof parsed.invalidRule !== 'number')) {
    throw new Error(`corp-guard: Python 3 regex adapter ${exitReason}; see CONTRIBUTING.md`);
  }
  return parsed;
}

export function validatePythonRegexes(rules: readonly PythonRegexRule[]): number | undefined {
  try {
    const response = runAdapter(rules, [], []);
    if (typeof response.invalidRule === 'number') return response.invalidRule;
    if (response.results?.length !== 0)
      throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
    return undefined;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('corp-guard:')) throw error;
    throw new Error('corp-guard: Python 3 regex adapter failed', { cause: error });
  }
}

export function matchPythonRegexes(
  rules: readonly PythonRegexRule[],
  texts: readonly string[],
  redactIndexes: readonly number[],
): RegexMatch[] {
  const response = runAdapter(rules, texts, redactIndexes);
  if (typeof response.invalidRule === 'number')
    throw new Error('corp-guard: stop-list regex became invalid after validation');
  if (!Array.isArray(response.results) || response.results.length !== texts.length) {
    throw new Error('corp-guard: Python 3 regex adapter returned invalid output');
  }
  return response.results;
}
