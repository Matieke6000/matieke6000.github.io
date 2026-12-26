// Telt pillen op een foto en leest de tekst op een doos. Alles gebeurt op het toestel zelf: er gaat geen foto naar buiten.
const BASE=new URL(".",import.meta.url).href,STORE="pillen-scan-17b9258e61";
const WASM="ort-wasm-simd-threaded.wasm",SIZE={"tel.onnx":1973e3,"zoek.onnx":4963e3,"lees.onnx":6095e3,[WASM]:14849e3};
let ort,letters="";const sessions={},busy={};

/* ---------- fetching, once ---------- */
let tell=null;const got={};
export function onload(f){tell=f}   // f(bytes in, bytes in all) while something is being fetched
const report=()=>{if(tell){const k=Object.keys(got);tell(k.reduce((a,f)=>a+Math.min(got[f],SIZE[f]),0),k.reduce((a,f)=>a+SIZE[f],0))}};
async function get(file){
  const url=BASE+file;let c=null;try{c=await caches.open(STORE);const hit=await c.match(url);if(hit)return hit}catch(e){}
  const res=await fetch(url);if(!res.ok)throw Error(file+" "+res.status);
  const bits=[];got[file]=0;for(const r=res.body.getReader();;){const{done,value}=await r.read();if(done)break;bits.push(value);got[file]+=value.length;report()}
  got[file]=SIZE[file];report();const blob=new Blob(bits,{type:file.endsWith(".wasm")?"application/wasm":"application/octet-stream"});
  if(c)try{await c.put(url,new Response(blob));for(const k of await caches.keys())if(k.startsWith("pillen-scan-")&&k!==STORE)caches.delete(k)}catch(e){}
  return new Response(blob);
}
let queue=Promise.resolve();
function session(k){   // one at a time: a phone has little memory
  return busy[k]=busy[k]||(queue=queue.catch(()=>{}).then(async()=>{
    if(!ort){
      ort=await import(BASE+"ort.wasm.min.mjs");ort.env.wasm.numThreads=1;ort.env.logLevel="error";
      ort.env.wasm.wasmPaths={mjs:BASE+"ort-wasm-simd-threaded.mjs"};ort.env.wasm.wasmBinary=await(await get(WASM)).arrayBuffer();
    }
    if(k==="lees")letters=await(await fetch(BASE+"letters.txt")).text();
    return sessions[k]=await ort.InferenceSession.create(new Uint8Array(await(await get(k+".onnx")).arrayBuffer()),{executionProviders:["wasm"],graphOptimizationLevel:"all"});
  })).catch(e=>{delete busy[k];throw e});
}
export const prepare=kinds=>Promise.all(kinds.map(session));

