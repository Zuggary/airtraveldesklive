import {runwayToWorld,runwayPoint,fieldLayout} from './field-layout.js';

export const planeSeconds = 170;
export const departureDefaults = {
  everySeconds:600, offsetSeconds:300, variants:['plane'], lineLeadSeconds:6,
  plane:{file:'assets/models/skiplane.glb',fitHeight:2.6,paint:{body:'#efe6d2',accent:'#1f6b4a'}}
};
const baseMarks = {touchdown:26, stop:66, load:82, door:95, roll:130, liftoff:142};
// Tree 3c de-ice (laneFA81, Sun 6 Dec; style research/AN840/tree3-style.md s8): crews spray after the doors close
// and the loading kit has pulled away. With departures.deice on (set by the deIce module), the cart, tractor,
// parcels and door run on this warped clock: tow 55-77 s, load 77-84 s, door shut 85 s, kit pulling away from 85 s,
// so the cart is clear of the plane before the spray at 89 s. Off = the old timeline, unchanged.
// The deIce module switches the kit clock here: the frozen-still path hands the sampler a copy of the departures
// settings, so a flag set on requests.departures.settings after mount never reaches it.
let deiceClock=false;
export function setDeiceClock(on){deiceClock=!!on;}
export const kitWarp=[[0,0],[55,55],[77,82],[85,95],[96.5,106.5],[125,125]];
export function kitTime(s){
  if(s<=0)return s;
  for(let i=1;i<kitWarp.length;i++){
    const [a,oa]=kitWarp[i-1],[b,ob]=kitWarp[i];
    if(s<=b)return oa+(ob-oa)*(s-a)/(b-a);
  }
  return s;
}
const rad = Math.PI/180;
const clamp = x=>Math.max(0,Math.min(1,x));
const ease = x=>{const t=clamp(x);return t*t*t*(10+t*(-15+6*t));};
const blend = (a,b,u)=>a+(b-a)*u;
const mod = (n,d)=>((n%d)+d)%d;
const phase = (s,a,b)=>ease((s-a)/(b-a));
const indexAt = (ms,d)=>Math.floor((ms/1000-d.offsetSeconds)/d.everySeconds);
const startAt = (i,d)=>(i*d.everySeconds+d.offsetSeconds)*1000;
const variants={plane:{duration:planeSeconds,marks:baseMarks,stage,aircraft:planePose,vehicles}};
const keyAt=(i,d)=>d.variants[mod(i,d.variants.length)];
const known=(i,d)=>Object.hasOwn(variants,keyAt(i,d));
function scheduled(i,d){
  const key=keyAt(i,d),variant=variants[key],startMs=startAt(i,d);
  return {key,index:i,startMs,endMs:startMs+variant.duration*1000,
    marks:{...variant.marks,line:variant.marks.roll-d.lineLeadSeconds}};
}
function stage(s){
  if(s<26)return 'approach';
  if(s<44)return 'rollout';
  if(s<66)return 'taxiIn';
  if(s<95)return 'load';
  if(s<127)return 'taxiOut';
  if(s<130)return 'runup';
  return s<142?'takeoff':'climb';
}
export function departureAt(ms,config){
  const d=config.departures;
  if(!d || config.effects?.departures===false)return null;
  const i=indexAt(ms,d),seconds=(ms-startAt(i,d))/1000;
  if(!known(i,d))return null;
  const variant=variants[keyAt(i,d)];
  return seconds<variant.duration?{...scheduled(i,d),seconds,stage:variant.stage(seconds)}:null;
}
function neighbor(i,d,step){
  for(let n=0;n<d.variants.length;n++,i+=step)if(known(i,d))return i;
  return null;
}
export function nextDeparture(ms,config){
  const d=config.departures;
  if(!d || config.effects?.departures===false)return null;
  const i=neighbor(indexAt(ms,d)+1,d,1);
  return i===null?null:scheduled(i,d);
}
export function departurePreview(params,frozen){
  const raw=params.get('departAt'),s=Number(raw);
  return frozen && params.get('depart')==='plane' && raw?.trim() && Number.isFinite(s) && s>=0 && s<planeSeconds?s:null;
}

