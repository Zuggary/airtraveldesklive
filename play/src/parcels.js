import {patterns} from './logic.js';
const icon = i => '<svg aria-hidden="true"><use href="#'+['flake','star','tree'][i]+'"/></svg>';
const hand = `<svg class="hand" viewBox="0 0 56 64" aria-hidden="true">
  <circle cx="14" cy="13" r="12" fill="#ffe294" opacity=".45"/>
  <path d="M14 41 8 15q-2-10 6-10 5 0 6 7l4 14q2-8 10-4 6-3 11 2 8 0 8 10l-2 10-6 10-21 5L6 45q-8-9 0-12 4-1 8 8Z" stroke="#32223c" stroke-width="3" fill="#fffce6" stroke-linejoin="round"/>
  <path d="m24 25 1 6m9-9 1 7m9-5v5" stroke="#995155" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <path d="m22 53 24-5 3 10-24 4Z" fill="#e92940" stroke="#32223c" stroke-width="3" stroke-linejoin="round"/>
</svg>`;

const carton = `<svg viewBox="0 0 150 150" aria-hidden="true">
  <ellipse cx="75" cy="141" rx="68" ry="7" fill="#162134" opacity=".48"/>
  <path d="M10 47 29 18h94l17 29-3 85q0 6-6 6H19q-6 0-6-6Z" fill="#ce7436" stroke="#663339" stroke-width="5" stroke-linejoin="round"/>
  <path d="M16 45h119v80q0 9-7 9H22q-6 0-6-6Z" fill="#ed9e52"/>
  <path d="M17 48h111v72q-4 8-15 8H20Z" fill="#ffb969"/>
  <path d="M17 52h112v5l-112 5Z" fill="#c57334"/>
  <path d="M12 44 29 18h93l17 26v11H12Z" fill="#ffd38b" stroke="#8d462c" stroke-width="3" stroke-linejoin="round"/>
  <path d="M15 45h121v8H15Z" fill="#f3a54d"/>
  <path d="M30 20h89l3 4H28Z" fill="#ffe7a9"/>
  <path d="M66 17h19l3 27v32l-6-3-7 3-6-3-6 3V44Z" fill="#fcdf9a"/>
  <path d="M66 18h18l4 26H62Z" fill="#fff1c6"/>
  <path d="M22 43h106M20 66v47" fill="none" stroke="#ffdc8a" stroke-width="3" stroke-linecap="round"/>
  <path d="M24 124h13m-10-5v-11m-3 3 3-4 3 4m4 8v-11m-3 3 3-4 3 4" fill="none" stroke="#ad622e" stroke-width="2" stroke-linecap="round"/>
  <path d="M116 120h10m-10 4h8" stroke="#a6572b" stroke-width="2" stroke-linecap="round"/>
</svg>`;

