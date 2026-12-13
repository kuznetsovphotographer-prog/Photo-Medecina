/**
 * Offline checks for the generated site. No server or network requests are used.
 * Run after building with the same environment:
 *   node scripts/check-site.mjs
 *   SEO_MODE=production SITE_URL=https://your-domain.ru node scripts/check-site.mjs
 * An optional first argument selects another build directory for verification.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, process.argv[2] || 'dist');
const production = process.env.SEO_MODE === 'production';
const mode = process.env.SEO_MODE || 'local';
const errors = [];
let checks = 0;
let localReferences = 0;
let imageCount = 0;
let galleryCount = 0;
const check = (condition, message) => {
  checks += 1;
  if (!condition) errors.push(message);
};
const read = (file) => readFileSync(file, 'utf8');
const walk = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const file = resolve(directory, entry.name);
  return entry.isDirectory() ? walk(file) : [file];
});
const slash = (value) => value.split(sep).join('/');
const contains = (directory, file) => {
  const value = relative(directory, file);
  return !value.startsWith(`..${sep}`) && value !== '..' && !isAbsolute(value);
};
const decodeHtml = (value = '') => value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
  if (entity[0] === '#') {
    const number = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : match;
  }
  return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }[entity.toLowerCase()];
});
const attributes = (source) => {
  const result = {};
  const pattern = /([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of source.matchAll(pattern)) result[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
  return result;
};
const text = (value) => decodeHtml(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
// Ignore executable text and comments while inspecting the rendered HTML tags.
const markup = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<(?:script|style)\b[^>]*>)[\s\S]*?<\/(?:script|style)\s*>/gi, '$1');
const tags = (html) => [...markup(html).matchAll(/<([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)].map((match) => ({ name: match[1].toLowerCase(), attrs: attributes(match[2]) }));
const placeholderHost = (hostname) => /(^|\.)(?:example\.(?:com|org|net)|localhost)$|\.(?:invalid|example|test)$|^(?:127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(hostname);

if (!existsSync(dist)) {
  console.error(`Site check failed: build directory is missing: ${dist}. Run npm run build first.`);
  process.exit(1);
}
check(['local', 'preview', 'production'].includes(mode), `Unknown SEO_MODE: ${mode}. Use local, preview, or production.`);
let site;
if (process.env.SITE_URL) {
  try { site = new URL(process.env.SITE_URL); }
  catch { check(false, 'SITE_URL must be a valid absolute URL.'); }
}
if (production) {
  check(Boolean(site), 'Production checks require SITE_URL, matching the build environment.');
  if (site) {
    check(site.protocol === 'https:' && !site.username && !site.password && site.pathname === '/' && !site.search && !site.hash, 'Production SITE_URL must be an HTTPS origin without a path, credentials, query, or fragment.');
    check(!placeholderHost(site.hostname), 'Production SITE_URL must use the real site domain.');
  }
}
const origin = site?.origin || 'https://site-check.invalid';
const absolute = (path) => new URL(path, `${origin}/`).href;
const files = walk(dist);
const fileSet = new Set(files);
const htmlFiles = files.filter((file) => extname(file) === '.html');
const routeFor = (file) => {
  const path = slash(relative(dist, file));
  return path === 'index.html' ? '/' : path.endsWith('/index.html') ? `/${path.slice(0, -10)}` : `/${path}`;
};
const documents = new Map(htmlFiles.map((file) => {
  const html = read(file);
  const elements = tags(html);
  return [routeFor(file), { file, html, elements, ids: new Set(elements.filter((tag) => 'id' in tag.attrs).map((tag) => tag.attrs.id)) }];
}));
const services = [...documents.keys()].filter((route) => /^\/uslugi\/[^/]+\/$/.test(route));
const projects = [...documents.keys()].filter((route) => /^\/proekty\/[^/]+\/$/.test(route));
const indexable = ['/', ...services, ...projects];
const expectedRoutes = new Set([...indexable, '/privacy/', '/consent/', '/thankyou/', '/404.html']);
check(services.length === 6, `Expected 6 service pages, found ${services.length}.`);
check(projects.length === 7, `Expected 7 project pages, found ${projects.length}.`);
check(indexable.length === 14, `Expected 14 indexable page candidates, found ${indexable.length}.`);
check(documents.has('/'), 'Homepage is missing.');
check(documents.has('/thankyou/'), 'Thank-you page is missing.');
check(documents.has('/404.html'), '404.html is missing.');
check(documents.size === 18, `Expected 18 HTML documents, found ${documents.size}.`);
const legalDocuments = JSON.parse(read(resolve(root, 'src/data/legal-documents.json')));
for (const route of ['/privacy/', '/consent/']) {
  check(documents.has(route), `Legal document missing: ${route}`);
  const kind = route === '/privacy/' ? 'privacy' : 'consent';
  check(documents.get(route)?.html.includes(legalDocuments[kind].version), `Legal document version missing: ${route}`);
}
for (const route of documents.keys()) check(expectedRoutes.has(route), `Unexpected HTML page: ${route}`);

const photos = JSON.parse(read(resolve(root, 'src/data/photos.json')));
const registry = JSON.parse(read(resolve(root, 'src/data/photo-assets.json')));
const cover = JSON.parse(read(resolve(root, 'src/data/cover.json')));
const galleryStages = JSON.parse(read(resolve(root, 'src/data/gallery-stages.json')));
const photoFraming = JSON.parse(read(resolve(root, 'src/data/photo-framing.json')));
const stageById = new Map(galleryStages.map(entry => [entry.id, entry.stage]));
const stageRank = { work: 0, portraits: 1, interiors: 2 };
check(Array.isArray(photos) && photos.length === 250, `Expected 250 photographs in the manifest, found ${photos.length}.`);
const expectedIds = Array.from({ length: 252 }, (_, index) => index + 1).filter((id) => ![20, 207].includes(id));
check(JSON.stringify(photos.map((photo) => photo.id)) === JSON.stringify(expectedIds), 'Photograph IDs must retain the original 1–252 sequence, with 20 and 207 excluded.');
check(new Set(photos.map((photo) => photo.src)).size === photos.length, 'Manifest contains duplicate desktop photograph paths.');
check(new Set(photos.map(photo => photo.alt)).size === photos.length, 'Each photograph needs an individual alternative description.');
check(galleryStages.length === photos.length && new Set(galleryStages.map(entry => entry.id)).size === photos.length, 'Gallery classifications must cover the exact photo set.');
check(registry.length === 252 && registry.filter(entry => entry.originalRelative).length === 251, 'The reviewed source registry must retain 252 IDs and 251 originals.');
for (const [id, framing] of Object.entries(photoFraming)) {
  check(photos.some(photo => photo.id === Number(id)), `Framing profile ${id}: photograph is absent from the public manifest.`);
  check(Number.isFinite(framing.y) && framing.y >= 0 && framing.y <= 100 && (!framing.fit || framing.fit === 'contain'), `Framing profile ${id}: invalid position or fit.`);
}
for (const photo of photos) {
  const reviewed = registry.find(entry => entry.id === photo.id);
  check(reviewed && !reviewed.excluded && photo.alt === reviewed.alt && photo.originalRelative === reviewed.originalRelative, `Photo ${photo.id}: manifest does not match the reviewed original.`);
  check(new RegExp(`^${photo.projectSlug}-[a-z]+(?:-[a-z]+)+-${String(photo.id).padStart(3, '0')}\\.avif$`).test(photo.src.split('/').at(-1)), `Photo ${photo.id}: expected a descriptive Latin filename.`);
  check(photo.src.endsWith(reviewed?.archiveRelative || 'MISSING') && photo.mobileSrc.endsWith(reviewed?.archiveRelative || 'MISSING') && photo.thumbSrc.endsWith(reviewed?.archiveRelative || 'MISSING'), `Photo ${photo.id}: responsive variants have inconsistent names.`);
  check(Object.hasOwn(stageRank, stageById.get(photo.id)), `Photo ${photo.id}: missing work/portrait/interior classification.`);
}
check(cover.sourceId === 89 && cover.alt === photos.find(photo => photo.id === 89)?.alt, 'The homepage cover must use the reviewed updated microscope photograph.');
const photoAlts = new Map(photos.flatMap(photo => [photo.src, photo.mobileSrc, photo.thumbSrc].map(src => [src, photo.alt])));
photoAlts.set(cover.src, cover.alt);
photoAlts.set(cover.mobileSrc, cover.alt);
const photoWidths = new Map(photos.flatMap((photo) => [[photo.src, photo.width], [photo.mobileSrc, photo.mobileWidth], [photo.thumbSrc, photo.thumbWidth]]));
const expectedPhotos = new Map();
for (const photo of photos) {
  const group = expectedPhotos.get(photo.projectSlug) || [];
  group.push(photo);
  expectedPhotos.set(photo.projectSlug, group);
}
// The owner requested complete two-column rows, removing each unpaired final preview.
for (const [slug, projectPhotos] of expectedPhotos) {
  const groups = [...new Set(projectPhotos.map(photo => photo.group))];
  expectedPhotos.set(slug, groups.flatMap(group => {
    const chapter = projectPhotos.filter(photo => photo.group === group);
    return chapter.slice(0, chapter.length - chapter.length % 2);
  }).sort((a, b) => stageRank[stageById.get(a.id)] - stageRank[stageById.get(b.id)] || a.id - b.id));
}
check(expectedPhotos.size === 7, `Expected photographs for 7 projects, found ${expectedPhotos.size}.`);

const targetFor = (pathname) => {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { return undefined; }
  const file = resolve(dist, `.${decoded}`);
  if (!contains(dist, file)) return undefined;
  return [file, resolve(file, 'index.html'), `${file}.html`].find((candidate) => fileSet.has(candidate));
};
const checkReference = (value, route, label) => {
  if (/^(?:data|blob|mailto|tel|sms|javascript):/i.test(value)) return;
  let url;
  try { url = new URL(value, absolute(route)); }
  catch { check(false, `${route}: malformed ${label}: ${value}`); return; }
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) return;
  localReferences += 1;
  const target = targetFor(url.pathname);
  check(Boolean(target), `${route}: missing local ${label}: ${value}`);
  if (!target || !url.hash || url.hash === '#') return;
  let id;
  try { id = decodeURIComponent(url.hash.slice(1)); }
  catch { check(false, `${route}: malformed fragment: ${value}`); return; }
  // Text fragments are browser directives rather than element IDs.
  id = id.split(':~:')[0];
  if (!id) return;
  if (extname(target) === '.html') {
    const document = documents.get(routeFor(target));
    check(document?.ids.has(id), `${route}: missing fragment #${id} in ${routeFor(target)} (${label}).`);
  } else if (extname(target) === '.svg') {
    check(tags(read(target)).some((tag) => tag.attrs.id === id), `${route}: missing SVG fragment #${id} in ${value}.`);
  }
};
const checkSrcset = (value, route, label) => {
  // A URL may contain a comma (the anaesthesiologist folder does), so do not
  // split on commas. Width/density descriptors delimit our generated sources.
  const candidates = [...value.matchAll(/(\S+)\s+(\d+(?:\.\d+)?)(w|x)\s*(?:,|$)/g)];
  // A single URL without a descriptor is a valid 1x candidate, as used by
  // the art-directed mobile cover's <source> element.
  if (!candidates.length && /^\S+$/.test(value.trim())) candidates.push([value, value.trim(), '1', 'x']);
  check(candidates.length > 0, `${route}: empty or invalid ${label}.`);
  for (const [, url, descriptor, unit] of candidates) {
    checkReference(url, route, label);
    let pathname;
    try { pathname = decodeURIComponent(new URL(url, absolute(route)).pathname); } catch { continue; }
    if (unit === 'w' && photoWidths.has(pathname)) check(Number(descriptor) === photoWidths.get(pathname), `${route}: incorrect width descriptor in ${label}: ${url} ${descriptor}w.`);
  }
};

const titles = new Map();
const descriptions = new Map();
for (const [route, document] of documents) {
  const { html, elements } = document;
  const find = (name) => elements.filter((tag) => tag.name === name);
  check(find('html').length === 1 && find('html')[0].attrs.lang === 'ru', `${route}: expected one <html lang="ru">.`);
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1] || '';
  const pageTitles = [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)].map((match) => text(match[1]));
  check(pageTitles.length === 1 && Boolean(pageTitles[0]), `${route}: expected one nonempty title.`);
  if (pageTitles[0]) {
    check(!titles.has(pageTitles[0]), `${route}: title duplicates ${titles.get(pageTitles[0])}.`);
    titles.set(pageTitles[0], route);
  }
  const metaDescriptions = find('meta').filter((tag) => tag.attrs.name?.toLowerCase() === 'description');
  check(metaDescriptions.length === 1 && Boolean(metaDescriptions[0]?.attrs.content?.trim()), `${route}: expected one nonempty meta description.`);
  const description = metaDescriptions[0]?.attrs.content?.replace(/\s+/g, ' ').trim();
  if (description) {
    check(!descriptions.has(description), `${route}: description duplicates ${descriptions.get(description)}.`);
    descriptions.set(description, route);
  }
  const headings = elements.filter((tag) => /^h[1-6]$/.test(tag.name)).map((tag) => Number(tag.name[1]));
  check(headings.filter((level) => level === 1).length === 1, `${route}: expected exactly one H1.`);
  check(headings[0] === 1, `${route}: the first heading must be H1.`);
  for (let index = 1; index < headings.length; index += 1) check(headings[index] <= headings[index - 1] + 1, `${route}: heading level skips H${headings[index - 1]} → H${headings[index]}.`);
  const robots = find('meta').filter((tag) => tag.attrs.name?.toLowerCase() === 'robots');
  check(robots.length === 1, `${route}: expected one robots meta tag.`);
  const directives = new Set((robots[0]?.attrs.content || '').toLowerCase().split(/[\s,]+/));
  const shouldIndex = production && indexable.includes(route);
  check(shouldIndex ? !directives.has('noindex') && directives.has('index') : directives.has('noindex'), `${route}: incorrect robots indexing directive for ${mode} mode.`);
  check(directives.has('follow') && !directives.has('nofollow'), `${route}: robots must permit following links.`);
  const canonicals = find('link').filter((tag) => tag.attrs.rel?.toLowerCase().split(/\s+/).includes('canonical'));
  check(canonicals.length === (shouldIndex ? 1 : 0), `${route}: expected ${shouldIndex ? 'one' : 'no'} canonical in ${mode} mode.`);
  if (shouldIndex && canonicals[0]) check(canonicals[0].attrs.href === absolute(route), `${route}: canonical must equal ${absolute(route)}.`);
  const ogUrls = find('meta').filter((tag) => tag.attrs.property?.toLowerCase() === 'og:url');
  check(shouldIndex ? ogUrls.length === 1 && ogUrls[0].attrs.content === absolute(route) : ogUrls.length === 0, `${route}: og:url must match canonical and be absent on nonindexable pages.`);

  for (const match of html.matchAll(/https?:\/\/[^\s"'<>]+/gi)) {
    try { check(!placeholderHost(new URL(decodeHtml(match[0])).hostname), `${route}: placeholder or local host appears in generated HTML: ${match[0]}`); } catch { /* Non-URL script fragments are outside this check. */ }
  }
  let jsonLdCount = 0;
  for (const match of html.matchAll(/<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attributes(match[1]).type?.toLowerCase() !== 'application/ld+json') continue;
    jsonLdCount += 1;
    try {
      const data = JSON.parse(match[2]);
      check(Boolean(data) && typeof data === 'object', `${route}: JSON-LD must contain an object or array.`);
    } catch (error) { check(false, `${route}: JSON-LD does not parse: ${error.message}`); }
  }
  check(jsonLdCount > 0, `${route}: missing JSON-LD.`);
  for (const tag of elements) {
    for (const attribute of ['href', 'src', 'poster', 'component-url', 'renderer-url']) {
      if (attribute in tag.attrs) checkReference(tag.attrs[attribute], route, `${tag.name}[${attribute}]`);
    }
    for (const attribute of ['srcset', 'data-srcset']) if (attribute in tag.attrs) checkSrcset(tag.attrs[attribute], route, `${tag.name}[${attribute}]`);
    if (tag.name === 'meta' && ['og:image', 'twitter:image'].includes(tag.attrs.property || tag.attrs.name)) checkReference(tag.attrs.content || '', route, 'social image');
    if (tag.name === 'img') {
      imageCount += 1;
      check('alt' in tag.attrs, `${route}: image is missing alt: ${tag.attrs.src}`);
      check(/^[1-9]\d*$/.test(tag.attrs.width || '') && /^[1-9]\d*$/.test(tag.attrs.height || ''), `${route}: image needs positive integer width and height: ${tag.attrs.src}`);
      check(Boolean(tag.attrs.src), `${route}: image needs a real src fallback.`);
      if (tag.attrs['data-photo-id']) {
        const framing = photoFraming[tag.attrs['data-photo-id']];
        if (framing) {
          check(tag.attrs.style?.includes(`object-position:50% ${framing.y}%`), `${route}: photo ${tag.attrs['data-photo-id']} lost its reviewed framing.`);
          if (framing.fit) check(tag.attrs.style?.includes('object-fit:contain'), `${route}: photo ${tag.attrs['data-photo-id']} must preserve the complete frame.`);
        }
      }
      if (tag.attrs.src) {
        const pathname = decodeURIComponent(new URL(tag.attrs.src, absolute(route)).pathname);
        if (photoAlts.has(pathname)) check(tag.attrs.alt === photoAlts.get(pathname), `${route}: photograph alt does not match its reviewed description: ${pathname}`);
      }
    }
  }
}

