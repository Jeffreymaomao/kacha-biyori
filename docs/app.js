'use strict';
const $=id=>document.getElementById(id);
const start=$('start'), video=$('video'), still=$('still'), art=$('art'), counter=$('counter'), mode=$('mode'), status=$('status'), result=$('result'), sheet=$('sheet'), download=$('download'), files=$('files'), stop=$('stop');
const frames=[
 {name:'奶油', bg:'#fff2d7', ink:'#493229', deco:'#c76658', pattern:'hearts', chip:'#f5c9a1'},
 {name:'草莓', bg:'#f8c1c9', ink:'#55303c', deco:'#b24267', pattern:'dots', chip:'#e38d9f'},
 {name:'蘇打', bg:'#cae8e6', ink:'#294649', deco:'#518886', pattern:'waves', chip:'#8dc6c7'},
 {name:'底片', bg:'#292427', ink:'#fff5e6', deco:'#f5bc84', pattern:'film', chip:'#777078'}
];
const filters=[
 {name:'原色', css:'none', rgb:null},
 {name:'奶霧', css:'contrast(.89) brightness(1.08) saturate(.78)', rgb:[.78,.961,0,14,14,14]},
 {name:'暖杏', css:'sepia(.22) saturate(1.07)', rgb:[1.07,1,.22,0,0,0]},
 {name:'黑白', css:'grayscale(1) contrast(1.12)', rgb:[0,1.12,0,0,0,0]}
];
let count=4, frame=0, filter=0, phase='setup', stream=null, photos=[], generation=0, output='', renderVersion=0;
function say(s=''){status.textContent=s;status.hidden=!s}
function describe(){counter.textContent=String(photos.length).padStart(2,'0')+' / '+String(count).padStart(2,'0')}
function setPhase(p){
 phase=p;document.body.dataset.phase=p;
 const taking=p==='shooting', waiting=p==='opening'||p==='importing';
 mode.textContent=p==='setup'?'PREVIEW':p==='done'?'COMPLETE':'CAMERA';
 start.querySelector('span').textContent=p==='setup'||p==='opening'?'開啟相機':p==='camera'?'開始拍攝':p==='done'?'重新拍攝':'拍攝中';
 start.disabled=taking||waiting; files.disabled=taking||waiting;
 files.closest('label').hidden=taking||waiting;
 stop.hidden=!(p==='camera'||taking||p==='opening'||p==='importing');
 result.hidden=p!=='done';
 const step=p==='setup'?1:p==='done'?3:2;
 document.querySelectorAll('[data-step]').forEach(el=>{
  const selected=Number(el.dataset.step)===step;el.classList.toggle('on',selected);
  if(selected)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
 });
 buttons();thumbs();
}
function options(id,values,current,action,format,locked=false){
 const box=$(id);const focused=box.contains(document.activeElement)?Number(document.activeElement.dataset.option):-1;
 box.replaceChildren(...values.map((label,i)=>{
  const b=document.createElement('button');b.type='button';b.dataset.option=i;b.textContent=label;b.disabled=locked;
  b.setAttribute('aria-pressed',String(current===i));if(format)format(b,i);
  b.onclick=()=>action(i);return b;
 }));if(focused>=0&&!locked)box.querySelector('[data-option="'+focused+'"]')?.focus({preventScroll:true});
}
function buttons(){
 const nums=[2,3,4,6];const busy=['opening','shooting','importing'].includes(phase);
 options('counts',nums.map(x=>x+' 張'),nums.indexOf(count),i=>{count=nums[i];thumbs();buttons()},null,busy||phase==='done');
 options('frames',frames.map(x=>x.name),frame,i=>{frame=i;buttons();if(phase==='done')render()},(b,i)=>{
  const el=document.createElement('span');el.className='swatch';el.setAttribute('aria-hidden','true');el.style.setProperty('--f',frames[i].bg);el.style.setProperty('--chip',frames[i].chip);
  for(let j=0;j<3;j++)el.append(document.createElement('i'));b.prepend(el);
 },busy);
 options('filters',filters.map(x=>x.name),filter,i=>{filter=i;applyPreview();thumbs();buttons();if(phase==='done')render()},null,busy);
}
function applyPreview(){for(const el of [art,video,still])el.style.filter=filters[filter].css}
function thumbs(){
 describe();$('thumbs').replaceChildren(...Array.from({length:count},(_,i)=>{
  const d=document.createElement('div');
  if(photos[i]){const im=document.createElement('img');im.src=photos[i];im.alt='第 '+(i+1)+' 張';im.style.filter=filters[filter].css;d.append(im)}
  else{d.textContent=String(i+1);if(phase==='shooting'&&i===photos.length)d.classList.add('active')}
  return d;
 }));
}
function cameraOff(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true}
function clearOutput(){renderVersion++;if(output)URL.revokeObjectURL(output);output='';download.removeAttribute('href');download.setAttribute('aria-disabled','true')}
function reset(){generation++;cameraOff();clearOutput();photos=[];art.hidden=false;still.hidden=true;still.removeAttribute('src');$('countdown').textContent='';say();setPhase('setup');window.scrollTo({top:0,behavior:'smooth'})}
async function openCamera(){
 if(!navigator.mediaDevices?.getUserMedia){say('相機需要在 HTTPS 網頁開啟。也可以從相簿選。');return}
 say();setPhase('opening');const seq=++generation;
 try{
  const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:960}}});
  if(seq!==generation){s.getTracks().forEach(t=>t.stop());return}
  stream=s;video.srcObject=s;await video.play();if(seq!==generation)return;
  art.hidden=true;video.hidden=false;applyPreview();setPhase('camera');
  if(matchMedia('(max-width:700px)').matches)$('view').scrollIntoView({block:'center',behavior:'smooth'});
 }catch(e){if(seq!==generation)return;cameraOff();setPhase('setup');say(e.name==='NotAllowedError'?'未取得相機權限，可到瀏覽器設定開啟，或從相簿選。':'找不到可用的相機。你也可以從相簿選。')}
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function crop(ctx,im,x,y,w,h,sw,sh){
 const ratio=Math.max(w/sw,h/sh), cw=w/ratio,ch=h/ratio;
 ctx.drawImage(im,(sw-cw)/2,(sh-ch)/2,cw,ch,x,y,w,h);
}
function snap(){
 if(!video.videoWidth||!video.videoHeight)throw Error('camera');
 const raw=document.createElement('canvas');raw.width=960;raw.height=720;const ctx=raw.getContext('2d');
 ctx.translate(960,0);ctx.scale(-1,1);crop(ctx,video,0,0,960,720,video.videoWidth,video.videoHeight);
 return raw.toDataURL('image/jpeg',.94);
}
async function shoot(){
 const seq=++generation;say();photos=[];setPhase('shooting');
 try{
 for(let i=0;i<count;i++){
  for(let n=3;n>0;n--){if(seq!==generation)return;$('countdown').textContent=n;await delay(850)}
  if(seq!==generation)return;$('countdown').textContent='';const url=snap();photos.push(url);
  still.src=url;still.hidden=false;thumbs();await delay(490);if(seq!==generation)return;still.hidden=true;
 }
 finish();
 }catch(e){reset();say('拍照中斷，請重新開啟相機，或從相簿選。')}
}
function loadImage(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src})}
async function importFiles(list){
 if(list.length!==count){say('請選 '+count+' 張照片，或先調整張數。');return}
 const seq=++generation;cameraOff();art.hidden=false;say();setPhase('importing');
 try{
 const next=[];
 for(const file of list){
  const url=URL.createObjectURL(file);
  try{
   const im=await loadImage(url);if(seq!==generation)return;
   const raw=document.createElement('canvas');raw.width=960;raw.height=720;
   crop(raw.getContext('2d'),im,0,0,960,720,im.naturalWidth,im.naturalHeight);
   next.push(raw.toDataURL('image/jpeg',.94));
  }finally{URL.revokeObjectURL(url)}
 }
 if(seq!==generation)return;photos=next;finish();
 }catch(e){if(seq===generation){reset();say('有照片開不了，請換成 JPG、PNG 或 WebP。')}}
}
function finish(){
 cameraOff();art.hidden=true;still.src=photos.at(-1);still.hidden=false;setPhase('done');applyPreview();render();
 result.scrollIntoView({block:'start',behavior:'smooth'});
}
function grade(ctx,w,h,rgb){
 if(!rgb)return;
 const [sat,k,sep,dr,dg,db]=rgb, data=ctx.getImageData(0,0,w,h), p=data.data;
 for(let j=0;j<p.length;j+=4){
  const r=p[j],g=p[j+1],b=p[j+2],l=.213*r+.715*g+.072*b;
  const R=sat*r+(1-sat)*l,G=sat*g+(1-sat)*l,B=sat*b+(1-sat)*l;
  p[j]=k*((1-sep)*R+sep*(.393*R+.769*G+.189*B)-128)+128+dr;
  p[j+1]=k*((1-sep)*G+sep*(.349*R+.686*G+.168*B)-128)+128+dg;
  p[j+2]=k*((1-sep)*B+sep*(.272*R+.534*G+.131*B)-128)+128+db;
 }
 ctx.putImageData(data,0,0);
}
function heart(ctx,x,y,size){
 ctx.save();ctx.translate(x,y);ctx.scale(size,size);ctx.lineWidth=.12;ctx.beginPath();
 ctx.moveTo(0,.65);ctx.bezierCurveTo(-1,-.1,-.45,-.65,0,-.22);ctx.bezierCurveTo(.55,-.66,1,-.1,0,.65);ctx.stroke();ctx.restore();
}
async function render(){
 clearOutput();const seq=renderVersion, f=frames[frame], look=filters[filter], picks=photos.slice();
 try{
 const images=await Promise.all(picks.map(loadImage));if(seq!==renderVersion||phase!=='done')return;
 const cols=images.length===6?2:1, rows=Math.ceil(images.length/cols), m=53, w=640,h=480,gap=24, top=107, bottom=83;
 sheet.width=m*2+cols*w+(cols-1)*gap;sheet.height=top+rows*h+(rows-1)*gap+bottom;
 const ctx=sheet.getContext('2d'), part=document.createElement('canvas');part.width=w;part.height=h;
 const pctx=part.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle=f.bg;ctx.fillRect(0,0,sheet.width,sheet.height);ctx.strokeStyle=f.deco;ctx.fillStyle=f.deco;
 for(let y=21,i=0;y<sheet.height-18;y+=42,i++){
  for(const x of [26,sheet.width-26]){
   if(f.pattern==='hearts')heart(ctx,x,y,10);
   if(f.pattern==='dots'){ctx.beginPath();ctx.arc(x,y,i%3===0?4:3,0,Math.PI*2);ctx.fill()}
   if(f.pattern==='film')ctx.fillRect(x-6,y-5,12,10);
   if(f.pattern==='waves'){ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-9,y+2);ctx.quadraticCurveTo(x-4,y-6,x,y);ctx.quadraticCurveTo(x+4,y+6,x+9,y-2);ctx.stroke()}
  }
 }
 ctx.fillStyle=f.ink;ctx.textAlign='center';ctx.font='bold 34px ui-monospace, monospace';ctx.fillText('KACHA BIYORI',sheet.width/2,69);
 images.forEach((im,i)=>{
  const x=m+(i%cols)*(w+gap),y=top+Math.floor(i/cols)*(h+gap);
  pctx.drawImage(im,0,0,w,h);grade(pctx,w,h,look.rgb);ctx.drawImage(part,x,y);
  ctx.strokeStyle=f.ink;ctx.lineWidth=3;ctx.strokeRect(x,y,w,h);
 });
 ctx.strokeStyle=f.deco;heart(ctx,sheet.width/2,sheet.height-40,25);
 sheet.toBlob(blob=>{
  if(!blob||seq!==renderVersion)return;
  output=URL.createObjectURL(blob);download.href=output;download.download='kacha-biyori-'+count+'.png';download.removeAttribute('aria-disabled');
 },'image/png');
 }catch(e){say('無法製作拍貼，請再試一次。')}
}
start.onclick=()=>{if(phase==='setup')openCamera();else if(phase==='camera')shoot();else if(phase==='done')reset()};
stop.onclick=reset;$('reset').onclick=reset;
files.onchange=()=>{const list=[...files.files];files.value='';if(list.length)importFiles(list)};
window.addEventListener('pagehide',()=>{if(stream)reset()});
setPhase('setup');applyPreview();
