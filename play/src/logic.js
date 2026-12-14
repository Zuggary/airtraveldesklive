export const DURATION = 25_000;
export const CAP = 60;
export const BONUS = 5;
export const patterns = ['snowflake','star','tree'];

export function newRound({calm=false, goal=10, random=Math.random}={}) {
  const round = {
    calm, goal:calm ? 10 : goal, loaded:0, streak:0, bestStreak:0,
    remaining:DURATION, since:null, phase:'ready', beforePause:null,
    queue:[1,random()<.5 ? 0 : 2], random, mistakes:0
  };
  while(round.queue.length<6) replenish(round);
  return round;
}
function replenish(g) {
  // Avoid runs of identical labels but occasionally reward a double tap.
  const last = g.queue.at(-1);
  let next = Math.floor(g.random()*3);
  if(next===last && (g.queue.at(-2)===last || g.random()<.6))
    next=(next+1+Number(g.random()<.5))%3;
  g.queue.push(next);
}

export function finish(g) {
  if(g.phase==='ended') return false;
  g.phase='ended';
  g.won=g.loaded>=g.goal;
  return true;
}
export function tick(g,now) {
  if(g.phase!=='active' || g.calm) return false;
  g.remaining=Math.max(0,g.remaining-Math.max(0,now-g.since));
  g.since=now;
  return g.remaining===0 && finish(g);
}
export function pause(g,now) {
  if(!['active','ready'].includes(g.phase) || tick(g,now)) return false;
  g.beforePause=g.phase;
  g.phase='paused';
  return true;
}
export function resume(g,now) {
  if(g.phase!=='paused') return;
  g.phase=g.beforePause;
  g.since=now;
}
export function choose(g,choice,now) {
  if(!['active','ready'].includes(g.phase) || !patterns[choice]) return null;
  if(tick(g,now)) return {kind:'expired'};
  const correct=g.queue[0];
  if(choice!==correct) {
    g.streak=0;
    g.mistakes++;
    return {kind:'miss',correct};
  }
  g.phase='active';
  g.since=now;
  g.queue.shift();
  replenish(g);
  g.streak++;
  g.bestStreak=Math.max(g.bestStreak,g.streak);
  const added=Math.min((g.calm ? g.goal : CAP)-g.loaded,g.streak%BONUS===0 ? 2 : 1);
  g.loaded+=added;
  const cleared=g.loaded>=g.goal && g.loaded-added<g.goal;
  if(g.loaded>=CAP || (g.calm && cleared)) finish(g);
  return {kind:'load',choice,added,cleared};
}
export function nextGoal(g) {
  return g.won && !g.calm ? Math.min(36,Math.max(g.goal+3,g.loaded+1)) : g.goal;
}
export function keyIndex(key) {
  return ['1a','2s','3d'].findIndex(keys=>key.length===1 && keys.includes(key.toLowerCase()));
}

// Reserve a completed round synchronously, even if the request is still pending.
export function makeReporter(counter) {
  const reported=new WeakSet();
  return (g,f,name='')=>{
    if(g.phase!=='ended' || reported.has(g) || !g.loaded) return Promise.resolve(null);
    reported.add(g);
    return counter.report({flight:f.flight,startMs:f.startMs,count:g.loaded,name});
  };
}
