"use strict";
const faces = {
  U: { label: "上面", color: "#f3efd7", normal: [0,1,0] },
  R: { label: "右面", color: "#f16457", normal: [1,0,0] },
  F: { label: "前面", color: "#55cda2", normal: [0,0,1] },
  D: { label: "下面", color: "#f3c950", normal: [0,-1,0] },
  L: { label: "左面", color: "#f6a154", normal: [-1,0,0] },
  B: { label: "背面", color: "#5c98ed", normal: [0,0,-1] }
};
const byId = id => document.getElementById(id);
const dot = (a,b) => a.reduce((sum,n,i) => sum+n*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function rotate(vector,axis,angle) {
  const c=Math.cos(angle), s=Math.sin(angle), along=dot(vector,axis), perp=cross(axis,vector);
  return vector.map((n,i)=>n*c+perp[i]*s+axis[i]*along*(1-c));
}
// These two directions follow the image's horizontal and vertical pixel axes.
function frame(key) {
  const normal=faces[key].normal;
  const down=key==="U"?[0,0,1]:key==="D"?[0,0,-1]:[0,-1,0];
  return {normal,down,right:cross(normal,down)};
}
const patterns={
  easy:{U:["timeline","宇宙の歴史"],F:["satellite","LiteBIRD衛星"],R:["blue","青い偏光模様"],B:["red","赤い偏光模様"],L:["litebird","LiteBIRD"],D:["cmb","CMB全天図"]},
  hard:{U:["q30","Q · 30 GHz"],F:["q100","Q · 100 GHz"],R:["q353","Q · 353 GHz"],D:["u30","U · 30 GHz"],B:["u100","U · 100 GHz"],L:["u353","U · 353 GHz"]}
};
let level="easy",size=2;
const textures=new Map();
function freshCube() {
  const tiles=[];
  const edge=size-1;
  for (const key of Object.keys(faces)) {
    const {normal,right,down}=frame(key);
    for(let row=0;row<size;row++) for(let col=0;col<size;col++) {
      const pos=normal.map((n,i)=>n*edge+right[i]*(2*col-edge)+down[i]*(2*row-edge));
      tiles.push({pos,home:pos.slice(),normal,right,down,key,row,col});
    }
  }
  return tiles;
}
let tiles=freshCube();
function applyTurn(key,sign) {
  const axis=faces[key].normal;
  for(const tile of tiles) if(dot(tile.pos,axis)===size-1) {
    for(const prop of ["pos","normal","right","down"]) {
      tile[prop]=rotate(tile[prop],axis,-sign*Math.PI/2).map(Math.round);
    }
  }
}
function solved() {
  // Use one sticker as a reference so rotating the whole solution still wins.
  const anchor=tiles[0], original=frame(anchor.key);
  function matches(now,home) {
    return ["right","down","normal"].every(k=>dot(now,anchor[k])===dot(home,original[k]));
  }
  return tiles.every(t=>{
    const basis=frame(t.key);
    return matches(t.pos,t.home) && matches(t.normal,basis.normal) && matches(t.right,basis.right);
  });
}
const canvas=byId("cube"), ctx=canvas.getContext("2d");
const homeYaw=.65, homePitch=.47;
let yaw=homeYaw,pitch=homePitch,hitFaces=[],motion=null,started=null,elapsed=0,finished=false,history=[];
let selectedFace="F";
let turnDirection=1;
function roundedQuad(points,fraction) {
  const toward=(a,b)=>a.map((n,i)=>n+(b[i]-n)*fraction);
  ctx.beginPath();
  points.forEach((p,i)=>{
    const before=toward(p,points[(i+3)%4]), after=toward(p,points[(i+1)%4]);
    if(i===0) ctx.moveTo(...before); else ctx.lineTo(...before);
    ctx.quadraticCurveTo(...p,...after);
  });
  ctx.closePath();
}
function draw() {
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(!w||!h) return;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const scale=Math.min(w*.161,h*.148), cx=w/2,cy=h*.475;
  const sy=Math.sin(yaw),co=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const camera=[sy*cp,sp,co*cp];
  const project=p=>[cx+scale*(p[0]*co-p[2]*sy),cy-scale*(p[1]*cp-(p[0]*sy+p[2]*co)*sp)];
  ctx.save();ctx.translate(cx,cy+2.6*scale);ctx.scale(scale*2.05,scale*.29);
  const shadow=ctx.createRadialGradient(0,0,.02,0,0,1);
  shadow.addColorStop(0,"#050a0fd9");shadow.addColorStop(1,"#050a0f00");
  ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
  let angle=0;
  if(motion) {
    const t=Math.min(1,(performance.now()-motion.start)/motion.duration);
    angle=-motion.sign*Math.PI/2*t*t*(3-2*t);
  }
  const visible=[];
  for(const tile of tiles) {
    const moving=motion && dot(tile.pos,motion.axis)===size-1;
    const turn=p=>moving?rotate(p,motion.axis,angle):p;
    const n=turn(tile.normal), light=dot(n,camera);
    if(light<.002) continue;
    const unit=1.5/size;
    const center=tile.pos.map((x,i)=>(x+tile.normal[i])*unit);
    const quad=radius=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
      const p=center.map((n,i)=>n+unit*radius*(u*tile.right[i]+v*tile.down[i]));
      return project(turn(p));
    });
    visible.push({...tile,depth:dot(turn(center),camera),base:quad(1.01),sticker:quad(.952),
      shade:.06*(1-Math.max(0,n[1]))});
  }
  visible.sort((a,b)=>a.depth-b.depth);
  hitFaces=[];
  for(const tile of visible) {
    roundedQuad(tile.base,.092);ctx.fillStyle="#0d1317";ctx.fill();
    roundedQuad(tile.sticker,.095);ctx.fillStyle="#39464e";ctx.fill();
    const texture=textures.get(patterns[level][tile.key][0]);
    if(texture?.naturalWidth) {
      const [p,q,,s]=tile.sticker;
      const width=texture.naturalWidth/size,height=texture.naturalHeight/size;
      ctx.save();ctx.clip();
      ctx.transform(q[0]-p[0],q[1]-p[1],s[0]-p[0],s[1]-p[1],p[0],p[1]);
      ctx.drawImage(texture,tile.col*width,tile.row*height,width,height,0,0,1,1);
      ctx.restore();
    }
    ctx.fillStyle="rgba(5,14,20,"+tile.shade+")";ctx.fill();
    ctx.lineWidth=Math.max(.8,scale*.019);ctx.strokeStyle="#ffffff42";ctx.stroke();
    hitFaces.push({quad:tile.base,key:Object.keys(faces).find(k=>dot(faces[k].normal,tile.normal)===1)});
  }
}
function updateStats() {
  const seconds=Math.floor((started===null?elapsed:performance.now()-started)/1000);
  byId("time").textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
  byId("count").textContent=history.length;
  byId("undo").disabled=history.length===0||!!motion;
  const locked=finished||!!motion;
  byId("cw").disabled=byId("ccw").disabled=locked;
  for(const button of byId("faces").children) button.disabled=locked;
}
function play(key,sign,undo=false) {
  if(motion || (finished && !undo)) return;
  selectFace(key);
  if(finished){started=performance.now()-elapsed;finished=false}
  if(started===null) started=performance.now();
  byId("status").textContent="";
  const current={axis:faces[key].normal,sign,start:performance.now(),duration:matchMedia("(prefers-reduced-motion: reduce)").matches?1:170};
  motion=current;updateStats();
  function animate() {
    if(motion!==current)return;
    if(performance.now()-current.start<current.duration){draw();requestAnimationFrame(animate);return}
    applyTurn(key,sign);motion=null;
    if(undo)history.pop();else history.push({key,sign});
    if(solved()){finished=true;elapsed=performance.now()-started;started=null;byId("status").textContent="クリア！ 6面完成"}
    draw();updateStats();
  }
  requestAnimationFrame(animate);
}
function undoTurn(){const last=history.at(-1);if(last)play(last.key,-last.sign,true)}
function shuffle() {
  motion=null;tiles=freshCube();let previous="";
  const keys=Object.keys(faces);
  const turns=level==="easy"?(size===2?3:5):(size===2?12:20);
  for(let i=0;i<turns;i++){
    const choices=keys.filter(k=>!previous || dot(faces[k].normal,faces[previous].normal)===0);
    previous=choices[Math.floor(Math.random()*choices.length)];
    applyTurn(previous,Math.random()<.5?1:-1);
  }
  if(solved()) applyTurn("U",1);
  started=null;elapsed=0;finished=false;history=[];
  byId("status").textContent="";draw();updateStats();
}
for(const [key,face] of Object.entries(faces)) {
  const button=document.createElement("button");button.className="face";
  button.innerHTML='<b>'+key+'</b><small>'+face.label+'</small>';
  button.dataset.face=key;
  button.onclick=()=>play(key,turnDirection);byId("faces").append(button);
}
function selectFace(key) {
  selectedFace=key;
  for(const button of byId("faces").children) {
    button.setAttribute("aria-pressed",button.dataset.face===key);
  }
}
function turnSelectedFace(sign) {
  turnDirection=sign;
  byId("cw").setAttribute("aria-pressed",sign===1);
  byId("ccw").setAttribute("aria-pressed",sign===-1);
  play(selectedFace,sign);
}
byId("cw").onclick=()=>turnSelectedFace(1);
byId("ccw").onclick=()=>turnSelectedFace(-1);
byId("shuffle").onclick=shuffle;byId("undo").onclick=undoTurn;
byId("camera").onclick=()=>{yaw=homeYaw;pitch=homePitch;draw()};
byId("help").onclick=()=>byId("guide").showModal();
window.addEventListener("keydown",e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||document.querySelector("dialog[open]"))return;
  const key=e.key.toUpperCase();
  if(Object.hasOwn(faces,key)){e.preventDefault();play(key,e.shiftKey?-turnDirection:turnDirection)}
});
let drag=null;
canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false};canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>4)drag.moved=true;
  if(drag.moved){yaw=drag.yaw-dx*.009;pitch=Math.max(-1.56,Math.min(1.56,drag.pitch+dy*.009));draw()}
};
function inside(quad,x,y) {
  const signs=quad.map(([a,b],i)=>{const [c,d]=quad[(i+1)%4];return (c-a)*(y-b)-(d-b)*(x-a)});
  return signs.every(s=>s>=0)||signs.every(s=>s<=0);
}
canvas.onpointerup=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.moved){const r=canvas.getBoundingClientRect();
    const hit=hitFaces.slice().reverse().find(f=>inside(f.quad,e.clientX-r.left,e.clientY-r.top));
    if(hit)play(hit.key,turnDirection);
  }
  drag=null;
};
canvas.onpointercancel=()=>{drag=null};
function selectMode() {
  level=document.querySelector('input[name="level"]:checked').value;
  byId("satellite-credit").hidden=level!=="easy";
  size=Number(document.querySelector('input[name="size"]:checked').value);
  const gallery=byId("gallery");
  gallery.replaceChildren();
  for(const [key,[asset,title]] of Object.entries(patterns[level])) {
    const url="assets/"+asset+".webp";
    if(!textures.has(asset)) {
      const image=new Image();image.onload=draw;image.src=url;textures.set(asset,image);
    }
    const figure=document.createElement("figure"),img=document.createElement("img");
    img.src=url;img.alt=title;
    const caption=document.createElement("figcaption");
    caption.textContent=faces[key].label+" · "+title;
    figure.append(img,caption);gallery.append(figure);
  }
  byId("easy-credit").hidden=level!=="easy";
  byId("hard-credit").hidden=level!=="hard";
  selectFace("F");yaw=homeYaw;pitch=homePitch;shuffle();
}
document.querySelectorAll(".settings input").forEach(input=>input.addEventListener("change",selectMode));
byId("reference").onclick=()=>byId("model").showModal();
new ResizeObserver(draw).observe(canvas);setInterval(updateStats,250);selectMode();