for (const route of services) {
  const document = documents.get(route);
  const questions = document.elements.filter(tag => tag.name === 'details' && 'data-faq-item' in tag.attrs && !('data-preparation-item' in tag.attrs));
  check(questions.length === 4, `${route}: expected four format-specific questions.`);
  const preparation = document.elements.filter(tag => tag.name === 'details' && 'data-preparation-item' in tag.attrs);
  check(preparation.length === 4, `${route}: expected four expandable preparation steps.`);
  const collectionMarkup = document.html.match(/<script\b[^>]*data-gallery-collections[^>]*>([\s\S]*?)<\/script\s*>/i)?.[1];
  let collections = {};
  try { collections = JSON.parse(collectionMarkup || '{}'); }
  catch { check(false, `${route}: malformed related-series gallery metadata.`); }
  const collectionTriggers = document.elements.filter(tag => tag.name === 'a' && 'data-gallery-collection' in tag.attrs);
  check(collectionTriggers.length > 0, `${route}: expected a related series that opens in the viewer.`);
  for (const trigger of collectionTriggers) {
    const key = trigger.attrs['data-gallery-collection'];
    const expected = expectedPhotos.get(key.replace(/^project-/, ''));
    const entries = collections[key];
    check(Array.isArray(entries) && expected && entries.length === expected.length, `${route}: ${key} must contain the existing complete project gallery.`);
    if (!Array.isArray(entries) || !expected) continue;
    const paths = entries.map(entry => decodeURIComponent(new URL(entry.src, absolute(route)).pathname));
    check(JSON.stringify(paths) === JSON.stringify(expected.map(photo => photo.src)), `${route}: ${key} changed photo membership or story order.`);
    check(trigger.attrs.href === entries[0].src, `${route}: ${key} must fall back to its first photograph, not another page.`);
    check(entries.every((entry, i) => entry.caption === expected[i].alt), `${route}: ${key} must retain reviewed photo descriptions.`);
    check(entries.every((entry, i) => {
      const framing = photoFraming[String(expected[i].id)];
      return entry.position === (framing ? `50% ${framing.y}%` : undefined) && entry.previewFit === framing?.fit;
    }), `${route}: ${key} thumbnails must inherit the reviewed framing.`);
  }
}