/* ---------- pictures ---------- */
export function canvas(w,h){const c=document.createElement("canvas");c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
export async function open(file,max=2000){   // upright, not larger than needed
  const url=URL.createObjectURL(file),im=new Image();
  try{
    await new Promise((ok,no)=>{im.onload=ok;im.onerror=()=>no(Error("foto"));im.src=url});
    const k=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=canvas(im.naturalWidth*k,im.naturalHeight*k),x=c.getContext("2d");
    x.imageSmoothingQuality="high";x.drawImage(im,0,0,c.width,c.height);return c;
  }finally{URL.revokeObjectURL(url)}
}
function part(src,x,y,w,h,W,H){   // a piece of the photo in another size, halving step by step so that foil does not turn into noise
  let c=src,cx=x,cy=y,cw=w,ch=h;
  while(cw/2>=W&&ch/2>=H){const n=canvas(cw/2,ch/2);n.getContext("2d").drawImage(c,cx,cy,cw,ch,0,0,n.width,n.height);c=n;cx=cy=0;cw=n.width;ch=n.height}
  const o=canvas(W,H),t=o.getContext("2d",{willReadFrequently:true});t.imageSmoothingQuality="high";t.drawImage(c,cx,cy,cw,ch,0,0,W,H);return o;
}
function tensor(c,bgr){
  const W=c.width,H=c.height,d=c.getContext("2d",{willReadFrequently:true}).getImageData(0,0,W,H).data,n=W*H,f=new Float32Array(3*n);
  for(let i=0,j=0;i<n;i++,j+=4){f[i]=d[j+(bgr?2:0)]/127.5-1;f[n+i]=d[j+1]/127.5-1;f[2*n+i]=d[j+(bgr?0:2)]/127.5-1}
  return new ort.Tensor("float32",f,[1,3,H,W]);
}
const run=async(s,t)=>{const o=await s.run({[s.inputNames[0]]:t});return o[s.outputNames[0]]};
const up32=n=>Math.max(32,Math.round(n/32)*32);

/* ---------- counting ---------- */
const sig=v=>1/(1+Math.exp(-v));
async function look(src,box,long){   // -> what the model sees in this part of the photo
  const k=long/Math.max(box.w,box.h),W=up32(box.w*k),H=up32(box.h*k),im=part(src,box.x,box.y,box.w,box.h,W,H),s=await session("tel");
  const flip=canvas(W,H),t=flip.getContext("2d",{willReadFrequently:true});t.translate(W,H);t.rotate(Math.PI);t.drawImage(im,0,0);
  const a=(await run(s,tensor(im))).data,b=(await run(s,tensor(flip))).data,w=W/4,h=H/4,n=w*h,o=new Float32Array(6*n);   // twice, once upside down
  for(let c=0;c<6;c++)for(let i=0;i<n;i++){const u=a[c*n+i],v=b[c*n+n-1-i];o[c*n+i]=c<2||c===3?(sig(u)+sig(v))/2:c===2?(u+v)/2:(u-v)/2}
  return{o,w,h,n,sx:box.w/w,sy:box.h/h,box,long};
}
function peaks({o,w,h,n,sx,sy,box}){
  const s=new Float32Array(n),L=[];for(let i=0;i<n;i++)s[i]=Math.max(o[i],o[n+i]);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,v=s[i];if(v<CUT.least)continue;let top=true,X=0,Y=0,S=0;
    for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const p=x+a,q=y+b;if(p<0||q<0||p>=w||q>=h)continue;const u=s[q*w+p];if(u>v||u===v&&q*w+p<i)top=false;X+=u*p;Y+=u*q;S+=u}
    if(!top)continue;
    const r=Math.exp(o[2*n+i])/4;   // in cells
    L.push({cx:X/S,cy:Y/S,rc:r,score:v,full:o[i]>=o[n+i],sure:Math.abs(o[i]-o[n+i]),vx:x+.5+o[4*n+i]*8,vy:y+.5+o[5*n+i]*8});
  }
  L.sort((a,b)=>b.score-a.score);const keep=[];
  for(const p of L)if(!keep.some(q=>Math.hypot(p.cx-q.cx,p.cy-q.cy)<Math.max(p.rc,q.rc)*1.05))keep.push(p);
  return keep.map(p=>({...p,x:box.x+(p.cx+.5)*sx,y:box.y+(p.cy+.5)*sy,r:p.rc*(sx+sy)/2}));
}
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:0};
function group(P,{o,w,h,n}){   // which pockets sit on the same strip: no edge in between, and both point at the same middle
  const N=P.length,D=[];if(!N)return[];
  const near=P.map((p,i)=>{let m=1e9;P.forEach((q,j)=>{if(i!==j)m=Math.min(m,Math.hypot(p.cx-q.cx,p.cy-q.cy))});return m});
  for(let i=0;i<N;i++){D.push(new Float32Array(N));for(let j=0;j<i;j++){
    const p=P[i],q=P[j],d=Math.hypot(p.cx-q.cx,p.cy-q.cy),steps=Math.max(2,Math.ceil(d*1.5));let e=0;
    for(let k=0;k<=steps;k++){const x=p.cx+(q.cx-p.cx)*k/steps,y=p.cy+(q.cy-p.cy)*k/steps;let m=0;const a=Math.round(x),b=Math.round(y);if(a>=0&&b>=0&&a<w&&b<h)m=o[3*n+b*w+a];if(m>e)e=m}
    const gap=Math.max(near[i],near[j],p.rc*2),own=(Math.hypot(p.vx-p.cx,p.vy-p.cy)+Math.hypot(q.vx-q.cx,q.vy-q.cy))/2,v=Math.hypot(p.vx-q.vx,p.vy-q.vy)/(gap+CUT.own*own),z=Math.max(p.rc/q.rc,q.rc/p.rc);
    D[i][j]=D[j][i]=CUT.edge*e+Math.min(CUT.most,CUT.vote*v)+(z>1.5?.5:0)+(d>gap*2.4?CUT.far*(d/gap-2.4):0);
  }}
  let G=P.map((_,i)=>[i]);const mean=(a,b)=>{let s=0;for(const i of a)for(const j of b)s+=D[i][j];return s/a.length/b.length};
  for(;;){let best=CUT.v,x=-1,y=-1;for(let i=0;i<G.length;i++)for(let j=0;j<i;j++){const m=mean(G[i],G[j]);if(m<best){best=m;x=i;y=j}}if(x<0)break;G[y]=G[y].concat(G[x]);G.splice(x,1)}
  return G.map(g=>g.map(i=>P[i]));
}
/* Pills on one strip have the same colour. When they are clearly coloured, a "pill" without that colour is an empty pocket you look through,
   and a pocket that does have it is no empty one. Strips with the same pills on the same photo help each other. What changes gets the orange ring. */
