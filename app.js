(function(){
'use strict';
const $=id=>document.getElementById(id);
const stories=window.STORIES||[];
const ar=n=>Number(n).toLocaleString('ar-EG');
let active=null,page=0,cardsReady=false,loadedScenePath=null;
// The only full-resolution image assigned a URL is the current scene.
function loadScene(frame){
 const media=$('sceneMedia'),status=$('sceneStatus');
 if(loadedScenePath===frame.image)return;
 loadedScenePath=frame.image;
 const img=create('img','scene-image');img.alt='';img.decoding='async';img.loading='eager';
 img.setAttribute('fetchpriority','high');
 status.hidden=false;status.textContent='جاري تحميل الرسمة…';
 const current=()=>media.firstChild===img;
 img.addEventListener('load',()=>{if(current()){img.classList.add('ready');status.hidden=true}});
 img.addEventListener('error',()=>{if(current()){status.hidden=false;status.textContent='تعذر تحميل الرسمة. اضغط هنا لإعادة المحاولة.';loadedScenePath=null}});
 media.replaceChildren(img);img.src=frame.image;
 if(img.complete&&img.naturalWidth&&current()){img.classList.add('ready');status.hidden=true}
}
function create(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el}
function home(){
 active=null;focusReading=false;document.body.classList.remove('reading');updateFullscreenButtons();loadedScenePath=null;$('sceneMedia').replaceChildren();$('sceneStatus').hidden=true;
 if(!cardsReady){renderCards();cardsReady=true}
 $('library').hidden=false;$('reader').hidden=true;document.title='حواديت قبل النوم';
}
function renderCards(){
 const root=$('storyGrid'),nav=$('categoryNav');root.replaceChildren();nav.replaceChildren();
 const categories=[
  {id:'islamic',title:'قصص إسلامية',description:'حواديت من السنة الصحيحة، كل حدوتة بتعلمنا خلق جميل.',featured:true},
  {id:'animals',title:'حواديت الحيوانات',description:'مغامرات مع أصحابنا من عالم الحيوانات.'},
  {id:'life',title:'حواديت من الحياة',description:'مواقف صغيرة نتعلم منها دروس كبيرة.'}
 ];
 for(const category of categories){
  const items=stories.filter(s=>s.category===category.id||(category.id==='life'&&!categories.some(c=>c.id===s.category)));
  if(!items.length)continue;
  const section=create('section','story-section'+(category.featured?' featured-section':''));section.id='category-'+category.id;
  const heading=create('div','section-heading');const h=create('h2','',category.title);h.id=section.id+'-title';heading.append(h,create('p','',category.description));section.setAttribute('aria-labelledby',h.id);
  const button=create('button','category-link'+(category.featured?' featured-link':''),category.title);button.type='button';button.addEventListener('click',()=>section.scrollIntoView({behavior:'smooth',block:'start'}));nav.append(button);
  const grid=create('div','story-grid');
  for(const story of items){
   const a=create('a','story-card');a.href='#'+story.id+'/1';
   const image=create('img','card-image');image.alt='';image.width=240;image.height=160;image.loading='lazy';image.decoding='async';image.src=story.thumbnail;
   const body=create('div','card-copy');
   if(story.virtue)body.append(create('span','virtue-chip',story.virtue));
   body.append(create('h3','',story.title),create('p','',story.description));
   const foot=create('div','card-bottom');foot.append(create('span','card-count',ar(story.scenes.length)+' مشاهد'),create('span','card-button','اقرأ الحدوتة'));
   body.append(foot);a.append(image,body);grid.append(a);
  }
  section.append(heading,grid);root.append(section);
 }
}
function show(story,i){
 const firstOpen=active!==story;active=story;page=Math.max(0,Math.min(story.scenes.length-1,i));
 $('library').hidden=true;$('reader').hidden=false;document.body.classList.add('reading');updateFullscreenButtons();
 if(firstOpen){
  $('progress').replaceChildren();
  story.scenes.forEach((s,index)=>{const b=create('button','step');b.type='button';b.setAttribute('aria-label','المشهد '+ar(index+1)+': '+s.title);b.addEventListener('click',()=>go(index));$('progress').append(b)});
 }
 const frame=story.scenes[page],last=page===story.scenes.length-1;
 document.title=story.title+' | حواديت قبل النوم';
 $('storyName').textContent=story.title;$('sceneCount').textContent=ar(page+1)+' من '+ar(story.scenes.length);
 loadScene(frame);$('scene').setAttribute('aria-label',frame.title+'؛ '+(last?'إعادة الحدوتة':'المشهد التالي'));
 $('tapLabel').textContent=last?'اضغط للبدء من جديد':'اضغط على الرسمة';
 $('sceneTitle').textContent=frame.title;$('sceneText').textContent=frame.text;
 $('readerVirtue').hidden=!story.virtue;$('readerVirtue').textContent=story.virtue||'';
 const source=$('storySource');source.hidden=!(last&&story.source);source.open=false;
 if(story.source){$('sourceLink').href=story.source.url;$('sourceLink').textContent=story.source.label;$('sourceNote').textContent=story.source.note}
 $('sceneText').parentElement.scrollTop=0;
 $('prev').disabled=page===0;$('nextLabel').textContent=last?'من البداية':'التالي';$('endActions').hidden=!last;
 Array.from($('progress').children).forEach((e,j)=>{e.classList.toggle('past',j<page);if(j===page)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')});
 if(firstOpen)window.scrollTo(0,0);
}
function route(){
 const hash=location.hash.slice(1);const [id,n]=hash.split('/');const story=stories.find(s=>s.id===id);
 if(!story){home();return;}
 const p=Number.parseInt(n,10);show(story,Number.isFinite(p)?p-1:0);
}
function go(i){if(!active)return;const target=Math.max(0,Math.min(active.scenes.length-1,i));if(page!==target)location.hash=active.id+'/'+(target+1)}
function next(){if(active)go(page===active.scenes.length-1?0:page+1)}
function prev(){if(active)go(page-1)}
$('next').addEventListener('click',next);$('prev').addEventListener('click',prev);$('scene').addEventListener('click',()=>{if(active&&loadedScenePath===null){loadScene(active.scenes[page]);return}next()});$('restart').addEventListener('click',()=>go(0));
window.addEventListener('hashchange',route);
document.addEventListener('keydown',e=>{if(!active||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='ArrowLeft'){e.preventDefault();next()}else if(e.key==='ArrowRight'){e.preventDefault();prev()}else if(e.key==='Home'){e.preventDefault();go(0)}else if(e.key==='End'){e.preventDefault();go(active.scenes.length-1)}});
let startX=null,startY=null;
$('scene').addEventListener('touchstart',e=>{startX=e.changedTouches[0].clientX;startY=e.changedTouches[0].clientY},{passive:true});
$('scene').addEventListener('touchend',e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;startX=null;startY=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5){if(e.cancelable)e.preventDefault();if(dx>0)next();else prev()}},{passive:false});
// Safari on iPhone can expose some fullscreen properties without supporting
// fullscreen for the whole page. Use a clearly labelled distraction-free
// reading mode when native fullscreen is unavailable or a request is denied.
const full=$('fullscreen'),readerFull=$('readerFullscreen'),root=document.documentElement;
let focusReading=false,nativeDenied=false;
const nativeElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
const supportsNative=()=>!nativeDenied&&(
 (document.fullscreenEnabled===true&&typeof root.requestFullscreen==='function')||
 (document.webkitFullscreenEnabled===true&&typeof root.webkitRequestFullscreen==='function')
);
function updateFullscreenButtons(){
 const native=!!nativeElement(),readingFocus=focusReading&&!!active;
 const label=native?'خروج من ملء الشاشة':readingFocus?'إنهاء وضع القراءة':supportsNative()?'ملء الشاشة':'وضع القراءة';
 const shortLabel=native?'خروج':readingFocus?'إنهاء القراءة':label;
 document.body.classList.toggle('focus-reading',readingFocus);
 document.body.classList.toggle('fullscreen-active',native);
 full.hidden=!active&&!native&&!supportsNative();
 readerFull.hidden=!active;
 $('fullscreenLabel').textContent=shortLabel;$('readerFullscreenLabel').textContent=shortLabel;
 for(const b of [full,readerFull]){b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(native||readingFocus));b.title=label}
}
async function toggleFullscreen(){
 if(nativeElement()){
  try{const exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)await exit.call(document)}catch(_){}
 }else if(focusReading){
  focusReading=false;
 }else if(supportsNative()){
  try{
   const request=document.fullscreenEnabled===true&&typeof root.requestFullscreen==='function'?root.requestFullscreen:root.webkitRequestFullscreen;
   await request.call(root);
  }catch(_){nativeDenied=true;focusReading=!!active}
 }else if(active){focusReading=true}
 updateFullscreenButtons();
}
full.addEventListener('click',toggleFullscreen);readerFull.addEventListener('click',toggleFullscreen);
document.addEventListener('fullscreenchange',updateFullscreenButtons);
document.addEventListener('webkitfullscreenchange',updateFullscreenButtons);
route();
})();
