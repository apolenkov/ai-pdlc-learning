import { bindCaptionTracks } from './caption-direction.ts';

document.querySelectorAll<HTMLVideoElement>('.hero-media video').forEach(bindCaptionTracks);
