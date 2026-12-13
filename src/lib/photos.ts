import data from '../data/photos.json';
import coverData from '../data/cover.json';
import stageData from '../data/gallery-stages.json';
import framingData from '../data/photo-framing.json';

export interface Photo {
  id: number;
  projectSlug: string;
  group: string;
  originalRelative: string;
  src: string;
  mobileSrc: string;
  thumbSrc: string;
  width: number;
  height: number;
  mobileWidth: number;
  mobileHeight: number;
  thumbWidth: number;
  thumbHeight: number;
  alt: string;
  version?: string;
}

export const photos = data as Photo[];
export const cover = coverData;
const byId = new Map(photos.map((photo) => [photo.id, photo]));
export function photoById(id: number): Photo {
  const result = byId.get(id);
  if (!result) throw new Error(`Unknown photograph ${id}`);
  return result;
}
type Framing = { y: number; fit?: 'contain' };
const framingById = framingData as Record<string, Framing>;
export function photoFraming(photo: Photo) {
  const framing = framingById[String(photo.id)];
  return framing ? { position: `50% ${framing.y}%`, fit: framing.fit } : undefined;
}
export function photoPreviewStyle(photo: Photo) {
  const framing = photoFraming(photo);
  return framing ? `;object-position:${framing.position}${framing.fit ? ';object-fit:contain' : ''}` : '';
}
// Only complete pairs are shown; no unpaired thumbnail is stretched into a banner.
export function pairedGalleryItems<T>(items: T[]): T[] {
  return items.slice(0, items.length - items.length % 2);
}
export const galleryStages = [
  { id: 'work', title: 'Люди в работе' },
  { id: 'portraits', title: 'Портреты и команда' },
  { id: 'interiors', title: 'Интерьеры и оборудование' },
] as const;
export type GalleryStage = typeof galleryStages[number]['id'];
const stageById = new Map(stageData.map(entry => [entry.id, entry.stage as GalleryStage]));
export function galleryStage(photo: Photo): GalleryStage {
  const stage = stageById.get(photo.id);
  if (!stage) throw new Error(`Missing gallery classification for photograph ${photo.id}`);
  return stage;
}
export function projectGalleryPhotos(slug: string): Photo[] {
  const project = photos.filter(photo => photo.projectSlug === slug);
  // Preserve the owner's earlier removals BEFORE changing the presentation order.
  const visible = [...new Set(project.map(photo => photo.group))].flatMap(group => pairedGalleryItems(project.filter(photo => photo.group === group)));
  const rank = { work: 0, portraits: 1, interiors: 2 };
  return visible.sort((a, b) => rank[galleryStage(a)] - rank[galleryStage(b)] || a.id - b.id);
}
const imageVersions = new Map(photos.flatMap(photo => photo.version
  ? [photo.src, photo.mobileSrc, photo.thumbSrc].map(src => [src, photo.version!] as const)
  : []));
for (const src of [cover.src, cover.mobileSrc, cover.mobilePortraitSrc, cover.ogSrc]) imageVersions.set(src, cover.version);
export const imageUrl = (value: string) => {
  const version = imageVersions.get(value);
  return encodeURI(value) + (version ? `?v=${version}` : '');
};
export function photoSrcset(photo: Photo, includeThumb = true): string {
  return [
    ...(includeThumb ? [[photo.thumbSrc, photo.thumbWidth]] : []),
    [photo.mobileSrc, photo.mobileWidth],
    [photo.src, photo.width],
  ].map(([src, width]) => `${imageUrl(String(src))} ${width}w`).join(', ');
}
