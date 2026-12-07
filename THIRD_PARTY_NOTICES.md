# Third-party notices

This repository is released under the MIT license ([LICENSE](LICENSE)). The MIT license does not cover the
files named below. Code that arrives through npm keeps its license in `package-lock.json` and is not
repeated here. The fonts (Inter, JetBrains Mono; SIL OFL 1.1) and the Lucide icons (ISC) in `video/` have their
license files beside them and are not repeated here.

## hls.js 1.7.4

Playback library for films with separate voice tracks, by Dailymotion and contributors, Apache License 2.0. It
arrives through npm and is not stored in this repository. The site build copies `dist/hls.min.mjs` (597,142 bytes)
to `media/guides/assets/video/hls.min.js` with the package `LICENSE` beside it as `hls.min.js.LICENSE.txt`.
Safari and iOS play such films without it.

## GSAP 3.14.2

GSAP is a JavaScript animation library by GreenSock, now a product of Webflow. The compositions of the course
films load it from `assets/gsap.min.js` and draw their animation with it before the film is rendered.

- Header of every copy: `@license Copyright 2025, GreenSock. All rights reserved. Subject to the terms at
  https://gsap.com/standard-license.` The license forbids removing proprietary notices, so the header stays in
  every copy.
- License: Standard "No Charge" GSAP License, effective April 30, 2025, last modified May 30, 2025.
  Canonical text: https://gsap.com/community/standard-license. The numbered sections are copied below.
- Not on the site: the course site holds the rendered mp4 files and no GSAP file. After
  `npm run build:site`, `grep -rli gsap dist/site` prints nothing.
- Origin: 31 of the 32 copies are byte-identical to `dist/gsap.min.js` of the npm package
  `gsap@3.14.2` (sha256 `c174bfce53a729418d57a8ad8625e7247c793a22fef8e2851e3cfa3de9cd8280`). The copy in
  `video/landing-pdlc/film/assets/gsap.min.js` (sha256
  `19e3ad578c9c583ddf9bdca2ad87bb55c3d70b331058e28abacab898f799b2ee`) is 2 bytes shorter: it lacks a
  trailing space in the header comment and the final empty line that the npm file has (72,777 and 72,779 bytes). To check, run `npm pack gsap@3.14.2` in an empty
  folder, unpack the archive and run `shasum -a 256 package/dist/gsap.min.js`.

### Where the copies are

32 copies of `gsap.min.js`, all in the sources of the course films:

- `video/block-0/film/assets/gsap.min.js`
- `video/block-0a/film/assets/gsap.min.js`
- `video/block-dark-factory/film/assets/gsap.min.js`
- `video/block-delivery/film/assets/gsap.min.js`
- `video/block-i1/film/assets/gsap.min.js`
- `video/block-i2/film/assets/gsap.min.js`
- `video/block-i3/film/assets/gsap.min.js`
- `video/block-i4/film/assets/gsap.min.js`
- `video/block-map/film/assets/gsap.min.js`
- `video/block-p4/film/assets/gsap.min.js`
- `video/block-r1/film/assets/gsap.min.js`
- `video/block-r2/film/assets/gsap.min.js`
- `video/block-r3/film/assets/gsap.min.js`
- `video/block-r4/film/assets/gsap.min.js`
- `video/block-r4legacy/film/assets/gsap.min.js`
- `video/block-r4new/film/assets/gsap.min.js`
- `video/block-sdd/film/assets/gsap.min.js`
- `video/block-team/film/assets/gsap.min.js`
- `video/et-film-long/film/assets/gsap.min.js`
- `video/intent-overview/film/assets/gsap.min.js`
- `video/landing-before-after/film/assets/gsap.min.js`
- `video/landing-enabling/film/assets/gsap.min.js`
- `video/landing-hero-v3/film/assets/gsap.min.js`
- `video/landing-hero/film/assets/gsap.min.js`
- `video/landing-overview-long2/film/assets/gsap.min.js`
- `video/landing-overview-sections/film/assets/gsap.min.js`
- `video/landing-overview/film/assets/gsap.min.js`
- `video/landing-pdlc/film/assets/gsap.min.js`
- `video/landing-route/film/assets/gsap.min.js`
- `video/landing-team-long/film/assets/gsap.min.js`
- `video/pdlc-guide-long/film/assets/gsap.min.js`
- `video/pdlc-guide-short/film/assets/gsap.min.js`

