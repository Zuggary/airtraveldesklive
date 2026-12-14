import {GAME} from './game-config.js';
import {createCounter} from './counter.js';
import {readBoard} from './itinerary.js';
import {localClock} from './schedule.js';
import {newRound,pause,resume,tick,choose,nextGoal,finish,makeReporter,keyIndex,patterns,BONUS} from './logic.js';
import {positions,paintField,snowfall} from './field.js';
import {workbench} from './parcels.js';
import {instrument} from './chimes.js';

const $=id=>document.getElementById(id);
const text=(id,value)=>{
  if($(id).textContent!==String(value)) $(id).textContent=value;
};
const store={
  get(key,fallback) {
    try{return JSON.parse(localStorage.getItem('dock.v3.'+key)) ?? fallback;}
    catch{return fallback;}
  },
  set(key,value) {
    try{localStorage.setItem('dock.v3.'+key,JSON.stringify(value));}catch{}
  }
};
const plural=n=>n===1?'1 present':n+' presents';

export async function start() {
  const board=await readBoard();
  const counter=createCounter({...GAME.counter,everySeconds:board.config.departures.everySeconds,
    fetchImpl:(url,init)=>fetch(url,{...init,mode:'same-origin',redirect:'error',keepalive:true})});
  const report=makeReporter(counter);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const snow=snowfall($('weather'));
  const station=workbench($('wraps'),reduced);
  const sheet=$('sheet'), field=$('dock'), name=$('name');
  const sound=instrument();
  name.value=String(store.get('name','')).slice(0,16);
  name.addEventListener('input',()=>store.set('name',name.value.trim().slice(0,16)));
  const mobile=matchMedia('(pointer: coarse)').matches;
  const instruction=mobile?'Tap the matching wrap':'Pick the matching wrap';
  let soundOn=store.get('sound',true)===true;
  let calm=store.get('calm',false)===true;
  let best=Number(store.get('best',0)) || 0;
  let goal=10, g, flight, second, cueUntil=0, readyToReplay=0;
  let pausedMotion=[], completed;
  const ring=(kind)=>sound(kind,soundOn,g?.streak);
  const inputName=()=>name.value.trim().slice(0,16);
  const stream=GAME.drops.live && GAME.drops.nameBox;
  $('watch').href=GAME.streamUrl;
  $('tagBtn').hidden=$('nameArea').hidden=!stream;
  $('pips').replaceChildren(...Array.from({length:BONUS},()=>document.createElement('i')));
  const bonusTip=document.createElement('span');
  bonusTip.textContent='5 in a row = +1';
  bonusTip.style.fontSize='clamp(13px,1.85dvh,17px)';
  $('calm').after(bonusTip);

  function resize() {
    const l=positions(field.clientWidth,field.clientHeight);
    if(!l.w || !l.h) return;
    for(const [key,v] of Object.entries({center:l.center,plane:l.width,santa:l.santa,floor:l.floor,box:l.box,hx:l.hatchX,hy:l.hatchY}))
      field.style.setProperty('--'+key,v+'px');
    paintField($('field'),l);
    snow(l);
    station.resize(l);
  }
  function lookup() {
    const now=Date.now();
    if(flight && now<flight.startMs && now>=flight.startMs-board.config.departures.everySeconds*1000) return;
    flight=board.at(now);
    text('flight',flight.flight);
    text('city',flight.city.split(',')[0]);
    text('local',localClock(flight.liftoffMs));
    $('route').setAttribute('aria-label',flight.flight+' to '+flight.city+' at '+localClock(flight.liftoffMs)+' your time');
  }
  function cue(message=instruction,tone='',ms=0) {
    text('cue',message);
    $('cue').dataset.tone=tone;
    cueUntil=ms ? performance.now()+ms : 0;
  }
  function clock() {
    const n=Math.ceil(g.remaining/1000);
    if(n===second) return;
    second=n;
    text('seconds',g.calm?'∞':'0:'+String(n).padStart(2,'0'));
    text('timerTitle',g.calm?'Calm':'Time');
    $('timer').classList.toggle('urgent',!g.calm && n<=5);
    if(!g.calm && n>0 && n<=5) ring('alert');
  }
  function hud() {
    clock();
    text('loaded',g.loaded); text('quota',g.goal);
    text('streak',g.streak);
    $('cargo').classList.toggle('met',g.loaded>=g.goal);
    $('fill').style.transform='scaleX('+Math.min(1,g.loaded/g.goal)+')';
    const lit=g.streak ? (g.streak-1)%BONUS+1 : 0;
    [...$('pips').children].forEach((el,index)=>el.classList.toggle('hot',index<lit));
    $('sound').setAttribute('aria-pressed',soundOn);
    $('calm').setAttribute('aria-pressed',calm);
    $('calm').hidden=g.phase==='active';
    $('creditsLink').hidden=g.phase!=='ready';
    bonusTip.hidden=!$('calm').hidden;
    text('tagText',inputName()?'Edit name':'Add your name');
  }
  function announce(prefix='') {
    text('announce',prefix+g.loaded+' of '+g.goal+' loaded. Match the '+patterns[g.queue[0]]+' with '+(g.queue[0]+1)+'.');
  }
  let shareText='';
  $('share').onclick=async()=>{
    try {
      if(navigator.share) await navigator.share({text:shareText});
      else if(navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText); text('share','Copied');
        setTimeout(()=>text('share','Share'),1500);
      } else throw new Error('no share or clipboard');
    } catch(err) {
      if(err?.name==='AbortError')return;
      text('shareOut',shareText); $('shareOut').hidden=false;
    }
  };
  function prepare() {
    g=newRound({calm,goal});
    second=null;
    lookup(); hud(); station.reset(g.queue);
    station.hint(g.queue[0]); cue(); announce();
    field.dataset.phase='ready';
    name.setAttribute('aria-label','Optional first name for this round');
  }
  function closePanel() {
    if(sheet.open) sheet.close();
    document.activeElement?.blur();
    for(const animation of pausedMotion) if(animation.playState==='paused') animation.play();
    pausedMotion=[];
  }
  function showPanel(page) {
    const end=page==='end', signing=page==='sign';
    sheet.dataset.page=page;
    $('break').hidden=signing||end;
    $('result').hidden=!end;
    $('saveTag').hidden=!signing;
    $('watch').hidden=signing;
    $('endEarly').hidden=g.beforePause==='ready';
    text('nameLabel',end?(inputName()?'Your gift tag (kept)':'Sign your next present'):'Sign your present');
    if(!end) {
      text('stamp',flight.flight+' · '+flight.city.split(',')[0]);
      text('sheetTitle',signing?'Your gift tag':'Dock paused');
      text('instructions','Match the box symbol to wrap and load '+g.goal+' presents'+(g.calm?'.':' in 25 seconds.')+' Five matches in a row add a gold present.');
      if(!mobile) text('instructions',$('instructions').textContent+' Use 1, 2, 3 or A, S, D.');
    }
    sheet.showModal();
    sheet.scrollTop=0;
    (signing?name:end?$('again'):$('resume')).focus({preventScroll:true});
  }
  function showPause(page='pause') {
    if(!pause(g,performance.now())) {
      if(g.phase==='ended' && field.dataset.phase!=='ended') settle();
      return;
    }
    field.dataset.phase='paused';
    pausedMotion=field.getAnimations?.({subtree:true}) || [];
    pausedMotion.forEach(a=>a.pause());
    showPanel(page);
    ring(page==='pause'?'back':'tag');
  }
  function back() {
    if(g.phase!=='paused' || document.hidden) return;
    closePanel();
    resume(g,performance.now());
    field.dataset.phase=g.phase;
    lookup(); hud(); ring('click');
  }
  function settle() {
    if(completed===g) return;
    const manual=g.phase==='paused';
    if(manual)finish(g);
    if(g.phase!=='ended')return;
    completed=g;
    closePanel();
    field.dataset.phase='ended';
    lookup(); hud(); station.hint(-1);
    const f=flight, current=g;
    const typed=stream ? inputName() : '';
    const response=report(g,f,typed);
    store.set('name',typed);text('tagText',typed?'Edit name':'Add your name');
    name.setAttribute('aria-label','Optional first name for the next round');
    const record=!calm && g.loaded>best;
    if(record) {best=g.loaded; store.set('best',best);}
    if(!calm)goal=nextGoal(g);
    text('stamp',g.won?'Goal reached':'Goal missed');
    text('sheetTitle',g.won?'Cleared for takeoff!':g.loaded?'Short by '+(g.goal-g.loaded):'No presents loaded');
    text('reason',g.won ? (g.calm ? 'All '+g.goal+' packed in calm mode' : 'Next round, try for '+goal+' presents.') :
      'You loaded '+g.loaded+' of '+g.goal+' presents.');
    text('aboard',plural(g.loaded)+(g.loaded===1?' flies':' fly')+' on '+f.flight);
    text('takeoff',f.city+'\nLiftoff at '+localClock(f.liftoffMs)+' your time');
    text('record',calm?'Longest streak '+g.bestStreak:(record?'New best! ':'Best ')+best+'   ·   Longest streak '+g.bestStreak);
    $('report').hidden=true; $('shareOut').hidden=true;
    $('share').hidden=!g.loaded;
    shareText='I loaded '+plural(g.loaded)+' on '+f.flight+' to '+f.city.split(',')[0]+' at the North Pole Loading Dock. '+GAME.shareUrl;
    ring(g.won?'win':'short');
    response.then(data=>{
      if(current!==g || !data || data.flight!==f.flight || !Number.isInteger(data.total) || data.total<0) return;
      // the server keeps one common first name; say which, or why none, never drop a typed name silently
      const tag=!(data.drop && typed) ? '' : data.name ? 'Gift tag saved as '+data.name+'. ' :
        'Name not shown: try another first name, letters only. ';
      text('report',tag+f.flight+' total: '+plural(data.total));
      $('report').hidden=false;
    }).catch(()=>{});
    const delay=manual||reduced?0:620;
    readyToReplay=performance.now()+delay+280;
    setTimeout(()=>{if(current===g)showPanel('end');},delay);
  }
  function action(i) {
    const result=choose(g,i,performance.now());
    if(!result)return;
    if(result.kind==='expired'){settle();return;}
    station.hit(i,result.kind==='load');
    if(result.kind==='miss') {
      ring('miss');
      station.hint(result.correct);
      cue('Try the '+patterns[result.correct],'bad');
      hud(); announce('Try again. ');return;
    }
    field.dataset.phase=g.phase;
    hud();
    station.load(result,g.queue);
    station.hint(g.loaded<2?g.queue[0]:-1);
    const bonus=result.added===2;
    if(result.cleared)cue(g.calm?'All aboard!':'Goal met! Keep loading','bonus',1400);
    else if(bonus)cue('Gold bonus! +2','bonus',900);
    else if(g.loaded===1)cue('Loaded! Match the next','bonus',900);
    else if(g.streak%BONUS===4)cue('One more for a bonus!','bonus',900);
    else cue();
    ring(result.cleared?'cheer':bonus?'bonus':'load');
    announce(bonus?'Bonus! ':'');
    if(g.phase==='ended')settle();
  }
  station.buttons.forEach((button,i)=>button.onclick=()=>action(i));
  $('pause').onclick=()=>showPause();
  $('tagBtn').onclick=()=>showPause('sign');
  $('resume').onclick=$('saveTag').onclick=back;
  $('endEarly').onclick=settle;
  $('again').onclick=()=>{
    if(g.phase!=='ended'||performance.now()<readyToReplay)return;
    closePanel(); prepare(); ring('click');
  };
  $('sound').onclick=()=>{
    soundOn=!soundOn; store.set('sound',soundOn); ring('click'); hud();
  };
  $('calm').onclick=()=>{
    if(g.phase!=='ready')return;
    calm=!calm; store.set('calm',calm); prepare(); ring('tag');
  };
  sheet.oncancel=e=>{e.preventDefault(); back();};
  name.onkeydown=e=>{
    if(e.key==='Enter') {
      e.preventDefault();
      if(g.phase==='ended')$('again').click();
      else back();
    }
  };
  addEventListener('keydown',e=>{
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.target===name)return;
    const key=e.key;
    if(key==='Escape'||key.toLowerCase()==='p') {
      e.preventDefault();
      if(g.phase==='paused')back();else if(g.phase!=='ended')showPause();
      return;
    }
    const i=keyIndex(key);
    if(i!==-1 && !sheet.open) {e.preventDefault();action(i);}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && ['active','ready'].includes(g.phase))showPause();
  });
  // A sustained slow frame cadence freezes decorative loops. Keep the
  // launch, matching feedback, score and real-time clock responsive.
  let sampleStart=0, samples=0;
  function checkCadence(t) {
    if(reduced || field.classList.contains('light'))return;
    if(g.phase!=='active') {sampleStart=0;samples=0;return;}
    if(!sampleStart) {sampleStart=t;return;}
    samples++;
    if(t-sampleStart<1050)return;
    if(samples*1000/(t-sampleStart)<33){
      field.classList.add('light');
      station.simplify();
    }
    sampleStart=t;samples=0;
  }
  function frame(t) {
    checkCadence(t);
    if(g.phase==='ready'||g.phase==='active') {
      if(tick(g,performance.now()))settle();
      else {
        lookup(); clock();
        if(cueUntil && t>cueUntil)cue();
      }
    }
    requestAnimationFrame(frame);
  }
  await Promise.all(['plane','santa','mitten','prop'].map(id=>$(id).decode()));
  $('boot').remove();
  field.hidden=false;
  resize(); prepare();
  if('ResizeObserver' in window)new ResizeObserver(resize).observe(field);
  else addEventListener('resize',resize);
  requestAnimationFrame(frame);
}
