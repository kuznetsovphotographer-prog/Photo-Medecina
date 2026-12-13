import { indexable, absoluteUrl } from '../lib/site';
export function GET() {
  return new Response(`User-agent: *\nAllow: /\n${indexable ? `Sitemap: ${absoluteUrl('/sitemap.xml')}\n` : '# Local preview: pages carry noindex,follow.\n'}`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
