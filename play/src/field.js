// Paint the scenery once per resize. Only the small flurries layer runs per frame.
const tau = 2 * Math.PI;
const sine = Math.sin;
function seeded(seed) {
  return () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
}
export function positions(w, h) {
  const narrow = w < 780;
  const floor = h * (narrow ? .477 : .489);
  const width = Math.min(w * .835, h * (narrow ? .55 : .695));
  const center = w / 2 + width * .067;
  const santa = Math.min(w * .272, h * .215);
  const box = Math.min(w * .365, h * .196);
  return {w, h, floor, width, center, santa, box, narrow, belt:h * .61, edge:h * .703,
    hatchX:center - width * .07, hatchY:floor - width * .206};
}

function prepare(canvas, w, h, max) {
  const dpr = Math.min(max, devicePixelRatio || 1, 3200 / w);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width/w, canvas.height/h);
  return ctx;
}

export function paintField(canvas, layout) {
  const {w,h,center,width,floor,belt,edge,narrow} = layout;
  const c = prepare(canvas,w,h,2);
  const rnd = seeded(9920);
  const u = h/820;
  const horizon = floor - .066*h;
  const line = (points, color, thickness = 1) => {
    c.beginPath();
    points.forEach(([x,y],i)=> i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.strokeStyle = color; c.lineWidth = thickness; c.stroke();
  };
  const poly = (color, ...points) => {
    c.beginPath();
    points.forEach(([x,y],i)=> i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.closePath(); c.fillStyle=color; c.fill();
  };
  const rect = (x,y,width,height,color) => {
    c.fillStyle=color; c.fillRect(x,y,width,height);
  };
  const oval = (x,y,rx,ry,color) => {
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); c.fillStyle=color; c.fill();
  };
  function glow(x,y,r,rgb,power=1) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+power+')');
    g.addColorStop(.25,'rgba('+rgb+','+power*.48+')');
    g.addColorStop(1,'rgba('+rgb+',0)');
    rect(x-r,y-r,r*2,r*2,g);
  }
  function gradient(y,end,...colors) {
    const g=c.createLinearGradient(0,y,0,end);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function transformed(x,y,s,fn) {
    c.save(); c.translate(x,y); c.scale(s,s); fn(); c.restore();
  }
  function star(x,y,r,fill) {
    const pts=[];
    for (let i=0;i<10;i++) {
      const a=i*tau/10, k=i%2 ? .47 : 1;
      pts.push([x+sine(a)*r*k,y-Math.cos(a)*r*k]);
    }
    poly(fill,...pts);
  }
  c.lineCap='round'; c.lineJoin='round';
  // Layers of green aurora over twilight.
  rect(0,0,w,h,gradient(0,horizon,'#090f32','#112762','#2158a0','#8c7eb6','#ffab91'));
  for (let l=0;l<3;l++) {
    const yAt=x => (h*(.181+.064*l)+h*.043*sine(7*x/w+l*.48)+h*.022*sine(12*x/w+2.8+l*.3)-x*.025);
    const band = l===1?'93,255,217':'75,176,255';
    for(let x=-h*.12;x<w+h*.12;x+=2) {
      const y=yAt(x);
      const height=h*(.12+.053*sine(8*x/w+1.4)+rnd()*.009);
      const a=(.125+.073*sine(x/w*10+1.1)+.007*rnd())*(l===1?1:.66);
      const g=c.createLinearGradient(x+height*.35,y-height,x,y+height*.32);
      g.addColorStop(0,'rgba('+band+',0)');
      g.addColorStop(.65,'rgba('+band+','+a+')');
      g.addColorStop(1,'rgba('+band+',0)');
      poly(g,[x+height*.35,y-height],[x+height*.35+9,y-height],[x+9,y+height*.32],[x,y+height*.32]);
    }
  }
  for(let i=0;i<w*.23;i++) {
    const x=rnd()*w, y=rnd()*horizon*.94, b=rnd();
    oval(x,y,b*1.22+.24,b*1.22+.24,'rgba(250,255,249,'+(.23+rnd()*.72)+')');
    if (i%12===0) {
      const a=3+rnd()*4;
      glow(x,y,a*2.5,'219,233,255',.4);
      poly('#fffddb',[x-a*.65,y],[x-1,y-1],[x,y-a],[x+1,y-1],[x+a*.65,y],[x+1,y+1],[x,y+a],[x-1,y+1]);
    }
  }
  const moonR = Math.min(h*.037,w*.046), mx=w*(narrow?.122:w<h*1.32?.1:.208), my=h*(narrow?.221:.172);
  glow(mx,my,moonR*3.75,'255,231,149',.48);
  c.beginPath();
  c.arc(mx,my,moonR,.43,4.53);
  c.bezierCurveTo(mx-moonR*.54,my-.2*moonR,mx+.4*moonR,my+.61*moonR,mx+.91*moonR,my+.42*moonR);
  c.fillStyle='#fff7cc'; c.fill();
  // Broken ridgelines and snowfields.
  for(let row=0;row<2;row++) {
    let x=-40;
    while (x<w) {
      const span=(110+rnd()*180)*u;
      const px=x+span*.49,py=horizon-(row ? 28+rnd()*49 : 62+rnd()*55)*u;
      const by=horizon+5;
      const s=by-py;
      poly(row?'#3e5791':'#6876b0',[x,by],[x+span*.27,py+s*.47],[px,py],[px+span*.2,py+s*.26],[x+span,by]);
      poly(row?'#253f78':'#545e9b',[px,py],[px+span*.2,py+s*.26],[x+span,by],[px+span*.06,by],[px+span*.12,py+s*.66]);
      poly(row?'#9baee1':'#f2d9ea',[x+span*.18,py+s*.68],[px,py],[px+span*.2,py+s*.26],[px+.34*span,py+s*.63],[px+.11*span,py+s*.27],[px+span*.05,py+s*.47],[px,py+s*.22],[px-.16*span,py+s*.59],[px-.145*span,py+s*.43]);
      x+=span*.69;
    }
  }
  function fir(x,y,s,near=false,lights=false) {
    transformed(x,y,s,()=>{
      rect(-3,-19,6,22,'#172a52');
      for(let i=3;i>=0;i--) {
        const span=13+i*5, top=-102+i*18, base=top+37+i*3;
        poly(near?'#0e3047':'#1c3763',[0,top],[span,base-5],[span*.7,base-6],[span*.84,base],[0,base-5],[-span*.72,base+1],[-span*.6,base-5],[-span,base-3]);
        if (near) {
          poly('#305e7c',[0,top],[-span*.3,base-14],[-span*.7,base-7],[-span*.52,base-13],[-span,base-4]);
          poly('#cce8ff',[0,top-4],[span*.75,base-12],[span*.38,base-15],[span*.09,base-10],[-span*.3,base-15],[-span*.8,base-9]);
          if(lights) for(let j=-2;j<3;j++) {
            const xx=j*span*.32, yy=base-5-Math.abs(j)*2+rnd()*2;
            const rgb=['255,184,60','255,95,60','81,255,220'][(j+i+3)%3];
            glow(xx,yy,8,rgb,.95); oval(xx,yy,1.45,1.45,'#fffec2');
          }
        }
      }
      if(lights) {glow(0,-103,19,'255,175,42');star(0,-103,8,'#fff28b');}
    });
  }
  for(let x=0;x<w;x+=5+rnd()*8) fir(x,horizon+5,(.11+rnd()*.34)*u);
  rect(0,horizon,w,belt-horizon,gradient(horizon,belt,'#a9c5ed','#5977b4','#a6c6ed','#e0efff'));
  rect(0,horizon+u*13,w,u*27,'#455b91');
  for(let x=0;x<w;x+=54*u) rect(x,horizon+u*26,26*u,1.8*u,'#afc7f5');
  for(let i=0;i<w*.23;i++){
    const x=rnd()*w,y=horizon+rnd()*(belt-horizon);
    oval(x,y,(2+25*rnd())*u,rnd()*2*u,'#eafcff40');
  }
  function cottage(x,y,s) {
    transformed(x,y,s,()=>{
      rect(-33,-32,66,32,'#482f52');
      rect(13,-52,7,21,'#482f52');
      rect(12,-54,10,3,'#cbeaff');
      poly('#61394e',[-35,-31],[0,-61],[35,-31]);
      for (let j=-2;j<=2;j++) {
        rect(j*12-3,-23,6,13,'#ffc365');
        rect(j*12-3,-18,6,1,'#b94a3e');
        glow(j*12,-15,14,'255,162,50',.45);
      }
      line([[-39,-30],[0,-63],[39,-30]],'#cedffe',8);
      oval(0,-40,5,5,'#ffeaa2'); glow(0,-39,18,'255,135,47');
      for(let j=-4;j<=4;j++) oval(j*8,-60+Math.abs(j)*7,1.5,1.5,'#fff6ac');
    });
  }
  for(let x=5;x<w;x+=(48+rnd()*56)*u) cottage(x,horizon+4,(.31+.39*rnd())*u);
  // Control tower with illuminated cab, balcony, stripes and beacon.
  transformed(w*(narrow?.908:.84),horizon+11*u,Math.min(u,w/530),()=>{
    rect(-14,-97,28,97,gradient(-97,0,'#6a577d','#c5c8eb'));
    for (let y=-80;y<-8;y+=31) poly('#c84052',[-14,y],[14,y-10],[14,y+5],[-14,y+15]);
    rect(5,-87,9,87,'#16235a66');
    rect(-27,-99,54,9,'#24335c');
    poly('#192c50',[-22,-98],[-32,-130],[32,-130],[22,-98]);
    poly('#ffb746',[-19,-103],[-26,-124],[26,-124],[19,-103]);
    for(let x=-14;x<=14;x+=14) line([[x,-124],[x*.79,-102]],'#4f3958',3);
    glow(0,-111,43,'255,168,37',.55);
    rect(-34,-134,68,6,'#dbf2ff');
    poly('#25345a',[-30,-134],[0,-145],[30,-134]);
    rect(-2,-168,4,29,'#15274a');
    glow(0,-168,16,'255,36,45'); oval(0,-168,4,4,'#ff7670');
    rect(-21,-93,42,4,'#f7ecde');
  });
  for(const mirror of [false,true]) {
    c.save();
    if(mirror){c.translate(w,0);c.scale(-1,1);}
    const size = Math.min(u,w/750);
    fir(8,horizon+19*u,1.63*size,true,true);
    fir(59*size,horizon+11*u,1.1*size,true);
    if (!narrow) {
      cottage(w*.144,horizon+13*u,u*.92);
      fir(w*.196,horizon+22*u,u*.7,true,true);
      fir(w*.24,horizon+15*u,u*.64,true);
    }
    c.restore();
  }
  function drift(y,base,tint,amp) {
    const pts=[];
    for(let x=-5;x<w+16;x+=8) pts.push([x,y+(sine(x*.025)+sine(x*.058)*.23)*amp]);
    poly(tint,...pts,[w+12,base],[-10,base]);
  }
  drift(horizon+7*u,horizon+14*u,'#d7eeff',2*u);
  drift(horizon+39*u,horizon+46*u,'#b8dafa',3*u);
  for(let x=10*u;x<w;x+=56*u){
    const y=horizon+39*u;
    rect(x-1.5*u,y-7*u,3*u,8*u,'#2a345b'); glow(x,y-7*u,13*u,'255,146,44'); oval(x,y-7*u,3*u,2*u,'#fff8b0');
    oval(x,y+8*u,3*u,6*u,'#ffcf8955');
  }
  // Taxiway curves, painted center line and tiny footprints.
  line([[center-138*u,floor],[center-170*u,floor+27*u],[center-310*u,belt]],'#6887b5',5*u);
  line([[center-138*u,floor],[center-170*u,floor+27*u],[center-310*u,belt]],'#ffdc79',2*u);
  for(let i=0;i<14;i++){
    const x=center-width*.19-i*12*u,y=floor+(i%2*6+i*3)*u;
    oval(x,y,5*u,2*u,'#4157906b');
  }
  drift(belt-20*u,belt+1,'#f2faff',6*u);
  drift(belt-14*u,belt+1,'#bdd9f8',5*u);
  if(w>760 && w>h*1.25) {
    // Candy-striped boundary posts.
    for(const x of [w*.072,w*.928]) {
      transformed(x,belt-18*u,u,()=>{
        oval(0,0,25,5,'#7593cb');
        rect(-8,-108,16,109,'#fff7d7');
        for(let y=-94;y<-10;y+=24)poly('#ec4143',[-8,y],[8,y-11],[8,y+1],[-8,y+12]);
        rect(4,-108,4,107,'#35235548');
        oval(0,-109,12,12,'#fdb134');glow(0,-109,32,'255,170,52');oval(-2,-113,6,5,'#fff7bc');
      });
    }
  }
  // Rubber conveyor, metal lip and rollers.
  rect(0,belt,w,edge-belt+2,'#122340');
  rect(0,belt+2,w,5*u,'#7b9cb6');
  const lip=edge-29*u;
  rect(0,belt+8*u,w,lip-belt-8*u,gradient(belt,lip,'#1c304b','#4b6882','#263953'));
  for(let i=-Math.ceil(w/(160*u));i<=Math.ceil(w/(160*u));i++) {
    const x=w/2+i*80*u, top=w/2+i*72*u;
    line([[top,belt+9*u],[x,lip]],'#182c46',3*u);
    line([[top+3*u,belt+9*u],[x+3*u,lip]],'#91aeca60',1.5*u);
  }
  rect(0,lip,w,30*u,gradient(lip,edge,'#94b9cf','#405570','#1b2c46','#172743'));
  rect(0,lip+4*u,w,19*u,'#0a1730');
  for(let x=w/2-Math.ceil(w/(64*u))*32*u;x<w+20*u;x+=32*u){
    const y=lip+13.5*u;
    oval(x,y,11*u,10.5*u,gradient(y-12*u,y+12*u,'#9cb3c4','#304468','#162645'));
    oval(x,y,5*u,5*u,'#132342');oval(x,y,3*u,3*u,'#69859b');
  }
  // Varnished wood control desk.
  rect(0,edge,w,h-edge,gradient(edge,h,'#753835','#542731','#281627'));
  for(let i=0;i<150;i++){
    const x=rnd()*w, y=edge+rnd()*(h-edge);
    oval(x,y,rnd()*w*.14,1.5*rnd(),rnd()>.5?'#140c231f':'#ffb0590e');
  }
  for(let y=edge+6*u;y<h;y+=57*u) {
    rect(0,y,w,2.5*u,'#28162b99');rect(0,y+3*u,w,1.3*u,'#ffb4572b');
  }
  rect(0,edge-4*u,w,9*u,gradient(edge-4*u,edge+5*u,'#ffcd75','#c57e37','#833828'));
  // Evergreen sprays frame the work surface.
  for(const side of [0,1]) {
    c.save(); if(side){c.translate(w,0);c.scale(-1,1);}
    const k=Math.min(u,w/880);
    for(let j=0;j<5;j++) {
      const x=-22*k,y=h-(j*24-13)*k, run=(198-j*32)*k, rise=(11+j*24)*k;
      line([[x,y],[x+run,y-rise]],'#482638',5);
      for(let i=0;i<85;i++) {
        const t=rnd(), px=x+t*run,py=y-t*rise;
        const dx=(12+26*rnd())*k,dy=-rise/run*dx*.4+(rnd()-.55)*56*k;
        line([[px,py],[px+dx,py+dy]],['#092439','#114048','#185557','#26655a','#2d7965'][i%5],2.8*k);
      }
    }
    for(const [x,y] of [[39,99],[94,35],[140,19],[20,174]]){
      for(let i=0;i<3;i++){
        const a=(x+Math.cos(i*2)*9)*k,b=h-(y+sine(i*2)*9)*k;
        oval(a,b,8*k,8*k,'#a9213b');oval(a-1,b-2,6*k,6*k,'#ec3940');oval(a-3*k,b-4*k,2*k,2*k,'#ffb475');
      }
    }
    c.restore();
  }
  // Warm overhead bulbs, strung from the hangar roof.
  const sag=narrow?11:23;
  for(let side=0;side<2;side++) {
    c.save(); if(side){c.translate(w,0);c.scale(-1,1);}
    const span=w*.5, cord=x=>-18+sag*sine(Math.PI*x/span)+.6*sag;
    const pts=[];
    for(let x=0;x<=span;x+=4) pts.push([x,cord(x)]);
    line(pts,'#09172d',3);
    for(let x=13,i=side;x<span;x+=narrow?35:46,i++){
      const y=cord(x)+6;
      rect(x-2,y-7,4,9,'#262139');
      const rgb=['255,162,37','255,71,62','77,255,214','255,204,92'][i%4];
      glow(x,y+4,20,rgb,.74);
      oval(x,y+4,4,6,'rgb('+rgb+')');
      oval(x-1,y+4,2.2,3.5,'#fff6c4');
    }
    c.restore();
  }
}

// Repeat each small snowfield vertically. The compositor moves two cached
// surfaces, so frame cost does not scale with flake count.
export function snowfall(layer) {
  return function resize({w,h}) {
    const period=h*.35, rnd=seeded(2026);
    [...layer.children].forEach((canvas,i)=>{
      const c=prepare(canvas,w,period*3,1);
      c.fillStyle='#fff';
      const count=Math.round(Math.min(48,w*.046));
      for(let n=0;n<count;n++) {
        const x=rnd()*w,y=rnd()*period,r=.5+rnd()*(i?1.7:1);
        c.globalAlpha=.24+rnd()*.6;
        for(let j=-1;j<=3;j++) {
          c.beginPath();c.arc(x,y+period*j,r,0,tau);c.fill();
        }
      }
    });
  };
}
