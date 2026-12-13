import {mkdir,writeFile} from 'node:fs/promises';
const origin='https://promedphoto.ru',out='output/search-indexing-2026-10-28';
await mkdir(out,{recursive:true});
async function get(url,options={}){const r=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{'Cache-Control':'no-cache',...options.headers},...options});return {status:r.status,url:r.url,headers:Object.fromEntries(r.headers),body:await r.text()};}
function attr(tag,name){return tag.match(new RegExp('\\b'+name+'\\s*=\\s*["\x27]([^"\x27]*)["\x27]','i'))?.[1]??'';}
function meta(html,name){return [...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>m[0]).filter(t=>attr(t,'name').toLowerCase()===name).map(t=>attr(t,'content')).join(',');}
const robots=await get(origin+'/robots.txt'),sitemap=await get(origin+'/sitemap.xml');
await writeFile(out+'/robots.txt',robots.body);await writeFile(out+'/sitemap.xml',sitemap.body);
const urls=[...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].replaceAll('&amp;','&'));
if(!urls.length||urls.some(u=>!u.startsWith(origin+'/')))throw Error('Unexpected sitemap');
const pages=[];for(let i=0;i<urls.length;i+=4)pages.push(...await Promise.all(urls.slice(i,i+4).map(async url=>{
 const r=await get(url),canonical=[...r.body.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]).find(t=>attr(t,'rel')==='canonical');
 const title=r.body.match(/<title>([\s\S]*?)<\/title>/i)?.[1]??'',description=meta(r.body,'description'),h1=(r.body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]??'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
 const directives=meta(r.body,'robots'),header=r.headers['x-robots-tag']??'',canonicalUrl=canonical?attr(canonical,'href'):'';
 const activeHttpResources=[...r.body.matchAll(/<(?:img|script|iframe|source|video|audio|link)\b[^>]*>/gi)].map(m=>m[0]).filter(t=>['src','href','poster','srcset'].some(a=>/^http:\/\//i.test(attr(t,a))));
 return {url,http:r.status,finalUrl:r.url,title,description,h1,robots:directives,xRobotsTag:header,canonical:canonicalUrl,activeHttpResources:activeHttpResources.length,pass:r.status===200&&r.url===url&&canonicalUrl===url&&!/noindex|none/i.test(directives+','+header)&&!!title&&!!description&&!!h1&&!activeHttpResources.length};
})));
const excluded=[];for(const route of ['/privacy/','/consent/','/thankyou/','/__indexing-audit-missing-20261028__/','/photo-depth-lab.html']){const r=await get(origin+route);excluded.push({url:origin+route,http:r.status,robots:meta(r.body,'robots'),inSitemap:urls.includes(origin+route)});}
const redirects=[];for(const url of ['http://promedphoto.ru/','http://www.promedphoto.ru/','https://www.promedphoto.ru/']){const r=await get(url,{redirect:'manual'});redirects.push({url,http:r.status,location:r.headers.location??null});}
const agents=[];for(const agent of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)','Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)']){const r=await get(origin+'/',{headers:{'User-Agent':agent,'Cache-Control':'no-cache'}});agents.push({agent,http:r.status,robots:meta(r.body,'robots')});}
const duplicates=['title','description'].flatMap(key=>{const seen=new Map();for(const p of pages){if(seen.has(p[key]))return [{field:key,urls:[seen.get(p[key]),p.url]}];seen.set(p[key],p.url);}return [];});
const failed=pages.filter(p=>!p.pass);
const report={checkedAt:new Date().toISOString(),origin,robots:{http:robots.status,body:robots.body},sitemap:{http:sitemap.status,contentType:sitemap.headers['content-type'],count:urls.length},pages,excluded,redirects,agents,duplicates,scope:'Read-only public HTTP audit; user-agent simulation is not proof of access from actual search crawler networks. Search Console/Webmaster ownership and indexing state were not accessed.',pass:!failed.length&&!duplicates.length&&robots.status===200&&sitemap.status===200&&robots.body.includes('Sitemap: '+origin+'/sitemap.xml')&&!/Disallow:\s*\/\s*$/mi.test(robots.body)&&excluded.every(p=>!p.inSitemap&&(p.http===404||/noindex/i.test(p.robots)))&&redirects.every(r=>[301,308].includes(r.http)&&r.location===origin+'/')&&agents.every(r=>r.http===200&&!/noindex/i.test(r.robots))};
await writeFile(out+'/audit.json',JSON.stringify(report,null,2));await writeFile(out+'/urls-all.txt',urls.join('\n')+'\n');await writeFile(out+'/urls-priority.txt',urls.filter(u=>u===origin+'/'||u.includes('/uslugi/')).join('\n')+'\n');
const csv=[['URL','HTTP','Robots','Canonical','Title','Description','H1','Pass'],...pages.map(p=>[p.url,p.http,p.robots,p.canonical,p.title,p.description,p.h1,p.pass])].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');await writeFile(out+'/pages-audit.csv','\ufeff'+csv);
console.log(JSON.stringify({pass:report.pass,pages:pages.length,failed:failed.map(p=>p.url),duplicates,excluded,redirects,agents},null,2));if(!report.pass)process.exitCode=1;
