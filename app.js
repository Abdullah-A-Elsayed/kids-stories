(function(){
'use strict';
const $=id=>document.getElementById(id);
const stories=window.STORIES||[],art=window.STORY_ART||{};
const ar=n=>Number(n).toLocaleString('ar-EG');
let active=null,page=0;
function paint(el,frame){
 const column=frame.index%2===0?100:0;
 const row=Math.floor(frame.index/2);
 const y=frame.rows===1?0:100*row/(frame.rows-1);
 el.style.backgroundSize='200% '+(frame.rows*100)+'%';
 el.style.backgroundPosition=column+'% '+y+'%';
 const imageUrl=art[frame.art] || ("assets/"+frame.art+".webp");
 el.style.backgroundImage='url("'+imageUrl+'")';
}
function create(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el}
function home(){
 active=null;$('library').hidden=false;$('reader').hidden=true;document.title='حواديت قبل النوم';
}
function renderCards(){
 $('storyGrid').replaceChildren();
 for(const story of stories){
  const a=create('a','story-card');a.href='#'+story.id+'/1';
  const image=create('div','card-image');image.setAttribute('aria-hidden','true');paint(image,story.cover);
  const body=create('div','card-copy');body.append(create('h2','',story.title),create('p','',story.description));
  const foot=create('div','card-bottom');foot.append(create('span','card-count',ar(story.scenes.length)+' مشاهد'),create('span','card-button','اقرأ الحدوتة'));
  body.append(foot);a.append(image,body);$('storyGrid').append(a);
 }
}
function show(story,i){
 const firstOpen=active!==story;active=story;page=Math.max(0,Math.min(story.scenes.length-1,i));
 $('library').hidden=true;$('reader').hidden=false;
 if(firstOpen){
  $('progress').replaceChildren();
  story.scenes.forEach((s,index)=>{const b=create('button','step');b.type='button';b.setAttribute('aria-label','المشهد '+ar(index+1)+': '+s.title);b.addEventListener('click',()=>go(index));$('progress').append(b)});
 }
 const frame=story.scenes[page],last=page===story.scenes.length-1;
 document.title=story.title+' | حواديت قبل النوم';
 $('storyName').textContent=story.title;$('sceneCount').textContent=ar(page+1)+' من '+ar(story.scenes.length);
 paint($('scene'),frame);$('scene').setAttribute('aria-label',frame.title+'؛ '+(last?'إعادة الحدوتة':'المشهد التالي'));
 $('tapLabel').textContent=last?'اضغط للبدء من جديد':'اضغط على الرسمة';
 $('sceneTitle').textContent=frame.title;$('sceneText').textContent=frame.text;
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
$('next').addEventListener('click',next);$('prev').addEventListener('click',prev);$('scene').addEventListener('click',next);$('restart').addEventListener('click',()=>go(0));
window.addEventListener('hashchange',route);
document.addEventListener('keydown',e=>{if(!active||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='ArrowLeft'){e.preventDefault();next()}else if(e.key==='ArrowRight'){e.preventDefault();prev()}else if(e.key==='Home'){e.preventDefault();go(0)}else if(e.key==='End'){e.preventDefault();go(active.scenes.length-1)}});
let startX=null,startY=null;
$('scene').addEventListener('touchstart',e=>{startX=e.changedTouches[0].clientX;startY=e.changedTouches[0].clientY},{passive:true});
$('scene').addEventListener('touchend',e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;startX=null;startY=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5){if(e.cancelable)e.preventDefault();if(dx>0)next();else prev()}},{passive:false});
const full=$('fullscreen');if(!document.documentElement.requestFullscreen)full.hidden=true;else{
 full.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(_){full.title='ملء الشاشة غير متاح في المتصفح الحالي'}});
 document.addEventListener('fullscreenchange',()=>{$('fullscreenLabel').textContent=document.fullscreenElement?'خروج':'ملء الشاشة'});
}
renderCards();route();
})();
