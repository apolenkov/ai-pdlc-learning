import puppeteer from 'puppeteer-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const [endpoint, out] = process.argv.slice(2);
if (!endpoint?.startsWith('ws://127.0.0.1:') || !out) throw new Error('Use the local CDP endpoint of the pilot browser');
await mkdir(out, { recursive: true });
const browser = await puppeteer.connect({ browserWSEndpoint: endpoint });
const page = await browser.newPage();
const BASE = 'https://apolenkov.github.io/ai-pdlc-learning-site/en/guides/';
const style = '*,*::before,*::after{animation:none!important;transition:none!important}';
const geometry = {};
async function open(relative) {
  await page.goto(new URL(relative, BASE).href, {waitUntil: 'networkidle0'});
  await page.addStyleTag({content: style});
  await page.evaluate(() => document.fonts.ready);
}
async function draw(name, selector, nodes, minHeight) {
  const { crop, rects } = await page.evaluate((rootSelector, selectorMap, h) => {
    const find = (s) => {
      const e = document.querySelector(s);
      if (!e) throw new Error('Missing capture element ' + s);
      return e.getBoundingClientRect();
    };
    const root = rootSelector ? find(rootSelector) : undefined;
    const top = root ? Math.max(0, Math.floor(root.top + scrollY - 32)) : 0;
    const height = root ? Math.max(h, Math.ceil(root.bottom + scrollY - top + 32)) : h;
    const crop = {x:0,y:top,width:1920,height,scale:1};
    const rects = Object.fromEntries(Object.entries(selectorMap).map(([k,s]) => {
      const a = find(s);
      return [k,{x:Math.round(a.x),y:Math.round(a.top+scrollY-top),w:Math.round(a.width),h:Math.round(a.height)}];
    }));
    return {crop,rects};
  }, selector, nodes, minHeight);
  await page.screenshot({path:join(out,name+'.png'),clip:crop,captureBeyondViewport:true});
  geometry[name] = {width:crop.width,height:crop.height, source:page.url(),rects};
}
try {
  await page.setViewport({width:1920,height:1080,deviceScaleFactor:1});
  await page.emulateMediaFeatures([{ name:'prefers-reduced-motion',value:'reduce' }]);
  await open('index.html');
  await draw('map','#course-map',{
    prep:'#course-map .course-map__group:nth-of-type(1)',
    course:'#course-map .course-map__group:nth-of-type(2)',
    development:'#course-map .course-map__group:nth-of-type(3)',
    first:'[id="map-П1"]',markdown:'[id="map-П2"]',requirements:'[id="map-С1"]',
    context:'[id="map-С5"]',branchA:'[id="map-С4а"]',branchB:'[id="map-С4б"]',
    prepHeading: '#course-map .course-map__group:nth-of-type(1) h3',
    courseHeading: '#course-map .course-map__group:nth-of-type(2) h3',
    developmentHeading: '#course-map .course-map__group:nth-of-type(3) h3',
    film: '[id="map-П1"] .course-map__film-badge',
    gain: '[id="map-П1"] .course-map__facts > li:nth-last-child(2)',
    who: '[id="map-П1"] .course-map__facts > li:last-child',
    before: '[id="map-П2"] .course-map__facts > li:nth-child(2)',
    branchBefore: '[id="map-С4а"] .course-map__facts > li:nth-last-child(2)',
  },1080);
  await draw('map-player', '#howto-film', {player: '#howto-film'}, 480);
  await page.addStyleTag({content: '#howto-film{display:none!important} .map-howto__steps{grid-template-columns:1fr!important;max-width:760px} #how-to-use-map > #acceptance-rule{display:none!important}'});
  await draw('howto','#how-to-use-map',{
    heading:'#how-to-use-map-title',cards:'#how-to-use-map .map-howto__steps',
    back:'#how-to-use-map .map-howto__steps > :last-child',
  },900);
  await open('s1-git.html');
  await draw('s1-git-top',null,{
    menu: '.site-topbar', route: '.course-route',
    home: '.site-topbar .site-home', back: '.site-topbar .site-catalog-return',
    first: '.course-route__group--prep .course-route__step:first-child .course-route__dot',
    current: '.course-route__step.is-current .course-route__dot',
    ahead: '.course-route__group--practice .course-route__step.is-ahead',
    last: '.course-route__group--after .course-route__step',
    status: '.course-route__status',
  },1080);
  await writeFile(join(out,'geometry.json'), JSON.stringify(geometry,null,2)+'\n');
} finally {
  await page.close();
  browser.disconnect();
}