const homepage = documents.get('/');
const serviceCoverIds = {
  'portrety-vrachey': 64, 'komandnaya-semka': 76, 'reklamnaya-semka': 199,
  oborudovanie: 14, interery: 44, 'studiynaya-semka': 188,
};
const serviceStories = [...homepage.html.matchAll(/<article\b[^>]*data-service-story="([^"]+)"[^>]*>([\s\S]*?)<\/article>/gi)];
check(serviceStories.length === 6, 'Homepage must retain all six detailed photography formats.');
const serviceDividers = homepage.elements.filter(tag => 'data-service-divider' in tag.attrs);
check(serviceDividers.length === 5, 'Homepage formats need exactly five straight dividers.');
check(!homepage.html.includes('service-divider-dot'), 'Format-divider dots must remain removed.');
check(!homepage.elements.some(tag => 'data-service-frame' in tag.attrs), 'Homepage formats must not retain the removed outline frames.');
check(JSON.stringify(serviceStories.map(story => story[1])) === JSON.stringify(Object.keys(serviceCoverIds)), 'Homepage formats must retain their original order.');
for (const [, slug, story] of serviceStories) {
  const elements = tags(story);
  check(elements.some(tag => tag.name === 'img' && Number(tag.attrs['data-photo-id']) === serviceCoverIds[slug]), `Homepage ${slug}: the chosen cover photograph changed.`);
  check(elements.filter(tag => tag.name === 'details' && 'data-service-story-item' in tag.attrs).length === 2, `Homepage ${slug}: expected two expandable points.`);
  check(elements.some(tag => tag.name === 'a' && tag.attrs.href === `/uslugi/${slug}/`), `Homepage ${slug}: format link is missing.`);
}

