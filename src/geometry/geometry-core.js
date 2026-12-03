/* ============================================================================
   src/geometry/geometry-core.js — v0.16.0: the Link geometry tab's geometry. The standalone 4-link geometry page's pure
   part (v2, oracles/link_geometry_frozen-2026-11-30.html), from its DEFAULT state up to its app layer, character for
   character: the truck and link state, the classic construction, the axle solver (Newton on the four link lengths, roll
   and axle-centre height held), the screw-axis roll centre, metrics (steer, rod ends, shocks, tires, anti-squat), the
   flex and bump sweeps and the sensitivity table. It reads the tab's `state` (geometry-ui.js) and touches no page.
   ========================================================================== */
const DEFAULT={
  view:'full', units:'mm', hm:'as', simpleSame:1, need:40,
  wb:318, tireD:120, track:210, tireW:45, cg:70, limit:25, linkD:6, flex:0, heave:0,
  front:{
    mode:'4link', asym:0,
    lower:{ax:{u:5,y:30,z:28}, fr:{u:110,y:22,z:40}},
    upper:{ax:{u:6,y:14,z:88}, fr:{u:92,y:28,z:80}},
    lowerR:{ax:{u:5,y:30,z:28}, fr:{u:110,y:22,z:40}},
    upperR:{ax:{u:6,y:14,z:88}, fr:{u:92,y:28,z:80}},
    upper3:{ax:{u:8,y:10,z:90}, fr:{u:95,y:10,z:82}},
    panhard:{ax:{u:12,y:65,z:50}, fr:{u:14,y:-20,z:62}},
    shock:{ax:{u:10,y:30,z:32}, fr:{u:22,y:30,z:118}, min:66, max:108}
  },
  rear:{
    mode:'4link', asym:0,
    lower:{ax:{u:5,y:30,z:28}, fr:{u:110,y:22,z:40}},
    upper:{ax:{u:8,y:12,z:85}, fr:{u:95,y:28,z:78}},
    lowerR:{ax:{u:5,y:30,z:28}, fr:{u:110,y:22,z:40}},
    upperR:{ax:{u:8,y:12,z:85}, fr:{u:95,y:28,z:78}},
    upper3:{ax:{u:8,y:10,z:85}, fr:{u:95,y:10,z:78}},
    panhard:{ax:{u:12,y:65,z:50}, fr:{u:14,y:-20,z:62}},
    shock:{ax:{u:10,y:30,z:32}, fr:{u:22,y:30,z:118}, min:66, max:108}
  }
};
const NONGEOM=['flex','heave','view','units','hm','simpleSame','need'];
const HELP={
  mode:['Front suspension type','A 4-link uses two upper and two lower links, angled toward each other to keep the axle centered. A 3-link uses a single upper link plus a panhard bar: a link running across the truck from the axle on one side to the chassis on the other, which holds the axle centered. The single upper can sit wherever it clears the driveshaft and servo, and the front roll center ends up close to where the panhard crosses the middle of the truck.'],
  'upper3.u':['Upper link, inboard of axle','Measured along the length of the truck, from the axle centerline to the center of the rod-end screw, toward the middle of the truck. The frame-end number mostly sets upper link length. Enter a negative number if a mount sits ahead of the front axle.',{dim:'u'}],
  'upper3.y':['Upper link, offset from centerline','Measured across the truck, from its centerline to the center of the rod end. Positive is left of center, negative is right, looking forward. A single upper is often offset to clear the driveshaft or servo. Offset changes roll steer a little; the sensitivity table shows how much.',{dim:'y'}],
  'upper3.z':['Upper link, height','Measured straight up from the flat surface to the center of the rod-end screw, at ride height. The gap between upper and lower heights at the axle (link separation) resists axle wrap under throttle, and the upper’s angle in side view moves the instant center and so anti-lift.',{dim:'z'}],
  'panhard.u':['Panhard bar, inboard of axle','Measured along the truck, from the axle centerline to the center of the rod-end screw, toward the middle of the truck. Negative if the bar sits ahead of the axle. Keep both ends at about the same number so the bar runs straight across.',{dim:'u'}],
  'panhard.y':['Panhard bar, offset from centerline','Measured across the truck, from its centerline to the center of the rod end. Positive is left, negative is right, looking forward; the two ends sit on opposite sides. A longer bar swings the axle less sideways as it moves.',{dim:'y'}],
  'panhard.z':['Panhard bar, height','Measured straight up from the flat surface to the center of the rod-end screw, at ride height. Where the bar crosses the middle of the truck sets the front roll center height. A bar that is level at ride height keeps side shift smallest.',{dim:'z'}],
  heat:['Flex strip','The strip under the slider covers the whole articulation range, left tire up on the right half. Solid green is clear. Amber means a rod end is within 10% of its limit or a shock is within 2 mm of the end of its travel. Hatched means something is past a limit: a rod end binds, a shock bottoms or tops out, a link touches a tire, or the links lock up. The text names what runs out first.'],
  heave:['Bump and droop','Moves both axles straight up toward the chassis (bump, positive) or down away from it (droop, negative), with no articulation. Climbs and landings compress the suspension, and anti-squat, roll center and pinion angle all change with it. Articulation and every result on the page are solved at this setting.'],
  'shock.u':['Shock, inboard of axle','Along the truck, from the axle centerline to the center of the shock eye, toward the middle of the truck. Negative if the shock sits ahead of a front axle or behind a rear one.',{dim:'u'}],
  'shock.y':['Shock, half-spacing','Across the truck, from its centerline to the center of one shock eye. Shocks mounted closer to the middle change length less per degree of articulation, so they allow more flex.',{dim:'y'}],
  'shock.z':['Shock, height','Straight up from the flat surface to the center of the shock eye, at ride height.',{dim:'z'}],
  'shock.len':['Shock length','Eye-to-eye length fully compressed (short) and fully extended (long). Measure with the spring off, or use the shock’s specs. Any position where a shock would have to be shorter or longer than this is flagged, and it usually sets how far the truck really flexes.'],
  shocks:['Shocks','Eye-to-eye length of each shock at this articulation, its travel, and how much articulation the travel allows before one shock bottoms out or tops out.'],
  tire:['Link-to-tire','Whether any link touches a tire, treating each tire as a solid cylinder and each link as a round rod of the link diameter, and the articulation where the first contact happens. Link-to-chassis contact is not checked, because the chassis shape isn’t entered.'],
  linkD:['Link diameter','Outside diameter of your links (the widest part of the shaft). The tire check grows each tire by half of it, so a link that would rub reads as touching. Enter 0 to check the link centre lines only.'],
  asym:['Mirror images','Most trucks use the same link mounts on both sides. Untick this if your mounts are offset, to enter the left and right links separately. Right-side half-spacing is the distance from the centerline out to the right.'],
  build:['Build sheet','Center-to-center lengths to set each link to with its rod ends on, the widths across each pair of rod ends, and the shock length at ride height. Copy it to keep with the truck or to check against a jig.'],
  need:['Flex you need','How much articulation each axle should reach, in degrees. The report card checks rod ends, shocks and tires against it. To find it, flex your truck by hand to full travel and measure how far the axle tilts relative to the chassis.'],
  same:['Same links front and rear','Tick this when the front and rear links are built the same, so you only enter them once. Ticking it copies the front links to the rear.'],
  'sl.len':['Link length','Along the truck, from the rod-end center at the axle to the rod-end center at the chassis. Measure straight along the truck, not along the angled link.'],
  'sl.wa':['Width at axle','Across the truck, center to center between the left and right rod ends where the links bolt to the axle.'],
  'sl.wf':['Width at chassis','Across the truck, center to center between the left and right rod ends where the links bolt to the chassis.'],
  'sl.ha':['Height at axle','From the table to the center of the rod-end screw on the axle, with the truck sitting on its wheels.'],
  'sl.hf':['Height at chassis','From the table to the center of the rod-end screw on the chassis.'],
  report:['How it’s judged','Roll steer: up to 0.5° at 10° of flex is good, up to 1° is worth a look, more is a problem. Rod ends, shocks and tires pass if they get through the flex you need. Roll center and anti-squat are tuning choices with no single right number, so they’re shown for information. Each fix comes from re-solving the suspension with that mount moved 1 mm.'],
  panhard:['Panhard bar','Length of the bar, its tilt from level seen from the front, and the height where it crosses the middle of the truck. That crossing height is close to the front roll center.'],
  wb:['Wheelbase','Distance between the front and rear axle centers at ride height. It places the two axles on the drawing and sets the slope of the chassis roll axis. It does not change either axle’s own link geometry.'],
  tireD:['Tire diameter','Outside diameter of the mounted tire. Half of it is the axle center height, which is the point the axle rolls around when you move the articulation slider.'],
  track:['Track width','Center of the left tire to center of the right tire. Used to draw the tires and to work out how far each tire moves fore and aft as the axle flexes.'],
  tireW:['Tire width','Tread width of the tire. Used for the drawing only.'],
  cg:['CG height','Height of the truck’s center of gravity above the ground. The gap between the CG and the roll axis is the lever that leans the chassis on a sidehill: the bigger the gap, the more it leans. Only anti-squat and the CG comparisons use it; the link geometry results don’t. Enter 0 to hide the CG line.'],
  limit:['Rod-end limit','How far the ball in your rod end can tilt before it hits the housing. To measure it, put a screw through a rod end, hold the screw level, and tilt the link sideways until it stops. Any rod end that goes past this angle in flex gets a ring on the drawing.'],
  flex:['Articulation','How far each axle rolls relative to the chassis, with the axle center held at ride height. Positive lifts the left tire, negative lifts the right. The drawing, the in-flex results and the chart markers all follow this angle. It is the roll about the axle’s own axis; the axle line’s tilt seen from the end differs by under 0.1° at 30° of flex.'],
  'upper.u':['Upper link, inboard of axle','Measured along the length of the truck, from the axle centerline (the center of the axle tube, in line with the wheel hubs) to the center of the rod-end screw, toward the middle of the truck. The frame-end number mostly sets upper link length. Enter a negative number if a mount sits outboard of the axle centerline.',{dim:'u'}],
  'upper.y':['Upper link, half-spacing','Measured across the truck, from the truck’s centerline out to the center of one rod end. Easiest way: measure center to center across the left and right rod ends, then halve it. Narrow at the axle and wide at the frame triangulates the uppers, which keeps the axle centered side to side; too much and the rod ends start steep and run out of angle sooner.',{dim:'y'}],
  'upper.z':['Upper link, height','Measured straight up from the flat surface to the center of the rod-end screw, at ride height. The axle-end versus frame-end height sets the upper link angle in side view, which tilts the roll axis and moves the instant center. The height gap between upper and lower at the axle (link separation) resists axle wrap under throttle.',{dim:'z'}],
  'lower.u':['Lower link, inboard of axle','Measured along the length of the truck, from the axle centerline (the center of the axle tube, in line with the wheel hubs) to the center of the rod-end screw, toward the middle of the truck. The frame-end number mostly sets lower link length; longer lowers change angle less through travel. Enter a negative number if a mount sits outboard of the axle centerline.',{dim:'u'}],
  'lower.y':['Lower link, half-spacing','Measured across the truck, from the truck’s centerline out to the center of one rod end. Easiest way: measure center to center across the left and right rod ends, then halve it. Wider at the axle reduces wobble from rod-end play but makes each rod end tilt more in flex. Narrower at the frame converges the lowers, which moves the roll center.',{dim:'y'}],
  'lower.z':['Lower link, height','Measured straight up from the flat surface to the center of the rod-end screw, at ride height. The axle-end height is your clearance under the link mount. Frame-end versus axle-end height sets the lower link angle in side view, the biggest single lever on roll steer.',{dim:'z'}],
  rc:['Roll center height','Where the roll axis crosses the axle centerline, measured from the ground at ride height. The chassis leans around this axis on a sidehill. Closer to the CG means less lean.'],
  axis:['Roll axis angle','Tilt of the roll axis in side view, at ride height. A tilted axis is what causes roll steer: the more it tilts, the more the axle steers as it flexes.'],
  steer:['Roll steer','How far the axle steers after 10° of articulation, solved from the link lengths: the turn of the axle line seen from above. Near zero means the truck tracks straight when one tire climbs.'],
  meetL:['Lowers meet','Where the two lower links would cross if you extended them, seen from above, and how high that point is. Parallel lowers never meet.'],
  meetU:['Uppers meet','Where the two upper links would cross if you extended them, seen from above, and how high that point is.'],
  triL:['Lower triangulation','Included angle between the two lower links, seen from above. 0° means parallel.'],
  triU:['Upper triangulation','Included angle between the two upper links, seen from above. With near-parallel lowers, this is what holds the axle centered.'],
  lenL:['Lower link length','Rod-end center to rod-end center, in 3D.'],
  lenU:['Upper link length','Rod-end center to rod-end center, in 3D.'],
  fsteer:['Axle steer','How far the axle has turned from straight at this articulation, seen from above, and which way that steers the truck.'],
  shift:['Side shift','How far the axle center has moved sideways relative to the chassis. Most of it comes from the axle rolling around the roll center instead of its own center, so the higher the roll center sits above the axle center, the more the axle swings sideways under the chassis. Weak triangulation adds to it.'],
  pinion:['Pinion angle change','How far the axle has rotated nose up or nose down. It changes driveshaft angle at that end.'],
  wbchg:['Wheelbase change','How far each tire has moved fore and aft. Positive lengthens the wheelbase on that side. Uneven change left to right is roll steer seen from the tire.'],
  rodend:['Worst rod end','The rod end with the most tilt and its angle, including the angle it already sits at from triangulation. Past your rod-end limit that joint binds and stops the flex.'],
  antisquat:['Anti-squat and anti-lift','How much the links push back against the weight shift that drive torque causes. At the rear (anti-squat), 100% means the rear neither squats nor rises under throttle; more than 100% lifts it, less lets it squat. At the front the same number is called anti-lift: 100% means the front doesn’t rise under throttle. Worked out from the side-view instant center (where the upper and lower link lines cross), the tire contact patch, the wheelbase and the CG height, treating each axle as if it carried all the drive. In flex, each side has its own instant center; the value shown is the average of the two.'],
  sens:['What moves each result','For every link measurement, the page nudges it by 1 mm, re-solves the suspension, and ranks which measurements move each result most. Where there’s a clear goal (roll steer toward zero, rod ends less tilted) it tells you which way to move the mount. Roll center and anti-squat have no single right answer, so those just show the rate. The rates are measured at your current numbers and hold for a few millimeters.'],
  ab:['Comparing setups','Pin your current numbers as B, then change whatever you like. B stays on the drawing as gray dashed links and on the charts as wide faint lines, and the A vs B table shows each result for both and the difference. You can also save named setups below the link fields and compare against any of them. Everything is stored in this browser only.'],
  lock:['Geometry limit','The articulation where the links can no longer stay at their lengths without something giving. Real trucks bind before this.']
};
const clone=o=>JSON.parse(JSON.stringify(o));
function merge(base,over){
  if(typeof base==='number') return (typeof over==='number'&&isFinite(over))?over:base;
  if(typeof base==='string') return typeof over==='string'?over:base;
  const out={};
  for(const k of Object.keys(base)) out[k]=merge(base[k], over&&typeof over==='object'?over[k]:undefined);
  return out;
}
const geomOf=st=>{const g=clone(st);NONGEOM.forEach(k=>delete g[k]);return g;};
const fieldsFor=key=>{const out=[],g=is3(key)?['upper3','lower','panhard']:['upper','lower'];if(isAsym(key)){g.push('lowerR');if(!is3(key))g.push('upperR');}g.forEach(lk=>['ax','fr'].forEach(end=>['u','y','z'].forEach(dim=>out.push({lk,end,dim}))));return out;};
const signedLk=lk=>lk==='upper3'||lk==='panhard';

