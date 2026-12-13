import {parse} from '@babel/parser';
import {readdir,readFile,writeFile,mkdir,cp,unlink} from 'node:fs/promises';
import path from 'node:path';
const base='/Photo-Medecina/';
const source=path.resolve('dist'),target=path.resolve('output/pages-build');
if(!target.startsWith(path.resolve('output')+path.sep))throw new Error('Unexpected build destination');
await mkdir(target,{recursive:true});
const sourceFiles=[];
async function inventory(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())await inventory(p);else sourceFiles.push(path.relative(source,p).replaceAll('\\','/'));}}
await inventory(source);const expected=new Set([...sourceFiles,'.nojekyll']);
let previous=[];
try{const report=JSON.parse(await readFile('output/pages-transform-report.json','utf8'));previous=report.files||JSON.parse(await readFile('output/publish/build-manifest.json','utf8')).map(f=>f.path);}catch{}
for(const relative of previous){if(expected.has(relative))continue;const file=path.resolve(target,relative);if(!file.startsWith(target+path.sep))throw new Error('Unsafe previous asset path');await unlink(file).catch(error=>{if(error.code!=='ENOENT')throw error;});}
await cp(source,target,{recursive:true});
const known=/^\/(?:media|fonts|_astro|uslugi|proekty|privacy|consent|thankyou)(?:\/|$)|^\/(?:favicon\.svg|robots\.txt|sitemap\.xml)(?:$|[?#])|^\/[#?]/;
function replaceMarkup(s){return s.replace(/([\s"'(=,]|&quot;)\/(?!\/)(?=(?:media|fonts|_astro|uslugi|proekty|privacy|consent|thankyou)(?:\/|["'\s])|favicon\.svg|robots\.txt|sitemap\.xml|[#?]|["'])/g,(_,lead)=>lead+base);}
const changes=[];
async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory()){await walk(file);continue;}if(!/\.(html|css|json|js)$/.test(file))continue;const original=await readFile(file,'utf8');let code=original;
if(file.endsWith('.js')){
 const ast=parse(code,{sourceType:'module'}),edits=[];
 function replaceValue(value){if(value.startsWith(base))return value;if(known.test(value))return base+value.slice(1);return replaceMarkup(value);}
 function visit(node,parent){if(!node||typeof node!=='object')return;
  if(node.type==='RegExpLiteral'&&node.pattern.startsWith('^\\/')&&/privacy|proekty|uslugi/.test(node.pattern)){
    const pattern='^'+base.slice(0,-1).replace(/\//g,'\\/')+node.pattern.slice(1);edits.push({start:node.start,end:node.end,text:`/${pattern}/${node.flags}`});return;
  }
  if(node.type==='StringLiteral'||node.type==='TemplateLiteral'&&node.expressions.length===0){
   const value=node.type==='StringLiteral'?node.value:node.quasis[0].value.cooked;
   let next=replaceValue(value);
   if(value==='/'&&(/BaseLayout\./.test(file)||/LegalDialog\./.test(file)))next=base;
   if(next!==value)edits.push({start:node.start,end:node.end,text:JSON.stringify(next)});
   return;
  }
  if(node.type==='TemplateLiteral'&&node.quasis[0].value.cooked==='/'&&parent?.type==='AssignmentExpression'&&parent.left?.property?.name==='href'){
    edits.push({start:node.quasis[0].start,end:node.quasis[0].end,text:base});
  }
  for(const[k,v]of Object.entries(node)){if(['loc','start','end'].includes(k))continue;if(Array.isArray(v))v.forEach(n=>visit(n,node));else if(v?.type)visit(v,node);}
 }
 visit(ast);for(const e of edits.sort((a,b)=>b.start-a.start))code=code.slice(0,e.start)+e.text+code.slice(e.end);
 parse(code,{sourceType:'module'});
}else{
 code=replaceMarkup(code);
 if(file.endsWith('.html'))code=code.replace(/(<meta property="og:image" content=")([^" ]+)(")/g,(_,a,url,z)=>a+new URL(url,'https://kuznetsovphotographer-prog.github.io').href+z);
}
if(code!==original){await writeFile(file,code);changes.push(path.relative(target,file).replaceAll('\\','/'));}
}}
await walk(target);await writeFile(path.join(target,'.nojekyll'),'');await writeFile('output/pages-transform-report.json',JSON.stringify({base,files:[...expected].sort(),changes},null,2));console.log('Prepared Pages build:',changes.length,'text assets adapted; photographs unchanged');