for (const [slug, projectPhotos] of expectedPhotos) {
  const route = `/proekty/${slug}/`;
  const document = documents.get(route);
  check(Boolean(document), `Missing project page for manifest group ${slug}.`);
  if (!document) continue;
  const countFact = text(document.html.match(/<dt\b[^>]*>В серии<\/dt>\s*<dd\b[^>]*>(.*?)<\/dd>/s)?.[1] || '');
  check(parseInt(countFact, 10) === projectPhotos.length, `${route}: the series fact must match the visible photo count.`);
  const galleryLinks = document.elements.filter((tag) => tag.name === 'a' && 'data-gallery' in tag.attrs);
  const covers = galleryLinks.filter(tag => tag.attrs.class?.split(/\s+/).includes('hero-photo-link'));
  check(covers.length === 1 && galleryLinks[0] === covers[0], `${route}: the clickable cover must be the first gallery link.`);
  const anchors = galleryLinks.filter(tag => !covers.includes(tag));
  check(anchors.length === projectPhotos.length, `${route}: expected ${projectPhotos.length} grid anchors, found ${anchors.length}.`);
  const viewerPaths = [...new Set(galleryLinks.map(anchor => decodeURIComponent(new URL(anchor.attrs.href, absolute(route)).pathname)))];
  check(viewerPaths.length === projectPhotos.length, `${route}: the cover must not add a duplicate viewer frame.`);
  const expected = new Set(projectPhotos.map((photo) => photo.src));
  const seen = new Set();
  for (const anchor of anchors) {
    check(anchor.attrs['data-gallery'] === `project-${slug}`, `${route}: incorrect project gallery identifier.`);
    let path;
    try { path = decodeURIComponent(new URL(anchor.attrs.href, absolute(route)).pathname); }
    catch { check(false, `${route}: invalid gallery image URL.`); continue; }
    check(expected.has(path), `${route}: gallery photograph is absent from its manifest group: ${path}`);
    check(!seen.has(path), `${route}: gallery photograph is repeated: ${path}`);
    seen.add(path);
  }
  for (const path of expected) check(seen.has(path), `${route}: manifest photograph is missing from gallery: ${path}`);
  check(JSON.stringify(anchors.map(anchor => decodeURIComponent(new URL(anchor.attrs.href, absolute(route)).pathname))) === JSON.stringify(projectPhotos.map(photo => photo.src)), `${route}: gallery order must be work, then portraits, then interiors.`);
  galleryCount += anchors.length;
}
const expectedGalleryCount = [...expectedPhotos.values()].reduce((total, chapter) => total + chapter.length, 0);
check(galleryCount === expectedGalleryCount, `Expected ${expectedGalleryCount} project gallery anchors in complete pairs, found ${galleryCount}.`);

