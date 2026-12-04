import { basename } from 'node:path';
import { CAPTION_LANGUAGES, type CaptionFiles } from './caption-delivery.ts';

import { creditTemplate } from './guide-video-credit.ts';
import { guideVideoOverlay } from './guide-video-overlay.ts';
import type { VideoManifest } from './video-manifest.ts';
import type { VideoSpec } from './guide-video-spec.ts';

const escapeAttribute = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

export const playerData = (
  spec: VideoSpec,
  manifest: VideoManifest,
  video: VideoManifest,
  locale: 'en' | 'ru',
  tracks: { vtt: string; chapters: string },
  chaptersBytes: Buffer,
  hasPoster: boolean,
  assetBase?: string,
  captions?: CaptionFiles,
): string => {
  const extra = spec.extra;
  const suffix = extra ? `-${extra.id}` : '';
  const attrs = [
    ['file', video.file],
    ...(assetBase ? [['asset-base', assetBase]] : []),
    ['vtt', basename(tracks.vtt)],
    ...(captions ? CAPTION_LANGUAGES.map((lang) => [`vtt-${lang}`, captions[lang]]) : []),
    ['aria', locale === 'en' ? (spec.ariaEn ?? spec.aria) : spec.aria],
    ['steps', spec.steps ? '1' : '0'],
    ...(spec.playerTitle
      ? [
          [
            'player-title',
            locale === 'en' ? (spec.playerTitleEn ?? spec.playerTitle) : spec.playerTitle,
          ],
        ]
      : []),
    ...(hasPoster ? [['poster', basename(spec.poster)]] : []),
    ...(extra
      ? [
          ['slot', extra.anchor],
          ['id', extra.id],
          ['goal', locale === 'en' ? (extra.goalEn ?? extra.goal) : extra.goal],
        ]
      : []),
  ]
    .map(([name, value]) => `data-${name}="${escapeAttribute(value!)}"`)
    .join(' ');
  const chapters = JSON.stringify(JSON.parse(chaptersBytes.toString('utf8'))).replaceAll(
    '<',
    '\\u003c',
  );
  return `${guideVideoOverlay(spec.page, extra?.id, locale)}${creditTemplate(suffix, video.audio ?? manifest.audio, locale)}<script type="application/json" id="guide-video-chapters${suffix}" ${attrs}>${chapters}</script>`;
};