function colours(src,G){
  const all=G.flatMap(g=>g.pills),N=24,c=canvas(N*all.length,N),t=c.getContext("2d",{willReadFrequently:true}),lin=v=>(v/=255)>.04045?((v+.055)/1.055)**2.4:v/12.92,f=v=>v>.008856?Math.cbrt(v):7.787*v+16/116;
  all.forEach((p,i)=>t.drawImage(src,p.x-p.r*1.8,p.y-p.r*1.8,p.r*3.6,p.r*3.6,N*i,0,N,N));const D=t.getImageData(0,0,c.width,N).data,tint=new Map(),round=new Map();
  all.forEach((p,i)=>{const S=[[0,0,0],[0,0,0]];   // the middle of the pocket, and the sheet around it
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const e=Math.hypot(x-11.5,y-11.5)/N*3.6,s=S[e<.55?0:e>1.45&&e<1.8?1:2];if(!s)continue;const k=(y*c.width+N*i+x)*4,R=lin(D[k]),V=lin(D[k+1]),B=lin(D[k+2]),Y=f(.2126*R+.7152*V+.0722*B);s[0]+=500*(f((.4124*R+.3576*V+.1805*B)/.9505)-Y);s[1]+=200*(Y-f((.0193*R+.1192*V+.9505*B)/1.089));s[2]++}
    tint.set(p,S[0].map(v=>v/S[0][2]));round.set(p,S[1].map(v=>v/S[1][2]))});
  const size=p=>Math.hypot(...tint.get(p)),off=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),mid=(l,m)=>[0,1].map(i=>median(l.map(p=>m.get(p)[i]))),sure=p=>p.full&&p.sure>.5&&size(p)>28;
  for(const g of G){
    let ref=g.pills.filter(sure);if(ref.length<2){const near=g.pills.filter(p=>size(p)>28);ref=all.filter(p=>sure(p)&&near.some(q=>off(tint.get(q),tint.get(p))<16))}
    if(ref.length<2)continue;const pill=mid(ref,tint),C=Math.hypot(...pill);
    if(off(mid(g.pills,round),pill)<C*.45||median(ref.map(p=>off(tint.get(p),pill)))>C*.22)continue;   // a coloured sheet, or pills in two colours: then this says nothing
    for(const p of g.pills){const d=off(tint.get(p),pill),v=size(p);if(p.full&&p.sure<.75&&v<C*.55&&d>C*.5){p.full=false;p.sure=.2}else if(!p.full&&p.sure<.6&&d<C*.35){p.full=true;p.sure=.2}}
  }
}
export const DOUBT=.35;   // full and empty closer together than this: ask the person to look
export const CUT={least:.4,v:1.2,own:.3,edge:1.5,vote:1,most:2.7,far:0};   // tried out on drawn and real photos
export async function count(src){
  const all={x:0,y:0,w:src.width,h:src.height},big=Math.max(all.w,all.h);
  // first a quick look in three sizes, to find out where the strips are and how large the pockets are
  let best=null;const fits=r=>r<1.1?.3:r>9?.4:1;
  for(const long of[256,448,768]){if(long>big*1.6)continue;const P=peaks(await look(src,all,long)).filter(p=>p.score>.42),q=P.reduce((a,p)=>a+(p.score-.3)*fits(p.rc),0);if(!best||q>best.q*1.1)best={P,q}}
  if(!best.P.length)return[];
  const r=median(best.P.map(p=>p.r)),xs=best.P.map(p=>p.x),ys=best.P.map(p=>p.y),m=r*4.5,x=Math.max(0,Math.min(...xs)-m),y=Math.max(0,Math.min(...ys)-m),box={x,y,w:Math.min(all.w,Math.max(...xs)+m)-x,h:Math.min(all.h,Math.max(...ys)+m)-y};
  // then carefully, with the pockets in the size the model knows best
  const long=Math.max(192,Math.min(1024,up32(Math.max(box.w,box.h)*12/r))),v=await look(src,box,long),P=peaks(v);
  const sure=g=>g.reduce((a,p)=>a+p.score,0)/g.length,G=group(P,v).filter(g=>sure(g)>(g.length>2?.45:g.length>1?.54:.62)).map(g=>({pills:g.map(({x,y,r,full,score,sure})=>({x,y,r,full,score,sure})),r:median(g.map(p=>p.r)),sure:sure(g)}));
  if(!G.length)return G;colours(src,G);
  // what lies small in the background does not count, until you tap it
  const main=G.reduce((a,b)=>b.pills.length*b.r*b.r>a.pills.length*a.r*a.r?b:a);for(const g of G){const k=g.r/main.r;if(k<.58||k<.75&&(g.pills.length<2||g.sure<main.sure*.85))g.off=true;g.near=k>.45&&g.pills.length>2}
  return G.sort((a,b)=>b.pills.length-a.pills.length);
}

