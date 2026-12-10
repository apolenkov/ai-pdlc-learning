export interface Audio {
  samples: Float64Array;
  frames: number;
  channels: number;
  sampleRate: number;
}

function wavChunk(buffer: Buffer, name: string): { offset: number; size: number } {
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const size = buffer.readUInt32LE(offset + 4);
    if (buffer.toString('ascii', offset, offset + 4) === name) return { offset: offset + 8, size };
    offset += 8 + size + (size & 1);
  }
  throw new Error(`WAV is missing its ${name} chunk`);
}

export function readWav(path: string, bytes: Buffer): Audio {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`${path}: expected a RIFF/WAVE file`);
  }
  const format = wavChunk(bytes, 'fmt ');
  const encoding = bytes.readUInt16LE(format.offset);
  const channels = bytes.readUInt16LE(format.offset + 2);
  const sampleRate = bytes.readUInt32LE(format.offset + 4);
  const blockAlign = bytes.readUInt16LE(format.offset + 12);
  const bitsPerSample = bytes.readUInt16LE(format.offset + 14);
  const pcmEncoding =
    encoding === 0xfffe && format.size >= 40 ? bytes.readUInt16LE(format.offset + 24) : encoding;
  if (pcmEncoding !== 1) throw new Error(`${path}: only PCM WAVE files are supported`);
  if (channels < 1 || sampleRate < 1 || blockAlign !== (channels * bitsPerSample) / 8) {
    throw new Error(`${path}: invalid PCM format`);
  }
  if (![8, 16, 24, 32].includes(bitsPerSample)) {
    throw new Error(`${path}: unsupported PCM sample width ${bitsPerSample}`);
  }

  const data = wavChunk(bytes, 'data');
  const bytesPerSample = bitsPerSample / 8;
  const frames = Math.floor(data.size / blockAlign);
  const samples = new Float64Array(frames * channels);
  const scale = bitsPerSample === 8 ? 127 : 2 ** (bitsPerSample - 1) - 1;
  for (let sample = 0; sample < samples.length; sample += 1) {
    const offset = data.offset + sample * bytesPerSample;
    samples[sample] = pcmSample(bytes, offset, bitsPerSample) / scale;
  }
  return { samples, frames, channels, sampleRate };
}

function pcmSample(bytes: Buffer, offset: number, bitsPerSample: number): number {
  if (bitsPerSample === 8) return bytes.readInt8(offset);
  if (bitsPerSample === 16) return bytes.readInt16LE(offset);
  if (bitsPerSample === 24) {
    let value = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
    if (value >= 0x800000) value -= 0x1000000;
    return value;
  }
  return bytes.readInt32LE(offset);
}

export function monoSamples(audio: Audio, frames: number): Float64Array {
  const mono = new Float64Array(frames);
  for (let frame = 0; frame < frames; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < audio.channels; channel += 1) {
      sum += audio.samples[frame * audio.channels + channel];
    }
    mono[frame] = sum / audio.channels;
  }
  return mono;
}

export function rmsWindows(samples: Float64Array, starts: number[], win: number): Float64Array {
  const prefix = new Float64Array(samples.length + 1);
  for (let index = 0; index < samples.length; index += 1) {
    prefix[index + 1] = prefix[index] + samples[index] * samples[index];
  }
  const rms = new Float64Array(starts.length);
  for (let index = 0; index < starts.length; index += 1) {
    const start = starts[index];
    rms[index] = Math.sqrt((prefix[start + win] - prefix[start]) / win);
  }
  return rms;
}