function parcel(i,bonus) {
  const [paper,side,ribbon,bow]=bonus ? ['#ffcc33','#e28316','#ed3441','#ff7761'] :
    [['#36bceb','#1770ca'],['#ff5349','#bd1640'],['#11b981','#027263']][i].concat('#ffcb3d','#fff282');
  return `<svg viewBox="0 0 150 150">
    <g stroke="#522445" stroke-width="4" stroke-linejoin="round">
      <rect x="17" y="53" width="116" height="84" rx="9" fill="${side}"/>
      <rect x="9" y="39" width="132" height="27" rx="7" fill="${paper}"/>
      <path d="M75 43C-13 47 39-32 75 31C117-31 158 46 75 43Z" fill="${ribbon}"/>
    </g>
    <rect x="21" y="74" width="101" height="56" rx="3" fill="${paper}"/>
    <path d="M62 39h26v98H62ZM17 90h116v20H17Z" fill="${ribbon}"/>
    <path d="M23 94h100M67 46v78M40 22q8-10 23 4m25 0q16-17 24-4" stroke="${bow}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="75" cy="34" r="12" stroke="#9c4b22" stroke-width="3" fill="${ribbon}"/>
    <path d="M32 80h9m65 0h7m-82 39h11m63 1h8" stroke="#fff6bd" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}
function crate(i) {
  const el=document.createElement('div');
  el.className='crate'; el.dataset.wrap=i;
  el.innerHTML=carton+'<div class="mark">'+icon(i)+'</div>';
  return el;
}
function position(i) {
  return i===0 ? 'translateX(0%) scale(1)' :
    'translateX(calc(var(--gap) + '+(i-1)*98+'%)) scale(var(--queued))';
}
export function workbench(element,reduced) {
  const $=id=>document.getElementById(id);
  const line=$('line'), fx=$('flights');
  let layout, light=false;
  const buttons=patterns.map((pattern,i)=>{
    const button=document.createElement('button');
    button.className='wrap';
    button.dataset.wrap=i;
    button.setAttribute('aria-label','Wrap with '+pattern+' ('+(i+1)+')');
    button.innerHTML=icon(i)+'<kbd>'+(i+1)+'</kbd>'+hand;
    element.append(button);
    return button;
  });
  const play=(el,frames,duration,delay=0,easing='ease-out')=>{
    if(!el.animate) return;
    return el.animate(frames,{duration,delay,easing,fill:'backwards'});
  };
  function temp(el,frames,duration,delay=0,easing) {
    fx.append(el);
    const anim=play(el,frames,duration,delay,easing);
    if(!anim) el.remove();
    else anim.onfinish=anim.oncancel=()=>el.remove();
  }
  function reset(queue) {
    fx.replaceChildren();
    line.replaceChildren(...queue.map((type,i)=>{
      const el=crate(type);
      el.style.transform=position(i);
      return el;
    }));
  }
  function hint(i) {buttons.forEach((b,index)=>b.classList.toggle('hint',index===i));}
  function burst(x,y,delay=0,count=7) {
    if(reduced || light)return;
    for(let i=0;i<count;i++) {
      const el=document.createElement('i');
      el.className='spark';
      el.style.background=['#fff6bf','#ffdf47','#fff','#65fff0'][i%4];
      const a=i/count*Math.PI*2, r=layout.box*(.32+Math.random()*.45);
      temp(el,[{translate:x+'px '+y+'px',scale:1.35},{translate:(x+Math.sin(a)*r)+'px '+(y+Math.cos(a)*r)+'px',scale:0,rotate:'120deg'}],360+Math.random()*200,delay);
    }
  }
  function launch(choice,bonus) {
    const {w,h,box,hatchX,hatchY}=layout;
    const el=document.createElement('div');
    el.className='airborne'; el.innerHTML=parcel(choice,bonus);
    const x=w/2-box/2,y=h*.657-box;
    const dx=hatchX-w/2,dy=hatchY-(y+box/2);
    const pose=(px,py,s,r)=>'translate('+(x+px)+'px,'+(y+py)+'px) rotate('+r+'deg) scale('+s+')';
    const delay=bonus?105:0;
    if(!reduced) {
      const direction=bonus?1:-1;
      temp(el,[
        {transform:pose(0,0,.75,-8),opacity:bonus?0:1},
        {transform:pose(direction*box*.10,-box*.09,1.07,4),opacity:1,offset:.19},
        {transform:pose(direction*box*.59,dy*.7,.65,direction*18),offset:.56},
        {transform:pose(dx,dy,.27,0),opacity:1,offset:.94},
        {transform:pose(dx,dy,.08,0),opacity:0}
      ],500,delay,'cubic-bezier(.29,.35,.32,1)');
    } else {
      temp(el,[{transform:pose(0,0,1,0),opacity:1},{transform:pose(0,0,1,0),opacity:0}],200);
    }
  }
  function hit(i,good) {
    if(reduced) return;
    play(buttons[i],good ? [
      {transform:'scale(1)'},{transform:'scale(.91) translateY(5px)',offset:.25},
      {transform:'scale(1.035)'},{transform:'scale(1)'}
    ] : [{translate:'0px'},{translate:'-6px'},{translate:'6px'},{translate:'-4px'},{translate:'0px'}],215);
    if(!good)play(line.firstElementChild,[{rotate:'0deg'},{rotate:'-7deg'},{rotate:'7deg'},{rotate:'-3deg'},{rotate:'0deg'}],285);
  }
  function load(event,queue) {
    const {h,w,hatchX,hatchY,box}=layout;
    const bonus=event.added===2;
    launch(event.choice,false);
    if(bonus)launch(event.choice,true);
    line.firstElementChild.remove();
    line.append(crate(queue.at(-1)));
    [...line.children].forEach((el,i)=>{
      el.style.transform=position(i);
      if(!reduced && (!light || !i))play(el,[{transform:position(i+1)},{transform:position(i)}],i?210:245,0,'cubic-bezier(.18,.76,.25,1.13)');
    });
    burst(w/2,h*.657-box*.47);
    burst(hatchX,hatchY,350,bonus?11:5);
    play($('hatch'),[{opacity:0},{opacity:1},{opacity:0}],330,reduced?0:390);
    if(!reduced && !light)for(const part of ['santa','mitten'])play($(part),[
      {translate:'0 0'},{translate:'0 -'+(layout.santa*.083)+'px'},{translate:'0 0'}],310,230);
    const pop=document.createElement('b');
    pop.className='scorePop'+(bonus?' bonus':'');
    pop.textContent='+'+event.added;
    const a=hatchX+layout.width*.09,b=hatchY;
    const style=(offset,scale,opacity)=>({opacity,transform:'translate('+a+'px,'+(b-offset*box)+'px) scale('+scale+')'});
    temp(pop,reduced ? [style(.26,1,1),style(.26,1,0)] : [
      style(.13,.6,.2),style(.3,1.15,1),style(.44,1,1),style(.64,1,0)
    ],670,reduced?0:300);
    if(event.cleared) {
      for(const x of [.18,.5,.82])burst(w*x,h*.28,180+250*x,15);
    }
  }
  return {buttons,reset,hint,hit,load,simplify(){light=true;},resize(l){layout=l;}};
}
