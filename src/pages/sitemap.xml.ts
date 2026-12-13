import { indexable, absoluteUrl } from '../lib/site';
import { services, projects } from '../data/content';
export function GET() {
  const paths = ['/', ...services.map(item => `/uslugi/${item.slug}/`), ...projects.map(item => `/proekty/${item.slug}/`)];
  const items = indexable ? paths.map(path => `<url><loc>${absoluteUrl(path)}</loc></url>`).join('') : '';
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