for (const [route, document] of documents) {
  if (!route.startsWith('/uslugi/')) continue;
  const links = document.elements.filter(tag => tag.name === 'a' && 'data-gallery' in tag.attrs);
  check(links[0]?.attrs.class?.split(/\s+/).includes('hero-photo-link'), `${route}: the cover must open the first frame.`);
  check(links.every(link => link.attrs['data-gallery'] === links[0]?.attrs['data-gallery']), `${route}: cover and grid must share one gallery.`);
}

// The excluded aquarium image must not be served, even as an unreferenced asset.
for (const directory of [dist, resolve(root, 'public')]) {
  if (!existsSync(directory)) continue;
  for (const file of walk(directory)) check(!/^DSC03110\.(?:avif|jpe?g|png|webp)$/i.test(file.split(sep).at(-1)), `Excluded photograph 207 remains publicly served: ${slash(relative(root, file))}`);
  for (const variant of ['desktop', 'mobile', 'thumbs']) check(!existsSync(resolve(directory, 'media', variant, 'Dental Smile', 'Inter-er', '2789.avif')), `Excluded photograph 20 remains publicly served in ${variant}.`);
  for (const entry of registry.filter(photo => photo.excluded)) {
    for (const variant of ['desktop', 'mobile', 'thumbs']) check(!existsSync(resolve(directory, 'media', variant, entry.archiveRelative)), `Excluded photograph ${entry.id} remains publicly served under its reviewed name in ${variant}.`);
  }
}
for (const file of files.filter((value) => extname(value) === '.css')) {
  for (const match of read(file).matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)/gi)) checkReference(match[1] ?? match[2] ?? match[3], `/${slash(relative(dist, file))}`, 'CSS url');
}

