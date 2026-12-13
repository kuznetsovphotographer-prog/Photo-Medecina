import {useEffect,useRef} from 'react';
import figures from '../lib/medical-figures/figures.json';
import framing from '../data/medical-figure-framing.json';
import '../styles/medical-figures.css';
type Props={service:string;className?:string};
export default function MedicalFigure({service,className=''}:Props){
 const figure=figures[service as keyof typeof figures],root=useRef<HTMLDivElement>(null),art=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  const stage=root.current,mount=art.current;if(!stage||!mount||!figure)return;
  const media=matchMedia('(prefers-reduced-motion: reduce)'),abort=new AbortController();
  let groups:{node:SVGGElement;vector:number[]}[]=[],lights:SVGGElement[]=[];
  let frame=0,last=0,elapsed=0,value=0,lastFlash=-3.8,visible=false,disposed=false,loading=false;
  function addLights(svg:SVGSVGElement){
   if(!['portrety-vrachey','komandnaya-semka','studiynaya-semka'].includes(service))return;
   const ns='http://www.w3.org/2000/svg';
   const selector=service==='portrety-vrachey'?'[data-part="portrait-softbox-diffuser"],[data-part="camera-front-optical-glass"]':service==='komandnaya-semka'?'[data-part="team-camera-optic"]':'[data-part*="diffuser"]';
   svg.querySelectorAll<SVGGElement>(selector).forEach(part=>{
    const box=part.getBBox(),cx=box.x+box.width/2,cy=box.y+box.height/2;
    const light=document.createElementNS(ns,'g');
    light.setAttribute('data-light','flash');light.setAttribute('opacity','0');
    light.innerHTML='<circle cx="'+cx+'" cy="'+cy+'" r="16" fill="#729fff" fill-opacity=".18"/><circle cx="'+cx+'" cy="'+cy+'" r="7" fill="#fff" stroke="#8db1ff"/><path d="M'+(cx-22)+' '+cy+'h44M'+cx+' '+(cy-22)+'v44M'+(cx-14)+' '+(cy-14)+'l28 28m0-28-28 28" stroke="#73a0ff" stroke-width="1.8"/>';
    svg.append(light);lights.push(light);
   });
  }
  async function load(){
   if(loading||groups.length||disposed||media.matches)return;loading=true;
   try{const response=await fetch(figure.asset,{signal:abort.signal});if(!response.ok)throw Error();const markup=await response.text();if(disposed||media.matches)return;
    const svg=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;if(svg.tagName!=='svg'||svg.querySelector('parsererror'))throw Error();
    mount!.replaceChildren(document.importNode(svg,true));
    groups=Array.from(mount!.querySelectorAll<SVGGElement>('[data-motion]')).map(node=>({node,vector:figure.motion[node.dataset.motion as keyof typeof figure.motion] as number[]})).filter(p=>p.vector);
    addLights(mount!.querySelector('svg')!);stage!.dataset.state='live';sync();
   }catch{stage!.dataset.state='static';}finally{loading=false;}
  }
  function draw(){
   for(const {node,vector}of groups)node.setAttribute('transform','translate('+(vector[0]*value).toFixed(3)+' '+(vector[1]*value).toFixed(3)+')');
   const age=elapsed-lastFlash,flash=age>=0&&age<.85?(1-Math.exp(-age*40))*Math.exp(-Math.max(0,age-.08)*7):0;
   for(const light of lights)light.setAttribute('opacity',flash.toFixed(3));
   stage!.dataset.phase=lights.length&&flash>.2?'exposure':'focus';
  }
  function tick(time:number){frame=0;if(disposed||!visible||document.hidden||media.matches)return;if(!last||time-last>=1000/30){const dt=last?Math.min((time-last)/1000,.07):1/30;last=time;elapsed+=dt;if(elapsed-lastFlash>4.8)lastFlash=elapsed;const aim=.5-.5*Math.cos(elapsed*1.4);value+=(aim-value)*(1-Math.exp(-dt/.15));draw();}frame=requestAnimationFrame(tick);}
  function sync(){cancelAnimationFrame(frame);frame=0;last=0;if(disposed)return;if(media.matches){value=0;draw();delete stage!.dataset.state;}else if(visible&&!document.hidden){if(groups.length){stage!.dataset.state='live';frame=requestAnimationFrame(tick);}else void load();}}
  const observer=new IntersectionObserver(entries=>{visible=entries[entries.length-1].isIntersecting;sync();});observer.observe(stage);
  document.addEventListener('visibilitychange',sync);media.addEventListener('change',sync);
  return()=>{disposed=true;abort.abort();cancelAnimationFrame(frame);observer.disconnect();mount.replaceChildren();document.removeEventListener('visibilitychange',sync);media.removeEventListener('change',sync);};
 },[figure,service]);
 if(!figure)return null;
 const ink=framing[service as keyof typeof framing];
 const artStyle={transform:`translateX(${-100*(ink?.x||0)/figure.width}%)`,'--figure-center-y':`${ink?100*(figure.height/2-ink.y-ink.height/2)/figure.height:0}%`};
 return <div ref={root} role="img" className={'medical-figure '+className} data-service={service} data-solid-parts={figure.parts} aria-label={figure.label} data-tooltip={figure.label}><img src={figure.asset} width={figure.width} height={figure.height} loading="lazy" decoding="async" alt="" className="medical-figure-fallback" style={artStyle}/><span ref={art} className="medical-figure-live" style={artStyle}/></div>;
}

