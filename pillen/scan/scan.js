// De schermen van de scanner: eerst de doos (naam en aantal), dan de blaadjes (hoeveel pillen per blaadje en samen).
import{prepare,open,count,read,guess,nice,rect,canvas,onload,DOUBT}from"./tel.js?v=2bae8636b2";
const CAM='<svg class="ic" viewBox="0 0 24 24"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2.2h5.6L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.4"/></svg>';
const CSS=`#scan{position:fixed;inset:0;z-index:40;display:grid;grid-template-rows:auto minmax(0,1fr) auto;background:var(--bg);color:var(--ink);animation:scan-in .34s cubic-bezier(.3,.85,.25,1)}
@keyframes scan-in{from{transform:translateY(40px);opacity:0}}
#scan header{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 16px 10px}
#scan header>:first-child{justify-self:start}#scan h2{font-size:1.0625rem}
#scan .main_{min-width:0;grid-auto-rows:max-content;grid-template-columns:minmax(0,1fr);overflow-y:auto;overscroll-behavior:contain;padding:4px 16px 20px;display:grid;align-content:start;gap:14px}
#scan footer{padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));background:var(--surface);border-radius:26px 26px 0 0;box-shadow:var(--lift);display:grid;gap:12px}
#scan footer:empty{display:none}
#scan .ask{display:grid;justify-items:center;text-align:center;gap:10px;padding:34px 20px 24px;border-radius:26px;background:var(--surface);box-shadow:var(--shadow)}
#scan .ask>svg{width:52px;height:52px;color:var(--accent);stroke-width:1.4}
#scan .ask p{color:var(--muted);line-height:1.4;max-width:19em}#scan .ask strong{font-size:1.25rem}
#scan .go{display:grid;gap:8px;width:100%;margin-top:8px}
#scan .shot{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;text-align:center;cursor:pointer}
#scan .shot svg{width:21px;height:21px}
#scan .shot input{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;cursor:pointer}
#scan .shot:has(input:focus-visible){outline:3px solid var(--accent);outline-offset:2px}
#scan .link{height:44px;font-weight:600;font-size:.9375rem;color:var(--accent);justify-self:center;padding:0 12px}
#scan .pic{position:relative;border-radius:22px;overflow:hidden;background:#000;box-shadow:var(--shadow);line-height:0}
#scan .pic canvas{display:block;width:100%;height:auto;max-height:58vh;object-fit:contain}
#scan .pic svg{position:absolute;inset:0;width:100%;height:100%;touch-action:manipulation;-webkit-user-select:none;user-select:none}
#scan .busy canvas{opacity:.55}
#scan .load_{position:absolute;left:16px;right:16px;bottom:16px;padding:12px 14px;border-radius:18px;background:var(--glass);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);font-size:.9375rem;font-weight:600;line-height:1.3;display:grid;gap:8px}
#scan .load_ i{display:block;height:4px;border-radius:2px;background:var(--fill);overflow:hidden}
#scan .load_ i::after{content:"";display:block;height:100%;width:35%;border-radius:2px;background:var(--accent);animation:scan-bar 1.1s ease-in-out infinite alternate}
#scan .load_ i.pct::after{animation:none;width:var(--w);transition:width .2s}
@keyframes scan-bar{from{transform:translateX(-10%)}to{transform:translateX(200%)}}
#scan .note{color:var(--muted);font-size:.875rem;line-height:1.4;padding:0 4px}#scan .note.bad{color:var(--bad);font-weight:600}
#scan .rows input{min-width:0}
#scan .modes{position:sticky;top:-4px;z-index:3;display:grid;grid-auto-flow:column;grid-auto-columns:auto;gap:2px;padding:4px;border-radius:20px;background:var(--surface);box-shadow:var(--shadow)}
#scan .modes button{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:0 8px;border-radius:16px;font-size:.9375rem;font-weight:600;white-space:nowrap;transition:background .15s,color .15s}
#scan .modes svg{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
#scan .modes [aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}
@media (max-width:359px){#scan .modes button{gap:4px;padding:0 4px;font-size:.875rem}#scan .modes svg{width:16px;height:16px}}
#scan .hint{display:flex;align-items:center;gap:8px;min-height:44px;margin:-6px 0;padding:0 4px;font-size:.9375rem;line-height:1.3;color:var(--muted)}#scan .hint span{flex:1}
#scan .hint button{min-height:44px;padding:0 10px;margin-right:-6px;font-weight:600;color:var(--accent);white-space:nowrap}
#scan .rows .now span{color:var(--accent);font-weight:600}
#scan .many{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px;padding:6px 6px 6px 16px;border-radius:22px;background:var(--surface);box-shadow:var(--shadow);font-size:.9375rem;line-height:1.25}
#scan .step{display:flex;align-items:center}#scan .step b{min-width:2.2em;text-align:center;font:700 1.25rem var(--round)}
#scan .step button{width:44px;height:44px;border-radius:50%;background:var(--fill);font-size:1.375rem;font-weight:600;line-height:1}
#scan .step button:disabled{opacity:.35}
#scan .drop{color:var(--bad)}
#scan .sum{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}#scan .sum b{font:700 2.125rem/1 var(--round);letter-spacing:-.02em}#scan .sum span{color:var(--muted);font-size:.9375rem}
#scan .three{display:grid;grid-template-columns:auto auto 1fr;gap:8px}#scan .three>*{padding:0 18px}#scan .three .shot{width:54px;padding:0}#scan .three .shot span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#scan .boxpic canvas{max-height:38vh}
#scan .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}#scan .two>*{padding:0 8px}
@media (prefers-reduced-motion:reduce){#scan,#scan .load_ i::after{animation:none}}`;
const NS="http://www.w3.org/2000/svg",esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const icon=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
// one tap does one thing: what the switch says
const TOOLS={
  add:{name:"Pil",icon:icon('<path d="M12 5v14M5 12h14"/>'),hint:"Tik op een pil zonder blauwe stip."},
  empty:{name:"Leeg",icon:icon('<circle cx="12" cy="12" r="7.5"/>'),hint:"Tik op een vakje waar geen pil meer in zit."},
  del:{name:"Weg",icon:icon('<path d="M5 12h14"/>'),hint:"Tik op een stip die daar niet hoort."},
  strip:{name:"Blaadje",icon:icon('<rect x="4" y="6.5" width="16" height="11" rx="3"/>'),hint:"Tik op een blaadje dat je niet wilt meetellen."}};
