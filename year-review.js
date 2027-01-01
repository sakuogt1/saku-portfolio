
"use strict";
const YEAR=String(document.querySelector(".year").textContent).trim();
const baseEntries=JSON.parse(document.querySelector("#portfolio-data").textContent);
const baseMedia=JSON.parse(document.querySelector("#portfolio-media").textContent);
let entries=[],entryMedia={};
const stage=document.querySelector("#stage"),wrap=document.querySelector("#stage-wrap"),groupRoot=document.querySelector("#groups"),artRoot=document.querySelector("#artworks"),svg=document.querySelector("#connections"),dialog=document.querySelector("#detail"),reset=document.querySelector("#reset-layout");
const groupNames=["personal work","client work","live"],NS="http://www.w3.org/2000/svg";
let ROW_END=124;const ROW_LEFT=146,ROW_H=24;
let STAGE_W=1280,STAGE_H=1000,fieldLeft=600,fieldTop=100,stacked=false,initialized=false,resizeUntil=0,layoutDirty=false;
let area=0,maxArtWidth=76;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mobile={matches:false},reduceMotion=matchMedia("(prefers-reduced-motion: reduce)");
const states=new Map(),byId=new Map();
let scale=1,hoverId=null,selectedId=null,drag=null,raf=0;
let physicsRAF=0,physicsLast=0,motionUntil=0;
const FRICTION=4.4,MAX_SPEED=620,RESTITUTION=.22;
const DRIFT_RADIUS=7,DRIFT_INTERVAL=1000/30;
let driftRAF=0,driftLast=0;
function nextDriftTarget(s){
  const angle=Math.random()*Math.PI*2,r=DRIFT_RADIUS*Math.sqrt(Math.random());
  s.driftFromX=s.driftX;s.driftFromY=s.driftY;
  s.driftToX=Math.cos(angle)*r;s.driftToY=Math.sin(angle)*r;
  s.driftElapsed=0;s.driftDuration=1750+Math.random()*2250;
}
function driftTick(now){
  driftRAF=0;
  if(mobile.matches||reduceMotion.matches)return;
  const dt=driftLast?now-driftLast:DRIFT_INTERVAL;
  if(dt>=DRIFT_INTERVAL){
    driftLast=now;
    if(!drag&&!physicsRAF&&!dialog.open&&!document.hidden){
      for(const s of states.values()){
        // Keep the hovered image steady enough to select.
        if(hoverId===s.e.id)continue;
        s.driftElapsed+=Math.min(dt,80);
        if(s.driftElapsed>=s.driftDuration)nextDriftTarget(s);
        const t=s.driftElapsed/s.driftDuration,u=t*t*(3-2*t);
        s.driftX=s.driftFromX+(s.driftToX-s.driftFromX)*u;
        s.driftY=s.driftFromY+(s.driftToY-s.driftFromY)*u;
        place(s);updateLine(s);
      }
    }
  }
  driftRAF=requestAnimationFrame(driftTick);
}
function syncDrift(){
  if(mobile.matches||reduceMotion.matches){
    if(driftRAF)cancelAnimationFrame(driftRAF);
    driftRAF=0;driftLast=0;
    for(const s of states.values()){
      s.driftX=s.driftY=0;nextDriftTarget(s);place(s);updateLine(s);
    }
  }else if(!driftRAF){
    driftLast=0;driftRAF=requestAnimationFrame(driftTick);
  }
}
function el(tag,cls,content){
  const n=document.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=content;return n;
}
function svgEl(name){return document.createElementNS(NS,name)}
function img(e,decorative=false){const n=el("img");if(e.image)n.src=e.image;else n.hidden=true;n.alt=decorative?"":e.title;n.draggable=false;return n}
function activate(id){
  hoverId=id;refreshActive();
}
function refreshActive(){
  const active=drag?.id||selectedId||hoverId;
  stage.classList.toggle("drag-mode",!!drag?.moved);
  for(const [id,s] of states){
    const focused=active===id;
    for(const node of [s.entry,s.art,s.edge]){
      node.classList.toggle("active",focused);
      node.classList.toggle("dim",!!active&&!focused);
    }
    s.edge.style.opacity=active&&!focused?".23":"1";

  }
}
function wireHighlight(node,id){
  node.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&!drag&&!dialog.open)activate(id)});
  node.addEventListener("pointerleave",()=>{if(!drag&&hoverId===id)activate(null)});
  node.addEventListener("focus",()=>{if(!dialog.open)activate(id)});
  node.addEventListener("blur",()=>{if(hoverId===id)activate(null)});
}
function prepare(){
  for(const name of groupNames){
    const rows=entries.filter(e=>e.group===name);if(!rows.length)continue;
    const section=el("section","group"),heading=el("div","group-heading"),h=el("h2","",name);
    const headingId="heading-"+name.replace(/ /g,"-");h.id=headingId;section.setAttribute("aria-labelledby",headingId);
    heading.style.top=(rows[0].rowY+1)+"px";heading.append(h,el("span","count",String(rows.length)));section.append(heading);
    for(const e of rows){
      const entry=el("article","entry"),date=el("time","entry-date",e.date),label=el("button","entry-label"),title=el("span","entry-title",e.title),tags=el("span","entry-tags",e.tags.join(" / "));
      entry.style.top=e.rowY+"px";date.dateTime=YEAR+"-"+e.date.replace(".","-");
      label.type="button";label.append(title);if(e.tags.length)label.append(tags);
      label.setAttribute("aria-label",e.date+" "+e.title+" 詳細を表示");
      const thumb=el("button","mobile-art");thumb.type="button";thumb.setAttribute("aria-label",e.title+" 詳細を表示");thumb.append(img(e,true));
      entry.append(date,label,thumb);section.append(entry);
      const art=el("button","artwork");art.type="button";art.setAttribute("aria-label",e.title+" 詳細を表示・ドラッグで移動");art.append(img(e,true));art.classList.toggle("no-cover",!e.image);artRoot.append(art);
      const edge=svgEl("g"),path=svgEl("path"),hit=svgEl("path"),corner=svgEl("circle"),port=svgEl("circle");
      edge.classList.add("edge");path.classList.add("edge-line");hit.classList.add("edge-hit");hit.setAttribute("aria-hidden","true");
      corner.setAttribute("r","1.25");port.setAttribute("r","1.4");edge.append(path,hit,corner,port);svg.append(edge);
      const state={e,entry,label,art,edge,path,hit,corner,port,x:e.x,y:e.y,vx:0,vy:0,mass:Math.max(.7,Math.min(2,e.w*e.h/7500)),driftX:0,driftY:0};
      Object.assign(art.style,{width:e.w+"px",height:e.h+"px"});
      nextDriftTarget(state);states.set(e.id,state);place(state);
      // The full row, including its date and blank areas, is selectable.
      [entry,art,hit].forEach(node=>wireHighlight(node,e.id));
      for(const node of [label,thumb]){
        node.addEventListener("focus",()=>{if(!dialog.open)activate(e.id)});
        node.addEventListener("blur",()=>{if(hoverId===e.id&&!entry.matches(":hover"))activate(null)});
      }
      entry.addEventListener("click",()=>openDetail(e.id));
      hit.addEventListener("click",()=>openDetail(e.id));
      art.addEventListener("click",ev=>{
        if(state.ignoreClick){state.ignoreClick=false;ev.preventDefault();return}
        openDetail(e.id);
      });
      art.addEventListener("pointerdown",ev=>beginDrag(ev,state));
    }
    groupRoot.append(section);
  }
}
function place(s){
  const b=bounds(s);
  s.renderX=clamp(s.x+s.driftX,b.minX,b.maxX);
  s.renderY=clamp(s.y+s.driftY,b.minY,b.maxY);
  Object.assign(s.art.style,{left:s.renderX+"px",top:s.renderY+"px"});
}
function measureLineAnchor(s){
  const base=stage.getBoundingClientRect(),l=s.label.getBoundingClientRect();
  s.anchorX=(l.right-base.left)/scale+9;s.anchorY=(l.top+l.height/2-base.top)/scale;
}
function updateLine(s){
  if(stacked)return;
  if(s.anchorX===undefined)measureLineAnchor(s);
  const x=s.anchorX,y=s.anchorY;
  const endX=s.renderX??s.x,endY=(s.renderY??s.y)+s.e.h/2;
  const bendX=Math.max(x+2,Math.min(fieldLeft-14+s.e.nb*85,endX-6));
  s.path.setAttribute("d",`M ${x} ${y} H ${bendX} L ${endX} ${endY}`);
  // Match the full 25.5px row interval, leaving category gaps intact.
  const rowTop=s.e.rowY,rowBottom=rowTop+ROW_H;
  s.hit.setAttribute("d",`M ${ROW_LEFT} ${rowTop} H ${bendX} V ${rowBottom} H ${ROW_LEFT} Z`);
  s.corner.setAttribute("cx",bendX);s.corner.setAttribute("cy",y);
  const d=Math.hypot(endX-bendX,endY-y)||1;
  s.port.setAttribute("cx",endX-3.5*(endX-bendX)/d);s.port.setAttribute("cy",endY-3.5*(endY-y)/d);
}
function updateAll(){
  cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{if(!mobile.matches){for(const s of states.values())measureLineAnchor(s);for(const s of states.values())updateLine(s)}});
}
function bounds(s){
  return {minX:fieldLeft,maxX:Math.max(fieldLeft,STAGE_W-24-s.e.w),minY:fieldTop,maxY:Math.max(fieldTop,STAGE_H-30-s.e.h)};
}
function target(s){
  const b=bounds(s);
  return {x:b.minX+s.e.nx*(b.maxX-b.minX),y:b.minY+s.e.ny*(b.maxY-b.minY)};
}
function fit(){
  const oldW=STAGE_W,oldH=STAGE_H,oldStack=stacked,oldLeft=fieldLeft,oldTop=fieldTop;
  STAGE_W=Math.max(280,wrap.clientWidth);
  // Narrow windows use a single-column list, then the same full-sized floating artwork field.
  stacked=STAGE_W<900;stage.classList.toggle("stacked",stacked);
  stage.style.width=STAGE_W+"px";
  fieldLeft=stacked?20:Math.max(530,Math.ceil(Math.max(...[...states.values()].map(s=>s.label.getBoundingClientRect().right-stage.getBoundingClientRect().left)))+30);
  fieldLeft=Math.min(fieldLeft,STAGE_W-maxArtWidth-40);
  // On the stacked layout flow rows normally: wrap long titles and retain fixed type.
  fieldTop=stacked?Math.ceil(groupRoot.getBoundingClientRect().bottom-stage.getBoundingClientRect().top)+24:100;
  const free=Math.max(maxArtWidth,STAGE_W-fieldLeft-24);
  const required=fieldTop+Math.ceil(area/(free*.52))+45;
  STAGE_H=Math.max(stacked?fieldTop+350:ROW_END+44,window.innerHeight,required);
  stage.style.height=STAGE_H+"px";wrap.style.height=STAGE_H+"px";
  for(const s of states.values())measureLineAnchor(s);
  if(!initialized||oldStack!==stacked||reduceMotion.matches){
    stopPhysics();for(const s of states.values()){const t=target(s);s.x=t.x;s.y=t.y;s.vx=s.vy=0;}
    initialized=true;
    // Relax the initial overlaps before the first paint.
    for(let n=0;n<32;n++)stepPhysics(1/60);
    for(const s of states.values()){s.vx=s.vy=0;place(s);updateLine(s);}
  }else if(Math.abs(oldW-STAGE_W)>.5||Math.abs(oldH-STAGE_H)>.5||Math.abs(oldLeft-fieldLeft)>.5||Math.abs(oldTop-fieldTop)>.5){
    resizeUntil=performance.now()+2600;
    for(const s of states.values())clampBody(s,true);
    startPhysics();
  }
  updateAll();
}
function moved(){
  reset.disabled=!layoutDirty;
}
function isHeld(s){return drag?.id===s.e.id&&drag.moved}
function capVelocity(s,max=MAX_SPEED){const speed=Math.hypot(s.vx,s.vy);if(speed>max){s.vx*=max/speed;s.vy*=max/speed}}
function clampBody(s,bounce=false){
  const {minX,maxX,minY,maxY}=bounds(s);
  // A moving wall pushes the bodies inward; the impulse is damped like ripples.
  const wall=(p,v,min,max)=>{
    if(p<min)return [Math.min(max,min+(bounce?Math.min((min-p)*.12,8):0)),bounce?Math.min(440,Math.max(0,-v*.46)+(min-p)*3):0];
    if(p>max)return [Math.max(min,max-(bounce?Math.min((p-max)*.12,8):0)),bounce?-Math.min(440,Math.max(0,v*.46)+(p-max)*3):0];
    return [p,v];
  };
  [s.x,s.vx]=wall(s.x,s.vx,minX,maxX);[s.y,s.vy]=wall(s.y,s.vy,minY,maxY);
}
// Artworks use soft rectangular contacts rather than hard packing. The smaller
// side can overlap by about 12%, up to 12 design pixels, before a push occurs.
function collide(a,b,dt){
  const dx=b.x+b.e.w/2-a.x-a.e.w/2,dy=b.y+b.e.h/2-a.y-a.e.h/2;
  const px=(a.e.w+b.e.w)/2-Math.abs(dx),py=(a.e.h+b.e.h)/2-Math.abs(dy);
  const tolerance=Math.min(12,Math.max(5,.12*Math.min(a.e.w,a.e.h,b.e.w,b.e.h)));
  if(px<=tolerance||py<=tolerance)return 0;
  const penetration=Math.min(px,py)-tolerance;
  let nx=0,ny=0;
  if(px<py)nx=dx>=0?1:-1;else ny=dy>=0?1:-1;
  const ia=isHeld(a)?0:1/a.mass,ib=isHeld(b)?0:1/b.mass,sum=ia+ib;
  if(sum<=0)return penetration;
  // Slide the bodies apart gently; the held image stays attached to the cursor.
  const correction=Math.min(17,Math.max(0,penetration-.15)*.33)/sum;
  a.x-=nx*correction*ia;a.y-=ny*correction*ia;
  b.x+=nx*correction*ib;b.y+=ny*correction*ib;
  // A moving body transfers some of its momentum to the other, like curling.
  const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
  if(rel<0){
    const j=-(1+RESTITUTION)*rel/sum;
    a.vx-=j*nx*ia;a.vy-=j*ny*ia;b.vx+=j*nx*ib;b.vy+=j*ny*ib;
  }
  // A small spring push keeps overlaps soft even when the cursor is slow.
  const push=Math.min(90,penetration*10)*dt/sum;
  a.vx-=push*nx*ia;a.vy-=push*ny*ia;b.vx+=push*nx*ib;b.vy+=push*ny*ib;
  capVelocity(a);capVelocity(b);
  if(!isHeld(a))clampBody(a,true);
  if(!isHeld(b))clampBody(b,true);
  return penetration;
}
function stepPhysics(dt){
  const all=[...states.values()];let contact=0;
  for(const s of all){
    if(isHeld(s)){
      if(performance.now()-drag.lastMove>80)s.vx=s.vy=0;
      continue;
    }
    if(performance.now()<resizeUntil&&!drag){
      const t=target(s);
      // The expanding area gently pulls each artwork toward its relative position.
      s.vx+=(t.x-s.x)*8*dt;s.vy+=(t.y-s.y)*8*dt;capVelocity(s);
    }
    s.x+=s.vx*dt;s.y+=s.vy*dt;
    const friction=Math.exp(-FRICTION*dt);
    s.vx*=friction;s.vy*=friction;
    if(Math.hypot(s.vx,s.vy)<1.8)s.vx=s.vy=0;
    clampBody(s,true);
  }
  for(let pass=0;pass<2;pass++){
    contact=0;
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)
      contact=Math.max(contact,collide(all[i],all[j],dt/2));
  }
  return contact>.45||all.some(s=>Math.hypot(s.vx,s.vy)>2);
}
function physicsTick(now){
  physicsRAF=0;
  if(mobile.matches){stopPhysics();return}
  const dt=physicsLast?Math.max(.001,Math.min(.035,(now-physicsLast)/1000)):1/60;physicsLast=now;
  const running=stepPhysics(dt);
  for(const s of states.values()){place(s);updateLine(s)}
  moved();
  if(drag?.moved||now<resizeUntil||running&&now<motionUntil)physicsRAF=requestAnimationFrame(physicsTick);
  else {physicsLast=0;for(const s of states.values())if(!isHeld(s))s.vx=s.vy=0}
}
function startPhysics(){
  if(mobile.matches)return;
  motionUntil=performance.now()+3200;
  if(!physicsRAF){physicsLast=0;physicsRAF=requestAnimationFrame(physicsTick)}
}
function stopPhysics(){
  if(physicsRAF)cancelAnimationFrame(physicsRAF);
  physicsRAF=0;physicsLast=0;motionUntil=0;resizeUntil=0;
  for(const s of states.values())s.vx=s.vy=0;
}
function beginDrag(ev,s){
  if(mobile.matches||ev.button!==0||drag)return;
  const now=performance.now();
  s.vx=s.vy=0;
  drag={id:s.e.id,pointerId:ev.pointerId,startX:ev.clientX,startY:ev.clientY,x:s.x,y:s.y,lastX:s.x,lastY:s.y,lastT:now,lastMove:now,moved:false};
  s.art.setPointerCapture(ev.pointerId);
}
function dragMove(ev){
  if(!drag||ev.pointerId!==drag.pointerId)return;
  const s=states.get(drag.id),dx=(ev.clientX-drag.startX)/scale,dy=(ev.clientY-drag.startY)/scale;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  if(!drag.moved){drag.moved=true;s.art.classList.add("dragging");refreshActive()}
  ev.preventDefault();
  const now=performance.now(),dt=Math.max(.008,Math.min(.12,(now-drag.lastT)/1000));
  s.x=drag.x+dx;s.y=drag.y+dy;clampBody(s,false);
  const vx=(s.x-drag.lastX)/dt,vy=(s.y-drag.lastY)/dt;
  s.vx=s.vx*.40+vx*.60;s.vy=s.vy*.40+vy*.60;capVelocity(s);
  drag.lastX=s.x;drag.lastY=s.y;drag.lastT=now;drag.lastMove=now;
  layoutDirty=true;place(s);updateLine(s);moved();startPhysics();
}
function endDrag(ev){
  if(!drag||ev.pointerId!==drag.pointerId)return;
  const s=states.get(drag.id),wasMoved=drag.moved;
  const pause=Math.max(0,performance.now()-drag.lastMove);drag=null;
  s.art.classList.remove("dragging");
  if(wasMoved){
    s.ignoreClick=true;setTimeout(()=>{s.ignoreClick=false},250);hoverId=null;
    const retain=(ev.type==="pointercancel"||reduceMotion.matches)?0:Math.exp(-Math.max(0,pause-30)/120);
    s.vx*=retain;s.vy*=retain;capVelocity(s,520);startPhysics();
  }
  refreshActive();moved();
}
function setDetailMedia(id){
  const root=document.querySelector("#detail-media");
  root.replaceChildren();
  root.hidden=true;
  const m=entryMedia[id];if(!m)return;
  const frame=el("iframe","detail-player player-"+m.type);
  const e=byId.get(id);
  frame.title=(m.type==="youtube"?"YouTube":"SoundCloud")+" — "+e.title;
  frame.referrerPolicy="strict-origin-when-cross-origin";
  frame.allowFullscreen=true;
  if(m.type==="youtube"){
    const src=new URL("https://www.youtube-nocookie.com/embed/"+m.id);
    src.searchParams.set("autoplay","0");
    src.searchParams.set("rel","0");
    if(m.start)src.searchParams.set("start",String(m.start));
    frame.allow="encrypted-media; picture-in-picture; fullscreen";
    frame.src=src.href;
  }else{
    const src=new URL("https://w.soundcloud.com/player/");
    src.searchParams.set("url",m.url);
    src.searchParams.set("auto_play","false");
    src.searchParams.set("visual","false");
    src.searchParams.set("color","#888888");
    src.searchParams.set("show_comments","false");
    src.searchParams.set("show_reposts","false");
    frame.src=src.href;
  }
  root.append(frame);root.hidden=false;
}
function openDetail(id){
  const e=byId.get(id);if(!e)return;selectedId=id;hoverId=null;refreshActive();
  document.querySelector("#detail-meta").textContent=`${YEAR}.${e.date} / ${e.group}`;
  const image=document.querySelector("#detail-image");image.hidden=!e.image;if(e.image)image.src=e.image;else image.removeAttribute("src");image.alt=e.title;
  document.querySelector("#detail-title").textContent=e.title;
  setDetailMedia(id);
  const tags=document.querySelector("#detail-tags");tags.textContent=e.tags.join(" / ");tags.hidden=!e.tags.length;
  const text=document.querySelector("#detail-text");text.textContent=e.description;text.hidden=!e.description.trim();
  const credits=document.querySelector("#detail-credits");credits.textContent=e.credits;credits.hidden=!e.credits.trim();
  const link=document.querySelector("#detail-link");link.hidden=!/^https?:\/\//i.test(e.link);
  if(!link.hidden){link.href=e.link;link.textContent=e.linkTitle||"link"}
  if(!dialog.open)dialog.showModal();
}
document.addEventListener("pointermove",dragMove,{passive:false});document.addEventListener("pointerup",endDrag);document.addEventListener("pointercancel",endDrag);
document.querySelector("#detail-close").addEventListener("click",()=>dialog.close());
dialog.addEventListener("click",ev=>{if(ev.target===dialog){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close()}});
dialog.addEventListener("close",()=>{const root=document.querySelector("#detail-media");root.replaceChildren();root.hidden=true;selectedId=null;hoverId=null;refreshActive()});
reset.addEventListener("click",()=>{stopPhysics();drag=null;layoutDirty=false;resizeUntil=performance.now()+2000;for(const s of states.values())s.art.classList.remove("dragging");if(reduceMotion.matches){for(const s of states.values()){Object.assign(s,target(s));place(s);updateLine(s)}}else startPhysics();moved();activate(null)});
// Use the very same public Apps Script data feed as the main portfolio.
// Cache only the current year's rows; the HTML snapshot remains usable offline.
const GAS_API_URL="https://script.google.com/macros/s/AKfycbyBxTn1qnki0affslZ4uI1T8-Jj6abuIinVn_AT_z2iFFE-U1Bx9VRRQvyb65wAW6Nz/exec";
const CACHE_KEY="year_review_rows_v1:"+YEAR;
const RATE_SIZES={1:139.66,2:108.89,3:76};
const normalizeTitle=t=>String(t??"").normalize("NFC").trim().replace(/\s+/g," ");
function normalizeDate(v){
  const m=String(v??"").trim().match(/^(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})(?:$|T)/);
  if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>31)return null;
  return m[1]+"."+m[2].padStart(2,"0")+"."+m[3].padStart(2,"0");
}
const workKey=(title,date)=>JSON.stringify([normalizeTitle(title),date]);
const baseByKey=new Map(baseEntries.map(e=>[workKey(e.title,YEAR+"."+e.date),e]));
const baseOrder=new Map(baseEntries.map((e,i)=>[e.id,i]));
function hash(s){
  let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  return h>>>0;
}
function imageURL(input){
  const raw=String(input??"").trim();if(!raw)return "";
  if(/^https:\/\//i.test(raw))return raw;
  if(/^[a-z]+:|^\/\//i.test(raw))return "";
  return "/"+raw.replace(/^\/+/,"").split("/").map(p=>encodeURIComponent(p)).join("/");
}
function mediaFor(row,old){
  const video=String(row.youtubeId??"").trim();
  const m=video.match(/^([A-Za-z0-9_-]{11})(?:\?(.*))?$/);
  if(m){
    const d={type:"youtube",id:m[1]},t=new URLSearchParams(m[2]||"").get("t");
    if(t&&/^\d+$/.test(t))d.start=Number(t);
    else if(old?.type==="youtube"&&old.id===m[1]&&old.start)d.start=old.start;
    return d;
  }
  try{
    const url=new URL(String(row.soundcloudUrl??""));
    if(url.protocol==="https:"&&["soundcloud.com","www.soundcloud.com","on.soundcloud.com"].includes(url.hostname)){
      url.search="";url.hash="";return {type:"soundcloud",url:url.href};
    }
  }catch{}
  return null;
}
function selectYear(rows){
  if(!Array.isArray(rows))throw Error("Invalid portfolio response");
  return rows.filter(r=>r&&normalizeTitle(r.title)&&normalizeDate(r["release date"])?.startsWith(YEAR+"."));
}
function fromRows(rows){
  const incoming=selectYear(rows),result=[],media={},seen=new Set(),usedIds=new Set();
  for(const row of incoming){
    const title=normalizeTitle(row.title),date=normalizeDate(row["release date"]),key=workKey(title,date);
    if(seen.has(key))continue;seen.add(key);
    const old=baseByKey.get(key),rate=[1,2,3].includes(Number(row.rate))?Number(row.rate):3;
    const tags=(Array.isArray(row.category)?row.category:String(row.category??"").split(",")).map(x=>String(x).trim()).filter(Boolean);
    const group=tags.includes("live")?"live":tags.includes("client works")?"client work":"personal work";
    const subs=tags.filter(t=>!["personal works","client works","live"].includes(t));
    if(group==="live"&&tags.includes("client works"))subs.unshift("client work");
    let id=old?.id||"n"+hash(key).toString(36);while(usedIds.has(id))id+="_";usedIds.add(id);
    const nominal=RATE_SIZES[rate],ratio=old?Math.sqrt(old.w/old.h):1;
    const image=imageURL(row.image);
    const e={id,title,date:date.slice(5),group,tags:subs,image,description:String(row.description??""),credits:String(row.credits??""),link:String(row.link??""),linkTitle:String(row["link title"]??""),rate,nominal,w:Math.round(nominal*ratio*100)/100,h:Math.round(nominal/ratio*100)/100,
      x:old?.x??650,y:old?.y??100,nx:old?.nx??(.06+.88*(hash(key+"x")/4294967296)),ny:old?.ny??null,nb:old?.nb??(.12+.76*(hash(key+"b")/4294967296)),sort:old?baseOrder.get(old.id):9999};
    const m=mediaFor(row,old&&baseMedia[old.id]);if(m)media[id]=m;
    result.push(e);
  }
  result.sort((a,b)=>groupNames.indexOf(a.group)-groupNames.indexOf(b.group)||a.date.localeCompare(b.date)||a.sort-b.sort||a.title.localeCompare(b.title));
  result.forEach((e,i)=>{if(e.ny===null)e.ny=clamp((i+.5)/Math.max(1,result.length)+(hash(e.id)/4294967296-.5)*.06,.015,.985);delete e.sort});
  return {entries:result,media};
}
function snapshot(){
  return {entries:baseEntries.map(e=>({...e})),media:{...baseMedia}};
}
function signature(d){
  return JSON.stringify(d.entries.map(e=>[e.id,e.title,e.date,e.group,e.tags,e.image,e.description,e.credits,e.link,e.linkTitle,e.rate,d.media[e.id]??null]));
}
let activeSignature="",pendingSync=null,renderEpoch=0,sourceKind="snapshot";
function calculateRows(){
  let y=124,prev=null;
  for(const name of groupNames){
    const rows=entries.filter(e=>e.group===name);
    if(!rows.length)continue;
    if(prev)y+=20;prev=name;
    for(const e of rows){e.rowY=y;y+=ROW_H}
  }
  ROW_END=y;
}
function calculateArea(){
  area=entries.reduce((v,e)=>v+e.w*e.h,0);maxArtWidth=Math.max(76,...entries.map(e=>e.w));
}
function adjustCoverSizes(epoch){
  const pending=[...states.values()].map(s=>new Promise(resolve=>{
    const im=s.art.querySelector("img"),ready=()=>resolve(s);
    if(!s.e.image||im.complete)ready();else{
      im.addEventListener("load",ready,{once:true});im.addEventListener("error",ready,{once:true});
      setTimeout(ready,10000);
    }
  }));
  Promise.all(pending).then(all=>{
    if(epoch!==renderEpoch)return;
    let changed=false;
    for(const s of all){
      const im=s.art.querySelector("img"),w=im.naturalWidth,h=im.naturalHeight;
      if(w&&h){
        const f=s.e.nominal/Math.sqrt(w*h),nw=Math.round(w*f*100)/100,nh=Math.round(h*f*100)/100;
        if(Math.abs(nw-s.e.w)>.01||Math.abs(nh-s.e.h)>.01)changed=true;
        s.e.w=nw;s.e.h=nh;s.mass=Math.max(.7,Math.min(2,nw*nh/7500));
        Object.assign(s.art.style,{width:nw+"px",height:nh+"px"});
      }else if(im.complete||!s.e.image){im.hidden=true;s.art.classList.add("no-cover")}
    }
    if(changed){calculateArea();initialized=false;fit()}
  });
}
function renderDataset(d,kind){
  const epoch=++renderEpoch;stopPhysics();drag=null;hoverId=selectedId=null;layoutDirty=false;
  groupRoot.replaceChildren();artRoot.replaceChildren();svg.replaceChildren();states.clear();byId.clear();
  entries=d.entries.map(e=>({...e,tags:[...e.tags]}));entryMedia=d.media;for(const e of entries)byId.set(e.id,e);
  calculateRows();calculateArea();activeSignature=signature(d);sourceKind=kind;initialized=false;
  document.querySelector(".footer").textContent=entries.length+" entries";
  stage.dataset.syncState=kind;stage.dataset.entryCount=String(entries.length);
  prepare();fit();moved();refreshActive();adjustCoverSizes(epoch);
}
function flushSync(){
  if(!pendingSync||drag||dialog.open)return;
  const d=pendingSync;pendingSync=null;
  if(signature(d)!==activeSignature)renderDataset(d,"fresh");
  else{sourceKind="fresh";stage.dataset.syncState="fresh"}
  stage.dataset.lastSynced=new Date().toISOString();
}
function cachedDataset(){
  try{
    const raw=localStorage.getItem(CACHE_KEY);
    if(raw!==null){const rows=JSON.parse(raw);if(Array.isArray(rows))return fromRows(rows)}
  }catch{}
  return null;
}
let lastFetch=0,inFlight=false;
async function refreshSheet(force=false){
  if(inFlight||(!force&&(document.hidden||Date.now()-lastFetch<90000)))return;
  inFlight=true;lastFetch=Date.now();
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
  try{
    const response=await fetch(GAS_API_URL,{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("Portfolio feed unavailable");
    const rows=await response.json();
    // A valid full feed must contain real works and the rate column; never
    // replace the display with an empty/broken response.
    if(!Array.isArray(rows)||!rows.some(r=>r&&normalizeTitle(r.title)&&normalizeDate(r["release date"])&&Object.prototype.hasOwnProperty.call(r,"rate")))throw Error("Incomplete portfolio feed");
    const own=selectYear(rows),next=fromRows(own);
    try{localStorage.setItem(CACHE_KEY,JSON.stringify(own))}catch{}
    pendingSync=next;flushSync();
  }catch(err){
    stage.dataset.syncState=sourceKind==="fresh"?"fresh-offline":sourceKind;
    console.warn("Year review: using last saved portfolio data.",err);
  }finally{clearTimeout(timeout);inFlight=false}
}
const cached=cachedDataset();
renderDataset(cached||snapshot(),cached?"cached":"snapshot");
new ResizeObserver(fit).observe(wrap);
window.addEventListener("resize",fit);
reduceMotion.addEventListener("change",syncDrift);syncDrift();
window.addEventListener("load",updateAll);
if(document.fonts)document.fonts.ready.then(fit);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshSheet()});
document.addEventListener("pointerup",flushSync);document.addEventListener("pointercancel",flushSync);
dialog.addEventListener("close",flushSync);
setInterval(()=>refreshSheet(),120000);
refreshSheet(true);
