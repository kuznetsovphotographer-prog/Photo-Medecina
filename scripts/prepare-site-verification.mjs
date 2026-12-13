import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const files=process.argv.slice(2),out=path.resolve('output/search-indexing-2026-10-28/verification-files');
if(!files.length){console.log('Usage: node scripts/prepare-site-verification.mjs <downloaded-yandex.html> [downloaded-google.html]\nStages exact files locally; does not publish or change public/.');process.exit(0);}
await mkdir(out,{recursive:true});const result=[];
for(const source of files){const name=path.basename(source),bytes=await readFile(source),body=bytes.toString('utf8');
 const yandex=name.match(/^yandex_([a-z0-9]+)\.html$/i),google=/^google[a-z0-9]+\.html$/i.test(name);
 if(!yandex&&!google)throw Error('Unexpected verification filename: '+name);
 if(google&&body.trim()!=='google-site-verification: '+name)throw Error('Google filename/content mismatch');
 if(yandex&&!body.includes('Verification: '+yandex[1]))throw Error('Yandex filename/content mismatch');
 const target=path.join(out,name);let previous;try{previous=await readFile(target);}catch(e){if(e.code!=='ENOENT')throw e;}
 if(previous&&!previous.equals(bytes))throw Error('Refusing to replace a different staged file: '+name);
 if(!previous)await writeFile(target,bytes,{flag:'wx'});
 result.push({name,source:path.resolve(source),sha256:createHash('sha256').update(bytes).digest('hex'),publicUrl:'https://promedphoto.ru/'+name});
}
await writeFile(path.join(out,'staged-files.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({staged:result,published:false,next:'Copy verified HTML files to public/, rebuild in production mode, publish, then confirm in the service.'},null,2));
