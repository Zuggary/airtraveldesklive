// Small celesta with a soft, slightly detuned overtone. All cues start locally.
export function instrument() {
  let ctx, master;
  const voices = {
    click:[450], tag:[587,880], back:[659,523],
    miss:[311,207], alert:[880], bonus:[784,988,1175,1568],
    win:[523,659,784,1047,1319,1568], short:[659,587,523],
    cheer:[784,1047,1319]
  };
  function unlock(){
    try {
      if(!ctx) {
        ctx=new AudioContext();
        master=ctx.createGain();
        master.gain.value=.64;
        master.connect(ctx.destination);
      }
      if(ctx.state==='suspended') ctx.resume().catch(()=>{});
    }catch{ /* Sound may be blocked. */ }
  }
  function cue(kind, enabled, streak=0) {
    const vibration={load:11,bonus:[14,32,15],miss:[22,30,20],win:[20,45,24],short:24,cheer:18};
    try { if(kind!=='alert') navigator.vibrate?.(vibration[kind] || 7); } catch {}
    if(!enabled) {
      if(master) master.gain.value=0;
      return;
    }
    unlock();
    if(!master) return;
    master.gain.value=.64;
    const pitch=[523.25,587.33,659.25,783.99,880][Math.max(0,streak-1)%5];
    const tones=voices[kind] || [pitch,pitch*1.5];
    const gap=kind==='win' || kind==='short' ? .103 : .06;
    tones.forEach((hz,n)=>{
      const t=ctx.currentTime+n*gap;
      const decay=kind==='click'||kind==='alert' ? .1 : kind==='win' ? .58 : .27;
      for(const partial of [1,2.006,3.96]) {
        const oscillator=ctx.createOscillator(), gain=ctx.createGain();
        oscillator.type=kind==='miss' ? 'triangle' : 'sine';
        oscillator.frequency.value=hz*partial;
        const max=(kind==='alert' ? .065 : .136)/(partial*partial);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(max,t+.008);
        gain.gain.exponentialRampToValueAtTime(.0001,t+decay);
        oscillator.connect(gain).connect(master);
        oscillator.start(t); oscillator.stop(t+decay+.02);
      }
    });
  }
  return cue;
}