/* ---------- reading a box ---------- */
export function rect(pts){   // smallest rectangle around these points: middle, long side, short side, angle
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const half=l=>{const o=[];for(const p of l){while(o.length>1){const[a,b]=[o[o.length-2],o[o.length-1]];if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>0)break;o.pop()}o.push(p)}o.pop();return o};
  const H=half(pts).concat(half([...pts].reverse()));let best=null;
  for(let i=0;i<Math.max(1,H.length);i++){
    const a=H[i]||pts[0],b=H[(i+1)%H.length]||a,t=Math.atan2(b[1]-a[1],b[0]-a[0]),c=Math.cos(t),s=Math.sin(t);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(const p of H.length?H:pts){const u=p[0]*c+p[1]*s,v=p[1]*c-p[0]*s;x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)}
    const w=x1-x0+1,h=y1-y0+1;if(!best||w*h<best.w*best.h)best={w,h,a:t,x:(x0+x1)/2*c-(y0+y1)/2*s,y:(x0+x1)/2*s+(y0+y1)/2*c};
  }
  if(best.h>best.w)best={...best,w:best.h,h:best.w,a:best.a+Math.PI/2};
  best.a=Math.atan2(Math.sin(best.a),Math.cos(best.a));if(best.a>Math.PI/2)best.a-=Math.PI;if(best.a<=-Math.PI/2)best.a+=Math.PI;return best;
}
async function findLines(src){
  const k=Math.min(1.5,1152/Math.max(src.width,src.height)),W=up32(src.width*k),H=up32(src.height*k),P=(await run(await session("zoek"),tensor(part(src,0,0,src.width,src.height,W,H),true))).data;
  const seen=new Uint8Array(W*H),L=[],sx=src.width/W,sy=src.height/H;
  for(let i=0;i<W*H;i++){
    if(seen[i]||P[i]<=.3)continue;const st=[i],rim=[];seen[i]=1;let sum=0,n=0;
    while(st.length){
      const j=st.pop(),x=j%W,y=j/W|0;sum+=P[j];n++;let edge=false;
      for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const u=x+a,v=y+b,q=v*W+u;if(u<0||v<0||u>=W||v>=H||P[q]<=.3){edge=true;continue}if(!seen[q]){seen[q]=1;st.push(q)}}
      if(edge)rim.push([x*sx,y*sy]);
    }
    if(n<20||sum/n<.5)continue;const r=rect(rim),d=r.w*r.h*1.6/(2*(r.w+r.h));r.w+=2*d;r.h+=2*d;if(r.h*k>=9)L.push(r);
  }
  return L;
}
async function readLine(src,r,turn){
  const H=48,W=Math.min(960,Math.max(48,Math.ceil(H*r.w/r.h/8)*8)),k=H/r.h,o=canvas(W,H),t=o.getContext("2d",{willReadFrequently:true});
  const m=Math.hypot(r.w,r.h)/2+2,x=Math.max(0,r.x-m),y=Math.max(0,r.y-m),w=Math.min(src.width,r.x+m)-x,h=Math.min(src.height,r.y+m)-y,q=k<.5?.5**Math.floor(Math.log2(1/k)):1,c=q<1?part(src,x,y,w,h,Math.round(w*q),Math.round(h*q)):null;
  t.imageSmoothingQuality="high";t.translate(W/2,H/2);t.scale(W/r.w,k);t.rotate(-r.a+(turn?Math.PI:0));t.translate(-r.x,-r.y);
  if(c)t.drawImage(c,x,y,w,h);else t.drawImage(src,x,y,w,h,x,y,w,h);
  const y_=await run(await session("lees"),tensor(o,true)),[,T,C]=y_.dims,d=y_.data;let text="",last=0,s=0,n=0;
  for(let i=0;i<T;i++){let b=0,v=0;for(let j=0;j<C;j++)if(d[i*C+j]>v){v=d[i*C+j];b=j}if(b&&b!==last){text+=letters[b-1];s+=v;n++}last=b}
  return{text:text.trim(),score:n?s/n:0};
}
export async function read(src){   // -> lines of text with their place, biggest letters first
  const L=(await findLines(src)).sort((a,b)=>b.h-a.h),long=[...L].sort((a,b)=>b.w*Math.sqrt(b.h)-a.w*Math.sqrt(a.h)).slice(0,5);let up=0,down=0;
  for(const r of long){up+=(await readLine(src,r,false)).score;down+=(await readLine(src,r,true)).score}   // the box may lie upside down
  const turn=down>up*1.05,out=[];
  for(const r of L.slice(0,48)){const t=await readLine(src,r,turn);if(t.score>.6&&t.text)out.push({...r,...t})}
  if(turn)out.forEach(r=>{r.turned=true});
  return out;
}