const sitemapFile = resolve(dist, 'sitemap.xml');
const robotsFile = resolve(dist, 'robots.txt');
check(fileSet.has(sitemapFile), 'sitemap.xml is missing.');
check(fileSet.has(robotsFile), 'robots.txt is missing.');
if (fileSet.has(sitemapFile)) {
  const sitemap = read(sitemapFile);
  check(/<urlset\b[^>]*xmlns=["']http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9["']/.test(sitemap), 'sitemap.xml needs the standard sitemap namespace.');
  const locations = [...sitemap.matchAll(/<loc\s*>([\s\S]*?)<\/loc\s*>/gi)].map((match) => decodeHtml(match[1].trim()));
  const expected = production ? new Set(indexable.map(absolute)) : new Set();
  check(locations.length === expected.size && new Set(locations).size === locations.length, `Expected ${expected.size} unique sitemap URLs in ${mode} mode, found ${locations.length}.`);
  for (const url of locations) check(expected.has(url), `Unexpected sitemap URL: ${url}`);
  for (const url of expected) check(locations.includes(url), `Sitemap is missing ${url}.`);
}
if (fileSet.has(robotsFile)) {
  const robots = read(robotsFile);
  check(/^User-agent:\s*\*\s*$/im.test(robots), 'robots.txt needs a User-agent: * group.');
  check(/^Allow:\s*\/\s*$/im.test(robots) && !/^Disallow:\s*\/\s*(?:#.*)?$/im.test(robots), 'robots.txt must permit crawling so robots meta tags and assets can be read.');
  const sitemaps = [...robots.matchAll(/^Sitemap:\s*(\S+)\s*$/gim)].map((match) => match[1]);
  check(production ? sitemaps.length === 1 && sitemaps[0] === absolute('/sitemap.xml') : sitemaps.length === 0, `robots.txt has an incorrect Sitemap directive for ${mode} mode.`);
}

if (errors.length) {
  console.error(`Site check failed (${errors.length} issue${errors.length === 1 ? '' : 's'}, ${checks} checks):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Site check passed: ${documents.size} pages (${indexable.length} indexable candidates), ${services.length} services, ${projects.length} projects, ${galleryCount} gallery photographs; ${imageCount} images and ${localReferences} local references checked. SEO mode: ${mode}. ${checks} checks passed.`);
}
