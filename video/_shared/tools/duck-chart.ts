import { execFileSync } from 'node:child_process';

export interface ChartWord {
  t0: number;
  t1: number;
}

export interface DuckChart {
  sampleRate: number;
  starts: number[];
  musicRms: Float64Array;
  duckedRms: Float64Array;
  words: ChartWord[];
}

function levelPath(
  values: Float64Array,
  starts: number[],
  sampleRate: number,
  color: string,
  width: number,
  offsetDb = 0,
): string {
  if (values.length !== starts.length)
    throw new Error('Chart RMS and time arrays differ in length');
  const plotLeft = 82;
  const plotTop = 44;
  const plotWidth = 1434;
  const plotHeight = 352;
  const x = (seconds: number) => plotLeft + (seconds / 8.2) * plotWidth;
  const y = (db: number) => plotTop + ((-18 - db) / 46) * plotHeight;
  const points = Array.from(values, (value, index) => {
    const start = starts[index];
    if (start === undefined) throw new Error(`Chart time ${index} is missing`);
    const db = 20 * Math.log10(Math.max(value, 1e-9)) + offsetDb;
    const command = index === 0 ? 'M' : 'L';
    return `${command}${x(start / sampleRate).toFixed(2)},${y(db).toFixed(2)}`;
  });
  return `<path d="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
}

function gridLines(): string[] {
  const width = 1540;
  const height = 462;
  const left = 82;
  const right = 24;
  const top = 44;
  const bottom = 66;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const x = (seconds: number) => left + (seconds / 8.2) * plotWidth;
  const y = (db: number) => top + ((-18 - db) / 46) * plotHeight;
  const grid: string[] = [];
  for (let db = -60; db <= -20; db += 10) {
    const yy = y(db);
    grid.push(`<line x1="${left}" y1="${yy}" x2="${width - right}" y2="${yy}" stroke="#d7dce1"/>`);
    grid.push(`<text x="${left - 12}" y="${yy + 5}" text-anchor="end">${db}</text>`);
  }
  for (let seconds = 0; seconds <= 8; seconds += 1) {
    const xx = x(seconds);
    grid.push(`<line x1="${xx}" y1="${top}" x2="${xx}" y2="${height - bottom}" stroke="#e2e5e9"/>`);
    grid.push(`<text x="${xx}" y="${height - bottom + 22}" text-anchor="middle">${seconds}</text>`);
  }
  return grid;
}

function wordSpans(words: ChartWord[]): string[] {
  const left = 82;
  const top = 44;
  const plotWidth = 1434;
  const x = (seconds: number) => left + (seconds / 8.2) * plotWidth;
  return words.map(
    (word) =>
      `<rect x="${x(word.t0)}" y="${top}" width="${Math.max(0, x(word.t1) - x(word.t0))}" height="352" fill="#f4c542" fill-opacity="0.16"/>`,
  );
}

function makeSvg(chart: DuckChart): string {
  const width = 1540;
  const height = 462;
  const left = 82;
  const right = 24;
  const top = 44;
  const bottom = 66;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const targetPath = levelPath(chart.musicRms, chart.starts, chart.sampleRate, '#d24', 1, -5);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    '<rect width="100%" height="100%" fill="white"/>',
    '<g font-family="Arial, sans-serif" font-size="12" fill="#222">',
    ...gridLines(),
    `<text x="${left + plotWidth / 2}" y="${height - 12}" text-anchor="middle">время ролика, с (сцена 1)</text>`,
    `<text x="18" y="${top + plotHeight / 2}" text-anchor="middle" transform="rotate(-90 18 ${top + plotHeight / 2})">RMS, дБFS</text>`,
    `<text x="${width / 2}" y="22" text-anchor="middle" font-size="15">Дак музыки под голос, сцена 1 (жёлтые — слова alignment)</text>`,
    '</g>',
    '<defs>',
    `<clipPath id="plot-clip"><rect x="${left}" y="${top}" width="${plotWidth}" height="${plotHeight}"/></clipPath>`,
    '</defs>',
    `<g clip-path="url(#plot-clip)">${wordSpans(chart.words).join('')}${levelPath(chart.musicRms, chart.starts, chart.sampleRate, '#888', 1)}${levelPath(chart.duckedRms, chart.starts, chart.sampleRate, '#1b6ca8', 1.3)}${targetPath}</g>`,
    `<g font-family="Arial, sans-serif" font-size="11"><line x1="${width - 320}" y1="${height - 32}" x2="${width - 295}" y2="${height - 32}" stroke="#888"/><text x="${width - 290}" y="${height - 28}">музыка (до дака)</text><line x1="${width - 182}" y1="${height - 32}" x2="${width - 157}" y2="${height - 32}" stroke="#1b6ca8"/><text x="${width - 152}" y="${height - 28}">музыка (дак под голос)</text></g>`,
    '</svg>',
  ].join('\n');
}

export function writeDuckChart(path: string, chart: DuckChart): void {
  execFileSync(
    'rsvg-convert',
    ['--format', 'png', '--width', '1540', '--height', '462', '-o', path, '-'],
    { input: makeSvg(chart), stdio: ['pipe', 'ignore', 'pipe'] },
  );
}