### License text

Copied on 2026-12-06 from the Internet Archive snapshot of 2026-12-03 of
https://gsap.com/community/standard-license/ (sections I to VI and the dates; the plain-English summary and
the FAQ of that page are not copied).

> I. DEFINITIONS
>
> “GSAP License” means the terms and conditions of this GSAP Software License Agreement.
>
> "GSAP Products" means any Software made available at gsap.com or any successor sites, including but not limited to the GSAP animation library and related plugins, tools, or extensions.
>
> "Permitted Uses" means the implementation and/or use of GSAP Products on any website, web application, or digital interface by any person or entity (which may include, for clarity, those of companies that compete with Webflow in other areas of business).
>
> "Prohibited Uses" means any implementation and/or use of GSAP Products in tools that allow users to build visual animations without code that encourages, induces, or materially assists in creating a solution that competes with Webflow’s visual animation building capabilities.
>
> "Competitive Products" means any software, tool, or service that enables users to create, edit, or manage animations through a visual interface or builder similar to Webflow.
>
> II. GRANT OF LICENSE
>
> Subject to the terms and conditions of this GSAP License, Webflow grants you a non-exclusive, worldwide license to use, reproduce, display, and implement GSAP Products solely for Permitted Uses.
>
> III. RESTRICTIONS
>
> You may not:
>
> Use any GSAP Products for any Prohibited Uses without prior written consent;
>
> Reverse engineer any GSAP Products for the purpose of creating Competitive Products;
>
> Remove or alter any proprietary notices or branding from GSAP Products.
>
> IV. OWNERSHIP AND INTELLECTUAL PROPERTY
>
> All intellectual property rights in GSAP Products, including but not limited to copyright, patents, trademarks, and trade secrets, remain the exclusive property of Webflow. This GSAP License does not transfer any ownership rights in GSAP Products to you.
>
> V. TERMINATION
>
> Webflow may terminate this GSAP License and revoke your access in its discretion if you fail to comply with any of these terms and conditions. Upon termination, you must cease all use of GSAP Products and destroy all copies in your possession.
>
> VI. MISCELLANEOUS PROVISIONS
>
> General: This GSAP License is incorporated into and subject to Webflow’s Terms of Service available here (https://webflow.com/legal/terms) ("Terms of Service"). In the event of any conflict or inconsistency between this GSAP License and the Terms of Service, the terms of this GSAP License shall govern in relation to your use of any GSAP Products.
>
> Amendments: Webflow reserves the right to update or modify this GSAP License at any time by posting the revised terms on this website, provided that any such updates or modifications shall not result in any material degradation to the security, integrity, or functionality of any GSAP Products. You understand and agree that your continued use of any GSAP Products after such revisions to this GSAP License constitutes your acceptance of this GSAP License as revised. If you do not accept the revised GSAP License, you are prohibited from using versions of the GSAP Products released after the effective date of the revised GSAP License (as well as any updates made to previous versions). Notwithstanding, you may continue using previous versions of GSAP Products under the applicable terms licensed to you prior to the effective date of the revised GSAP License (for clarity, excluding any updates made thereto).
>
> No Waiver: Failure of Webflow to enforce any provision of this GSAP License shall not constitute a waiver of future enforcement of that or any other provision.
>
> Effective date: April 30, 2025
>
> Last modified date: May 30, 2025
>
> Copyright (©) 2025, Webflow
