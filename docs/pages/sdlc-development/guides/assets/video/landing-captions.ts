import { bindCaptionDirection } from './caption-direction.ts';

document.querySelectorAll<HTMLVideoElement>('.hero-media video').forEach(bindCaptionDirection);