// The model's nose is +Z. Each cubic shares a tangent with the next. Build an
// elapsed-time table once, limiting curvature speed before entering each turn.
const strip=z=>runwayToWorld(-1.45,z);
function taxiRoute(start,segments,duration,initialSpeed){
  const samples=[];
  let a=start,prior=null;
  for(const [b,c,d] of segments){
    for(let i=prior?1:0;i<=192;i++){
      const t=i/192,u=1-t;
      const axis=k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k];
      const derivative=k=>u*u*(b[k]-a[k])+2*u*t*(c[k]-b[k])+t*t*(d[k]-c[k]);
      let yaw=Math.atan2(derivative(0),derivative(1));
      if(prior)yaw=prior.yaw+mod(yaw-prior.yaw+Math.PI,2*Math.PI)-Math.PI;
      const x=axis(0),z=axis(1),ds=prior?Math.hypot(x-prior.x,z-prior.z):0;
      const speed=prior?Math.min(6.5,.414*ds/Math.max(1e-9,Math.abs(yaw-prior.yaw))):initialSpeed;
      prior={x,z,yaw,ds,speed,time:0};samples.push(prior);
    }
    a=d;
  }
  samples.at(-1).speed=0;
  for(let i=samples.length-2;i>=0;i--){
    const p=samples[i],q=samples[i+1];
    p.speed=Math.min(p.speed,Math.sqrt(q.speed*q.speed+2*1.95*q.ds));
  }
  for(let i=1;i<samples.length;i++){
    const p=samples[i-1],q=samples[i];
    q.speed=Math.min(q.speed,Math.sqrt(p.speed*p.speed+2*1.95*q.ds));
    q.time=p.time+2*q.ds/(p.speed+q.speed);
  }
  const scale=samples.at(-1).time/duration;
  return {entrySpeed:samples[0].speed*scale,at(seconds){
    const t=Math.max(0,Math.min(duration,seconds))*scale;
    let lo=0,hi=samples.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(samples[mid].time<t)lo=mid;else hi=mid;}
    const p=samples[lo],q=samples[hi],dt=q.time-p.time,k=clamp((t-p.time)/dt);
    const u=2*(p.speed*k+(q.speed-p.speed)*integral(k))/(p.speed+q.speed);
    return {x:blend(p.x,q.x,u),z:blend(p.z,q.z,u),yaw:blend(p.yaw,q.yaw,u)};
  }};
}
const stand=[1.4,-12.55];
const inbound=taxiRoute(strip(-8),[
  [strip(-12.7),[-4.65,-14.15],[-2.65,-13.65]],
  [[-1.45,-13.35],[.2,-12.75],stand]
],22,.55);
const outbound=taxiRoute(stand,[
  [[4.4,-12.05],[4.8,-15.4],[1.8,-15.4]],
  [[-4,-15.4],runwayToWorld(-2.4,-13),runwayToWorld(-2.4,-8)],
  [runwayToWorld(-2.4,-3),runwayToWorld(-2.4,-1),runwayToWorld(-2.4,2)],
  [runwayToWorld(-2.4,4),strip(4),strip(2)]
],25,0);
const stripYaw=Math.PI-.185;
// Integral of smootherstep. This changes velocity smoothly without stopping at a join.
const integral=t=>t**4*(2.5+t*(-3+t));
function planePose(s){
  let x,z,yaw=stripYaw,above=0,bank=0,pitch=0;
  const slow=inbound.entrySpeed,landing=2*(2.4+8)/18-slow;
  if(s<44){
    const t=clamp((s-26)/18), lead=Math.max(0,26-s);
    const along=2.4+landing*lead+.035*lead*lead-18*(landing*t+(slow-landing)*integral(t));
    [x,z]=runwayToWorld(-1.45-.065*lead*lead,along);
    yaw-=Math.atan2(.13*lead,landing+.07*lead);
    bank=.16*phase(s,1,10)*(1-phase(s,17,26));
    above=.018*lead*lead;
    pitch=.085*phase(s,18,24)*(1-phase(s,24,26));
  }else if(s<102){
    ({x,z,yaw}=inbound.at(s-44));
  }else if(s<130){
    ({x,z,yaw}=outbound.at(s-102));
  }else{
    const t=clamp((s-130)/12),air=Math.max(0,s-142);
    const speed=6.4;
    [x,z]=strip(2-12*speed*integral(t)-speed*air-.09*air*air);
    x+=.038*air*air;
    yaw=stripYaw-Math.atan2(.076*air*Math.cos(.185),speed+.18*air+.076*air*Math.sin(.185));
    above=3.8*(air-2*Math.atan(air/2));
    bank=-.17*phase(s,142,153)*(1-.55*phase(s,156,170));
    pitch=.16*phase(s,141,146);
  }
  if(s>=130)yaw+=2*Math.PI;
  return {x,z,yaw,above,bank,pitch,ground:above===0,fade:1-phase(s,161,170),
    propAngle:6*s+6*72*integral(clamp((s-124)/6))+72*Math.max(0,s-130),
    landingLight:s<66 || s>=124,door:phase(s,74,82)*(1-phase(s,94,95))};
}

