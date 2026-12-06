export const runwayLayout = {
  origin: [-7.6, 0, -4], yaw: -.185,
  edge: {first: 22, spacing: 3.7, count: 42, x: 4.13, y: .42},
  approach: {first: 24, spacing: 1.65, count: 9, x: .52, y: .23}
};

// The operational threshold meets the near edge of the painted piano keys.
export const fieldLayout = {
  threshold: 8.5, end: -52,
  approach: {first: 14.8, spacing: .7, count: 9, x: .39, y: .25}
};

const edge = runwayLayout.edge;
const firstStation = Math.ceil((edge.first-fieldLayout.threshold)/edge.spacing);
const lastStation = Math.min(edge.count-1,Math.floor((edge.first-fieldLayout.end)/edge.spacing));
fieldLayout.edge = {...edge, first:edge.first-firstStation*edge.spacing, count:lastStation-firstStation+1};

export function runwayToWorld(x, z) {
  const {origin, yaw} = runwayLayout;
  return [origin[0] + x*Math.cos(yaw) + z*Math.sin(yaw),
    origin[2] - x*Math.sin(yaw) + z*Math.cos(yaw)];
}

export function runwayPoint(worldX, worldZ) {
  const {origin, yaw} = runwayLayout;
  const x = worldX-origin[0], z = worldZ-origin[2];
  return [x*Math.cos(yaw)-z*Math.sin(yaw), x*Math.sin(yaw)+z*Math.cos(yaw)];
}

// Cross sections of the taxi strip, from a gap between edge stations to
// the hangar apron, past the rear wall and around the east eaves.
export function taxiStations() {
  const centers = [runwayToWorld(3.7, -9.45),
    [-.6,-12.1], [.9,-11.5], [2.45,-10.9], [4.05,-10.5],
    [5.7,-10.3], [7.35,-10.3], [9,-10.45], [10.65,-10.7], [12.3,-10.6], [14,-10.3],
    [15.7,-9.9], [16.2,-8.4], [16.55,-6.8], [17,-5.15], [18.45,-3.65],
    [19.5,-1.4], [19.3,.4], [18.2,1.9], [16.6,2.8], [14.8,3.2],
    [13,3.4], [11.2,3.5]];
  return centers.map(([x,z],i) => {
    const a = centers[Math.max(0,i-1)], b = centers[Math.min(i+1,centers.length-1)];
    const dx = b[0]-a[0], dz = b[1]-a[1], scale = 1.05/Math.hypot(dx,dz);
    return [-1,1].map(side => [x-side*dz*scale, z+side*dx*scale]);
  });
}

export function fieldLampPlan() {
  const {edge,threshold,end,approach} = fieldLayout;
  const lamps = [];
  function put(type, color, x, z, bar = null) {
    lamps.push({type, color, x, z, bar});
  }
  for (let i=0; i<edge.count; i++) {
    const z = edge.first-i*edge.spacing;
    const color = z <= end+(threshold-end)/3 ? 'amber' : 'white';
    for (const x of [-edge.x,edge.x]) put('edge',color,x,z);
  }
  for (let i=0; i<8; i++) {
    const x = (i-3.5)*.95;
    put('threshold','green',x,threshold);
    put('end','red',x,end);
  }
  for (const x of [-edge.x,edge.x]) put('identifier','white',x,threshold);
  for (let i=0; i<4; i++) put('slope',i<2?'white':'red',-8.5+i*.65,4);
  for (let i=0; i<approach.count; i++) {
    for (const x of [-approach.x,0,approach.x]) {
      put('approach','white',x,approach.first-i*approach.spacing,i);
    }
  }
  for (const station of taxiStations()) {
    for (const [x,z] of station) put('taxi','blue',...runwayPoint(x,z));
  }
  return lamps;
}