const FIELDS={name:{name:"Naam",hint:"Klopt de naam niet? Tik op de juiste tekst in de foto."},box:{name:"Aantal",hint:"Tik op het getal: hoeveel pillen zitten er in de doos?"},day:{name:"Per dag",hint:"Staat er op het etiket hoeveel je per dag neemt? Tik dat getal aan."}};
const bar=(set,now)=>`<div class="modes" role="group" aria-label="Wat doet een tik op de foto?">${Object.entries(set).map(([k,m])=>`<button type="button" data-mode="${k}" aria-pressed="${k===now}">${m.icon||""}${m.name}</button>`).join("")}</div>`;
const words=(n,a,b)=>`${n} ${n===1?a:b}`;
const shoot=(text,main,many,lib)=>`<label class="pillbtn shot${main?" main":""}">${lib?"":CAM}<span>${text}</span><input type="file" accept="image/*"${lib?"":' capture="environment"'}${many?" multiple":""}></label>`;

export function start({box=true,day=false,done}){
  if(!document.getElementById("scan-css"))document.head.insertAdjacentHTML("beforeend",`<style id="scan-css">${CSS}</style>`);
  const back=document.activeElement;if(back&&back.blur)back.blur();
  const el=document.createElement("section");el.id="scan";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","scan-title");
  el.innerHTML='<header><button type="button" class="pillbtn" data-s="close"></button><h2 id="scan-title" tabindex="-1"></h2><span></span></header><div class="main_"></div><footer></footer>';document.body.appendChild(el);
  const $=q=>el.querySelector(q),main=$(".main_"),foot=$("footer"),out={name:"",box:0,day:""},shots=[],undo=[];let step=box?"box":"strips",found=null,alive=true,run=0,tool="add",field="name",boxDom=null;
  const close=r=>{alive=false;onload(null);el.remove();removeEventListener("keydown",key,true);if(back&&back.isConnected)back.focus({preventScroll:true});if(r)done(r)};
  const key=e=>{if(e.key==="Escape"){e.stopPropagation();close()}};addEventListener("keydown",key,true);
  const total=()=>{let full=0,empty=0,strips=0;for(const s of shots)for(const g of s.strips||[]){if(g.off||!g.pills.length)continue;const k=s.times;strips+=k;for(const p of g.pills)p.full?full+=k:empty+=k}return{full,empty,strips}};
  onload((done,all)=>{const i=$(".load_ i"),t=$(".load_ span");if(!i)return;if(done<all){i.className="pct";i.style.setProperty("--w",Math.max(3,done/all*100)+"%");t.textContent=`Eerste keer: scanner ophalen, ${Math.round(done/1e6)} van ${Math.round(all/1e6)} MB`}else{i.className="";t.textContent=t.dataset.t}});
  const pic=c=>{const d=document.createElement("div");d.className="pic";d.appendChild(c);return d};
  const wait=(d,text)=>{d.classList.add("busy");d.insertAdjacentHTML("beforeend",`<div class="load_" role="status"><span data-t="${text}">${text}</span><i></i></div>`)};
  const ready=d=>{d.classList.remove("busy");const b=d.querySelector(".load_");if(b)b.remove()};
  const why=e=>navigator.onLine===false||/Failed to fetch|Load failed|import|\d{3}$/.test(e.message)?"De scanner kon niet geladen worden. Kijk of je internet hebt en probeer opnieuw.":e.message==="foto"?"Deze foto kan niet geopend worden. Probeer een andere.":"Dat lukte niet. Probeer nog een foto.";

  /* ---------- the box ---------- */
  function showBox(){
    step="box";$("#scan-title").textContent="Doos lezen";$("[data-s=close]").textContent="Annuleer";
    if(boxDom){main.replaceChildren(...boxDom);boxFoot();return}
    foot.innerHTML="";
    main.innerHTML=`<div class="ask">${CAM}<strong>Fotografeer de doos</strong><p>De kant met de naam en het aantal pillen. Zo recht en dichtbij mogelijk.</p><div class="go">${shoot("Maak een foto",true)}${shoot("Kies een foto",false,false,true)}</div></div><button type="button" class="link" data-s="strips">Overslaan, alleen blaadjes tellen</button>`;
    prepare(["zoek","lees"]).catch(()=>{});
  }
  function boxFoot(){foot.innerHTML=`<div class="three">${shoot("Opnieuw",false)}<button type="button" class="pillbtn" data-s="done">Klaar</button><button type="button" class="pillbtn main" data-s="strips">Blaadjes tellen</button></div>`}
  async function takeBox(file){
    const me=++run;boxDom=null;main.innerHTML="";foot.innerHTML="";let src=await open(file);const k=Math.min(1,1200/Math.max(src.width,src.height)),view=canvas(src.width*k,src.height*k);view.getContext("2d").drawImage(src,0,0,view.width,view.height);
    const d=pic(view);main.appendChild(d);wait(d,"Even lezen…");
    const lines=await read(src);if(!alive||me!==run)return;ready(d);d.classList.add("boxpic");const g=guess(lines);out.name=g.names[0]?g.names[0].name:"";out.box=g.count;out.day="";src=upright(src,lines);
    // everything you can tap: whole lines for the name, single numbers for the amounts
    const texts=lines.filter(l=>/[a-zà-ÿ]{3}/i.test(l.text)).map(l=>({...l,value:(g.names.find(n=>n.line===l)||{name:nice(l.text)}).name})),nums=lines.flatMap(numbers);
    found={name:texts,box:nums.filter(n=>n.value>=1&&Number.isInteger(n.value)),day:nums.filter(n=>n.value>0&&n.value<=12)};
    found.pick={name:texts.find(t=>g.names[0]&&t.text===g.names[0].line.text&&t.y===g.names[0].line.y)||null,box:found.box.find(n=>n.value===g.count&&g.countLine&&n.line===g.countLine.text)||null,day:null};
    let v={x:0,y:0,w:src.width,h:src.height};
    if(lines.length){   // only the part with the text, so that it is large enough to tap
      const far=lines.flatMap(l=>{const c=Math.abs(Math.cos(l.a)),z=Math.abs(Math.sin(l.a)),w=(l.w*c+l.h*z)/2,h=(l.w*z+l.h*c)/2;return[[l.x-w,l.y-h],[l.x+w,l.y+h]]}),m=Math.max(src.width,src.height)*.035,x=Math.max(0,Math.min(...far.map(q=>q[0]))-m),y=Math.max(0,Math.min(...far.map(q=>q[1]))-m),X=Math.min(src.width,Math.max(...far.map(q=>q[0]))+m),Y=Math.min(src.height,Math.max(...far.map(q=>q[1]))+m);v={x,y,w:X-x,h:Y-y};
      const k=Math.min(1,1400/Math.max(v.w,v.h)),c=canvas(v.w*k,v.h*k);c.getContext("2d").drawImage(src,v.x,v.y,v.w,v.h,0,0,c.width,c.height);d.replaceChildren(c);
    }
    const s=document.createElementNS(NS,"svg");s.setAttribute("viewBox",`${v.x} ${v.y} ${v.w} ${v.h}`);s.setAttribute("aria-hidden","true");d.appendChild(s);found.svg=s;found.v=v;
    const set={name:FIELDS.name,box:FIELDS.box,...(day?{day:FIELDS.day}:{})};field=found.pick.name&&!out.box&&found.box.length?"box":"name";
    d.insertAdjacentHTML("beforebegin",bar(set,field)+'<p class="hint"><span></span></p>');
    main.insertAdjacentHTML("beforeend",`<div class="rows"><label data-f="name"><span>Naam</span><input type="text" id="s-name" autocomplete="off" value="${esc(out.name)}" placeholder="niet gevonden"></label><label data-f="box"><span>Pillen per doosje</span><input type="text" id="s-box" inputmode="numeric" autocomplete="off" value="${out.box||""}" placeholder="niet gevonden"></label>${day?'<label data-f="day"><span>Pillen per dag</span><input type="text" id="s-day" inputmode="decimal" autocomplete="off" placeholder="vul je zelf in"></label>':""}</div>`);
    s.addEventListener("click",pick);paintBox();boxFoot();boxDom=[...main.childNodes];
  }
  function upright(src,lines){   // turn the photo so that you can read it; the lines turn along
    const dir=[0,0,0,0],W=src.width,H=src.height;for(const l of lines)dir[(Math.round(l.a/(Math.PI/2))+(l.turned?2:0)+4)%4]+=l.w*l.h;const q=dir.indexOf(Math.max(...dir));if(!q)return src;
    const o=canvas(q%2?H:W,q%2?W:H),t=o.getContext("2d"),to=(x,y)=>q===1?[y,W-x]:q===2?[W-x,H-y]:[H-y,x];t.setTransform(...(q===1?[0,-1,1,0,0,W]:q===2?[-1,0,0,-1,W,H]:[0,1,-1,0,H,0]));t.drawImage(src,0,0);
    for(const l of lines){[l.x,l.y]=to(l.x,l.y);let a=l.a+(l.turned?Math.PI:0)-q*Math.PI/2;a=Math.atan2(Math.sin(a),Math.cos(a));l.turned=Math.abs(a)>Math.PI/2+.01;l.a=l.turned?a-Math.sign(a)*Math.PI:a}
    return o;
  }
  function numbers(l){   // the numbers in a line of text, each with its own place; "3 x 10" is one amount: 30, and "300 mg" is none
    const wide=t=>[...t].reduce((a,q)=>a+(/[iljtfr.,'’:;|!()\s]/.test(q)?.5:/[mwMW]/.test(q)?1.4:/[A-Z×]/.test(q)?1.15:1),0),all=wide(l.text),room=l.w-l.h*.5;
    const at=(i,n,value)=>{const c=Math.cos(l.a),z=Math.sin(l.a),k=wide(l.text.slice(i,i+n)),t=((wide(l.text.slice(0,i))+k/2)/all-.5)*room*(l.turned?-1:1);return{x:l.x+c*t,y:l.y+z*t,w:Math.max(l.h*.8,room*k/all+l.h*.2),h:l.h,a:l.a,value,line:l.text}},out=[];
    for(const m of l.text.matchAll(/(\d{1,3})\s?[x×]\s?(\d{1,3})(?![\d.,])|\d{1,4}(?:[.,]\d{1,2})?/gi)){
      if(m[2])out.push(at(m.index,m[0].length,+m[1]*+m[2]));
      else{const v=parseFloat(m[0].replace(",","."));if(v<1000&&!/^\s?(m?g|[µu]g|mcg|ml|mL|l|i\.?e|iu|%|°)(?![a-z])/i.test(l.text.slice(m.index+m[0].length)))out.push(at(m.index,m[0].length,v))}
    }
    return out;
  }
  function paintBox(){
    const f=found;if(!f)return;const u=Math.max(f.v.w/(f.svg.clientWidth||360),f.v.h/(f.svg.clientHeight||270)),box=(l,on)=>`<rect x="${-l.w/2-4*u}" y="${-l.h/2-3*u}" width="${l.w+8*u}" height="${l.h+6*u}" rx="${Math.min(l.h*.3,8*u)}" transform="translate(${l.x} ${l.y}) rotate(${l.a*180/Math.PI})" fill="${on?"rgba(10,132,255,.24)":"rgba(10,132,255,.07)"}" stroke="#0a84ff" stroke-width="${(on?3:1.4)*u}"${on?"":` stroke-dasharray="${4*u} ${3*u}"`}/>`;
    f.svg.innerHTML=f[field].map(l=>l===f.pick[field]?"":box(l)).join("")+(f.pick[field]?box(f.pick[field],true):"");
    main.querySelectorAll(".modes [data-mode]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===field));main.querySelectorAll("[data-f]").forEach(l=>l.classList.toggle("now",l.dataset.f===field));
    main.querySelector(".hint span").textContent=f[field].length?FIELDS[field].hint:field==="name"?"Ik kon geen naam lezen. Probeer dichterbij, of vul hem zelf in.":field==="box"?"Ik zie geen aantal in de foto. Vul het zelf in.":"Ik zie hier geen aantal per dag. Vul het zelf in.";
  }
  function pick(e){
    const f=found,m=f.svg.getScreenCTM().inverse(),x=e.clientX*m.a+m.e,y=e.clientY*m.d+m.f,u=m.a;let best=null,near=24*u;
    for(const l of f[field]){const c=Math.cos(l.a),z=Math.sin(l.a),X=(x-l.x)*c+(y-l.y)*z,Y=(y-l.y)*c-(x-l.x)*z,d=Math.hypot(Math.max(0,Math.abs(X)-l.w/2),Math.max(0,Math.abs(Y)-l.h/2))+.001*Math.hypot(X,Y);if(d<near){near=d;best=l}}
    if(!best)return;f.pick[field]=best;out[field]=best.value;$("#s-"+field).value=String(best.value).replace(field==="day"?".":"",field==="day"?",":"");paintBox();
  }

  /* ---------- the strips ---------- */
  function showStrips(){
    step="strips";$("#scan-title").textContent="Blaadjes tellen";$("[data-s=close]").textContent=box?"Terug":"Annuleer";prepare(["tel"]).catch(()=>{});
    main.innerHTML=shots.length?"":`<div class="ask">${CAM}<strong>Fotografeer de blaadjes</strong><p>Met de pillen naar boven, liefst naast elkaar. Alle blaadjes samen mag, of één: dan zeg je daarna hoeveel je er zo hebt.</p><div class="go">${shoot("Maak een foto",true)}${shoot("Kies foto’s",false,true,true)}</div></div>`;
    for(const s of shots)main.appendChild(s.el);tools();sum();
  }
  function tools(){   // the switch above the photos
    const any=shots.some(s=>s.strips),many=shots.some(s=>s.strips&&s.strips.filter(g=>g.pills.length).length>1);let t=$(".tools");
    if(!any){if(t)t.remove();return}if(tool==="strip"&&!many)tool="add";
    if(!t){t=document.createElement("div");t.className="tools";t.style.display="contents";main.prepend(t)}
    const {strip,...rest}=TOOLS,set=many?TOOLS:rest;t.innerHTML=bar(set,tool)+`<p class="hint"><span>${TOOLS[tool].hint}</span>${undo.length?'<button type="button" data-s="undo">Ongedaan</button>':""}</p>`;
  }
  function sum(){
    if(step!=="strips")return;const t=total(),any=shots.some(s=>s.strips);
    foot.innerHTML=any?`<div class="sum" role="status"><b>${words(t.full,"pil","pillen")}</b><span>${t.empty?words(t.empty,"leeg vakje","lege vakjes"):""}</span></div><div class="two">${shoot("Nog een foto",false,false)}<button type="button" class="pillbtn main" data-s="done">Klaar</button></div>`:"";
  }
  async function takeStrips(files){
    const me=++run;for(const file of files){
      const s={times:1,el:document.createElement("div")};s.el.style.cssText="display:grid;gap:8px";main.querySelector(".ask")?.remove();main.querySelector(".note.bad")?.remove();shots.push(s);main.appendChild(s.el);
      try{
        const src=await open(file),k=Math.min(1,1400/Math.max(src.width,src.height)),v=canvas(src.width*k,src.height*k);v.getContext("2d").drawImage(src,0,0,v.width,v.height);
        const d=pic(v);s.el.appendChild(d);wait(d,"Pillen tellen…");s.el.scrollIntoView({block:"nearest",behavior:"smooth"});
        const strips=await count(src);if(!alive)return;ready(d);s.src=src;s.strips=strips;s.pic=d;s.r=0;frame(s);paint(s);tools();sum();
      }catch(e){if(!alive)return;shots.splice(shots.indexOf(s),1);s.el.innerHTML=`<p class="note bad" role="alert">${why(e)}</p>`;if(!shots.length){showStrips();main.prepend(s.el.firstChild)}}
    }
  }
  function frame(s){   // show the part of the photo with the strips, so they are as large as possible
    const seen=s.strips.filter(g=>!g.off||g.near),all=seen.flatMap(g=>g.pills),W=s.src.width,H=s.src.height;const own=s.strips.filter(g=>!g.off).flatMap(g=>g.pills);s.r=own.length?own.map(p=>p.r).sort((a,b)=>a-b)[own.length>>1]:W/20;let x=0,y=0,X=W,Y=H;
    if(all.length){const m=s.r*3.2;x=Math.max(0,Math.min(...all.map(p=>p.x))-m);y=Math.max(0,Math.min(...all.map(p=>p.y))-m);X=Math.min(W,Math.max(...all.map(p=>p.x))+m);Y=Math.min(H,Math.max(...all.map(p=>p.y))+m)}
    s.view={x,y,w:X-x,h:Y-y};const k=Math.min(1,1400/Math.max(s.view.w,s.view.h)),c=canvas(s.view.w*k,s.view.h*k);c.getContext("2d").drawImage(s.src,x,y,s.view.w,s.view.h,0,0,c.width,c.height);s.pic.replaceChildren(c);
    const v=document.createElementNS(NS,"svg");v.setAttribute("viewBox",`${x} ${y} ${s.view.w} ${s.view.h}`);v.setAttribute("role","img");s.pic.appendChild(v);s.svg=v;s.keep=s.src;s.src={width:W,height:H};s.keep=null;
    v.addEventListener("click",e=>tap(s,e));
  }
  const unsure=p=>p.sure<DOUBT,ring=p=>unsure(p)?"#ff9500":"#fff";
  function paint(s){
    const v=s.view,shown=s.pic.clientWidth||360,u=Math.max(v.w/shown,v.h/(s.pic.clientHeight||shown));s.u=u;let h="",top="";const tags=[];
    s.strips.forEach((g,i)=>{
      if(!g.pills.length)return;const b=rect(g.pills.map(p=>[p.x,p.y])),m=s.r*2.3,c=Math.cos(b.a),z=Math.sin(b.a),w=b.w+m*1.25,t=b.h+m*1.25;
      g.rect={x:b.x,y:b.y,c,z,w,h:t};if(g.off||tool==="strip")h+=`<rect x="${-w/2}" y="${-t/2}" width="${w}" height="${t}" rx="${s.r*.7}" transform="translate(${b.x} ${b.y}) rotate(${b.a*180/Math.PI})" fill="${g.off?"rgba(0,0,0,.55)":"none"}" stroke="${g.off?"#aaa":"#fff"}" stroke-width="${2*u}" opacity=".9"/>`;
      if(!g.off)for(const p of g.pills){const q=Math.max(4.5*u,Math.min(p.r*.42,9*u));h+=p.full?`<circle cx="${p.x}" cy="${p.y}" r="${q}" fill="#0a84ff" stroke="${ring(p)}" stroke-width="${(unsure(p)?3:1.8)*u}"/>`:`<circle cx="${p.x}" cy="${p.y}" r="${q}" fill="rgba(0,0,0,.45)" stroke="${ring(p)}" stroke-width="${(unsure(p)?3:1.8)*u}"/>`}
      if(tool!=="strip")return;
      const ends=[[1,w],[-1,w]].map(([d,l])=>[b.x+c*d*(l/2+13*u),b.y+z*d*(l/2+13*u)]),far=e=>Math.min(e[0]-v.x,v.x+v.w-e[0],e[1]-v.y,v.y+v.h-e[1]);let e=far(ends[1])>=far(ends[0])-20*u?ends[1]:ends[0];
      e=[Math.min(v.x+v.w-19*u,Math.max(v.x+19*u,e[0])),Math.min(v.y+v.h-17*u,Math.max(v.y+17*u,e[1]))];
      tags.push({g,e,at:[...e],n:g.pills.filter(p=>p.full).length});
    });
    // the numbers: from top to bottom next to their own strip, never on top of each other, with a line if they had to move
    tags.sort((a,b)=>a.e[1]-b.e[1]).forEach((t,i)=>{
      const low=v.y+v.h-15*u,hit=()=>tags.slice(0,i).find(o=>Math.abs(o.e[0]-t.e[0])<35*u&&Math.abs(o.e[1]-t.e[1])<28.5*u);let o;
      for(let k=0;k<9&&(o=hit());k++)if(o.e[1]+29*u<=low)t.e[1]=o.e[1]+29*u;else t.e=[t.e[0]+(t.e[0]>v.x+v.w/2?-36:36)*u,t.at[1]];
      const off=t.g.off;if(Math.hypot(t.e[0]-t.at[0],t.e[1]-t.at[1])>9*u)top=`<path d="M${t.at} L${t.e}" stroke="#fff" stroke-width="${2*u}" opacity=".9"/>`+top;
      top+=`<g data-g="${s.strips.indexOf(t.g)}" transform="translate(${t.e[0]} ${t.e[1]}) scale(${u})"><rect x="-17" y="-14" width="34" height="28" rx="14" fill="${off?"#555":"#fff"}"/><text text-anchor="middle" y="6" font-size="17" font-weight="700" style="fill:${off?"#fff":"#0a0a0c"}"${off?' text-decoration="line-through"':""}>${t.n}</text></g>`;
    });
    s.svg.innerHTML=h+top;const t=s.strips.filter(g=>!g.off&&g.pills.length),n=t.reduce((a,g)=>a+g.pills.filter(p=>p.full).length,0);s.svg.setAttribute("aria-label",`${words(t.length,"blaadje","blaadjes")}: ${t.map(g=>g.pills.filter(p=>p.full).length).join(", ")} pillen`);
    let f=s.el.querySelector(".under");if(!f){f=document.createElement("div");f.className="under";f.style.cssText="display:grid;gap:8px";s.el.appendChild(f)}
    const doubt=t.some(g=>g.pills.some(unsure)),each=tool==="strip"&&t.length>1;
    f.innerHTML=!t.length?`<p class="note bad">Ik zie hier geen pillen. Zet ze er zelf bij, of neem een nieuwe foto met meer licht.</p>`
      :`${t.length===1?`<div class="many"><span>Hoeveel van zulke blaadjes heb je?</span><span class="step"><button type="button" data-t="-1" aria-label="Eén minder"${s.times<2?" disabled":""}>−</button><b>${s.times}</b><button type="button" data-t="1" aria-label="Eén meer">+</button></span></div>`:""}${each?`<p class="note">Per blaadje: ${t.map(g=>g.pills.filter(p=>p.full).length).join(" + ")} = ${n}.</p>`:doubt?'<p class="note">Oranje rand: daar twijfel ik of er nog een pil in zit.</p>':""}`;
    if(shots.length>1||!t.length)f.insertAdjacentHTML("beforeend",'<button type="button" class="link drop" data-s="drop">Deze foto weghalen</button>');f.onclick=e=>{
      const b=e.target.closest("button");if(!b)return;if(b.dataset.t){s.times=Math.max(1,Math.min(99,s.times+ +b.dataset.t));paint(s);sum()}
      if(b.dataset.s==="drop"){e.stopPropagation();shots.splice(shots.indexOf(s),1);for(let i=undo.length;i--;)if(undo[i][0]===s)undo.splice(i,1);s.el.remove();showStrips()}
    };
  }
  function tap(s,e){
    const m=s.svg.getScreenCTM().inverse(),x=e.clientX*m.a+m.e,y=e.clientY*m.d+m.f,u=s.u,before=JSON.stringify(s.strips),live=s.strips.filter(g=>g.pills.length);
    if(tool==="strip"){   // the strip under your finger, or else the closest one
      let g=null,best=30*u;for(const q of live){const r=q.rect,X=(x-r.x)*r.c+(y-r.y)*r.z,Y=(y-r.y)*r.c-(x-r.x)*r.z,d=Math.hypot(Math.max(0,Math.abs(X)-r.w/2),Math.max(0,Math.abs(Y)-r.h/2))+.01*Math.hypot(X,Y);if(d<best){best=d;g=q}}
      if(!g)return;g.off=!g.off;
    }else{
      let near=null,home=null,best=1e9;for(const q of live)if(!q.off)for(const p of q.pills){const d=Math.hypot(p.x-x,p.y-y);if(d<best){best=d;near=p;home=q}}
      const on=near&&best<Math.max(near.r*(tool==="del"?1.6:1),(tool==="del"?26:12)*u);
      if(tool==="del"){if(!on)return;home.pills.splice(home.pills.indexOf(near),1)}
      else{const full=tool==="add";if(on){near.sure=1;near.full=full}else{const p={x,y,r:s.r,full,sure:1};if(near&&best<s.r*6)home.pills.push(p);else s.strips.push({pills:[p]})}}
    }
    if(JSON.stringify(s.strips)===before)return;undo.push([s,before,s.times]);if(undo.length>60)undo.shift();
    if(s.strips.filter(g=>g.pills.length&&!g.off).length!==1)s.times=1;paint(s);tools();sum();
  }

  /* ---------- buttons ---------- */
  el.addEventListener("change",async e=>{
    if(e.target.type!=="file")return;const f=[...e.target.files];e.target.value="";if(!f.length)return;
    if(step==="strips")return takeStrips(f);
    try{await takeBox(f[0])}catch(x){if(!alive)return;showBox();main.insertAdjacentHTML("afterbegin",`<p class="note bad" role="alert">${why(x)}</p>`)}
  });
  el.addEventListener("input",e=>{const v=e.target.value.trim(),k=e.target.id.slice(2);if(!(k in out))return;out[k]=k==="box"?parseInt(v,10)||0:v;if(found&&found.pick){found.pick[k]=null;field=k;paintBox()}});
  el.addEventListener("focusin",e=>{const l=e.target.closest("[data-f]");if(l&&found&&field!==l.dataset.f){field=l.dataset.f;paintBox()}});
  el.addEventListener("click",e=>{
    const n=e.target.closest("[data-mode]"),b=e.target.closest("[data-s]");
    if(n){if(step==="box"){field=n.dataset.mode;paintBox()}else{tool=n.dataset.mode;for(const s of shots)if(s.strips)paint(s);tools();$(`[data-mode=${tool}]`).focus({preventScroll:true})}return}if(!b)return;
    if(b.dataset.s==="close"){if(step==="strips"&&box){run++;showBox()}else close()}
    if(b.dataset.s==="undo"){const[s,was,k]=undo.pop();s.strips=JSON.parse(was);s.times=k;paint(s);tools();sum()}
    if(b.dataset.s==="strips")showStrips();
    if(b.dataset.s==="done"){const t=total();close({name:out.name,box:out.box||0,day:out.day,pockets:t.full+t.empty,pills:shots.some(s=>s.strips)?t.full:null,strips:t.strips})}
  });
  if(box)showBox();else showStrips();$("#scan-title").focus({preventScroll:true});
}