function anchored(root,x,y,z){
  const c=Math.cos(root.yaw),s=Math.sin(root.yaw);
  return [root.position[0]+c*x+s*z,root.position[1]+y,root.position[2]-s*x+c*z];
}
function site(entry,position,yaw){
  return entry?.position?{position:entry.position,yaw:entry.rotationY*rad,scale:entry.fitHeight}:
    {position,yaw,scale:1};
}
function mixPose(a,b,t){
  return {position:a.position.map((v,i)=>blend(v,b.position[i],t)),yaw:a.yaw+(mod(b.yaw-a.yaw+Math.PI,2*Math.PI)-Math.PI)*t};
}
// The tow ends west of the plane's tail, tug heading north, so the camera's sight line to the plane stays clear
// (laneXM 9:34, pickup at s=82). The cart stays about 6 m from the loading point.
const towLane=taxiRoute([-.55,9.65],[
  [[-2.15,8.72624],[-7.65,8.2],[-7.65,4.9]],
  [[-7.65,2.0],[-8.3,-1.9],[-6.4,-3.8]],
  [[-4.9,-5.3],[-4.4,-7.9],[-4.4,-9.4]]
],16,0);
const returnLegs=[[95,106.5,82,66],[106.5,109,55,50],[109,112,50,44],
  [112,115.4,44,39],[115.4,119.7,39,31.5],[119.7,125,31.5,20]];
function vehicles(s,config,height){
  if(config.departures?.deice||deiceClock)s=kitTime(s);
  const placed=config.models?.placed??[];
  const rest=(id,xyz,yaw)=>{
    const p=site(placed.find(e=>e.file.endsWith('/'+id+'.glb')),xyz,yaw);
    return {position:[p.position[0],height(p.position[0],p.position[2])+p.position[1],p.position[2]],yaw:p.yaw};
  };
  const tractor=rest('tractor',[.8,0,-2],35*rad),cart=rest('mailcart',[-.2,0,9.5],30*rad);
  const couple={position:anchored(cart,0,0,-2.04),yaw:cart.yaw};
  const gather={position:[-.55,0,9.65],yaw:Math.PI/3};
  // Approach the hitch along the west side of the sleigh, avoiding the parked skis.
  const north={position:[-2.4,0,-3.45],yaw:1.25};
  const west={position:[-7.55,0,-1.7],yaw:.8};
  const nose={position:[-7.55,0,7.95],yaw:.65};
  let tow=cart,engine=tractor;
  let time=s;
  if(s>=95 && s<125){
    // Return in reverse order, including the final uncoupling at the cart's mark.
    const [a,b,from,to]=returnLegs.find(leg=>s<leg[1]);
    time=blend(from,to,(s-a)/(b-a));
  }
  if(time>=20 && time<95){
    if(time<31.5)engine=mixPose(tractor,north,phase(time,20,31.5));
    else if(time<39)engine=mixPose(north,west,phase(time,31.5,39));
    else if(time<44)engine=mixPose(west,nose,phase(time,39,44));
    else if(time<50)engine=mixPose(nose,couple,phase(time,44,50));
    else{
      if(time<66)tow=mixPose(cart,gather,phase(time,50,55));
      else{
        const p=towLane.at(time-66);
        tow={position:[p.x,0,p.z],yaw:p.yaw+Math.PI};
      }
      engine={position:anchored(tow,0,0,-2.04),yaw:tow.yaw};
    }
    for(const v of [engine,tow])v.position[1]=height(v.position[0],v.position[2]);
  }
  engine.moving=engine!==tractor;tow.moving=tow!==cart;
  return {tractor:engine,cart:tow};
}

