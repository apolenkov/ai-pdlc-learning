export interface Audio {
  samples: Float64Array;
  frames: number;
  channels: number;
  sampleRate: number;
}

function wavChunk(buffer: Buffer, name: string): { offset: number; size: number } {
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const size = buffer.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;
    if (size > buffer.length - dataOffset) throw new Error(`WAV ${name} chunk is truncated`);
    if (buffer.toString('ascii', offset, offset + 4) === name) return { offset: dataOffset, size };
    offset += 8 + size + (size & 1);
  }
  throw new Error(`WAV is missing its ${name} chunk`);
}

export function readWav(path: string, bytes: Buffer): Audio {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`${path}: expected a RIFF/WAVE file`);
  }
  const format = wavChunk(bytes, 'fmt ');
  if (format.size < 16) throw new Error(`${path}: truncated PCM format chunk`);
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
  if (data.offset + data.size > bytes.length) throw new Error(`${path}: truncated PCM data chunk`);
  // Match the original reader: ignore any trailing bytes that do not complete a PCM frame.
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
    let value =
      bytes.readUInt8(offset) |
      (bytes.readUInt8(offset + 1) << 8) |
      (bytes.readUInt8(offset + 2) << 16);
    if (value >= 0x800000) value -= 0x1000000;
    return value;
  }
  return bytes.readInt32LE(offset);
}

function sampleAt(samples: Float64Array, index: number): number {
  const value = samples[index];
  if (value === undefined) throw new Error(`PCM sample ${index} is outside the buffer`);
  return value;
}

export function monoSamples(audio: Audio, frames: number): Float64Array {
  if (
    !Number.isInteger(frames) ||
    frames < 0 ||
    frames > audio.frames ||
    audio.channels < 1 ||
    audio.samples.length < audio.frames * audio.channels
  ) {
    throw new Error('Audio frame metadata does not match its sample buffer');
  }
  const mono = new Float64Array(frames);
  let frame = 0;
  let channel = 0;
  let sum = 0;
  for (const sample of audio.samples.subarray(0, frames * audio.channels)) {
    sum += sample;
    channel += 1;
    if (channel === audio.channels) {
      mono[frame] = sum / audio.channels;
      frame += 1;
      channel = 0;
      sum = 0;
    }
  }
  return mono;
}

export function rmsWindows(samples: Float64Array, starts: number[], win: number): Float64Array {
  if (!Number.isInteger(win) || win < 1) throw new Error('RMS window must be a positive integer');
  const prefix = new Float64Array(samples.length + 1);
  let running = 0;
  let prefixIndex = 1;
  for (const sample of samples) {
    running += sample * sample;
    prefix[prefixIndex] = running;
    prefixIndex += 1;
  }
  const rms = new Float64Array(starts.length);
  for (const [index, start] of starts.entries()) {
    if (!Number.isInteger(start) || start < 0 || start + win > samples.length) {
      throw new Error(`RMS window ${index} exceeds the sample buffer`);
    }
    rms[index] = Math.sqrt((sampleAt(prefix, start + win) - sampleAt(prefix, start)) / win);
  }
  return rms;
}

export function rmsRatio(
  music: Float64Array,
  ducked: Float64Array,
  start: number,
  end: number,
): number | null {
  if (music.length !== ducked.length)
    throw new Error('Music and ducked sample arrays differ in length');
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > music.length) {
    throw new Error('RMS interval exceeds the audio sample arrays');
  }
  if (end - start < 2) return null;
  let musicSquares = 0;
  let duckedSquares = 0;
  for (const sample of music.subarray(start, end)) musicSquares += sample ** 2;
  for (const sample of ducked.subarray(start, end)) duckedSquares += sample ** 2;
  const musicLevel = Math.sqrt(musicSquares / (end - start));
  const duckedLevel = Math.sqrt(duckedSquares / (end - start));
  return 20 * Math.log10(musicLevel / Math.max(duckedLevel, 1e-12));
}
