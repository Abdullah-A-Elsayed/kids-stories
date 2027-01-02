(function(){
'use strict';
const $=id=>document.getElementById(id);
const stories=window.STORIES||[];
const ar=n=>Number(n).toLocaleString('ar-EG');
let active=null,page=0,cardsReady=false,loadedScenePath=null,preloadedScene=null;
// Manual reading loads only the current scene. Narration may preload the next scene shortly before its cue.
function loadScene(frame){
 const media=$('sceneMedia'),status=$('sceneStatus');
 if(loadedScenePath===frame.image)return;
 loadedScenePath=frame.image;
 const cached=preloadedScene&&preloadedScene.path===frame.image?preloadedScene.img:null;preloadedScene=null;
 const img=cached||create('img','scene-image');img.className='scene-image';img.alt='';img.decoding='async';img.loading='eager';
 img.setAttribute('fetchpriority','high');
 status.hidden=false;status.textContent='جاري تحميل الرسمة…';
 const current=()=>media.firstChild===img;
 img.addEventListener('load',()=>{if(current()){img.classList.add('ready');status.hidden=true}});
 img.addEventListener('error',()=>{if(current()){status.hidden=false;status.textContent='تعذر تحميل الرسمة. اضغط هنا لإعادة المحاولة.';loadedScenePath=null}});
 media.replaceChildren(img);if(!cached)img.src=frame.image;
 if(img.complete&&img.naturalWidth&&current()){img.classList.add('ready');status.hidden=true}
}
function create(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el}
function home(){
 resetNarration();active=null;focusReading=false;document.body.classList.remove('reading');updateFullscreenButtons();loadedScenePath=null;$('sceneMedia').replaceChildren();$('sceneStatus').hidden=true;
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
function show(story,i,fromAudio=false){
 const firstOpen=active!==story,oldPage=page;
 if(firstOpen)resetNarration();
 active=story;page=Math.max(0,Math.min(story.scenes.length-1,i));
 $('reader').classList.toggle('fusha-story',story.register==='fusha');
 $('narrationControls').hidden=!narrationAvailable(story);
 if(!fromAudio&&!firstOpen&&oldPage!==page&&narrationStory===story)seekNarration(page);
 if(firstOpen||oldPage!==page)updateNarrationButton();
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
 $('sceneText').closest('.story-copy').scrollTop=0;
 $('prev').disabled=page===0;$('nextLabel').textContent=last?'من البداية':'التالي';$('endActions').hidden=!last;
 Array.from($('progress').children).forEach((e,j)=>{e.classList.toggle('past',j<page);if(j===page)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')});
 if(firstOpen)window.scrollTo(0,0);
}
function route(){
 const hash=location.hash.slice(1);const [id,n]=hash.split('/');const story=stories.find(s=>s.id===id);
 if(!story){home();return;}
 const p=Number.parseInt(n,10),target=Math.max(0,Math.min(story.scenes.length-1,Number.isFinite(p)?p-1:0));if(active!==story||page!==target)show(story,target);
}
function go(i){if(!active)return;const target=Math.max(0,Math.min(active.scenes.length-1,i));if(page!==target){location.hash=active.id+'/'+(target+1);show(active,target)}}
function next(){if(active)go(page===active.scenes.length-1?0:page+1)}
function prev(){if(active)go(page-1)}
$('next').addEventListener('click',next);$('prev').addEventListener('click',prev);$('scene').addEventListener('click',()=>{if(active&&loadedScenePath===null){loadScene(active.scenes[page]);return}next()});$('restart').addEventListener('click',()=>go(0));
window.addEventListener('hashchange',route);
document.addEventListener('keydown',e=>{if(!active||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='ArrowLeft'){e.preventDefault();next()}else if(e.key==='ArrowRight'){e.preventDefault();prev()}else if(e.key==='Home'){e.preventDefault();go(0)}else if(e.key==='End'){e.preventDefault();go(active.scenes.length-1)}});
let startX=null,startY=null;
$('scene').addEventListener('touchstart',e=>{startX=e.changedTouches[0].clientX;startY=e.changedTouches[0].clientY},{passive:true});
$('scene').addEventListener('touchend',e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;startX=null;startY=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5){if(e.cancelable)e.preventDefault();if(dx>0)next();else prev()}},{passive:false});
// Optional one-file narration. Start times follow the actual recorded scenes.
const narrationAudio=$('narrationAudio'),narrationToggle=$('narrationToggle');
let narrationStory=null,narrationStarting=false,narrationEnded=false,pendingSeek=null,narrationEpoch=0,narrationError=false;
// Hold a real Screen Wake Lock only while the visible story is being narrated.
// Browsers/OS may deny or revoke the lock; audio still works normally.
let screenWakeLock=null,wakeLockPending=false,pageSuspended=false;
function wantsWakeLock(){
 return !pageSuspended&&document.visibilityState!=='hidden'&&!!active&&narrationStory===active&&!narrationEnded&&!narrationError&&(narrationStarting||!narrationAudio.paused);
}
function releaseScreenWakeLock(){
 const lock=screenWakeLock;screenWakeLock=null;
 if(lock&&!lock.released)lock.release().catch(()=>{});
}
async function syncScreenWakeLock(){
 if(!wantsWakeLock()){releaseScreenWakeLock();return}
 if(typeof navigator==='undefined'||!navigator.wakeLock||wakeLockPending||screenWakeLock)return;
 wakeLockPending=true;
 try{
  const lock=await navigator.wakeLock.request('screen');
  if(!wantsWakeLock()){if(!lock.released)await lock.release();return}
  screenWakeLock=lock;
  lock.addEventListener('release',()=>{if(screenWakeLock===lock)screenWakeLock=null});
 }catch(_){/* Unsupported, denied, low battery, or backgrounded. */}
 finally{wakeLockPending=false}
}
document.addEventListener('visibilitychange',syncScreenWakeLock);
window.addEventListener('pagehide',()=>{pageSuspended=true;releaseScreenWakeLock()});
window.addEventListener('pageshow',()=>{pageSuspended=false;syncScreenWakeLock()});

function narrationAvailable(story){
 const n=story&&story.narration;
 return !!(n&&typeof n.src==='string'&&Array.isArray(n.starts)&&n.starts.length===story.scenes.length&&n.starts[0]===0&&n.starts.every((t,i)=>Number.isFinite(t)&&t>=0&&(!i||t>n.starts[i-1])));
}
function updateNarrationButton(){
 const playing=narrationStory===active&&(!narrationAudio.paused||narrationStarting),finished=narrationStory===active&&narrationEnded;
 $('narrationIcon').textContent=playing?'Ⅱ':'▶';
 $('narrationLabel').textContent=playing?'وقّف الحكي':finished?'احكي من البداية':'احكي لي الحدوتة';
 narrationToggle.setAttribute('aria-pressed',String(playing));
 $('sceneTextContent').setAttribute('aria-live',playing?'off':'polite');
 syncScreenWakeLock();
}
function resetNarration(){
 narrationEpoch++;narrationStarting=false;narrationEnded=false;pendingSeek=null;narrationError=false;preloadedScene=null;
 if(narrationStory){narrationStory=null;narrationAudio.pause();narrationAudio.removeAttribute('src');narrationAudio.load()}
 $('narrationStatus').textContent='';updateNarrationButton();
}
function seekNarration(index){
 if(!narrationStory)return;
 narrationEnded=false;
 if(preloadedScene&&preloadedScene.path!==narrationStory.scenes[index].image)preloadedScene=null;
 const t=narrationStory.narration.starts[index];pendingSeek=t;
 try{narrationAudio.currentTime=t;if(narrationAudio.readyState>=1)pendingSeek=null}catch(_){}
 updateNarrationButton();
}
function syncNarration(){
 if(!active||narrationStory!==active||pendingSeek!==null||narrationAudio.paused||narrationAudio.seeking)return;
 const t=narrationAudio.currentTime,starts=active.narration.starts;let target=0;
 while(target+1<starts.length&&t>=starts[target+1])target++;
 if(target!==page){
  // Autoplay should not add a browser-history entry for each scene.
  history.replaceState(null,'','#'+active.id+'/'+(target+1));show(active,target,true);
 }
 if(target+1<starts.length&&starts[target+1]-t<=3.5){
  const path=active.scenes[target+1].image;
  if(!preloadedScene||preloadedScene.path!==path){
   const img=create('img','scene-image');img.alt='';img.decoding='async';img.loading='eager';
   preloadedScene={path,img};
   img.addEventListener('error',()=>{if(preloadedScene&&preloadedScene.img===img)preloadedScene=null});
   img.src=path;
  }
 }
}
async function toggleNarration(){
 if(!narrationAvailable(active))return;
 if(narrationStory===active&&(!narrationAudio.paused||narrationStarting)){
  narrationStarting=false;narrationEpoch++;narrationAudio.pause();$('narrationStatus').textContent='';updateNarrationButton();return;
 }
 if(narrationStory!==active||narrationError){
  resetNarration();narrationStory=active;
  // No src, fetch or preload until this explicit click.
  narrationAudio.src=active.narration.src;
  seekNarration(page);
 }else if(narrationEnded){
  history.replaceState(null,'','#'+active.id+'/1');show(active,0,true);seekNarration(0);
 }
 const epoch=++narrationEpoch;narrationStarting=true;$('narrationStatus').textContent='جاري تحميل الحكي…';updateNarrationButton();
 try{await narrationAudio.play();if(epoch!==narrationEpoch)return;narrationStarting=false;$('narrationStatus').textContent='';updateNarrationButton();syncNarration()}
 catch(_){if(epoch!==narrationEpoch)return;narrationStarting=false;narrationError=true;$('narrationStatus').textContent='تعذّر تشغيل الصوت. جرّب تاني.';updateNarrationButton()}
}
narrationToggle.addEventListener('click',toggleNarration);
narrationAudio.addEventListener('loadedmetadata',()=>{if(narrationStory&&pendingSeek!==null){const t=pendingSeek;try{narrationAudio.currentTime=t;pendingSeek=null}catch(_){}}});
narrationAudio.addEventListener('timeupdate',syncNarration);
narrationAudio.addEventListener('seeked',syncNarration);
narrationAudio.addEventListener('playing',()=>{if(narrationStory){$('narrationStatus').textContent='';updateNarrationButton()}});
narrationAudio.addEventListener('pause',()=>{if(narrationStory){preloadedScene=null;updateNarrationButton()}});
narrationAudio.addEventListener('waiting',()=>{if(narrationStory&&!narrationAudio.paused)$('narrationStatus').textContent='جاري تحميل الحكي…'});
narrationAudio.addEventListener('ended',()=>{if(narrationStory===active&&active){narrationStarting=false;narrationEnded=true;preloadedScene=null;$('narrationStatus').textContent='';updateNarrationButton()}});
narrationAudio.addEventListener('error',()=>{if(narrationStory){narrationStarting=false;narrationError=true;$('narrationStatus').textContent='تعذّر تشغيل الصوت. جرّب تاني.';updateNarrationButton()}});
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