// Offline equivalent of the graded terrain, packed deck and instanced powder
// in ground.js and runway.js. The live host indexes its actual mesh triangles.
function terrainVertex(x,z){
  const across=Math.cos(.185)*(x+7.6)+Math.sin(.185)*(z+4);
  return -.035+clamp((Math.abs(across)-5)/3)*clamp(Math.abs(x-5)-8)*
    (.2+.10*Math.sin(x*1.2+z*.28)+.095*Math.cos(z*.62-x*.33));
}
const sphereFaces=[];
function sphereVertex(i,j){
  const angle=i*Math.PI/7,theta=j*Math.PI/10;
  return [-.5*Math.cos(angle)*Math.sin(theta),.5*Math.cos(theta),.5*Math.sin(angle)*Math.sin(theta)];
}
for(let j=0;j<5;j++)for(let i=0;i<14;i++){
  const a=sphereVertex(i+1,j),b=sphereVertex(i,j),c=sphereVertex(i,j+1),d=sphereVertex(i+1,j+1);
  if(j)sphereFaces.push([a,b,d]);
  sphereFaces.push([b,c,d]);
}
function snowTerrain(quality,field){
  const curve={low:2,mid:4,high:6}[quality]??6,tile=new Map();
  function generator(seed){
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  }
  function mound(x,y,z,w,h,d,yaw){
    const radius=Math.max(w,d)*.5;
    const data={x,y,z,w,h,d,c:Math.cos(yaw),s:Math.sin(yaw)};
    for(let j=Math.floor((z-radius)/4);j<=Math.floor((z+radius)/4);j++)
      for(let i=Math.floor((x-radius)/4);i<=Math.floor((x+radius)/4);i++){
        const key=i+65536*j;
        if(!tile.has(key))tile.set(key,[]);
        tile.get(key).push(data);
      }
  }
  let random=generator(940);
  for(let i=0;i<95;i++){
    const z=-90+random()*114,x=(random()<.47?-1:1)*(15+random()*58);
    mound(x,-.52,z,3+random()*10,1.1+random()*1.55,3+random()*7,random()*3);
  }
  random=generator(3190);
  for(let i=0;i<58;i++)for(const side of [-1,1]){
    const z=24-i*2.3,x=side*(4.95+random()*.54);
    const w=.85+random()*.74,h=.54+random()*.50,d=2.8+random()*2.5,turn=random()*.2;
    if(field && side===1 && Math.abs(z+9.45)<3.6)continue;
    const [xx,zz]=runwayToWorld(x,z);
    mound(xx,-.18,zz,w,h,d,turn-.185);
  }
  return (x,z)=>{
    const [across,along]=runwayPoint(x,z);
    let y=Math.abs(x)<=280 && Math.abs(z+55)<=235?-.22:-Infinity;
    if(Math.abs(x)<=50 && Math.abs(z+32)<=65){
      const dx=100/(curve*20),dz=130/(curve*25),gx=(x+50)/dx,gz=(z+97)/dz;
      const u=gx-Math.floor(gx),v=gz-Math.floor(gz),xx=x-u*dx,zz=z-v*dz;
      const b=terrainVertex(xx+dx,zz),c=terrainVertex(xx,zz+dz);
      y=u+v<=1?terrainVertex(xx,zz)*(1-u-v)+b*u+c*v:
        terrainVertex(xx+dx,zz+dz)*(u+v-1)+b*(1-v)+c*(1-u);
    }
    if(Math.abs(across)<=3.9 && along<=(field?fieldLayout.threshold:30.5) && along>=(field?fieldLayout.end:-134.5))y=Math.max(y,.015);
    const nearby=tile.get(Math.floor(x/4)+65536*Math.floor(z/4));
    if(nearby)for(const m of nearby){
      const u=((x-m.x)*m.c-(z-m.z)*m.s)/m.w,v=((x-m.x)*m.s+(z-m.z)*m.c)/m.d;
      if(u*u+v*v>.25 || m.y+m.h*.5<=y)continue;
      for(const [a,b,c] of sphereFaces){
        const bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2],det=bx*cz-bz*cx;
        const l=((u-a[0])*cz-(v-a[2])*cx)/det,k=((v-a[2])*bx-(u-a[0])*bz)/det;
        if(l>=0 && k>=0 && l+k<=1){y=Math.max(y,m.y+m.h*(a[1]+l*(b[1]-a[1])+k*(c[1]-a[1])));break;}
      }
    }
    return y===-Infinity?0:y;
  };
}
const terrains=new Map();
function defaultHeight(config){
  const field=config.effects?.fieldLights!==false,key=config.quality+'/'+field;
  if(!terrains.has(key))terrains.set(key,snowTerrain(config.quality,field));
  return terrains.get(key);
}
// The rounded sole bridges the five-centimetre edge of the packed deck.
// Support can migrate along or across either runner instead of jumping when
// an axle-centre sample crosses from one snow triangle to the next.
const sole=[];
for(let i=-4;i<=4;i++)for(let j=-2;j<=2;j++){
  const along=i*.16,across=j*.055;
  sole.push([across,.115*along*along+3.2*across*across,1.9+along]);
}
function setSkiHeight(p,s,height,scale){
  const ground=phase(s,22,26)*(1-phase(s,142,145));
  let bank=0,y=.015;
  p.skis=null;
  if(ground>0){
    const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
    const contacts=[[0,0,0],[0,0,0]],needed=[0,0],width=[0,0];
    for(let iteration=0;iteration<5;iteration++){
      const cb=Math.cos(bank),sb=Math.sin(bank);
      for(let i=0;i<2;i++){
        let highest=-Infinity;
        for(const pad of sole){
          const u=scale*((i?1:-1)*.74+pad[0]),h=scale*pad[1],v=scale*pad[2];
          const x=cb*u-sb*h,rise=sb*u+cb*h,z=cp*v-sp*rise;
          const xx=p.x+cy*x+sy*z,zz=p.z+cy*z-sy*x,yy=height(xx,zz);
          const support=yy-cp*rise-sp*v;
          if(support>highest){
            highest=support;width[i]=x;
            contacts[i][0]=xx;contacts[i][1]=cp*rise+sp*v;contacts[i][2]=zz;
          }
        }
        needed[i]=highest;
      }
      y=(needed[0]+needed[1])*.5;
      const correction=(needed[1]-needed[0])/((width[1]-width[0])*cp);
      if(Math.abs(correction)<1e-6 || iteration===4)break;
      bank+=Math.max(-.24,Math.min(.24,correction));
    }
    for(const point of contacts)point[1]+=y;
    p.skis=contacts;
  }
  p.bank+=ground*bank;
  p.position=[p.x,p.above+blend(.015,y,ground),p.z];
}
// Four suspension samples, ordered left/right across the rear and front axle.
export const wheelTracks={tractor:[.54,.69,1.9],cart:[.52,.52,1.2]};
function setWheelHeights(p,track,height,scale){
  const [w,d]=track,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  p.wheels=[[-w,-d],[w,-d],[-w,d],[w,d]].map(([x,z])=>{
    const xx=p.position[0]+scale*(c*x+s*z),zz=p.position[2]+scale*(c*z-s*x);
    return [xx,height(xx,zz),zz];
  });
  if(p.moving)p.position[1]=p.wheels.reduce((sum,wheel)=>sum+wheel[1],0)/4;
}
// A parcel is a box centred on its position; a stack sits on a bed top, each box on the one below.
export const parcelSize=[.51,.4,.48],squashSeconds=.12;
export const parcelRest=(bed,level)=>bed+parcelSize[1]*(level+.5);
// Squash 0..1..0 around touchdown: eased in over the last 0.12 s of the drop, released over 0.12 s after.
export function squashAmount(since){
  const u=since<0?clamp(1+since/squashSeconds):1-clamp(since/squashSeconds);
  return u*u*(3-2*u);
}
export const squashScale=a=>[1+.01*a,1-.02*a,1+.01*a];
// Top boxes leave the sleigh first and go aboard the plane first, so no box ever hovers over a gap.
const unload=[4,5,2,3,0,1],aboard=[2,3,4,5,0,1];
function parcelLayout(config,height){
  const sleigh=site(config.models?.sleigh,[3.2,.03,7.45],-.2);
  const hangar=site(config.models?.hangar,[9.2,.015,-3.5],.2);
  function fixture(p,entry,originalHeight){
    if(entry?.position){
      p.position=p.position.slice();p.position[1]+=height(p.position[0],p.position[2]);p.scale/=originalHeight;
    }
  }
  fixture(sleigh,config.models?.sleigh,2.3);fixture(hangar,config.models?.hangar,7.55);
  const local=(p,x,y,z)=>anchored(p,x*p.scale,y*p.scale,z*p.scale);
  const belt=local(hangar,2.35,1.04,2.7),pickup=local(sleigh,2.35,1.65,-1.55);
  belt[1]+=.275;pickup[1]+=.275;
  const beds=[],slots=Array.from({length:6},(_,i)=>{
    const s=local(sleigh,-1.17+i%2*.56,1.9,.24),bed=s[1]-parcelSize[1]/2;
    beds.push(bed);s[1]=parcelRest(bed,i>>1);return s;
  });
  return {belt,pickup,slots,beds};
}
function parcelPool(){
  return Array.from({length:6},()=>({position:[0,0,0],yaw:0,visible:false,where:'conveyor'}));
}
export function departureState(ms,config,options={}){
  if(!config.departures || config.effects?.departures===false || (options.frozen && !options.preview))return null;
  const height=options.snowHeight??config.snowHeight??defaultHeight(config);
  return sampleState(ms,config,options,height,parcelLayout(config,height),parcelPool());
}
// The renderer owns these six records. Offline callers receive an independent snapshot.
export function departureSampler(config,height){
  const layout=parcelLayout(config,height),pool=parcelPool();
  return (ms,options={})=>sampleState(ms,config,options,height,layout,pool);
}
function sampleState(ms,config,options,height,{belt,pickup,slots,beds},parcels){
  if(config.effects?.departures===false || (options.frozen && !options.preview))return null;
  const d=config.departures;
  if(!d)return null;
  const index=indexAt(ms,d),held=options.heldIndex===index;
  const run=held?null:departureAt(ms,config);
  const s=run?.seconds??0;
  const variant=run?variants[run.key]:variants.plane;
  const {tractor,cart}=variant.vehicles(s,config,height);
  for(const [id,p,file] of [['tractor',tractor,'tractor'],['cart',cart,'mailcart']]){
    const fitted=config.models?.placed?.find(e=>e.file.endsWith('/'+file+'.glb'))?.fitHeight??wheelTracks[id][2];
    setWheelHeights(p,wheelTracks[id],height,fitted/wheelTracks[id][2]);
  }
  const plane=run?variant.aircraft(s):null;
  if(plane)setSkiHeight(plane,s,height,d.plane.fitHeight/2.6);
  const warp=d.deice||deiceClock,kit=warp?kitTime(s):s;
  if(plane && warp)plane.door=phase(kit,74,82)*(1-phase(kit,94,95));
  const previous=neighbor(index,d,-1),next=nextDeparture(ms,config);
  const elapsed=previous===null?Infinity:(ms-startAt(previous,d))/1000-variants[keyAt(previous,d)].duration;
  const cycle=config.loopSeconds/6,ride=1.76*cycle, spacing=previous===null || !next?0:
    Math.max(ride,((next.startMs-startAt(previous,d))/1000-variants[keyAt(previous,d)].duration-20-ride)/5);
  let load=0,conveyor=run?6:0;
  const cartCos=Math.cos(cart.yaw),cartSin=Math.sin(cart.yaw);
  for(let i=0;i<6;i++){
    const slot=slots[i],parcel=parcels[i],position=parcel.position;
    for(let j=0;j<3;j++)position[j]=slot[j];
    let visible=true,where='sleigh',yaw=0,rest=true,since=Infinity,bed=beds[i],level=i>>1;
    if(!run){
      const progress=held || options.heldIndex===previous || previous===null || elapsed>=i*spacing+ride-1e-9?1:clamp((elapsed-i*spacing)/ride);
      since=held || options.heldIndex===previous || previous===null?Infinity:elapsed-i*spacing-ride;
      const tick=progress*1.76-.76;
      conveyor+=clamp(tick);
      if(progress<1){
        visible=progress>0;where='conveyor';rest=false;
        const travel=.38*clamp((tick+.76)/.76)+.62*clamp(tick/.68),lift=clamp((tick-.68)/.32);
        for(let j=0;j<3;j++)position[j]=blend(blend(belt[j],pickup[j],travel),slot[j],lift);
        position[1]+=.2*Math.sin(Math.PI*lift); // was a 1.05 m toss (interim: a short lift over the sleigh rim; 3b's elves carry)
      }
    }else{
      const c=unload[i],q=aboard[c],onto=phase(kit,55+c*1.5,56.5+c*1.5),into=phase(kit,82+q*2,84+q*2);
      if(onto>0){
        const x=(c%2-.5)*.50,z=(Math.floor(c/2)%2-.5)*.50;
        level=c>>2;bed=cart.position[1]+.77-parcelSize[1]/2;since=kit-56.5-c*1.5;rest=onto===1&&into===0;
        position[0]=blend(slot[0],cart.position[0]+cartCos*x+cartSin*z,onto);
        // Interim (CoS 253, Zach 3:37 am 'never hopping on their own'): a low straight slide, no arc; 3b brings elves that carry them.
        position[1]=blend(slot[1],parcelRest(bed,level),onto)+.05*Math.sin(Math.PI*onto);
        position[2]=blend(slot[2],cart.position[2]-cartSin*x+cartCos*z,onto);
        yaw=(cart.yaw-Math.PI/3)*onto;
        where=into===1?'aboard':'cart';
        if(into>0){
          const size=d.plane.fitHeight/2.6,c=Math.cos(plane.yaw),sn=Math.sin(plane.yaw);
          position[0]=blend(position[0],plane.x+size*(-.47*c-.31*sn),into);
          position[1]=blend(position[1],plane.position[1]+size*1.27,into);
          position[2]=blend(position[2],plane.z+size*(.47*sn-.31*c),into);
          visible=into<1;
        }
      }
    }
    if(where==='sleigh')load++;
    parcel.yaw=yaw;parcel.visible=visible;parcel.where=where;
    parcel.rest=rest&&visible;parcel.squash=squashAmount(since);parcel.level=level;parcel.bed=bed;
  }
  const ramp=config.fieldLights?.rampSeconds??2.5;
  const smooth=u=>{const t=clamp(u);return t*t*(3-2*t);};
  let traffic=0,taxi=0;
  if(run){
    traffic=Math.max(1-smooth((s-44)/ramp),smooth((s-118+ramp)/ramp)*(1-smooth((s-162)/ramp)));
    taxi=Math.max(smooth((s-44+ramp)/ramp)*(1-smooth((s-66)/ramp)),smooth((s-102+ramp)/ramp)*(1-smooth((s-127)/ramp)));
  }else if(next && !options.holdNext)traffic=smooth((ms-next.startMs+ramp*1000)/(ramp*1000));
  const spray=run?Math.max(phase(s,25.95,26.18)*(1-phase(s,27,42)),.18*phase(s,127,129)+.82*phase(s,130,140))*(1-phase(s,142,145)):0;
  return {run,plane,tractor,cart,parcels,load,conveyor,traffic,taxi,spray};
}
// Tree 3b packageFlow reads these. Additive exports only; the bodies above are unchanged.
export {baseMarks,taxiRoute,towLane,vehicles,setWheelHeights,parcelLayout,planePose,stage as departureStage};
