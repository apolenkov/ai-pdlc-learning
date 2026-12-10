#!/usr/bin/env node
/** Measure word-level music ducking from the stems and alignment of one mix. */

import { runDuck, type DuckOptions } from './duck-analysis.ts';

function usage(): never {
  console.log(
    'Usage: node --experimental-strip-types video/_shared/tools/duck.ts --mp4 FILE --stems DIR --film DIR --out FILE [--attack MS] [--short S] [--context S] [--png FILE]',
  );
  process.exit(0);
}

function parseOptions(args: string[]): DuckOptions {
  if (args.includes('--help') || args.includes('-h')) usage();
  const allowed = new Set([
    '--stems',
    '--attack',
    '--short',
    '--context',
    '--mp4',
    '--film',
    '--out',
    '--png',
  ]);
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (key === undefined) throw new Error('Unexpected missing option');
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    if (!allowed.has(key)) throw new Error(`Unknown option: ${key}`);
    const value = args[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`Missing value for ${key}`);
    }
    if (values.has(key)) throw new Error(`Repeated option: ${key}`);
    values.set(key, value);
    index += 1;
  }

  const required = (name: string): string => {
    const value = values.get(name);
    if (value === undefined) throw new Error(`Missing required option: ${name}`);
    return value;
  };
  const number = (name: string, fallback: number): number => {
    const raw = values.get(name);
    const value = raw === undefined ? fallback : Number(raw);
    if (!Number.isFinite(value)) throw new Error(`Invalid number for ${name}: ${raw}`);
    return value;
  };

  const png = values.get('--png');
  return {
    stems: required('--stems'),
    attack: number('--attack', 150),
    short: number('--short', 0.15),
    context: number('--context', 0.3),
    mp4: required('--mp4'),
    film: required('--film'),
    out: required('--out'),
    ...(png === undefined ? {} : { png }),
  };
}

await runDuck(parseOptions(process.argv.slice(2)));
