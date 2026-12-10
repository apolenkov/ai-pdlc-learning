import { readFileSync } from 'node:fs';

export const PILOT_SAMPLE_RATE = 48_000;

export interface PcmWave {
  sampleRate: number;
  samples: Buffer;
}

export function readWave(bytes: Buffer): PcmWave {
  if (
    bytes.length < 12 ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    throw new Error('Expected a RIFF/WAVE file');
  }

  let sampleRate: number | undefined;
  let channels: number | undefined;
  let bitsPerSample: number | undefined;
  let audioFormat: number | undefined;
  let samples: Buffer | undefined;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const name = bytes.toString('ascii', offset, offset + 4);
    const declaredSize = bytes.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd =
      declaredSize === 0xffff_ffff
        ? bytes.length
        : Math.min(bytes.length, dataStart + declaredSize);

    if (name === 'fmt ' && declaredSize >= 16 && dataEnd - dataStart >= 16) {
      audioFormat = bytes.readUInt16LE(dataStart);
      channels = bytes.readUInt16LE(dataStart + 2);
      sampleRate = bytes.readUInt32LE(dataStart + 4);
      bitsPerSample = bytes.readUInt16LE(dataStart + 14);
    } else if (name === 'data') {
      samples = bytes.subarray(dataStart, dataEnd);
    }

    if (declaredSize === 0xffff_ffff) break;
    offset = dataEnd + (declaredSize % 2);
  }

  if (
    audioFormat !== 1 ||
    channels !== 1 ||
    bitsPerSample !== 16 ||
    sampleRate === undefined ||
    !samples
  ) {
    throw new Error('Expected mono PCM16 WAVE audio');
  }
  if (samples.length % 2 !== 0) throw new Error('WAVE audio has an incomplete PCM16 sample');
  return { sampleRate, samples: Buffer.from(samples) };
}

export function readWaveFile(path: string): PcmWave {
  return readWave(readFileSync(path));
}

export function makeWave(samples: Buffer, sampleRate = PILOT_SAMPLE_RATE): Buffer {
  if (samples.length % 2 !== 0) throw new Error('PCM16 data must contain complete samples');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}
