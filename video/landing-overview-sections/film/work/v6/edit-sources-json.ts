export class PythonFloat {
  readonly value: number;

  constructor(value: number) {
    this.value = value;
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function numberPaths(json: string): Set<string> {
  const paths = new Set<string>();
  let cursor = 0;
  const skipSpace = () => {
    while (/\s/u.test(json[cursor] ?? '')) cursor += 1;
  };
  const readString = (): string => {
    const start = cursor;
    cursor += 1;
    let escaped = false;
    while (cursor < json.length) {
      const character = json[cursor++];
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') {
        const value: unknown = JSON.parse(json.slice(start, cursor));
        assert(typeof value === 'string', 'expected a JSON string');
        return value;
      }
    }
    throw new Error('unterminated JSON string');
  };
  const visit = (path: string): void => {
    skipSpace();
    const character = json[cursor];
    if (character === '{') {
      cursor += 1;
      skipSpace();
      while (json[cursor] !== '}') {
        const key = readString();
        skipSpace();
        assert(json[cursor] === ':', 'expected a JSON object colon');
        cursor += 1;
        visit(`${path}[${JSON.stringify(key)}]`);
        skipSpace();
        if (json[cursor] !== ',') break;
        cursor += 1;
        skipSpace();
      }
      assert(json[cursor] === '}', 'expected a JSON object end');
      cursor += 1;
      return;
    }
    if (character === '[') {
      cursor += 1;
      skipSpace();
      let index = 0;
      while (json[cursor] !== ']') {
        visit(`${path}[${index}]`);
        index += 1;
        skipSpace();
        if (json[cursor] !== ',') break;
        cursor += 1;
        skipSpace();
      }
      assert(json[cursor] === ']', 'expected a JSON array end');
      cursor += 1;
      return;
    }
    if (character === '"') {
      readString();
      return;
    }
    const token = json.slice(cursor).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u)?.[0];
    if (token) {
      if (/[.eE]/u.test(token)) paths.add(path);
      cursor += token.length;
      return;
    }
    const literal = json.slice(cursor).match(/^(?:true|false|null)/u)?.[0];
    assert(literal, 'invalid JSON value');
    cursor += literal.length;
  };
  visit('$');
  skipSpace();
  assert(cursor === json.length, 'unexpected trailing JSON data');
  return paths;
}

export function sceneFloatPaths(source: string, updatedSceneIndex: number): Set<string> {
  const paths = numberPaths(source);
  paths.add(`$[${updatedSceneIndex}]["duration"]`);
  paths.add(`$[${updatedSceneIndex}]["audioDuration"]`);
  return paths;
}

export function arrayFloatKinds(json: string, field: string): boolean[] {
  const fieldPattern = field.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const match = new RegExp(`"${fieldPattern}"\\s*:\\s*\\[([^\\]]*)\\]`, 'u').exec(json);
  assert(match, `alignment is missing ${field}`);
  const values = match[1];
  assert(values !== undefined, `alignment array capture is missing for ${field}`);
  if (values.trim() === '') return [];
  return values.split(',').map((value) => /[.eE]/u.test(value.trim()));
}

function pythonFloat(value: number): string {
  if (Object.is(value, -0)) return '-0.0';
  return Number.isInteger(value) ? `${value}.0` : String(value);
}

export function pythonJson(value: unknown): string {
  if (value instanceof PythonFloat) return pythonFloat(value.value);
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(pythonJson).join(', ')}]`;
  const entries = Object.entries(value).map(
    ([key, item]) => `${JSON.stringify(key)}: ${pythonJson(item)}`,
  );
  return `{${entries.join(', ')}}`;
}

export function pythonPrettyJson(
  value: unknown,
  floatPaths: Set<string>,
  depth = 0,
  path = '$',
): string {
  const indentation = '  '.repeat(depth);
  if (typeof value === 'number') {
    return floatPaths.has(path) ? pythonFloat(value) : JSON.stringify(value);
  }
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const children = value.map(
      (item, index) =>
        `${'  '.repeat(depth + 1)}${pythonPrettyJson(item, floatPaths, depth + 1, `${path}[${index}]`)}`,
    );
    return `[\n${children.join(',\n')}\n${indentation}]`;
  }
  const entries = Object.entries(value).map(
    ([childKey, item]) =>
      `${'  '.repeat(depth + 1)}${JSON.stringify(childKey)}: ${pythonPrettyJson(item, floatPaths, depth + 1, `${path}[${JSON.stringify(childKey)}]`)}`,
  );
  if (entries.length === 0) return '{}';
  return `{\n${entries.join(',\n')}\n${indentation}}`;
}