/* ---------- what is on it ---------- */
const DOSE=/\d+(?:[.,]\d+)?\s?(?:mg|g|µg|μg|mcg|ml|i\.?e\.?|iu|ui|%)(?![a-z])(?:\s?\/\s?\d*(?:[.,]\d+)?\s?(?:mg|g|µg|mcg|ml)(?![a-z]))?/i;
const KIND="stuks?|st|pi[eè]ces|pillen|tabletten|tablets?|tabletta|tabl?|filmtabletten|comprim[ée]s?|compr?|dragees?|drag[ée]es|capsules?|caps|gelules?|g[ée]lules?|gelulen|hartkapseln|kapseln|zetpillen|suppositoires|stück";
const COUNT=new RegExp(`(?:^|[^\\d.,])(\\d{1,3})(?:\\s?[x×]\\s?(\\d{1,3}))?\\s?(?!mg|ml|mcg|µg|μg|g(?![a-zé])|ie(?![a-z])|%)(?:[a-zéèà-]+?[\\s/]*){0,3}?(?:${KIND})(?![a-z])`,"i"),COUNT2=new RegExp(`(?:${KIND})\\.?\\s*:?\\s*(\\d{2,3})(?!\\s?(?:mg|g|ml|mcg|µg|\\d|[.,]\\d))\\b`,"i");
const USUAL=new Set([7,10,14,15,20,21,24,28,30,40,42,48,50,56,60,84,90,98,100,112,120,126,168,180,200]);
const NOISE=/klant|pati[eë]nt|cli[eë]nt|\barts\b|\bdr\b|dokter|m[ée]decin|apothe|pharmac(?!e)|datum|\bdate\b|\bexp\b|\blot\b|\bch\b|batch|oraal|oral|gebruik|usage|einnehmen|bijsluiter|notice|lees |lire|lesen|buiten|bereik|zicht|kinderen|enfants|kinder|bewaren|conserver|lagern|vergunning|houder|titulaire|www\.|https?|@|\btel\b|\bb-\d{4}|\bcnk\b|\bean\b|\bpc\b|\bsn\b|\bgtin|voorschrift|prescription|hulpstof|bevat|contient|enthält|dosis|dagelijks|per dag|par jour|maaltijd|ochtend|avond|middag|stofnaam|via de mond/i;
const PLAIN=new RegExp(`^(?:${KIND}|filmomhulde|omhulde|pellicul[ée]s?|harde?|dures?|retard|verlengde|afgifte|lib[ée]ration|prolong[ée]e|maagsapresistente|gastro-?r[ée]sistants?|bruis|[\\s\\d./,()x×-])+$`,"i");
export const nice=s=>s.replace(/[®™°•|"_*]/g," ").replace(/\s+/g," ").replace(/^[\s.,:;/-]+|[\s.,:;/(-]+$/g,"").split(" ").map(w=>/^[A-ZÀ-Ý]{4,}$/.test(w)?w[0]+w.slice(1).toLowerCase():w).join(" ");
export function guess(lines){
  let n=0,by=null;
  const take=(v,l,s)=>{if(v>=5&&v<=400&&(!by||s>by.s)){n=v;by={s,l}}};
  for(const l of lines){
    const a=COUNT.exec(l.text),b=COUNT2.exec(l.text);
    if(a){const v=+a[1]*(a[2]?+a[2]:1);take(v,l,(USUAL.has(v)?2:1)+l.score)}
    if(b)take(+b[1],l,(USUAL.has(+b[1])?1.8:.8)+l.score);
  }
  if(!by)for(const l of lines)if(/^\d{2,3}$/.test(l.text)&&USUAL.has(+l.text)&&lines.some(q=>q!==l&&new RegExp(`(?:^|\\s)(?:${KIND})(?![a-z])`,"i").test(q.text)&&Math.hypot(q.x-l.x,q.y-l.y)<(q.w+l.w)/2+l.h*2))take(+l.text,l,1);
  const top=Math.max(1,...lines.filter(l=>/[a-z]{3}/i.test(l.text)).map(l=>l.h)),C=[];
  for(const l of lines){
    const word=(l.text.match(/[a-zà-ÿ]{4,}/gi)||[]).join("");if(word.length<4||NOISE.test(l.text)||PLAIN.test(l.text.replace(DOSE," ")))continue;
    let name=l.text;const d=DOSE.exec(name);if(d&&d.index<3)name=name.slice(d[0].length+d.index)+" "+d[0];else if(d)name=name.slice(0,d.index+d[0].length);
    let s=1.4*l.h/top+(d?.8:0)+l.score*.5-Math.max(0,l.text.length-28)*.04-(/[a-z]{4}/i.test(l.text)?0:.5);
    if(!d){   // the strength is often next to it or just below, in smaller letters
      const c=Math.cos(l.a),z=Math.sin(l.a),t=l.turned?-1:1;let near=null;
      for(const q of lines){const e=q!==l&&DOSE.exec(q.text);if(!e||e.index>2||NOISE.test(q.text))continue;const u=((q.x-l.x)*c+(q.y-l.y)*z)*t,v=((q.y-l.y)*c-(q.x-l.x)*z)*t;if(Math.abs(u)<(l.w+q.w)/2+l.h*1.5&&v>-l.h*.8&&v<l.h*2.2&&q.h>l.h*.25&&(!near||q.h>near.h))near={h:q.h,t:e[0]}}
      if(near){name+=" "+near.t;s+=.45}
    }
    name=nice(name);if(name.length>3)C.push({name,s,line:l});
  }
  C.sort((a,b)=>b.s-a.s);const names=[];
  for(const c of C){const k=c.name.toLowerCase().replace(/[^a-z0-9]/g,"");if(!names.some(q=>q.k===k||q.k.startsWith(k)&&k.length>5))names.push({...c,k})}
  return{names:names.slice(0,5).map(({name,s,line})=>({name,s,line})),count:n,countLine:by&&by.l};
}