/* ---------- how-to-measure diagram (schematic, not to scale) ---------- */
const MCAP={
  u:{ax:'<b>Inboard, axle end.</b> Along the truck, from the axle centerline to the center of the rod-end screw on the axle. Usually small. Negative if the mount sits outboard of the axle.',
     fr:'<b>Inboard, frame end.</b> Along the truck, from the axle centerline to the center of the rod-end screw on the chassis. This mostly sets link length.'},
  y:{ax:'<b>Half-spacing, axle end.</b> Across the truck, from its centerline to the center of one axle-end rod end. Measure across both rod ends and halve it.',
     fr:'<b>Half-spacing, frame end.</b> Across the truck, from its centerline to the center of one chassis-mount rod end. Measure across both and halve it.'},
  z:{ax:'<b>Height, axle end.</b> Straight up from the flat surface to the center of the rod-end screw on the axle, at ride height.',
     fr:'<b>Height, frame end.</b> Straight up from the flat surface to the center of the rod-end screw on the chassis, at ride height.'}
};
function measureSVG(sel){
  const st=(dim,end)=>!sel?'':(sel.dim===dim&&(sel.end==='both'||sel.end===end)?'on':'dim');
  const lc=sel&&/^upper/.test(sel.lk)?'m-upper':sel&&(sel.lk==='panhard'||sel.lk==='shock')?'m-pan':'m-lower';
  const arr=(x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,s=5,w=2.6;
    const head=(x,y,d)=>`<polygon points="${x},${y} ${+(x-d*ux*s+uy*w).toFixed(1)},${+(y-d*uy*s-ux*w).toFixed(1)} ${+(x-d*ux*s-uy*w).toFixed(1)},${+(y-d*uy*s+ux*w).toFixed(1)}"/>`;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`+head(x2,y2,1)+head(x1,y1,-1);};
  const ext=(x1,y1,x2,y2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="m-ext"/>`;
  const re=(x,y)=>`<circle cx="${x}" cy="${y}" r="4.5" class="f-sheet ${lc}" stroke-width="2"/>`;
  let s=`<svg class="mfig" viewBox="0 0 320 306" role="img" aria-label="Diagram of inboard, half-spacing and height measurements">`;
  // from above
  s+=`<text x="100" y="13" class="mt">From above</text><text x="316" y="13" text-anchor="end">Front →</text>`;
  s+=`<rect x="24" y="4" width="64" height="16" rx="3" class="f-tire c-muted" stroke-width="1"/>`;
  s+=`<rect x="196" y="96" width="120" height="40" rx="3" class="f-chassis"/>`;
  s+=`<line x1="56" y1="20" x2="56" y2="136" class="c-ink" stroke-width="4"/>`;
  s+=`<line x1="56" y1="22" x2="56" y2="142" class="c-muted" stroke-width="1" stroke-dasharray="8 3 2 3"/>`;
  s+=`<line x1="40" y1="136" x2="316" y2="136" class="c-muted" stroke-width="1" stroke-dasharray="5 4"/>`;
  s+=`<text x="60" y="152">Axle centerline</text><text x="316" y="152" text-anchor="end">Truck centerline</text>`;
  s+=ext(236,99,236,30)+ext(112,65,112,48)+ext(107,70,86,70)+ext(241,104,288,104);
  s+=`<line x1="112" y1="70" x2="236" y2="104" class="${lc}" stroke-width="3" stroke-linecap="round"/>`+re(112,70)+re(236,104);
  s+=`<g class="md ${st('u','fr')}">${arr(56,34,236,34)}<text x="146" y="29" text-anchor="middle">Inboard</text></g>`;
  s+=`<g class="md ${st('u','ax')}">${arr(56,52,112,52)}<text x="85" y="47" text-anchor="middle">Inboard</text></g>`;
  s+=`<g class="md ${st('y','ax')}">${arr(90,136,90,70)}<text x="84" y="103" text-anchor="middle" transform="rotate(-90 84 103)">Half-spacing</text></g>`;
  s+=`<g class="md ${st('y','fr')}">${arr(284,136,284,104)}<text x="278" y="124" text-anchor="end">Half-spacing</text></g>`;
  // from the side
  s+=`<g transform="translate(0,170)">`;
  s+=`<text x="100" y="13" class="mt">From the side</text>`;
  s+=`<circle cx="56" cy="82" r="38" class="f-tire c-muted" stroke-width="1"/><circle cx="56" cy="82" r="3" class="f-ink"/>`;
  s+=`<rect x="196" y="52" width="120" height="30" rx="3" class="f-chassis"/>`;
  s+=`<line x1="8" y1="120" x2="316" y2="120" class="c-muted" stroke-width="1.4"/><text x="316" y="134" text-anchor="end">Flat surface</text>`;
  s+=ext(107,88,96,88)+ext(241,66,288,66);
  s+=`<line x1="112" y1="88" x2="236" y2="66" class="${lc}" stroke-width="3" stroke-linecap="round"/>`+re(112,88)+re(236,66);
  s+=`<g class="md ${st('z','ax')}">${arr(100,120,100,88)}<text x="95" y="104" text-anchor="middle" transform="rotate(-90 95 104)">Height</text></g>`;
  s+=`<g class="md ${st('z','fr')}">${arr(284,120,284,66)}<text x="278" y="104" text-anchor="end">Height</text></g>`;
  s+='</g></svg>';
  return s;
}
function capFor(sel){
  const endW=sel.end==='ax'?'axle':'frame';
  if(signedLk(sel.lk)&&sel.dim==='y')return `<b>Offset, ${endW} end.</b> Across the truck, from its centerline to the center of the rod end. Positive is left of center, negative is right, looking forward.`;
  if(sel.lk==='panhard'&&sel.dim==='u')return `<b>Panhard, inboard, ${endW} end.</b> Along the truck, from the axle centerline to the center of the rod end. Negative if the bar sits ahead of the axle.`;
  if(sel.lk==='shock')return MCAP[sel.dim][sel.end].replace(/rod-end screw|rod end/g,'shock eye').replace('one shock eye','one shock eye').replace(' This mostly sets link length.','');
  const side=sel.lk==='lowerR'||sel.lk==='upperR'?' Right side: measure out to the right.':'';
  return MCAP[sel.dim][sel.end]+(sel.dim==='y'?side:'');
}
const getPath=p=>p.split('.').reduce((o,k)=>o[k],state);
function setPath(p,v){const ks=p.split('.');let o=state;for(let i=0;i<ks.length-1;i++)o=o[ks[i]];o[ks[ks.length-1]]=v;}

const f1=v=>{const r=Math.round(v*10)/10;return (Object.is(r,-0)?0:r).toFixed(1);};
const f0=v=>{const r=Math.round(v);return String(Object.is(r,-0)?0:r);};
const DEG=180/Math.PI;
const axX=k=>k==='rear'?0:state.wb;
const inward=k=>k==='rear'?1:-1;
const is3=k=>state[k].mode==='3link';
const isAsym=k=>!!state[k].asym;
const clsOf=l=>l.lk==='upper'?'c-upper':l.lk==='lower'?'c-lower':'c-ink';
const hv=()=>state.heave||0;
const NAMES={front:'Front',rear:'Rear'};

/* ---------- ride-height construction ---------- */
function meet(l){
  const dy=l.A.y-l.F.y;
  if(Math.abs(dy)<1e-6) return {inf:true,dx:l.F.x-l.A.x,dz:l.F.z-l.A.z};
  const t=l.A.y/dy;
  return {inf:false,x:l.A.x+t*(l.F.x-l.A.x),z:l.A.z+t*(l.F.z-l.A.z)};
}
function calc(key){
  const a=axX(key), d=inward(key);
  if(is3(key)||isAsym(key)){
    const s=state[key],three=is3(key),asym=isAsym(key);
    const P=(o,sg)=>({x:a+d*o.u,y:sg*o.y,z:o.z});
    const ln=(o,sg)=>({A:P(o.ax,sg),F:P(o.fr,sg)});
    const len=l=>Math.hypot(l.F.x-l.A.x,l.F.y-l.A.y,l.F.z-l.A.z);
    const tri=l=>2*Math.atan2(Math.abs(l.A.y-l.F.y),Math.abs(l.F.x-l.A.x))*DEG;
    const lower=ln(s.lower,1),upper=three?ln(s.upper3,1):ln(s.upper,1),pan=three?ln(s.panhard,1):null;
    const lowerR=asym?ln(s.lowerR,-1):null,upperR=asym&&!three?ln(s.upperR,-1):null;
    const INF={inf:true,dx:1,dz:0};
    // roll center and axis come from the solved motion (instAxis), filled in after the simulation
    return {key,a,d,three,asym,numeric:true,lower,upper,pan,lowerR,upperR,L:asym?INF:meet(lower),U:INF,m:null,rc:null,yoff:0,problem:null,
      triL:asym?null:tri(lower),triU:three||asym?null:tri(upper),lenL:len(lower),lenU:len(upper),lenP:pan?len(pan):null,
      lenLR:lowerR?len(lowerR):null,lenUR:upperR?len(upperR):null};
  }
  const mk=lk=>{const s=state[key][lk];return {A:{x:a+d*s.ax.u,y:s.ax.y,z:s.ax.z},F:{x:a+d*s.fr.u,y:s.fr.y,z:s.fr.z}};};
  const lower=mk('lower'), upper=mk('upper');
  const L=meet(lower), U=meet(upper);
  let m=null,p0=null,problem=null;
  if(!L.inf&&!U.inf){
    if(Math.abs(L.x-U.x)<1e-6) problem='The upper and lower meeting points line up vertically, so the roll axis is undefined. Move one pair slightly.';
    else {m=(L.z-U.z)/(L.x-U.x);p0=U;}
  } else if(L.inf&&!U.inf){
    if(Math.abs(L.dx)<1e-6) problem='The lower links are vertical in side view.';
    else {m=L.dz/L.dx;p0=U;}
  } else if(!L.inf&&U.inf){
    if(Math.abs(U.dx)<1e-6) problem='The upper links are vertical in side view.';
    else {m=U.dz/U.dx;p0=L;}
  } else {
    problem='Uppers and lowers are both parallel from above, so nothing locates the axle side to side. Converge at least one pair.';
  }
  const rc=m!=null?p0.z+m*(a-p0.x):null;
  const tri=l=>2*Math.atan2(Math.abs(l.A.y-l.F.y),Math.abs(l.F.x-l.A.x))*DEG;
  const len=l=>Math.hypot(l.F.x-l.A.x,l.F.y-l.A.y,l.F.z-l.A.z);
  return {key,a,d,lower,upper,L,U,m,rc,problem,triL:tri(lower),triU:tri(upper),lenL:len(lower),lenU:len(upper)};
}

/* ---------- articulation solver ----------
   Axle pose: translation (tx, ty) and rotation yaw/pitch, with roll prescribed and the
   axle center height held. Four link lengths give four equations; Newton's method solves them. */
function rotM(r,p,y){
  const cr=Math.cos(r),sr=Math.sin(r),cp=Math.cos(p),sp=Math.sin(p),cy=Math.cos(y),sy=Math.sin(y);
  return [[cy*cp, cy*sp*sr-sy*cr, cy*sp*cr+sy*sr],
          [sy*cp, sy*sp*sr+cy*cr, sy*sp*cr-cy*sr],
          [-sp,   cp*sr,          cp*cr]];
}
function xform(key,q,roll){
  const O={x:axX(key),y:0,z:state.tireD/2}, M=rotM(roll,q[3],q[2]), h=hv();
  const p=P=>{const v0=P.x-O.x,v1=P.y-O.y,v2=P.z-O.z;
    return {x:O.x+q[0]+M[0][0]*v0+M[0][1]*v1+M[0][2]*v2,
            y:O.y+q[1]+M[1][0]*v0+M[1][1]*v1+M[1][2]*v2,
            z:O.z+h+M[2][0]*v0+M[2][1]*v1+M[2][2]*v2};};
  return {p,M,C:{x:O.x+q[0],y:q[1],z:O.z+h}};
}
function shocksFor(key){
  const a=axX(key),d=inward(key),s=state[key].shock;
  return [1,-1].map(sd=>({side:sd,A:{x:a+d*s.ax.u,y:sd*s.ax.y,z:s.ax.z},F:{x:a+d*s.fr.u,y:sd*s.fr.y,z:s.fr.z}}));
}
function linksFor(key){
  const a=axX(key), d=inward(key), out=[], s=state[key];
  // bolt: rod-end screw axis (0 = fore-aft, 1 = side to side)
  const add=(lk,side,ax,fr,signed,bolt)=>{
    const A={x:a+d*ax.u,y:signed?ax.y:side*ax.y,z:ax.z}, F={x:a+d*fr.u,y:signed?fr.y:side*fr.y,z:fr.z};
    out.push({lk,side,bolt,A,F,L:Math.hypot(F.x-A.x,F.y-A.y,F.z-A.z)});
  };
  const asym=isAsym(key);
  [1,-1].forEach(sd=>{const o=sd<0&&asym?s.lowerR:s.lower;add('lower',sd,o.ax,o.fr,false,1);});
  if(is3(key)){add('upper',0,s.upper3.ax,s.upper3.fr,true,1);add('panhard',0,s.panhard.ax,s.panhard.fr,true,0);}
  else [1,-1].forEach(sd=>{const o=sd<0&&asym?s.upperR:s.upper;add('upper',sd,o.ax,o.fr,false,1);});
  return out;
}
/* instantaneous roll axis from the solved motion: screw axis of the axle at ride height */
function axisFromQ(key,qp,qm,h,r0=0){
  // v2 (F2): the angular velocity from the two solved rotations (Rp·Rmᵀ). Euler-angle rates equal it only while the
  // axle sits unpitched; at bump or droop the old (1, Δpitch, Δyaw) put the axis off by about the pinion angle.
  const Rp=rotM(r0+h/2,qp[3],qp[2]),Rm=rotM(r0-h/2,qm[3],qm[2]);
  const D=Rp.map(r=>[0,1,2].map(j=>r[0]*Rm[j][0]+r[1]*Rm[j][1]+r[2]*Rm[j][2]));
  const w=[(D[2][1]-D[1][2])/(2*h),(D[0][2]-D[2][0])/(2*h),(D[1][0]-D[0][1])/(2*h)],v=[(qp[0]-qm[0])/h,(qp[1]-qm[1])/h,0];
  const ww=w[0]*w[0]+w[1]*w[1]+w[2]*w[2];
  const cr=[w[1]*v[2]-w[2]*v[1],w[2]*v[0]-w[0]*v[2],w[0]*v[1]-w[1]*v[0]];
  // axle center at the base pose (midway between the two nudged solutions)
  const O={x:axX(key)+(qp[0]+qm[0])/2,y:(qp[1]+qm[1])/2,z:state.tireD/2+hv()};
  const P={x:O.x+cr[0]/ww,y:O.y+cr[1]/ww,z:O.z+cr[2]/ww};
  const s=(O.x-P.x)/w[0];
  return {rc:P.z+s*w[2],m:w[2]/w[0],yoff:P.y+s*w[1]};
}
function instAxis(key,sim){
  const p=sim.res[1],m=sim.res[-1];
  return p&&m?axisFromQ(key,p.q,m.q,2/DEG):null;
}
function resid(key,links,q,roll){
  const T=xform(key,q,roll);
  return links.map(l=>{const A=T.p(l.A);const dx=A.x-l.F.x,dy=A.y-l.F.y,dz=A.z-l.F.z;return (dx*dx+dy*dy+dz*dz-l.L*l.L)/(2*l.L);});
}
function lin4(J,b){
  const n=4,M=J.map((r,i)=>r.concat([b[i]]));
  for(let c=0;c<n;c++){
    let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;
    if(Math.abs(M[p][c])<1e-10)return null;
    [M[c],M[p]]=[M[p],M[c]];
    for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/M[c][c];for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k];}
  }
  return M.map((r,i)=>r[n]/r[i]);
}
function newton(key,links,roll,q0){
  let q=q0.slice();const H=[1e-5,1e-5,1e-7,1e-7];
  for(let it=0;it<40;it++){
    const r=resid(key,links,q,roll);
    if(Math.max(...r.map(Math.abs))<1e-8)return q;
    const J=[[],[],[],[]];
    for(let j=0;j<4;j++){const qp=q.slice();qp[j]+=H[j];const rp=resid(key,links,qp,roll);for(let i=0;i<4;i++)J[i][j]=(rp[i]-r[i])/H[j];}
    const dx=lin4(J,r.map(v=>-v));if(!dx)return null;
    let s=1;const mt=Math.max(Math.abs(dx[0]),Math.abs(dx[1])),ma=Math.max(Math.abs(dx[2]),Math.abs(dx[3]));
    if(mt>8)s=Math.min(s,8/mt);if(ma>0.08)s=Math.min(s,0.08/ma);
    q=q.map((v,i)=>v+s*dx[i]);
  }
  const r=resid(key,links,q,roll);
  return Math.max(...r.map(Math.abs))<1e-6?q:null;
}
function metrics(key,links,q,roll){
  const T=xform(key,q,roll),M=T.M,a=axX(key),R=state.tireD/2,ht=state.track/2;
  const At=[],ends=[];
  links.forEach((l,i)=>{
    const A=T.p(l.A);At.push(A);
    const v=[l.F.x-A.x,l.F.y-A.y,l.F.z-A.z],n=Math.hypot(...v),u=v.map(x=>x/n);
    const bi=l.bolt,ba=[M[0][bi],M[1][bi],M[2][bi]];
    ends.push({i,lk:l.lk,side:l.side,end:'frame',ang:Math.asin(Math.min(1,Math.abs(u[bi])))*DEG});
    ends.push({i,lk:l.lk,side:l.side,end:'axle',ang:Math.asin(Math.min(1,Math.abs(u[0]*ba[0]+u[1]*ba[1]+u[2]*ba[2])))*DEG});
  });
  let worst=ends[0];ends.forEach(e=>{if(e.ang>worst.ang)worst=e;});
  const wl=T.p({x:a,y:ht,z:R}),wr=T.p({x:a,y:-ht,z:R});
  const sg=key==='front'?1:-1;
  // v2 (F1): the steer is the plan angle of the axle line (the wheels' spin axis) seen from above. The Euler yaw q[2]
  // isn't, once the axle is both pitched and rolled (plan angle ≈ yaw − pitch × roll).
  const yaw=Math.atan2(-M[0][1],M[1][1])*DEG;
  // shocks: eye-to-eye length against their travel
  const sk=state[key].shock;
  const shocks=shocksFor(key).map(s0=>{const A=T.p(s0.A),len=Math.hypot(s0.F.x-A.x,s0.F.y-A.y,s0.F.z-A.z);
    return {side:s0.side,A,F:s0.F,len,st:len<sk.min-1e-6?'bottoms out':len>sk.max+1e-6?'tops out':''};});
  // link-to-tire contact: any point of a link inside a tire's cylinder, checked in the axle's own frame
  const lr=Math.max(0,state.linkD||0)/2; // v2 (F4): links are rods of the link diameter, not lines
  const touch=[],tin=ht-state.tireW/2-lr,tout=ht+state.tireW/2+lr,Cx=T.C;
  links.forEach((l,i)=>{const A=At[i];
    for(let s=0;s<=16;s++){const t=s/16,v=[A.x+(l.F.x-A.x)*t-Cx.x,A.y+(l.F.y-A.y)*t-Cx.y,A.z+(l.F.z-A.z)*t-Cx.z];
      const px=M[0][0]*v[0]+M[1][0]*v[1]+M[2][0]*v[2],py=M[0][1]*v[0]+M[1][1]*v[1]+M[2][1]*v[2],pz=M[0][2]*v[0]+M[1][2]*v[1]+M[2][2]*v[2];
      if(Math.abs(py)>=tin&&Math.abs(py)<=tout&&Math.hypot(px,pz)<=R+lr){touch.push(i);break;}}
  });
  // anti-squat (rear) / anti-lift (front), one instant center per side in side view
  const xo=key==='front'?0:state.wb;
  const cgE=state.cg-hv();
  const asSide=side=>{
    const iu=links.findIndex(l=>l.lk==='upper'&&(l.side===side||l.side===0)),il=links.findIndex(l=>l.lk==='lower'&&l.side===side);
    const w=side>0?wl:wr,cx=w.x,cz=w.z-R;
    const ic=isect2(At[iu],links[iu].F,At[il],links[il].F);
    let slope=null;
    if(ic){if(Math.abs(ic.x-cx)>1e-6)slope=(ic.z-cz)/(ic.x-cx);}
    else{const l1=At[il],l2=links[il].F;if(Math.abs(l2.x-l1.x)>1e-6)slope=(l2.z-l1.z)/(l2.x-l1.x);}
    const pct=slope!=null&&state.cg>0&&cgE>0?100*slope*(xo-cx)/cgE:null;
    return {ic,cx,cz,slope,pct};
  };
  const asL=asSide(1),asR=asSide(-1);
  // whole-axle value: one instant center from the averaged upper and lower link lines in side view
  const avgP=idx=>({x:idx.reduce((s,i)=>s+i.x,0)/idx.length,z:idx.reduce((s,i)=>s+i.z,0)/idx.length});
  const ui=[],li=[];links.forEach((l,i)=>{if(l.lk==='upper')ui.push(i);if(l.lk==='lower')li.push(i);});
  const uA=avgP(ui.map(i=>At[i])),uF=avgP(ui.map(i=>links[i].F)),lA=avgP(li.map(i=>At[i])),lF=avgP(li.map(i=>links[i].F));
  const cxm=(wl.x+wr.x)/2,czm=(wl.z+wr.z)/2-R;
  const icm=isect2(uA,uF,lA,lF);
  let sm=null;
  if(icm){if(Math.abs(icm.x-cxm)>1e-6)sm=(icm.z-czm)/(icm.x-cxm);}
  else if(Math.abs(lF.x-lA.x)>1e-6)sm=(lF.z-lA.z)/(lF.x-lA.x);
  const asAvg=sm!=null&&state.cg>0&&cgE>0?100*sm*(xo-cxm)/cgE:null;
  return {q,roll,T,At,ends,worst,yaw,effect:sg*yaw,ty:q[1],pitch:q[3]*DEG,wbL:sg*(wl.x-a),wbR:sg*(wr.x-a),wl,wr,asL,asR,asAvg,xo,shocks,touch};
}
/* first articulation, either direction, where a test fails */
function scanLimit(sim,test){
  if(!sim||!sim.res[0])return null;
  if(test(sim.res[0]))return {at:0};
  for(let d=1;d<=RANGE;d++){const a=sim.res[d],b=sim.res[-d];
    if(!a&&!b)return {locked:d-1};
    if((a&&test(a))||(b&&test(b)))return {at:d};}
  return {past:true};
}
const bindTest=lim=>m=>m.worst.ang>lim;
const shockTest=m=>m.shocks.some(s=>s.st);
const touchTest=m=>m.touch.length>0;
const limTxt=b=>!b?'–':b.at!=null?(b.at===0?'At ride height':`${b.at}°`):b.locked!=null?`Locks at ${b.locked}°`:`Past ${RANGE}°`;
const limNum=b=>!b?null:b.at!=null?b.at:b.locked!=null?b.locked:RANGE+1;
function isect2(p1,p2,p3,p4){
  const d=(p1.x-p2.x)*(p3.z-p4.z)-(p1.z-p2.z)*(p3.x-p4.x);
  if(Math.abs(d)<1e-9)return null;
  const a=p1.x*p2.z-p1.z*p2.x,b=p3.x*p4.z-p3.z*p4.x;
  return {x:(a*(p3.x-p4.x)-(p1.x-p2.x)*b)/d,z:(a*(p3.z-p4.z)-(p1.z-p2.z)*b)/d};
}
const RANGE=60;
function simulate(key,c){
  const links=linksFor(key);
  const out={links,res:{},lock:{pos:null,neg:null}};
  if(c.problem)return out;
  const q0=newton(key,links,0,[0,0,0,0]);
  if(!q0)return out;
  out.res[0]=metrics(key,links,q0,0);
  [1,-1].forEach(dir=>{
    let prev=q0,prev2=q0;
    for(let k=1;k<=RANGE;k++){
      const deg=dir*k,roll=deg/DEG;
      let q=newton(key,links,roll,prev.map((v,i)=>2*v-prev2[i]));
      if(!q)q=newton(key,links,roll,prev);
      const sane=q&&Math.abs(q[2])<0.6&&Math.abs(q[3])<0.8&&Math.abs(q[0])<60&&Math.abs(q[1])<60&&Math.abs(q[2]-prev[2])<0.08;
      if(!sane){out.lock[dir>0?'pos':'neg']=k-1;break;}
      out.res[deg]=metrics(key,links,q,roll);prev2=prev;prev=q;
    }
  });
  return out;
}
function withState(st,fn){const keep=state;state=st;try{return fn();}finally{state=keep;}}
function simsNow(){
  const C={rear:calc('rear'),front:calc('front')};
  const S={rear:simulate('rear',C.rear),front:simulate('front',C.front)};
  ['front','rear'].forEach(k=>{
    if(!S[k].res[0]){if(!C[k].problem)C[k].problem=C[k].three?'The links can’t hold the axle in place. Check that the panhard runs across the truck and that the links aren’t all parallel.':'The links can’t hold the axle in place. Check that at least one pair is angled toward each other from above.';return;}
    // roll center from the solved motion; at ride height on a symmetric 4-link it equals the drawn construction
    const ax=instAxis(k,S[k]);if(ax){C[k].rc=ax.rc;C[k].m=ax.m;C[k].yoff=ax.yoff;}
  });
  return {C,S,H:{front:heaveSweep('front',C.front),rear:heaveSweep('rear',C.rear)}};
}
/* bump and droop: axle moved straight up (+) or down (-) relative to the chassis, no articulation */
const HRANGE=25;
function heaveSweep(key,c){
  const out={};if(c.problem)return out;
  const links=linksFor(key),keep=state.heave;
  try{
    [1,-1].forEach(dir=>{let prev=[0,0,0,0];
      for(let k=dir>0?0:1;k<=HRANGE;k++){const h=dir*k;state.heave=h;
        const q=newton(key,links,0,prev);if(!q)break;
        const m=metrics(key,links,q,0);
        const qp=newton(key,links,1/DEG,q),qm=newton(key,links,-1/DEG,q);
        const ax=qp&&qm?axisFromQ(key,qp,qm,2/DEG):null;
        out[h]={as:m.asAvg,rc:ax?ax.rc-h:null,ty:m.ty,pitch:m.pitch,shock:m.shocks[0].len,steer:null};
        prev=q;}
    });
  } finally{state.heave=keep;}
  return out;
}
/* quick solve of the results the sensitivity table ranks */
function quickEval(key){
  const c=calc(key);if(c.problem)return null;
  const links=linksFor(key);
  const q0=newton(key,links,0,[0,0,0,0]);if(!q0)return null;
  const qp=newton(key,links,1/DEG,q0),qm=newton(key,links,-1/DEG,q0);
  const ax=qp&&qm?axisFromQ(key,qp,qm,2/DEG):null;
  const rc=ax?ax.rc:c.rc;
  const out={rc,as0:metrics(key,links,q0,0).asAvg,steer10:null,rod30:null};
  let prev=q0,prev2=q0;
  for(let d=2;d<=30;d+=2){
    const r=d/DEG;let q=newton(key,links,r,prev.map((v,i)=>2*v-prev2[i]));if(!q)q=newton(key,links,r,prev);
    if(!q)break;prev2=prev;prev=q;
    if(d===10)out.steer10=metrics(key,links,q,r).effect;
    if(d===30)out.rod30=metrics(key,links,q,r).worst.ang;
  }
  return out;
}
const SKEYS=['rc','steer10','as0','rod30'];
function sensFor(key){
  const base=quickEval(key);if(!base)return null;
  const d={};
  fieldsFor(key).forEach(f=>{
    const o=state[key][f.lk][f.end],v=o[f.dim];
    o[f.dim]=v+0.5;const p=quickEval(key);o[f.dim]=v-0.5;const m=quickEval(key);o[f.dim]=v;
    const r={};SKEYS.forEach(k=>{r[k]=p&&m&&p[k]!=null&&m[k]!=null?p[k]-m[k]:null;});
    d[`${f.lk}.${f.end}.${f.dim}`]=r;
  });
  return {base,d};
}
function atFlex(sim,deg){
  if(sim.res[deg])return {m:sim.res[deg],deg,locked:false};
  const lim=deg>0?sim.lock.pos:sim.lock.neg;
  if(lim==null)return {m:sim.res[0]||null,deg:0,locked:false};
  const d=deg>0?lim:-lim;
  return {m:sim.res[d]||null,deg:d,locked:true};
}
const endName=e=>`${e.lk}, ${e.end} end${e.side?`, ${e.side>0?'left':'right'}`:''}`;

