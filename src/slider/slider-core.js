const TAU=Math.PI*2;

/* ============================================================
   GEOMETRY CORE  (pure — no DOM access below this block until the
   UI-WIRING marker further down)
   Coordinate convention, local slider space (x,u,v):
     x — along the slider's length, 0..sliderLength
     u — outboard depth, 0 at the inboard fit line .. sliderWidth
     v — height, 0 at the profile's own low point, upward
   ============================================================ */

function circlePts(cu,cv,r,segs){
  const a=[]; for(let i=0;i<segs;i++){const t=TAU*i/segs; a.push([cu+r*Math.cos(t),cv+r*Math.sin(t)]);} return a;
}
function polyArea(pts){let a=0;for(let i=0;i<pts.length;i++){const [x0,y0]=pts[i],[x1,y1]=pts[(i+1)%pts.length];a+=x0*y1-x1*y0;}return a/2;}
function ensureCCW(pts){return polyArea(pts)<0?pts.slice().reverse():pts;}

function triangulate(pts){
  const n=pts.length; if(n<3) return [];
  let idx=pts.map((_,i)=>i);
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const pointInTri=(p,a,b,c)=>{
    const d1=cross(a,b,p),d2=cross(b,c,p),d3=cross(c,a,p);
    const hasNeg=(d1<0)||(d2<0)||(d3<0), hasPos=(d1>0)||(d2>0)||(d3>0);
    return !(hasNeg&&hasPos);
  };
  const tris=[]; let guard=0;
  while(idx.length>3 && guard++<20000){
    let earFound=false;
    for(let k=0;k<idx.length;k++){
      const i0=idx[(k-1+idx.length)%idx.length], i1=idx[k], i2=idx[(k+1)%idx.length];
      const a=pts[i0],b=pts[i1],c=pts[i2];
      if(cross(a,b,c)<=1e-9) continue;
      let ok=true;
      for(let j=0;j<idx.length;j++){
        const pj=idx[j]; if(pj===i0||pj===i1||pj===i2) continue;
        if(pointInTri(pts[pj],a,b,c)){ok=false;break;}
      }
      if(ok){tris.push([i0,i1,i2]); idx.splice(k,1); earFound=true; break;}
    }
    if(!earFound) break;
  }
  if(idx.length===3) tris.push([idx[0],idx[1],idx[2]]);
  return tris;
}

function thickenOpen(pts,thick){
  const n=pts.length, nx=new Float64Array(n), ny=new Float64Array(n);
  for(let i=0;i<n;i++){
    let ax,ay;
    if(i===0){ax=pts[1][0]-pts[0][0];ay=pts[1][1]-pts[0][1];}
    else if(i===n-1){ax=pts[n-1][0]-pts[n-2][0];ay=pts[n-1][1]-pts[n-2][1];}
    else {ax=pts[i+1][0]-pts[i-1][0];ay=pts[i+1][1]-pts[i-1][1];}
    const L=Math.hypot(ax,ay)||1; nx[i]=-ay/L; ny[i]=ax/L;
  }
  const h=thick/2;
  const side1=pts.map((p,i)=>[p[0]+nx[i]*h,p[1]+ny[i]*h]);
  const side2=pts.map((p,i)=>[p[0]-nx[i]*h,p[1]-ny[i]*h]).reverse();
  return ensureCCW([...side1,...side2]);
}

/* apexDir (radians, standard math convention: 0=+u, PI/2=+v) lets the
   "face the rocks" orientation control (see taperOrientation) rotate
   where the point sits, without changing the belly radius or rise --
   defaults to straight up (PI/2), which is exactly the original hardcoded
   formula this generalizes, so every existing caller/config is untouched. */
function teardropProfile(cu,cv,r,rise,segs,apexDir){
  apexDir=(apexDir==null)?Math.PI/2:apexDir;
  const d=r+rise;
  if(d<=r+1e-6) return circlePts(cu,cv,r,segs);
  const ac=Math.acos(Math.min(1,r/d));
  const rightAngle=apexDir-ac, leftAngle=apexDir+ac;
  const apex=[cu+d*Math.cos(apexDir),cv+d*Math.sin(apexDir)], pts=[apex];
  const sweep=rightAngle-(leftAngle-TAU);
  const steps=Math.max(16,Math.round(segs*sweep/TAU));
  for(let i=0;i<=steps;i++){ const t=rightAngle-sweep*i/steps; pts.push([cu+r*Math.cos(t),cv+r*Math.sin(t)]); }
  return ensureCCW(pts);
}

function point3(axis,level,p){
  if(axis==='x') return [level,p[0],p[1]];   // p=(u,v)
  if(axis==='u') return [p[0],level,p[1]];   // p=(x,v)
  return [p[0],p[1],level];                  // axis==='v', p=(x,u)
}

function loftAxis(profileLo,axis,lo,hi,out,capLo,capHi,profileHi){
  profileHi=profileHi||profileLo;
  const n=profileLo.length;
  // point3's (x,u,v)->(X,Y,Z) mapping is an odd permutation for axis='u'
  // (extrusion axis lands in the *middle* slot) versus 'x'/'v' -- that
  // flips triangle winding/normals unless corrected here.
  const flip=axis==='u';
  const T=flip
    ? (A,B,C)=>out.push(A[0],A[1],A[2],C[0],C[1],C[2],B[0],B[1],B[2])
    : (A,B,C)=>out.push(A[0],A[1],A[2],B[0],B[1],B[2],C[0],C[1],C[2]);
  // a coincident pair (P00===P01, or P10===P11) means this "quad" is
  // really just a triangle already -- one loft ring holds two identical
  // points here (e.g. a padded through-hole reconciliation duplicate, see
  // throughHoleCut). Emitting both half-triangles in that case would push
  // one that's fully degenerate (zero area, a repeated vertex) AND double
  // up the real diagonal edge it shares with its non-degenerate twin,
  // which breaks the exactly-one-reverse-per-edge manifold invariant.
  // Skip whichever half is degenerate; the other already *is* the single
  // triangle this spot needs.
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2];
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    const P00=point3(axis,lo,profileLo[i]), P01=point3(axis,lo,profileLo[j]);
    const P10=point3(axis,hi,profileHi[i]), P11=point3(axis,hi,profileHi[j]);
    if(!same(P00,P01)) T(P00,P01,P11);
    if(!same(P10,P11)) T(P00,P11,P10);
  }
  if(capLo) for(const [a,b,c] of triangulate(profileLo))
    T(point3(axis,lo,profileLo[c]),point3(axis,lo,profileLo[b]),point3(axis,lo,profileLo[a]));
  if(capHi) for(const [a,b,c] of triangulate(profileHi))
    T(point3(axis,hi,profileHi[a]),point3(axis,hi,profileHi[b]),point3(axis,hi,profileHi[c]));
}

function annularPrism(cu,cv,axis,lo,hi,rOuter,rInner,segs,out,capLo,capHi){
  // capLo/capHi default true (every existing caller omits them, so this is
  // purely additive) -- set either false when this prism's own end is a
  // shared internal boundary against ANOTHER prism/cap built separately
  // (e.g. a counterbore's step, see annularCap/counterboreCut above),
  // rather than a true standalone end that needs its own closing face.
  capLo = capLo!==false; capHi = capHi!==false;
  // same axis='u' parity correction as loftAxis (see comment there).
  const flip=axis==='u';
  const T=flip
    ? (A,B,C)=>out.push(A[0],A[1],A[2],C[0],C[1],C[2],B[0],B[1],B[2])
    : (A,B,C)=>out.push(A[0],A[1],A[2],B[0],B[1],B[2],C[0],C[1],C[2]);
  const outerAt=i=>{const t=TAU*i/segs; return [cu+rOuter*Math.cos(t),cv+rOuter*Math.sin(t)];};
  const innerAt=i=>{const t=TAU*i/segs; return [cu+rInner*Math.cos(t),cv+rInner*Math.sin(t)];};
  for(let i=0;i<segs;i++){
    const j=(i+1)%segs;
    const oa=outerAt(i), ob=outerAt(j);
    const P00=point3(axis,lo,oa), P01=point3(axis,lo,ob), P10=point3(axis,hi,oa), P11=point3(axis,hi,ob);
    T(P00,P01,P11); T(P00,P11,P10);
    if(rInner>0){
      const ia=innerAt(i), ib=innerAt(j);
      const Q00=point3(axis,lo,ia), Q01=point3(axis,lo,ib), Q10=point3(axis,hi,ia), Q11=point3(axis,hi,ib);
      T(Q01,Q00,Q10); T(Q01,Q10,Q11);
      if(capHi){ T(point3(axis,hi,oa),point3(axis,hi,ob),point3(axis,hi,ib)); T(point3(axis,hi,oa),point3(axis,hi,ib),point3(axis,hi,ia)); }
      if(capLo){ T(point3(axis,lo,oa),point3(axis,lo,ib),point3(axis,lo,ob)); T(point3(axis,lo,oa),point3(axis,lo,ia),point3(axis,lo,ib)); }
    }
  }
  if(rInner<=0){
    for(let i=0;i<segs;i++){
      const j=(i+1)%segs, oa=outerAt(i), ob=outerAt(j);
      if(capHi) T(point3(axis,hi,[cu,cv]),point3(axis,hi,oa),point3(axis,hi,ob));
      if(capLo) T(point3(axis,lo,[cu,cv]),point3(axis,lo,ob),point3(axis,lo,oa));
    }
  }
}

/* ---- per-style cross section --------------------------------------
   Plate-like styles (flat/angled/boatside/stepwing) are built from an
   open centerline that gets thickened -- exposed as its own function
   so mounting pads can re-run it at a wider uMax (see padProfile). */
const PLATE_STYLES=new Set(['flat','angled','boatside','stepwing']);

/* taperOrientation ("face the rocks"): for the two styles whose centerline
   actually curves/kicks up across the width (stepwing's wing, boatside's
   whole rise), reflect u -> uMax-u -- the same axis mirrorU already
   reflects for Wall position, just applied to the shape-generating input
   here instead of a post-build transform, so it never touches hole
   positions (those are computed elsewhere, against the same fixed u=0
   (inboard)/u=uMax (outboard) frame regardless of this flag). Default
   ("away") reproduces every existing style's shipped geometry unchanged.
   Flat has no across-width shape to flip; Angled's ramp isn't a
   curve/taper feature this spec calls out, so it's left alone too. */
function plateCenterline(P,uMax){
  const ang=P.desiredAngle*Math.PI/180;
  const flip=P.taperOrientation==='toward';
  if(P.style==='flat') return [[0,P.plateThickness/2],[uMax,P.plateThickness/2]];
  if(P.style==='angled'){ const L=uMax/Math.cos(ang); return [[0,0],[L*Math.cos(ang),L*Math.sin(ang)]]; }
  if(P.style==='stepwing'){
    const wingLen=Math.min(uMax*0.45,P.wingLength), flatLen=uMax-wingLen, rise=wingLen*Math.tan(ang);
    const pts=[[0,0],[flatLen,0],[uMax,rise]];
    return flip ? pts.map(p=>[uMax-p[0],p[1]]) : pts;
  }
  if(P.style==='boatside'){
    const vMax=P.profileRise, N=28, pts=[];
    for(let i=0;i<=N;i++){const tt=i/N*Math.PI/2; pts.push([uMax*Math.sin(tt),vMax*(1-Math.cos(tt))]);}
    return flip ? pts.map(p=>[uMax-p[0],p[1]]) : pts;
  }
  throw new Error('plateCenterline: not a plate style '+P.style);
}

/* ---- "tapered-rail" style: thickness as a function of (x,u) ------------
   Unlike the other plate styles (a single centerline thickened by a
   constant P.plateThickness, reused unchanged along most of the length),
   this style's whole point is that thickness varies continuously along
   BOTH the length axis and the width axis, so it gets its own profile
   generator instead of plateCenterline()/thickenOpen(). Boundary values:
     x=taperPeakPosition*length, u=0 (inboard)  -> thicknessInboard (global max)
     x=0 (front tip)                             -> scaled down by thicknessFront/thicknessPeak
     x=length (rear tip)                         -> scaled down by thicknessRear/thicknessPeak
     u=uMax (outboard), any x                    -> thicknessOutboard*(length factor at that x)
   i.e. thickness(x,u) = thicknessInboard * widthFactor(u) * lengthFactor(x),
   with widthFactor(0)=1, widthFactor(uMax)=thicknessOutboard/thicknessInboard,
   and lengthFactor(peak)=1, lengthFactor(0)=thicknessFront/thicknessPeak,
   lengthFactor(length)=thicknessRear/thicknessPeak -- so the two axes hit
   their named thickness exactly along the inboard edge / at the peak
   station, and blend smoothly (never negative, never crease) everywhere
   else, with the true global max sitting where both curves peak: near the
   frame rail, mid-length. */
function easeSharp(t,sharpness){
  t=clamp(t,0,1);
  const s=t*t*(3-2*t); // smoothstep, 0..1
  // taperSharpness in [0.2,1.0]: lower = exponent grows = curve stays near
  // the thin end longer then rises sharply close to the peak ("pronounced");
  // higher (near 1.0) = exponent ~1 = plain smoothstep ("gradual", the most
  // even ramp available). Either way it's smooth (C1-ish) with no crease.
  const k=1/Math.max(0.05,sharpness);
  return Math.pow(s,k);
}
/* v0.3.4 "Extra smooth (C2)" curve option (taperCurve:'c2'): smootherstep in
   place of smoothstep. Zero slope AND zero curvature at both ends, so the two
   halves of the length taper meet at the peak with no curvature jump, and
   pow(s,k) with k>=1 stays C2. Any other value is today's easeSharp, called
   unchanged, so every existing build is byte-identical. */
function smootherstep(t){ t=clamp(t,0,1); return t*t*t*(t*(6*t-15)+10); }
function easeCurve(P,t,sharpness){
  if(!(P&&P.taperCurve==='c2')) return easeSharp(t,sharpness);
  const k=1/Math.max(0.05,sharpness);
  return Math.pow(smootherstep(t),k);
}
/* ---- v0.38.0 Underside shaping (Slider_Underside_and_Drag_Spec.md part A) ----
   The rock-facing side keeps sloping up to the outboard edge, so a rock can't park on a level strip.
   Curved (undersideShape 'curved', the default): today's S-curve plus
     edgeSlope  a straight slope in degrees under the whole width (at the deepest station); the curve takes
                what the slope leaves, so the inboard thickness stays the total depth
     rampOn     a flat run at full depth between a front and a rear ramp, in place of the single peak
   Flat-sided ('flat'): the smallest of three planes, the side (sideAngle) and the two ramps, with the
     creases between them rounded over ridgeRound mm each side.
   Absent or 0 / off = the shape before v0.38.0, byte for byte. The outboard edge is straight in all of them. */
function flatSidedOn(P){ return !!P&&P.undersideShape==='flat'&&!P.flatBody; }
function shapedUnderside(P){ return rampsOn(P)||(!!P&&!P.flatBody&&(+P.edgeSlope||0)>0); }
function rampsOn(P){ return !!P&&!P.flatBody&&(P.undersideShape==='flat'||!!P.rampOn); }
/* the ramp lengths as built: each at least a few mm and at most the slider's length */
function rampLengths(P){
  const L=Math.max(1,+P.sliderLength||1), lo=Math.min(5,L/2), one=v=>clamp(+v||75,lo,L);
  let f=one(P.rampFront), r=P.rampSame===false?one(P.rampRear):f;
  // curved ramps that would overlap shrink together until they meet; flat-sided ones keep their slope and cross
  const over=f+r>L;
  if(over&&!flatSidedOn(P)){ const k=L/(f+r); f*=k; r*=k; }
  return {f,r,run:Math.max(0,L-f-r),over};
}
/* the three planes of a flat-sided underside: d the full depth at the frame edge, tS / tF / tR the slopes */
function flatSidedPlanes(P,W){
  const L=Math.max(1,+P.sliderLength||1), edge=Math.max(0.4,+P.thicknessOutboard||4), tS=Math.tan(clamp(+P.sideAngle||17,1,45)*Math.PI/180), d=edge+W*tS;
  const q=rampLengths(P), tipF=clamp(+P.thicknessFront||4,0.4,d), tipR=clamp(+P.thicknessRear||4,0.4,d);
  return {L,W,edge,d,tS,tipF,tipR,tF:(d-tipF)/q.f,tR:(d-tipR)/q.r,f:q.f,r:q.r};
}
function flatSidedThicknessAt(P,x,u,uMax){
  const g=flatSidedPlanes(P,uMax), R=clamp(+P.ridgeRound||0,0,40);
  if(P.taperOrientation==='toward') u=uMax-u;
  const side=g.edge+(uMax-u)*g.tS, fr=g.tipF+x*g.tF, re=g.tipR+(g.L-x)*g.tR;
  /* the blend fades out toward the thinnest of the edge and tips, so the outboard edge keeps its full
     thickness end to end instead of losing a quarter of the blend */
  const lo=Math.min(g.edge,g.tipF,g.tipR), blend=(a,b,k)=>sminQ(a,b,Math.min(k,2*Math.max(0,Math.min(a,b)-lo)));
  return blend(blend(fr,re,R*(g.tF+g.tR)),side,R*Math.hypot(g.tS,Math.max(g.tF,g.tR)));
}
/* Flat-sided works its depth out from the edge and the angle: write it to the fields the rest of the app
   reads, and drop what doesn't apply. Pads come back only where a frame bolt is short of wall. */
const onLattice=t=>Math.round(t*5000)/5000;
function undersideNormalizeP(P){
  if(!flatSidedOn(P)) return P;
  const d=onLattice(flatSidedPlanes(P,Math.max(1,+P.sliderWidth||1)).d);
  P.thicknessInboard=d; P.thicknessPeak=d; P.shoulderWidth=0; P.contourFullness=0;
  return P;
}
/* extra loft stations, so the ramps' curves and the creases between the faces don't show facets */
function rampBreakpoints(P){
  const xs=[]; if(!rampsOn(P)) return xs;
  const L=P.sliderLength, n=Math.ceil(L/2); for(let i=0;i<=n;i++) xs.push(L*i/n);
  const q=rampLengths(P); xs.push(q.f,L-q.r);
  return xs.filter(x=>x>=0&&x<=L);
}
/* where the full depth is reached with ramps on: bodyTopPlane has to sample it */
function rampPeakXs(P){
  if(!rampsOn(P)) return [];
  const L=P.sliderLength, q=rampLengths(P), xs=[q.f,L-q.r,(q.f+L-q.r)/2];
  if(flatSidedOn(P)){ const g=flatSidedPlanes(P,Math.max(1,+P.sliderWidth||1)); xs.push((g.tipR-g.tipF+L*g.tR)/Math.max(1e-9,g.tF+g.tR)); }
  return xs.map(x=>clamp(x,0,L));
}
/* the edge slope as built, in degrees: it can't rise further than the depth between the edge and the frame side */
function edgeSlopeBuilt(P){
  const W=Math.max(1,+P.sliderWidth||1), sh=clamp(+P.shoulderWidth||0,0,W*0.9), rise=Math.max(0,P.thicknessInboard-P.thicknessOutboard);
  return Math.min(clamp(+P.edgeSlope||0,0,45),Math.atan(rise/Math.max(1e-6,W-sh))*180/Math.PI);
}
/* What the sideways slope of the rock face is at its deepest station: the shallowest and steepest angle in
   degrees, the angle at the outboard edge, and the share of the width under 8 degrees. */
function undersideSlopes(P){
  const W=Math.max(1,+P.sliderWidth||1), L=P.sliderLength;
  let x=clamp(isFinite(+P.taperPeakPosition)?+P.taperPeakPosition:0.5,0,1)*L;
  if(rampsOn(P)){ const uIn=P.taperOrientation==='toward'?W:0; x=rampPeakXs(P).reduce((a,b)=>taperedRailThicknessAt(P,b,uIn,W)>=taperedRailThicknessAt(P,a,uIn,W)?b:a); }
  const n=Math.max(12,Math.round(W)), a=[]; let prev=taperedRailThicknessAt(P,x,0,W);
  for(let i=1;i<=n;i++){ const t=taperedRailThicknessAt(P,x,W*i/n,W); a.push(Math.abs(Math.atan((t-prev)/(W/n)))*180/Math.PI); prev=t; }
  return {min:Math.min(...a),max:Math.max(...a),edge:P.taperOrientation==='toward'?a[0]:a[n-1],under8:a.filter(v=>v<7.9).length/n};
}
/* the thinnest the body gets anywhere, read from the shape (the settings miss the outboard tip corners) */
function thinnestOf(P){
  const W=Math.max(1,+P.sliderWidth||1), L=P.sliderLength; let m=Infinity;
  for(let i=0;i<=60;i++) for(let j=0;j<=12;j++) m=Math.min(m,taperedRailThicknessAt(P,L*i/60,W*j/12,W));
  return m;
}
function taperedRailLengthFactor(P,x){
  if(rampsOn(P)){
    const L=P.sliderLength, q=rampLengths(P), front=x<=q.f, s=front?x/q.f:(x>=L-q.r?(L-x)/q.r:1);
    const endFrac=(front?P.thicknessFront:P.thicknessRear)/P.thicknessPeak;
    return endFrac+(1-endFrac)*easeCurve(P,clamp(s,0,1),clamp(P.taperSharpness,0.05,1));
  }
  const L=P.sliderLength, peakX=clamp(P.taperPeakPosition,0,1)*L;
  const sharp=clamp(P.taperSharpness,0.05,1);
  let endFrac,segT;
  if(x<=peakX){ endFrac=P.thicknessFront/P.thicknessPeak; segT=peakX>1e-6?clamp(x/peakX,0,1):1; }
  else { endFrac=P.thicknessRear/P.thicknessPeak; segT=(L-peakX)>1e-6?clamp((L-x)/(L-peakX),0,1):1; }
  const eased=easeCurve(P,segT,sharp); // 0 at this end, 1 at the peak station
  return endFrac+(1-endFrac)*eased;
}
function taperedRailWidthFactor(P,u,uMax){
  // taperOrientation ("face the rocks"): reuses mirrorU's own u -> uMax-u
  // reflection against this style's continuous thickness field, so
  // "toward rocks" keeps full (inboard-thickness) material at the
  // outboard/rock-facing edge and thins toward the inboard edge instead --
  // the same axis Wall position already mirrors, applied to the shape
  // formula here rather than a post-build transform (so it never moves
  // hole positions, which are computed independently). Default ("away")
  // is the original, unreflected formula.
  if(P.taperOrientation==='toward') u=uMax-u;
  if(flatSidedOn(P)){ const g=flatSidedPlanes(P,uMax); return (g.edge+(uMax-u)*g.tS)/g.d; }
  const outFrac=P.thicknessOutboard/P.thicknessInboard;
  // Frame shoulder width (rock-face fullness): a band next to the frame
  // edge that holds full inboard thickness before the taper starts -- the
  // "fuller contour to the frame mount". 0 = original formula.
  const sh=clamp(+P.shoulderWidth||0,0,uMax*0.9);
  const uEff= sh>0 ? Math.max(0,u-sh)*uMax/Math.max(1e-6,uMax-sh) : u;
  const segT=uMax>1e-6?clamp(1-uEff/uMax,0,1):1; // 0 at outboard edge, 1 at inboard edge
  let eased=easeCurve(P,segT,0.5); // fixed moderate smoothness -- no separate control requested for this axis
  // Contour fullness: blends the concave S-ramp toward a convex, "full
  // shoulder" curve that stays thick most of the way out. 0 = original.
  const full=clamp(+P.contourFullness||0,0,1);
  if(full>0){ const convex=1-Math.pow(1-segT,3); eased=eased+(convex-eased)*full; }
  // v0.38.0 Edge slope: a straight slope under the whole width, the curve scaled into what is left
  const slope=clamp(+P.edgeSlope||0,0,45), rise=P.thicknessInboard-P.thicknessOutboard;
  if(slope>0&&rise>1e-6&&!P.flatBody){ const s=Math.min(1,(uMax-sh)*Math.tan(slope*Math.PI/180)/rise); eased=s*segT+(1-s)*eased; }
  return outFrac+(1-outFrac)*eased;
}
/* ---- End shape: soft planar approach cut (end-shape-and-approach-angle.md)
   A flat plane across each end, at a dialed angle, so the nose presents a
   ramp to an oncoming rock instead of the square vertical wall the loft
   otherwise ends in. Because this style's body is a pure height field
   sampled densely per station, the cut is just a min() against the plane --
   and a SOFT cut is a smooth-min, which blends the plane into the
   contoured surface over a controllable radius with no boolean, no fillet
   solid and no new loft machinery. Everything that reads the field
   (the frame-mount tab's attach line via inboardTopAt, boss/bracket
   seating via verticalSpanAt, the counterbore and through-body bolt
   clamps) therefore follows the cut automatically.
   Off, or with both angles at 0, endCutHeightAt returns Infinity and the
   field is untouched -- byte-identical to a pre-feature build. */
function sminQ(a,b,k){
  if(!(k>0)) return Math.min(a,b);
  const h=Math.max(0,k-Math.abs(a-b))/k;
  return Math.min(a,b)-h*h*k*0.25;
}
/* Minimum material at the extreme tip. A tip height of 0 is geometrically
   fine (the field's own 0.4mm floor keeps the mesh manifold) but prints as
   an unusable feather edge, so the resolved tip is floored at two
   extrusion widths -- the raw value is still what the warning reports. */
function endCutTipMin(P){ return Math.max(1.2, 2*(+P.nozzle||0.6)); }
function endCutFront(P){
  if(!P.endShapeEnabled) return null;
  const a=+P.endCutAngleFront||0;
  if(!(a>0)) return null;
  return {angle:a, tip:Math.max(+P.endCutTipFront||0,endCutTipMin(P)), rawTip:+P.endCutTipFront||0};
}
function endCutRear(P){
  if(!P.endShapeEnabled) return null;
  const mirror=P.endMirror!==false;
  const a=mirror?(+P.endCutAngleFront||0):(+P.endCutAngleRear||0);
  if(!(a>0)) return null;
  const t=mirror?(+P.endCutTipFront||0):(+P.endCutTipRear||0);
  return {angle:a, tip:Math.max(t,endCutTipMin(P)), rawTip:t};
}
function endCutActive(P){ return !!(endCutFront(P)||endCutRear(P)); }
function endCutHeightAt(P,x){
  const L=P.sliderLength;
  let h=Infinity;
  const f=endCutFront(P);
  if(f) h=Math.min(h, f.tip+Math.tan(f.angle*Math.PI/180)*x);
  const r=endCutRear(P);
  if(r) h=Math.min(h, r.tip+Math.tan(r.angle*Math.PI/180)*(L-x));
  return h;
}
/* The plane itself is straight and needs no extra stations, but the blend
   is curved over the soft radius and the point where the plane enters the
   material is a curvature discontinuity -- baseXs' ~6mm spacing would
   facet it. Fed into stationXs in BOTH tapered loft branches. */
/* How far in from a tip the cut actually changes anything. This is both
   the number worth showing the user (a steep angle on an already-thin tip
   does almost nothing) and the gate on extra stations: a plane that never
   reaches the material must not add breakpoints, or it would retessellate
   a shape it doesn't change. */
function endCutReachFor(P,which){
  const end=(which==='rear')?endCutRear(P):endCutFront(P);
  if(!end) return 0;
  const Praw=Object.assign({},P,{endShapeEnabled:false});
  const L=P.sliderLength, lim=Math.min(L/2,120);
  let reach=0;
  for(let d=0;d<=lim;d+=0.5){
    const x=(which==='rear')?(L-d):d;
    if(Math.abs(taperedRailThicknessAt(P,x,0,P.sliderWidth)-taperedRailThicknessAt(Praw,x,0,P.sliderWidth))<0.02){ reach=d; break; }
    reach=d;
  }
  return reach;
}
function endCutReach(P){ return Math.max(endCutReachFor(P,'front'),endCutReachFor(P,'rear')); }
function endCutBreakpoints(P){
  const xs=[], L=P.sliderLength;
  if(!endCutActive(P)) return xs;
  const n=20;
  const rf=endCutReachFor(P,'front'), rr=endCutReachFor(P,'rear');
  // a soft edge blends a little past where the surfaces first differ
  const pad=Math.max(2,+P.endCutSoft||0);
  if(rf>0){ const z=Math.min(L/2,rf+pad); for(let i=0;i<=n;i++) xs.push(z*i/n); }
  if(rr>0){ const z=Math.min(L/2,rr+pad); for(let i=0;i<=n;i++) xs.push(L-z*i/n); }
  return xs;
}
function taperedRailThicknessAt(P,x,u,uMax){
  uMax=uMax==null?P.sliderWidth:uMax;
  const wf=taperedRailWidthFactor(P,u,uMax);
  const flatSided=flatSidedOn(P);
  let t=flatSided?flatSidedThicknessAt(P,x,u,uMax):P.thicknessInboard*wf*taperedRailLengthFactor(P,x);
  // Rock-face extra thickness: uniform added material over the whole
  // contoured (rock-facing) surface. 0 = original.
  const extra=+P.rockFaceExtra||0; if(extra>0) t+=extra;
  // Integrated frame mount pad boost: local extra thickness at each
  // through-body frame bolt, full at the frame edge fading to nothing at
  // the far edge, so bolts near the thin tips still get real meat.
  /* HOOK 4 + _bottomScaleBase (default off, v0.3.8 Smooth copy): the link solved ONE smooth
     thickness line for the base field (taper + rock-face extra) and the bolt walls; the scale
     applies to that base, the pads are left out (the solve already keeps every bolt wall), and
     a C1 soft floor replaces the hard 0.4 mm so a thin edge can't crease. */
  /* HOOK 4 "edges" (default off, v0.5.3 Slider_Top_Height_Spec.md §5.5): the Top mode sets the two edges
     separately -- the frame side (column uStar) gets the solved thickness T(x), the far edge (uFar) its
     target tOut(x) (its own thickness, never deeper than T) -- and the slider's own cross-section is
     stretched linearly between them, so its curve across the width is kept. Pads left out, C1 soft floor
     and the end cut as in the branch below. */
  if(P._bottomScaleBase==='edges'&&P._bottomEdges){
    const E=P._bottomEdges, T=E.T(x), tO=E.tOut(x);
    const w0=taperedRailWidthFactor(P,E.uStar,uMax), w1=taperedRailWidthFactor(P,E.uFar,uMax), lf=taperedRailLengthFactor(P,x);
    if(Math.abs(w0-w1)*P.thicknessInboard*lf<0.05){ const tRef=P.thicknessInboard*w0*lf+extra; t=tRef>1e-6?t*T/tRef:T; } // a flat own section: one scale
    else t=tO+(T-tO)*(wf-w1)/(w0-w1);
    const fl=0.4, kn=0.3, dd=t-fl;
    t=dd>=kn?t:(dd<=-kn?fl:fl+(dd+kn)*(dd+kn)/(4*kn));
    const hCut0=endCutHeightAt(P,x);
    if(isFinite(hCut0)) t=sminQ(t,hCut0,+P.endCutSoft||0);
    return Math.max(0.4,t);
  }
  if(P._bottomScaleBase===true&&typeof P._bottomScale==='function'){
    t=t*P._bottomScale(x);
    const fl=0.4, kn=0.3, dd=t-fl;
    t=dd>=kn?t:(dd<=-kn?fl:fl+(dd+kn)*(dd+kn)/(4*kn));
    const hCut0=endCutHeightAt(P,x);
    if(isFinite(hCut0)) t=sminQ(t,hCut0,+P.endCutSoft||0);
    return Math.max(0.4,t);
  }
  const pad=integratedPadFactor(P,x);
  if(pad>0){
    const outFrac=flatSided?P.thicknessOutboard/flatSidedPlanes(P,uMax).d:P.thicknessOutboard/P.thicknessInboard;
    const wW=outFrac<1-1e-6 ? clamp((wf-outFrac)/(1-outFrac),0,1) : 1;
    if(P.intPadBlend==='smax'){
      /* v0.3.4 Smooth max: the pad doesn't stack on the taper. It eases the
         surface toward ONE plateau -- the thickest the taper gets at any bolt
         plus the boost -- so the bolt group reads as a single shape with no
         saddle between bolts, and where the taper is already thicker than
         that the pad adds (almost) nothing. sRelu is a C1 soft max(d,0). */
      let need=0;
      for(const mx of integratedMountPositions(P)) need=Math.max(need,(flatSided?flatSidedThicknessAt(P,clamp(mx,0,P.sliderLength),u,uMax):P.thicknessInboard*wf*taperedRailLengthFactor(P,clamp(mx,0,P.sliderLength)))+extra);
      need+=(+P.intPadBoost)*wW;
      const k=Math.max(0.5,0.25*(+P.intPadBoost||0));
      const d=need-t, sr=d<=-k?0:(d>=k?d:(d+k)*(d+k)/(4*k));
      t+=pad*sr;
    } else t+=(+P.intPadBoost)*pad*wW;
  }
  /* COMBINED-APP HOOK 4 (default off, v0.3.6): Copy the skid's bottom -- the link sets a
     per-station scale so the slider's lowest point follows the skid's bottom line where they
     meet. Unset, nothing here runs and every build is byte-identical. */
  if(typeof P._bottomScale==='function') t=Math.max(0.4,t*P._bottomScale(x));
  const hCut=endCutHeightAt(P,x);
  if(isFinite(hCut)) t=sminQ(t,hCut,+P.endCutSoft||0);
  // v0.38.0: heights of the new shapes sit on a 0.0002 mm lattice, so parts that work out the same corner in two
  // ways can't round it to two different vertices
  if(shapedUnderside(P)) t=onLattice(t);
  return Math.max(0.4,t);
}
/* ---- which face carries the taper ------------------------------------
   'top' (default, and every build saved before this existed) leaves the
   section exactly as it always was: flat belly at v=0, contour rising to
   thickness(x,u) above it.

   'under' mirrors the section about ONE flat plane, so the flat face is on
   top and all the shaping hangs below it. That is how the part actually
   goes on the truck -- flat face up under the chassis, contoured face down
   and outboard where the rocks are -- and it has a second payoff: the
   body's top becomes a single plane instead of a slope, which is the datum
   the frame hardware pattern measures every hole height from. Thickness
   itself is untouched; the part weighs the same, it is only referenced
   from the other side.

   The plane is the field's own maximum, so the flat face is the highest
   thing on the body and nothing pokes through it. Sampled rather than
   derived: pad boosts, rock-face extra and the end-cut blend all feed the
   field, and a sample that includes every peak station is shorter than
   re-deriving their maximum in closed form. Memoised on P (non-enumerable,
   so the Object.assign copies the solvers make don't carry a stale one). */
function bodyFlipped(P){ return P&&P.taperSide==='under'&&P.style==='tapered-rail'; }
/* v of the body's top surface at one station, at the frame edge. One flat
   plane with the taper underneath; the sloping contour otherwise. */
function bodyTopAtX(P,x,uMax){
  return bodyFlipped(P)?bodyTopPlane(P,uMax):taperedRailThicknessAt(P,x,0,uMax==null?P.sliderWidth:uMax);
}
function bodyTopPlane(P,uMax){
  if(P.__topPlane!=null) return P.__topPlane;
  uMax=uMax==null?P.sliderWidth:uMax;
  const L=Math.max(1,+P.sliderLength||1);
  const xs=[];
  const N=64; for(let i=0;i<=N;i++) xs.push(L*i/N);
  xs.push(clamp(+P.taperPeakPosition||0.5,0,1)*L);
  for(const x of rampPeakXs(P)) xs.push(x);
  if(integratedMountActive(P)) for(const mx of integratedMountPositions(P)) xs.push(clamp(mx,0,L));
  let m=0;
  for(const x of xs) for(const u of [0,uMax*0.25,uMax*0.5,uMax*0.75,uMax]){
    const t=taperedRailThicknessAt(P,x,u,uMax);
    if(t>m) m=t;
  }
  try{ Object.defineProperty(P,'__topPlane',{value:m,enumerable:false,configurable:true,writable:true}); }catch(e){}
  return m;
}
/* mirror a (u,v) polygon about the flat top plane */
function flipPolyV(poly,vTop){ return poly.map(p=>[p[0],vTop-p[1]]); }

/* per-x-station cross-section: flat belly at v=0, contoured top following
   thickness(x,u) sampled across the width -- or, with taperSide 'under',
   that same section mirrored so the flat face is the top one. */
function taperedRailProfileAt(P,x,uMax,segs){
  const N=Math.max(6,segs|0);
  const top=[];
  // body-fitment plan shaping: the material spans [lo,hi] across the width
  // at this x (curved edge cuts / rounded plan corners); unshaped = [0,uMax]
  const [lo,hi]=bodyFootprintAt(P,x,uMax);
  /* edgeChamfer: 45 deg chamfer on the rock-face edge at the outboard side.
     The top samples then span [lo, hi-c] and two vertices close the corner,
     so every station keeps the same vertex count. 0 = untouched. */
  // v0.3.5: a down lip on the outboard edge occupies the chamfer's corner
  const cham=(P.lipEnabled&&P.lipDir==='down'&&P.lipEdge!=='inboard')?0:(+P.edgeChamfer||0);
  if(cham>0){
    const tEdge=taperedRailThicknessAt(P,x,hi,uMax);
    const c=Math.max(0.05,Math.min(cham,0.6*tEdge,0.4*(hi-lo)));
    for(let i=0;i<=N;i++){ const u=lo+(hi-c-lo)*i/N; top.push([u,taperedRailThicknessAt(P,x,u,uMax)]); }
    const polyC=[[lo,0],[hi,0],[hi,tEdge-c], ...top.slice().reverse()];
    return ensureCCW(bodyFlipped(P)?flipPolyV(polyC,bodyTopPlane(P,uMax)):polyC);
  }
  for(let i=0;i<=N;i++){ const u=(lo===0&&hi===uMax)?uMax*i/N:lo+(hi-lo)*i/N; top.push([u,taperedRailThicknessAt(P,x,u,uMax)]); }
  const poly=[[lo,0],[hi,0], ...top.slice().reverse()];
  return ensureCCW(bodyFlipped(P)?flipPolyV(poly,bodyTopPlane(P,uMax)):poly);
}

/* ---- "Smooth Arch" style: thickness as a function of PROXIMITY TO THE
   NEAREST MOUNT POINT, not of x alone -------------------------------
   Target shape: two thick pads right at/near the frame mount
   points, blended through a smooth, continuous, thinner rail in between --
   the part that actually rides over rocks. Modeled the same way
   tapered-rail models its own continuous field (its own dedicated
   dense-station code path in buildSliderMesh, since thickness genuinely
   varies along the whole length, not just at the true tapered ends), but
   the formula itself is a sum of smooth per-mount-point bumps instead of a
   single front/peak/rear curve -- with one mount near each true end this
   degenerates to a simple two-pad shape, and with
   mounts spread along the length it naturally produces multiple raised
   pads with smooth valleys between them. Reuses easeSharp (the same
   smoothstep primitive tapered-rail's own length factor already uses) for
   the bump falloff, so no new easing curve needed. */
function archBump(x,x0,radius,amp,sharpness){
  if(amp<=0 || radius<=1e-6) return 0;
  const d=Math.abs(x-x0);
  if(d>=radius) return 0;
  const t=1-d/radius; // 0 at the bump's own edge, 1 at its center (x0)
  return amp*easeSharp(t,sharpness);
}
function archThicknessAt(P,x,mounts){
  const amp=P.archPadThickness-P.archSpanThickness;
  let h=P.archSpanThickness;
  const list=(mounts&&mounts.length)?mounts:[P.sliderLength/2];
  for(const mx of list) h+=archBump(x,mx,P.archPadRadius,amp,P.archBlendSharpness);
  return Math.max(0.4,h);
}
/* Cross-section (u/width) rounding: reuses the same sin/cos quarter-curve
   primitive boat-side's own rise already uses (plateCenterline's
   `vMax*(1-Math.cos(tt))`) rather than inventing a third curve type --
   just applied as a symmetric crown (rising from both edges to a rounded
   peak at mid-width) instead of boat-side's one-directional sweep, since
   Smooth Arch has no single "up toward the body" edge the way boat-side
   does. ARCH_CROWN_EDGE_FRAC keeps real material at both edges (never
   pinches to zero) while still reading as "smoothed curved shape, not
   flat-topped". The bottom (chassis-facing) side
   stays flat at v=0, same convention as every other style, so the
   boss/mount-pad math below still has a flat reference to key off of. */
const ARCH_CROWN_EDGE_FRAC=0.75;
function archCrownFactor(u,uMax){
  if(uMax<=1e-6) return 1;
  const half=uMax/2;
  const d=u<=half ? u/half : (uMax-u)/half; // 0 at either edge, 1 at mid-width
  const tt=clamp(d,0,1)*Math.PI/2;
  return ARCH_CROWN_EDGE_FRAC+(1-ARCH_CROWN_EDGE_FRAC)*Math.sin(tt);
}
/* full local height at (x,u): thickness(x) (the pad/span field above)
   scaled by the width-direction crown -- this is what a station's top
   surface actually samples, and what the through-bolt/counterbore cuts
   below need to know the true local top surface at a mount's own u. */
function archTopAt(P,x,u,uMax,mounts){
  return archThicknessAt(P,x,mounts)*archCrownFactor(u,uMax);
}
/* per-x-station cross-section, same convention as taperedRailProfileAt:
   flat belly at v=0, contoured (here: crowned) top fed into the same loft
   machinery every other style already uses. */
function smoothArchProfileAt(P,x,uMax,segs,mounts){
  const N=Math.max(6,segs|0);
  const top=[];
  for(let i=0;i<=N;i++){ const u=uMax*i/N; top.push([u,archTopAt(P,x,u,uMax,mounts)]); }
  const poly=[[0,0],[uMax,0], ...top.slice().reverse()];
  return ensureCCW(poly);
}

/* local top-of-material height at the slider's inboard edge (u=0) as a
   function of x -- what the frame-mount tab (below) attaches to and
   inherits its resting height from. For tapered-rail this is the real
   thickness field; for the other plate styles thickenOpen() puts ~plateT
   of material at u=0 regardless of style shape, reduced near the tapered
   true ends by the same linear interpolation buildStations()'s tip-to-base
   loft already produces there (scaleAbout scales toward anchor=[0,minV],
   and a straight-edge loft between the scaled tip and the base station is
   linear in between) -- so this mirrors that instead of re-deriving it
   from mesh data. */
function inboardTopAt(P,cs,x){
  if(cs.kind==="tapered") return bodyTopAtX(P,x,cs.uMax);
  if(cs.kind==="arch") return archTopAt(P,x,0,cs.uMax,cs.mounts);
  let t=P.plateThickness;
  if(P.taperEnds && cs.plateLike){
    const tLen=Math.min(P.taperLength,P.sliderLength*0.4);
    if(tLen>0.5){
      if(x<tLen) t*=0.32+0.68*(x/tLen);
      else if(x>P.sliderLength-tLen) t*=0.32+0.68*((P.sliderLength-x)/tLen);
    }
  }
  return t;
}

function crossSectionPolygons(P,mounts){
  const uMax=P.sliderWidth, t=P.plateThickness;
  const mk=(poly,tag,cu,cv)=>({poly:ensureCCW(poly),tag,topV:Math.max(...poly.map(p=>p[1])),cu,cv});

  if(PLATE_STYLES.has(P.style)) return {kind:'single',profiles:[mk(thickenOpen(plateCenterline(P,uMax),t),'main')],uMax,plateT:t,plateLike:true};
  if(P.style==='tapered-rail'){
    // representative station for preview/boss-fallback purposes only -- the
    // real body is lofted from many x-sampled stations in buildSliderMesh,
    // since (unlike every other style here) thickness genuinely varies along
    // the whole length, not just at the true tapered ends.
    const peakX=clamp(P.taperPeakPosition,0,1)*P.sliderLength;
    const poly=taperedRailProfileAt(P,peakX,uMax,40);
    return {kind:'tapered',profiles:[mk(poly,'main')],uMax,plateT:P.thicknessPeak,plateLike:true};
  }
  if(P.style==='smoothArch'){
    // same "representative station only" convention as tapered-rail above
    // -- the real body is dense-sampled in buildSliderMesh. Represent at
    // the first mount (a pad peak) so preview/mass-fallback numbers read
    // as the thicker, load-bearing station rather than the thin mid-span.
    const list=(mounts&&mounts.length)?mounts:[P.sliderLength/2];
    const poly=smoothArchProfileAt(P,list[0],uMax,40,list);
    return {kind:'arch',profiles:[mk(poly,'main')],uMax,plateT:P.archPadThickness,plateLike:true,mounts:list};
  }
  if(P.style==='teardrop'){
    // teardropProfile/circlePts are centered at u=uMax-r -- pin the mounting
    // boss to that same center (instead of the free-floating plate holeOffset)
    // so it always lands on the actual round solid instead of empty space
    // beside it.
    const r=P.teardropRadius;
    // taperOrientation ("face the rocks"): rotates the point from straight
    // up (chassis-facing, the default) to outboard-and-down -- a rotation
    // of the profile's own sample-angle offset, not a mirror, since a
    // teardrop's nose isn't symmetric across any axis the way a plate
    // taper tip is.
    const apexDir=(P.taperOrientation==='toward') ? -Math.PI/4 : Math.PI/2;
    const poly=teardropProfile(uMax-r,r,r,P.profileRise,40,apexDir);
    return {kind:'single',profiles:[mk(poly,'main',uMax-r,r)],uMax,plateT:t,plateLike:false};
  }
  if(P.style==='tube'){
    const r=P.tubeDiameter/2, poly=circlePts(uMax-r,r,r,48);
    return {kind:'single',profiles:[mk(poly,'main',uMax-r,r)],uMax,plateT:t,plateLike:false};
  }
  if(P.style==='competition'){
    const r=Math.max(P.tubeDiameter/2*0.55,2.5), poly=circlePts(uMax-r,r,r,32);
    return {kind:'single',profiles:[mk(poly,'main',uMax-r,r)],uMax,plateT:t,plateLike:false};
  }
  if(P.style==='doubletube'){
    const r=P.tubeDiameter/2, gap=P.doubleTubeGap;
    const lower=circlePts(uMax-r,r,r,40), upper=circlePts(uMax-r,r+gap,r,40);
    return {kind:'double',profiles:[
      {poly:ensureCCW(lower),tag:'lower',topV:2*r,cu:uMax-r,cv:r,r},
      {poly:ensureCCW(upper),tag:'upper',topV:r+gap+r,cu:uMax-r,cv:r+gap,r}
    ],uMax,plateT:t,plateLike:false};
  }
  throw new Error('unknown style '+P.style);
}

/* even spacing is now just a one-click *starting point* for the mount
   list -- the list itself is freely editable (add/remove/retype each
   X position) so the user can match their actual chassis hard points. */
function evenMountPositions(count,length){
  const n=Math.max(1,count|0), margin=Math.min(length*0.24, length*0.4);
  if(n===1) return [Math.round(length/2)];
  const out=[]; for(let i=0;i<n;i++) out.push(Math.round(margin+i*(length-2*margin)/(n-1)));
  return out;
}
const scaleAbout=(poly,s,anchor)=>poly.map(p=>[anchor[0]+(p[0]-anchor[0])*s, anchor[1]+(p[1]-anchor[1])*s]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ============================================================
   ENHANCEMENT 1 -- Rounded corners (rock-slider-enhancements.md)
   Corners are rounded with a genuine quarter-circle inset applied along
   X, independently at each of the four corners of a panel's own
   length-wise (x,v) silhouette: "top"/"bottom" are the v extremes (the
   flat v=0 base every tapered-rail/Smooth-Arch cross-section shares --
   see crossSectionPolygons -- and the material's own top surface);
   "front"/"rear" are the x=0/x=length ends for the slider body, or the
   frame-mount tab's own x0/x1 span ends for the tab. Every radius
   defaults to 0 (sharp corners, byte-identical to every existing saved
   build/test) unless the user actually dials one in -- purely additive.
   ============================================================ */
function cornerInset(x,x0,x1,rFront,rRear){
  // Clamp each corner's OWN effective radius to at most half the span --
  // never more than cornerBreakpoints' own Math.min(r,span) sampling
  // window -- so the front and rear fillet zones can never overlap or
  // swallow the whole run. Without this, an oversized requested radius
  // (e.g. a user dialing in a value far beyond what the part can
  // physically support) left the front branch's "d<rFront" true for
  // effectively every x in [x0,x1], which both starved the rear branch
  // below of ever running at all AND grew the inset value far past what
  // any downstream cap (e.g. applyBodyCornerFillet/applyTabCornerFillet's
  // own 45%-of-local-extent clamp) was written expecting to bound over
  // such a wide span -- crushing material clearance around a mount hole
  // that a sane-sized fillet would never have come near. Halving the span
  // as the ceiling here is exactly the spec's own clamp-rather-than-
  // invalidate requirement for rounded corners.
  const span=Math.max(1e-6,x1-x0), half=span/2;
  const rf=Math.min(Math.max(0,rFront),half), rr=Math.min(Math.max(0,rRear),half);
  if(rf>0){
    const d=x-x0;
    if(d<rf) return rf-Math.sqrt(Math.max(0,rf*rf-(rf-d)*(rf-d)));
  }
  if(rr>0){
    const d=x1-x;
    if(d<rr) return rr-Math.sqrt(Math.max(0,rr*rr-(rr-d)*(rr-d)));
  }
  return 0;
}
/* Extra x-samples inside a corner's own radius zone so a loft actually
   resolves the curve (rather than a single kink at each end) -- pure
   additional loft stations, never touching hole placement/T-vertices, so
   safe to merge into any existing x-sample list. */
function cornerBreakpoints(x0,x1,rFront,rRear,segs){
  segs=segs||10;
  const xs=[], span=Math.max(1e-6,x1-x0), half=span/2;
  if(rFront>0){ const r=Math.min(rFront,half); for(let i=1;i<segs;i++) xs.push(x0+r*i/segs); }
  if(rRear>0){ const r=Math.min(rRear,half); for(let i=1;i<segs;i++) xs.push(x1-r*i/segs); }
  return xs;
}
/* The other half of "clamp or warn if requested radius would cause
   invalid geometry" (spec, Enhancement 1): the half-span clamp inside
   cornerInset keeps a single oversized radius from swallowing the WHOLE
   run, but a mount hole sitting close to a true corner can still fall
   inside a perfectly span-legal radius and get crushed by it (the
   corner fillet uniformly shrinks the material's own v-extent at every
   x in its zone, hole or no hole). This caps each of a corner-group's
   four independent radii so its own x-zone [x0,x0+r] / [x1-r,x1] never
   reaches within a safety margin of any active mount hole's own disc --
   holeR plus a little breathing room for the hole's disc to actually
   fit inside the (still-tapering) local material, not just brush its
   edge. mounts with none active (or an empty/absent list) is a no-op,
   same as every other purely-additive corner-rounding path. */
function clampCornerRadiiForHoles(x0,x1,mounts,holeR,topFront,topRear,bottomFront,bottomRear){
  if(!mounts||!mounts.length) return [topFront,topRear,bottomFront,bottomRear];
  const margin=Math.max(1,holeR*1.5);
  let maxFront=Infinity, maxRear=Infinity;
  for(const mx of mounts){
    const allowedFront=(mx-x0)-holeR-margin;
    const allowedRear=(x1-mx)-holeR-margin;
    if(allowedFront<maxFront) maxFront=allowedFront;
    if(allowedRear<maxRear) maxRear=allowedRear;
  }
  maxFront=Math.max(0,maxFront); maxRear=Math.max(0,maxRear);
  return [Math.min(topFront,maxFront),Math.min(topRear,maxRear),Math.min(bottomFront,maxFront),Math.min(bottomRear,maxRear)];
}
/* Resolves the 8 independent corner radii (4 body + 4 tab) from P, with
   each per-corner field inheriting its group's global default
   (cornerRadiusBody/cornerRadiusTab) whenever it's unset/blank, and the
   whole feature gated by roundCornersEnabled (default true -- an unset
   radius is still 0 regardless of the flag, matching the spec's "0
   disables rounding entirely"). Every field is undefined for any config
   that predates this feature, so this resolves to all-zero -- today's
   sharp corners -- unless the user has actually dialed in a radius. */
function resolveCornerRadii(P){
  const enabled=P.roundCornersEnabled!==false;
  if(!enabled) return {bodyTopFront:0,bodyTopRear:0,bodyBottomFront:0,bodyBottomRear:0,tabTopFront:0,tabTopRear:0,tabBottomFront:0,tabBottomRear:0};
  const gb=Math.max(0,+P.cornerRadiusBody||0), gt=Math.max(0,+P.cornerRadiusTab||0);
  const pick=(v,g)=>(v==null||v==="")?g:Math.max(0,+v);
  return {
    bodyTopFront:pick(P.cornerRadiusBodyTopFront,gb), bodyTopRear:pick(P.cornerRadiusBodyTopRear,gb),
    bodyBottomFront:pick(P.cornerRadiusBodyBottomFront,gb), bodyBottomRear:pick(P.cornerRadiusBodyBottomRear,gb),
    tabTopFront:pick(P.cornerRadiusTabTopFront,gt), tabTopRear:pick(P.cornerRadiusTabTopRear,gt),
    tabBottomFront:pick(P.cornerRadiusTabBottomFront,gt), tabBottomRear:pick(P.cornerRadiusTabBottomRear,gt),
  };
}
/* Applies the body's own top/bottom corner insets to a (u,v) cross-
   section polygon at x (0..length): pulls every point on the flat v=0
   base (every tapered-rail/Smooth-Arch profile's shared bottom edge) UP
   by the bottom corner's inset, and pulls every OTHER point (the
   material's top surface, however it varies across u) DOWN by the top
   corner's inset -- so a rounded corner reads correctly in the
   length-wise (x,v) silhouette once several x-stations across the radius
   are lofted together (see cornerBreakpoints). Each inset is
   independently capped at 45% of the polygon's own local v-span at this x
   so the two can never cross/invert the polygon, whatever radius was
   requested -- this IS the spec's "clamp ... if the requested radius
   would cause invalid geometry" (a hard, always-valid per-station clamp
   rather than a soft warning, matching every other geometry-protecting
   limit already in this file). */
function applyBodyCornerFillet(poly,x,x0,x1,topFront,topRear,bottomFront,bottomRear){
  if(!topFront&&!topRear&&!bottomFront&&!bottomRear) return poly;
  // The cap MUST be based on the THINNEST point of the cross-section (the
  // lowest "top" point across the whole u range), not its overall max --
  // topIns/botIns are uniform scalars applied to every u at once, so the
  // binding constraint on how big either can safely get is wherever the
  // material is already thinnest (e.g. a tapered-rail's outboard edge, or
  // its own front/rear tip) -- capping against the global max there would
  // let the fillet punch straight through the thin side and invert the
  // polygon (top dips below bottom), which is exactly the "invalid
  // geometry" the spec's own clamp requirement is about.
  let vMin=Infinity,vTopMin=Infinity;
  for(const p of poly) if(p[1]<vMin) vMin=p[1];
  for(const p of poly) if(p[1]>vMin+1e-6 && p[1]<vTopMin) vTopMin=p[1];
  if(!Number.isFinite(vTopMin)) return poly; // degenerate cross-section (no real top) -- nothing safe to round
  const span=vTopMin-vMin;
  if(span<=1e-6) return poly;
  const cap=span*0.45;
  const topIns=Math.min(cornerInset(x,x0,x1,topFront,topRear),cap);
  const botIns=Math.min(cornerInset(x,x0,x1,bottomFront,bottomRear),cap);
  if(topIns<=0&&botIns<=0) return poly;
  return poly.map(p=>{
    const u=p[0],v=p[1];
    return (v<=vMin+1e-6) ? [u,v+botIns] : [u,v-topIns];
  });
}

/* Vertical (v) crossings of a closed 2D polygon's boundary at a given u --
   used to find where a boss/hole actually sits ON the material at its own
   cu position, instead of assuming a single plate-wide top height. A style
   like angled/boatside/stepwing is NOT flat -- its surface height varies
   with u, so a boss placed using only the plate's overall max height can
   miss the material entirely wherever the local surface is lower. */
function verticalSpanAt(poly,u){
  const cross=[];
  for(let i=0;i<poly.length;i++){
    const [x0,y0]=poly[i], [x1,y1]=poly[(i+1)%poly.length];
    if((x0<=u&&x1>u)||(x1<=u&&x0>u)){ const t=(u-x0)/(x1-x0); cross.push(y0+t*(y1-y0)); }
  }
  cross.sort((a,b)=>a-b);
  return cross;
}
function bbox2(poly){
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for(const [u,v] of poly){ if(u<u0)u0=u; if(u>u1)u1=u; if(v<v0)v0=v; if(v>v1)v1=v; }
  return {u0,u1,v0,v1};
}

/* Inserts a vertex at u=cu on every edge whose u-range straddles it --
   geometrically a no-op (the new point sits exactly on the existing
   straight edge), but it gives two polygons that are ever going to be
   lofted against each other (or split for a through-hole) an identical
   vertex COUNT and an exact matching split point. Without this, a plain
   4-vertex rectangle meeting a 6-vertex hole-split rectangle at a shared
   station mismatches vertex-for-vertex and the loft's boundary edges
   don't pair up (the "floating seam" manifold bug). Used to pre-notch
   every flat-style profile variant (prof.poly, its scaled taper tip,
   and padPoly) at the SAME cu before any of them are lofted, so the
   notch is invisible everywhere except at the one span that actually
   cuts a through-hole there. */
function insertTVertex(poly,cu){
  const out=[], n=poly.length;
  for(let i=0;i<n;i++){
    const a=poly[i], b=poly[(i+1)%n];
    out.push(a);
    const lo=Math.min(a[0],b[0]), hi=Math.max(a[0],b[0]);
    if(cu>lo+1e-9 && cu<hi-1e-9){
      const t=(cu-a[0])/(b[0]-a[0]);
      out.push([cu, a[1]+t*(b[1]-a[1])]);
    }
  }
  return out;
}
/* Notches the frame-mount tab's own thin cross-section quad (always
   exactly 4 points -- [top+half-thick, bottom+half-thick, bottom-
   half-thick, top-half-thick], see thickenOpen/centerlineAt in
   buildMountTab) with one T-vertex per requested v-level (cvs), on EACH
   of the quad's two long (length-direction) edges -- edges 0-1 and 2-3 --
   never the two short thickness-cap edges (1-2, 3-0). Used by
   sweepMountTabBand to keep every station's vertex count an exact,
   predictable function of `cvs.length` (always poly4.length+2*cvs.length),
   never of whether a given cv happens to land inside THIS station's own
   v-range.
   That predictability is the point: a mount's hole-center v (cz) is fixed
   once per mount, but the quad's own v-extent (topAt(x)..bottomAt(x)) can
   shrink or grow continuously along a continuously-varying style (e.g.
   tapered-rail), so a naive "insert only where cz truly falls between
   this edge's own endpoints" check would drift in and out of range at
   stations that have nothing to do with that mount's own hole --
   including ones far from it -- leaving two adjacent stations with
   different vertex counts and no way for loftAxis's index-paired sweep to
   reconcile them (an unrelated-looking crash deep inside point3/loftAxis
   is what that actually looks like). Clamping cv into the edge's own
   [lo,hi] range instead of skipping it out-of-range guarantees exactly
   one point is always added per requested v-level per long edge -- a
   literal duplicate of the nearest corner when cv doesn't really belong
   on that edge at that station, which is a valid zero-length sliver in
   the loft (see loftAxis's own "same points" degenerate-triangle skip),
   not an approximation of the true shape. Only the two stations that
   truly need a REAL split (vBandHoleCut's own disc-boundary stations) get
   a real, non-clamped point; everywhere else the request is either absent
   (cvs=[], the common case -- the raw quad passes through untouched) or a
   harmless phantom used purely to keep neighboring stations' counts
   matched, per sweepMountTabBand's own comment. */
function notchLongEdges(poly4,cvs){
  if(!cvs.length) return poly4;
  // poly4 is always a convex quad, but NOT always in the fixed [top+half-
  // thick, bottom+half-thick, bottom-half-thick, top-half-thick] order
  // thickenOpen produces: the counterbore path calls this on a quad
  // that's already been through clipPolygonHalf (splitting the tab's
  // wall into its narrow pilot / wide counterbore u-bands), and a
  // half-plane clip's own output starts wherever its own clip crossing
  // happens to land, not at a fixed corner -- so the two "long" (length-
  // direction) edges can land at any pair of opposite indices, never
  // reliably 0-1/2-3. Pick them by whichever two edges actually span the
  // most v (the two short thickness-cap edges span comparatively little)
  // rather than assuming a fixed layout, so a downstream reordering never
  // silently notches the wrong (cap) edges -- which doesn't break vertex
  // COUNT (still 4+2*cvs.length either way) but wrecks the polygon's
  // actual shape, since the corner-clamped points land on the small caps
  // your cvs.length while the two GENUINE bore-crossing edges stay bare.
  const n=poly4.length;
  const spans=poly4.map((p,i)=>Math.abs(poly4[(i+1)%n][1]-p[1]));
  let iLong0=0; for(let i=1;i<n;i++) if(spans[i]>spans[iLong0]) iLong0=i;
  let iLong1=(iLong0+2)%n; // the convex quad's OTHER long edge is always
                            // two steps around (opposite side) from the
                            // longest one -- the two edges adjacent to it
                            // are by construction the short caps.
  const notchEdge=(a,b)=>{
    const lo=Math.min(a[1],b[1]), hi=Math.max(a[1],b[1]);
    const dir=b[1]>=a[1]?1:-1;
    const sorted=cvs.map(cv=>clamp(cv,lo,hi)).sort((p,q)=>dir*(p-q));
    // A station far from every one of several mounts' own holes clamps
    // ALL of them to the same corner (e.g. every OTHER mount's cz sits
    // "above" this station's own tiny v-range near the tab's very end) --
    // left as exact duplicates of EACH OTHER, or of the corner point
    // itself (poly4's own real a/b), that degenerates a capped end's own
    // triangulate() call (a zero-area "ear" between coincident points
    // never satisfies its cross-product>0 ear test, so the fan search
    // stalls and the cap is left only partially triangulated, an open-
    // boundary leak). Spreading a run of duplicates apart -- and off the
    // corner itself -- by a nudge nowhere near print resolution keeps
    // every station's own vertex COUNT identical (still exactly one point
    // per requested cv) while making the polygon itself non-degenerate
    // wherever it needs to be.
    // 2e-3mm: comfortably above both the manifold-check's own vertex-
    // dedup rounding (1e-4mm, see keyPoint in the test harness) and
    // Float32Array's export precision at these magnitudes, so a nudged
    // point can never round back down to exact coincidence with its
    // neighbor or the corner it was pushed off of.
    const EPS=2e-3;
    let prev=a[1];
    for(let i=0;i<sorted.length;i++){
      if(dir*(sorted[i]-prev)<=EPS) sorted[i]=prev+dir*EPS;
      prev=sorted[i];
    }
    if(sorted.length && dir*(b[1]-sorted[sorted.length-1])<=EPS){
      const overflow=EPS-dir*(b[1]-sorted[sorted.length-1]);
      for(let i=0;i<sorted.length;i++) sorted[i]-=dir*overflow;
    }
    return sorted.map(cv=>{
      const t=(hi-lo)>1e-12 ? (cv-a[1])/(b[1]-a[1]) : 0;
      return [a[0]+t*(b[0]-a[0]), cv];
    });
  };
  const out=[];
  for(let i=0;i<n;i++){
    out.push(poly4[i]);
    if(i===iLong0) out.push(...notchEdge(poly4[i],poly4[(i+1)%n]));
    else if(i===iLong1) out.push(...notchEdge(poly4[i],poly4[(i+1)%n]));
  }
  return out;
}
/* Clips a simple polygon by the vertical line u=uCut, keeping only one
   side (side<0 keeps u<=uCut, side>0 keeps u>=uCut) -- a standard
   half-plane (Sutherland-Hodgman) polygon clip. Works against ANY simple
   polygon shape this file produces -- a thickened plate band, a round
   tube's circle, a multi-point boat-side/stepped-wing centerline, a
   tapered-rail station -- not just the flat rectangular slab the original
   through-hole cut assumed. This single primitive is what lets the
   through-bolt hole generalize to every slider style: the new edge it
   introduces at u=uCut always follows wherever the polygon's own boundary
   actually crosses there, i.e. the true local material top/bottom,
   whatever shape that is. */
function clipPolygonHalf(poly,uCut,side){
  const inside=side<0 ? (p=>p[0]<=uCut+1e-9) : (p=>p[0]>=uCut-1e-9);
  const out=[], n=poly.length;
  for(let i=0;i<n;i++){
    const a=poly[i], b=poly[(i+1)%n];
    const aIn=inside(a), bIn=inside(b);
    if(aIn) out.push(a);
    if(aIn!==bIn){
      const t=(uCut-a[0])/(b[0]-a[0]);
      // skip a degenerate zero-length "crossing" when the edge already
      // touches uCut exactly at one of its own endpoints (common at the
      // very ends of a hole span, where the cut half-width is 0 and lands
      // right on a pre-existing T-vertex notch) -- inserting it anyway
      // would add an extra vertex only on THIS clip call and not on a
      // neighboring one clipped at a slightly different uCut, breaking the
      // matching vertex count loftAxis needs between them.
      if(t>1e-9 && t<1-1e-9) out.push([uCut, a[1]+t*(b[1]-a[1])]);
    }
  }
  return out;
}

/* Cuts a real, full-depth circular through-hole (vertical axis) into
   whatever the true local material cross-section is at each x-station
   across the hole's footprint -- as two independently watertight prisms
   (left of the bore, right of the bore), each following the material's
   own actual boundary shape rather than an assumed flat slab. This is
   what makes a bolt actually pass all the way through the material with a
   flush outer face, instead of stopping partway through a shallow boss --
   the "mounts go through the slider" request, now generalized from the
   original Flat-only rectangular-slab version to every style (thickened
   plate bands, round tubes, the tapered-rail continuous field) by
   clipping the ACTUAL local profile polygon at u=cu-w(x) / u=cu+w(x) via
   clipPolygonHalf instead of a fixed v0/v1 rectangle. profileAt(x)
   returns the local (u,v) material polygon at that x -- for a genuinely
   constant cross-section (a plate style away from tapered ends, a single
   tube's circle) it can just return the same polygon every time
   regardless of x; tapered-rail passes its own continuously-varying
   taperedRailProfileAt sampler instead. Only meaningful across a span
   where profileAt's shape is genuinely stable at the scale of the hole,
   which is why callers only attempt this away from tapered ends / genuine
   shape transitions. */
function throughHoleCut(profileAt,mx,cu,r,steps,out,capLo,capHi){
  // capLo/capHi cap the OUTER boundary of the whole hole span (x=mx-r and
  // x=mx+r) -- default false, because a through-hole is always sandwiched
  // between real "before"/"after" material by construction. There, the
  // left+right chains' own boundary loops pair up exactly against the
  // solid segment's continuing side walls (same technique as every other
  // uncapped interior joint in this file) -- capping here too would double
  // up that same boundary and break manifoldness.
  const n=Math.max(8,steps|0);
  const xs=[]; for(let i=0;i<=n;i++) xs.push(mx-r+2*r*i/n);
  // extra breakpoints at every x where the sweeping bore boundary
  // (cu-w(x) on the left side, cu+w(x) on the right) passes exactly over
  // one of the material profile's own u-coordinates. Without these, a
  // single substep could straddle a profile vertex flipping in or out of
  // the clipped chunk (common on a many-facet round tube, or a curved
  // boat-side band) -- clipPolygonHalf would then return a DIFFERENT
  // vertex count at that substep's two ends, and loftAxis (which pairs
  // vertices by index) breaks. Splitting exactly at every transition
  // keeps each vertex's in/out state constant across a whole substep, so
  // both ends always clip to the same vertex count. Profile u-coordinates
  // don't shift with x for anything this file builds (only the v/
  // thickness values do, e.g. tapered-rail's continuous field), so a
  // single reference sample at x=mx correctly predicts every transition
  // across the whole span.
  const refPoly=profileAt(mx);
  const EPS=1e-7;
  for(const p of refPoly){
    const vu=p[0];
    const wl=cu-vu;
    if(wl>=-EPS && wl<=r+EPS){ const dx=Math.sqrt(Math.max(0,r*r-wl*wl)); xs.push(mx-dx,mx+dx); }
    const wr=vu-cu;
    if(wr>=-EPS && wr<=r+EPS){ const dx=Math.sqrt(Math.max(0,r*r-wr*wr)); xs.push(mx-dx,mx+dx); }
  }
  xs.sort((a,b)=>a-b);
  const dedup=[xs[0]];
  for(let i=1;i<xs.length;i++) if(xs[i]-dedup[dedup.length-1]>1e-7) dedup.push(xs[i]);

  // Even with every transition x isolated to its own substep boundary (see
  // above), the exact transition point itself is a genuine step: right at
  // it, the vertex the sweep is passing is *exactly on* the cut line, and
  // our inclusive boundary test (see clipPolygonHalf) resolves that tie the
  // same way a strictly-past-it cut would -- so the "still has the vertex as
  // a separate near-coincident crossing point" shape and the "vertex is now
  // the direct boundary point" shape never appear as two ends of the same
  // substep with equal counts; one substep's pair is legitimately N vs N-2
  // vertices. That's not a bug to eliminate, it's the real topology of a
  // vertex entering/leaving the clipped chunk -- so instead of forcing the
  // counts to match, pad whichever side is short with duplicates of its own
  // boundary point(s), placed where the long side's extra point(s) sit.
  // Those duplicates make a zero-area sliver in the loft (the two flanking
  // vertices are the same point, or effectively so -- the "extra" point on
  // the long side is the near-coincident crossing right next to it), which
  // is exactly the true limiting shape of that transition, not an
  // approximation of it.
  function padToMatch(shortP,longP){
    const diff=longP.length-shortP.length;
    if(diff<=0) return shortP;
    if(!shortP.length) return shortP; // nothing to pad FROM -- the caller skips a degenerate half
    const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const MEPS=1e-6;
    let startExtra=0;
    while(startExtra<diff && d(longP[startExtra],shortP[0])>MEPS) startExtra++;
    const endExtra=diff-startExtra;
    const padded=[];
    for(let i=0;i<startExtra;i++) padded.push(shortP[0]);
    for(const p of shortP) padded.push(p);
    for(let i=0;i<endExtra;i++) padded.push(shortP[shortP.length-1]);
    return padded;
  }
  function reconcile(a,b){
    if(a.length===b.length) return [a,b];
    if(a.length<b.length) return [padToMatch(a,b),b];
    return [a,padToMatch(b,a)];
  }

  for(let i=0;i<dedup.length-1;i++){
    const x0=dedup[i], x1=dedup[i+1];
    const w0=Math.sqrt(Math.max(0,r*r-(x0-mx)*(x0-mx)));
    const w1=Math.sqrt(Math.max(0,r*r-(x1-mx)*(x1-mx)));
    const lo=(i===0)&&capLo, hi=(i===dedup.length-2)&&capHi;
    const polyA=profileAt(x0), polyB=profileAt(x1);
    let [leftA,leftB]=reconcile(clipPolygonHalf(polyA,cu-w0,-1),clipPolygonHalf(polyB,cu-w1,-1));
    leftA=ensureCCW(leftA); leftB=ensureCCW(leftB);
    loftAxis(leftA,'x',x0,x1,out,lo,hi,leftB);
    let [rightA,rightB]=reconcile(clipPolygonHalf(polyA,cu+w0,1),clipPolygonHalf(polyB,cu+w1,1));
    rightA=ensureCCW(rightA); rightB=ensureCCW(rightB);
    loftAxis(rightA,'x',x0,x1,out,lo,hi,rightB);
  }
}

/* Clips a simple (u,v) polygon by a HORIZONTAL line v=vCut, keeping only
   one side (side>0 keeps v>=vCut, side<0 keeps v<=vCut) -- reuses
   clipPolygonHalf's own vertical-line (u=const) clip against a
   coordinate-swapped copy of the polygon (swap u<->v, clip, swap back)
   instead of writing a second Sutherland-Hodgman implementation. This is
   the piece a counterbore needs that a plain through-hole never did: the
   through-hole's bore radius is the same for the material's whole v
   (height) extent, but a counterbore's radius is bigger only for the top
   `counterboreDepth` band -- clipVHalf is what splits the local material
   into that top band and the rest before each gets its own (different
   radius) throughHoleCut sweep, see counterboreCut below. */
function clipVHalf(poly,vCut,side){
  const swapped=poly.map(p=>[p[1],p[0]]);
  const clipped=clipPolygonHalf(swapped,vCut,side);
  return ensureCCW(clipped.map(p=>[p[1],p[0]]));
}

/* Splits a polygon that was clipped-then-had-2-points-removed back into
   the "rest" of its boundary (a single open arc, correctly rotated to
   start right after the removed pair regardless of where the ORIGINAL
   array happened to start) plus the 2 removed points themselves --
   support for clipPolygonStep below. The 2 points on the v=vStep line
   introduced by clipVHalf are always mutually ADJACENT in the clipped
   result (clipping that single introduced edge by u can shorten it or
   split it once, but never separates its own two endpoints), which is
   what makes "rotate to start right after them" well-defined. */
function stitchStep(clippedArr,vStep){
  const EPS=1e-6, n=clippedArr.length;
  const idxs=[]; for(let i=0;i<n;i++) if(Math.abs(clippedArr[i][1]-vStep)<EPS) idxs.push(i);
  if(idxs.length!==2) return null;
  let [a,b]=idxs;
  if((b-a+n)%n!==1){ [a,b]=[b,a]; }
  if((b-a+n)%n!==1) return null;
  const rest=[]; for(let k=0;k<n-2;k++) rest.push(clippedArr[(b+1+k)%n]);
  return {rest,p:[clippedArr[a],clippedArr[b]]};
}

/* Clips a polygon by a STEPPED boundary: u<=uCutOuter (side<0) or
   u>=uCutOuter (side>0) for the material at v>=vStep, but a DIFFERENT cut
   (uCutInner) for the material at v<vStep -- exactly what a counterbore
   needs (a wider bore through the top `counterboreDepth` band, a narrower
   one below it), as ONE combined per-station clip instead of the wide and
   narrow bores being cut as separate, independently-swept solids that
   would otherwise need to be stitched back together across the whole
   plate width wherever only one of the two radii reaches (see
   counterboreCut below). Implemented as: clip by v first (clipVHalf, into
   an upper and lower sub-polygon), u-clip each against its OWN cut value,
   then splice the two clipped pieces back into one simple polygon at the
   step corner (stitchStep pulls the two v=vStep endpoints out of each so
   they can be reordered). The splice order differs between the two sides
   because of which "far" edge of the step wraps around to close the
   loop; verified against both sides by hand and by the manifold test
   suite, not just one. */
/* Like stitchStep, but for a piece that has ALSO been u-clipped (so it
   can carry v=vStep points for two different reasons: the genuine wall
   the u-clip just cut, at u=uExpected, AND -- wherever the material's
   OWN boundary happens to cross v=vStep somewhere else entirely, e.g. a
   flat rectangle's own left/right edges -- a second, unrelated point
   that also happens to sit at v=vStep. stitchStep's generic "find the
   pair of v=vStep points" can't tell those apart and was picking the
   wrong one; this instead finds the SINGLE point closest to the known
   wall location (uExpected,vStep) and rotates the loop to start right
   after it, leaving every other point -- including any unrelated
   natural crossing -- untouched in "rest", in its original order. */
function extractPivot(arr,uExpected,vExpected){
  let best=-1,bestD=Infinity;
  for(let i=0;i<arr.length;i++){
    const dd=Math.hypot(arr[i][0]-uExpected,arr[i][1]-vExpected);
    if(dd<bestD){ bestD=dd; best=i; }
  }
  if(best<0||bestD>1e-4) return null;
  const n=arr.length, rest=[];
  for(let k=0;k<n-1;k++) rest.push(arr[(best+1+k)%n]);
  return {pivot:arr[best],rest};
}
/* Collapses any point that sits within epsilon of the point immediately
   before it in CYCLIC order (wrap-around included) -- i.e. a vertex
   repeated back-to-back, whether it's a genuine zero-width feature (a
   counterbore/pilot radius pair that happen to coincide) or an artifact
   of stitching two pieces that independently re-visit the same shared
   corner (the lower and upper bands both carry the point where the
   material's own side edge crosses v=vStep, at either end of the u
   range the cuts didn't reach). Both are the literal same vertex twice;
   collapsing to one is a no-op on the polygon's actual shape, and any
   resulting vertex-count mismatch against a neighboring station is
   exactly what reconcile()/padToMatch already exists to bridge. */
function dedupCyclic(pts){
  if(pts.length<2) return pts;
  const out=[pts[0]];
  for(let i=1;i<pts.length;i++){
    if(Math.hypot(pts[i][0]-out[out.length-1][0],pts[i][1]-out[out.length-1][1])>1e-6) out.push(pts[i]);
  }
  if(out.length>1 && Math.hypot(out[0][0]-out[out.length-1][0],out[0][1]-out[out.length-1][1])<1e-6) out.pop();
  return out;
}
function clipPolygonStep(poly,uCutOuter,uCutInner,vStep,side){
  const upper=clipPolygonHalf(clipVHalf(poly,vStep,1),uCutOuter,side);
  const lower=clipPolygonHalf(clipVHalf(poly,vStep,-1),uCutInner,side);
  const su=extractPivot(upper,uCutOuter,vStep), sl=extractPivot(lower,uCutInner,vStep);
  if(!su||!sl) return ensureCCW(upper.length>=lower.length?upper:lower);
  const merged = side<0
    ? [...sl.rest, sl.pivot, su.pivot, ...su.rest]
    : [...sl.rest, ...su.rest, su.pivot, sl.pivot];
  return ensureCCW(dedupCyclic(merged));
}

/* Cuts a single U-shaped NOTCH into the top of a polygon -- removes the
   region {v>=vStep AND uCutLeft<=u<=uCutRight}, leaving the material
   below vStep (and to either side of the notch above it) as ONE still-
   connected polygon. This is the correct cross-section wherever a
   counterbore recess reaches but its narrower through-bore does not: the
   material there is still a single solid piece with a step cut into its
   top face, not two disconnected pieces (clipPolygonStep, above, is for
   where BOTH radii reach and the material really is severed in two).
   Built the same way as clipPolygonStep -- v-split, then u-clip the
   upper band from each side, then stitch the three pieces' v=vStep
   boundary points back into one loop -- just stitching three arcs
   instead of two, since the lower band here stays whole. */
function notchPolygon(poly,uCutLeft,uCutRight,vStep){
  const low=clipVHalf(poly,vStep,-1);
  const up=clipVHalf(poly,vStep,1);
  const upLeft=clipPolygonHalf(up,uCutLeft,-1);
  const upRight=clipPolygonHalf(up,uCutRight,1);
  const sLow=stitchStep(low,vStep);
  const sUL=extractPivot(upLeft,uCutLeft,vStep), sUR=extractPivot(upRight,uCutRight,vStep);
  if(!sLow||!sUL||!sUR) return ensureCCW(low.length>=up.length?low:up);
  const dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const lowL=sLow.p[0][0]<=sLow.p[1][0]?sLow.p[0]:sLow.p[1];
  const lowR=sLow.p[0][0]<=sLow.p[1][0]?sLow.p[1]:sLow.p[0];
  // upLeft's own rest (its top-left arc, from clipping the upper band by
  // u<=uCutLeft) necessarily re-visits the SAME natural boundary point
  // as lowL -- the upper and lower bands share that crossing, it's just
  // where the material's own left edge happens to cross v=vStep -- and
  // upRight's rest re-visits lowR the same way. Drop those duplicates
  // (always the trailing point of upLeft's rest, the leading point of
  // upRight's rest) rather than splicing the same vertex in twice.
  const ulRest=sUL.rest.slice();
  if(ulRest.length && dd(ulRest[ulRest.length-1],lowL)<1e-6) ulRest.pop();
  const urRest=sUR.rest.slice();
  if(urRest.length && dd(urRest[0],lowR)<1e-6) urRest.shift();
  const merged=[lowL, ...sLow.rest, lowR, ...urRest, sUR.pivot, sUL.pivot, ...ulRest];
  return ensureCCW(dedupCyclic(merged));
}

/* Flat annular ring cap (outer rOuter, inner rInner), swept axis fixed at
   one level -- the horizontal "step" shelf that closes off the bottom of
   a counterbore recess where it steps down to the narrower through-bore.
   Reuses the exact same annulus-quad construction annularPrism already
   builds for its own end caps (see its rInner>0 branch), just at a single
   level instead of sweeping a whole tube between two -- the counterbore's
   own outer wall and the pilot bore's own inner wall are each already
   produced by the two independent throughHoleCut sweeps that flank this
   cap (wide bore above the step, narrow bore below it), so this is the
   one face neither of those already produces on its own. faceUp=true
   orients the cap's normal toward +axis (use when the solid sits on the
   -axis side, i.e. capping upward into a void above); faceUp=false is the
   opposite. */
function annularCap(cu,cv,axis,level,rOuter,rInner,segs,out,faceUp){
  // same axis='u' parity fix as annularPrism/loftAxis, and the exact same
  // per-triangle vertex order annularPrism already uses for its own 'hi'
  // cap (faceUp=true, normal toward +axis) vs. 'lo' cap (faceUp=false) --
  // copied from there rather than re-derived, since that construction is
  // already proven correct by the existing manifold test suite.
  const parityFlip=axis==='u';
  const T=parityFlip
    ? (A,B,C)=>out.push(A[0],A[1],A[2],C[0],C[1],C[2],B[0],B[1],B[2])
    : (A,B,C)=>out.push(A[0],A[1],A[2],B[0],B[1],B[2],C[0],C[1],C[2]);
  const outerAt=i=>{const t=TAU*i/segs; return [cu+rOuter*Math.cos(t),cv+rOuter*Math.sin(t)];};
  const innerAt=i=>{const t=TAU*i/segs; return [cu+rInner*Math.cos(t),cv+rInner*Math.sin(t)];};
  for(let i=0;i<segs;i++){
    const j=(i+1)%segs;
    const oa=outerAt(i),ob=outerAt(j),ia=innerAt(i),ib=innerAt(j);
    if(faceUp){
      T(point3(axis,level,oa),point3(axis,level,ob),point3(axis,level,ib));
      T(point3(axis,level,oa),point3(axis,level,ib),point3(axis,level,ia));
    } else {
      T(point3(axis,level,oa),point3(axis,level,ib),point3(axis,level,ob));
      T(point3(axis,level,oa),point3(axis,level,ia),point3(axis,level,ib));
    }
  }
}

/* Counterbore (Goal 3): a second, shallower, WIDER bore concentric with
   the ordinary through-bore, recessing a screw head (and driver, for a
   socket head) into the top face instead of leaving it sitting proud or
   flush-but-unrecessed. Built as its own dense x-sweep (same shape as
   throughHoleCut's own: dense samples plus extra breakpoints at every
   profile-vertex crossing, reconciled where a substep's two ends land on
   different vertex counts) but clipping each station with
   clipPolygonStep instead of a single-radius clipPolygonHalf, so the
   step between the wide (counterbore) and narrow (pilot) radius is part
   of each station's own polygon boundary -- swept normally along x, the
   step edge becomes exactly the annular shelf face on its own, with no
   separate capping primitive needed. profileAt(x) is the same "local
   material polygon at this x" sampler every through-hole caller already
   has to hand. localTop is the true local top surface height AT (mx,cu)
   -- the caller already has this (it's exactly what boss placement reads
   via verticalSpanAt, or the style's own thickness-field lookup). depth
   is clamped so the counterbore can never swallow the through-bore
   entirely even when the caller didn't pre-clamp it. */
function counterboreCut(profileAt,mx,cu,rPilot,rCB,localTop,depth,steps,out){
  const minWall=Math.max(0.6,rPilot*0.3);
  const vBottomGuess=Math.min(...profileAt(mx).map(p=>p[1]));
  const maxDepth=Math.max(0.2,(localTop-vBottomGuess)-minWall);
  const d=clamp(depth,0.2,maxDepth);
  const stepV=localTop-d;
  if(rCB<=rPilot+1e-6){ throughHoleCut(profileAt,mx,cu,rPilot,steps,out,false,false); return; }

  const n=Math.max(8,steps|0);
  const refPoly=profileAt(mx);
  const EPS=1e-7;

  function padToMatch(shortP,longP){
    const diff=longP.length-shortP.length;
    if(diff<=0) return shortP;
    if(!shortP.length) return shortP; // nothing to pad FROM -- the caller skips a degenerate half
    const dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const MEPS=1e-6;
    let startExtra=0; while(startExtra<diff && dd(longP[startExtra],shortP[0])>MEPS) startExtra++;
    const endExtra=diff-startExtra, padded=[];
    for(let i=0;i<startExtra;i++) padded.push(shortP[0]);
    for(const p of shortP) padded.push(p);
    for(let i=0;i<endExtra;i++) padded.push(shortP[shortP.length-1]);
    return padded;
  }
  function reconcile(a,b){
    if(a.length===b.length) return [a,b];
    return a.length<b.length ? [padToMatch(a,b),b] : [a,padToMatch(b,a)];
  }
  function breakpointsFor(x0,x1,radii){
    const xs=[x0,x1];
    const nn=Math.max(4,Math.round(n*(x1-x0)/(2*rCB)));
    for(let i=0;i<=nn;i++) xs.push(x0+(x1-x0)*i/nn);
    for(const p of refPoly){
      const vu=p[0];
      for(const r of radii){
        const wl=cu-vu;
        if(wl>=-EPS && wl<=r+EPS){ const dx=Math.sqrt(Math.max(0,r*r-wl*wl)); if(mx-dx>=x0-EPS&&mx-dx<=x1+EPS) xs.push(mx-dx); if(mx+dx>=x0-EPS&&mx+dx<=x1+EPS) xs.push(mx+dx); }
        const wr=vu-cu;
        if(wr>=-EPS && wr<=r+EPS){ const dx=Math.sqrt(Math.max(0,r*r-wr*wr)); if(mx-dx>=x0-EPS&&mx-dx<=x1+EPS) xs.push(mx-dx); if(mx+dx>=x0-EPS&&mx+dx<=x1+EPS) xs.push(mx+dx); }
      }
    }
    xs.sort((a,b)=>a-b);
    const dedup=[xs[0]];
    for(let i=1;i<xs.length;i++) if(xs[i]-dedup[dedup.length-1]>1e-7) dedup.push(xs[i]);
    return dedup;
  }

  // Phase A/C: the outer annulus on each side, where the wide counterbore
  // reaches but the narrow pilot bore doesn't -- material stays ONE
  // connected piece with a notch cut in its top (notchPolygon).
  function notchAt(x){
    const wO=Math.sqrt(Math.max(0,rCB*rCB-(x-mx)*(x-mx)));
    // insertTVertex at u=cu is a no-op on the notch's SHAPE (never moves
    // or removes a boundary point, just adds one wherever the boundary
    // already crosses u=cu -- on the flat floor beneath the notch, and/
    // or its bottom edge) but is what keeps this station's vertex set
    // matching Phase B's boundary station, which clips this same notch
    // in half at that exact u -- the plain solid tube just outside this
    // whole function relies on the identical trick (see profAt in
    // buildSliderMesh) to match ITS neighbor the same way.
    return ensureCCW(insertTVertex(notchPolygon(profileAt(x),cu-wO,cu+wO,stepV),cu));
  }
  // outerEdge picks the RAW caller-supplied profile (no notch machinery)
  // at the very outer tips of the whole counterbore span (x=mx-rCB,
  // x=mx+rCB), where the notch width is exactly zero anyway -- matching
  // vertex-for-vertex what the solid segment just outside this function
  // used for ITS last/first cross-section. notchPolygon's own v=stepV
  // split still touches the profile boundary wherever it naturally
  // crosses that level (even far from the hole, e.g. a flat-rectangle
  // profile's own left/right edges), which the plain solid sweep outside
  // never does -- so at these two tips we defer to the existing
  // reconcile()/padToMatch mechanism (the same one throughHoleCut uses
  // for its own vertex-count changes) instead of feeding a mismatched
  // vertex set across the hand-off.
  function sweepNotch(x0,x1,rawAtX0,rawAtX1){
    const dedup=breakpointsFor(x0,x1,[rCB]);
    for(let i=0;i<dedup.length-1;i++){
      const a0=(i===0&&rawAtX0)?ensureCCW(profileAt(dedup[i])):notchAt(dedup[i]);
      const b0=(i===dedup.length-2&&rawAtX1)?ensureCCW(profileAt(dedup[i+1])):notchAt(dedup[i+1]);
      let [a,b]=reconcile(a0,b0);
      loftAxis(ensureCCW(a),'x',dedup[i],dedup[i+1],out,false,false,ensureCCW(b));
    }
  }
  if(rCB-1e-9>rPilot) sweepNotch(mx-rCB,mx-rPilot,true,false);

  // Phase B: the inner span where both radii reach and the pilot bore
  // genuinely severs the material into a left piece and a right piece --
  // clipPolygonStep, swept independently on each side. At the two ends
  // of this span (x=mx-rPilot, x=mx+rPilot) the pilot's own width is
  // exactly zero, so clipPolygonStep's OWN independent lower-band clip
  // there would introduce a spurious extra split at u=cu that the
  // single-piece notch on the other side of that boundary never had --
  // same species of mismatch as a loop-count change, not just a vertex-
  // count one, so padToMatch alone can't bridge it. Instead, derive
  // those two boundary stations by directly u-halving the ADJACENT
  // notch station itself (clipPolygonHalf on notchAt's own output),
  // guaranteeing the split pair reconstructs exactly the same boundary
  // notchAt already produced, just as two touching pieces instead of
  // one loop.
  function chunkAt(x,side){
    const wO=Math.sqrt(Math.max(0,rCB*rCB-(x-mx)*(x-mx)));
    const wI=Math.sqrt(Math.max(0,rPilot*rPilot-(x-mx)*(x-mx)));
    const cutO=side<0?cu-wO:cu+wO, cutI=side<0?cu-wI:cu+wI;
    return clipPolygonStep(profileAt(x),cutO,cutI,stepV,side);
  }
  function boundaryChunkAt(x,side){
    return clipPolygonHalf(notchAt(x),cu,side);
  }
  {
    const dedup=breakpointsFor(mx-rPilot,mx+rPilot,[rCB,rPilot]);
    for(let i=0;i<dedup.length-1;i++){
      const x0=dedup[i], x1=dedup[i+1];
      const fnA = (i===0) ? boundaryChunkAt : chunkAt;
      const fnB = (i===dedup.length-2) ? boundaryChunkAt : chunkAt;
      let [leftA,leftB]=reconcile(fnA(x0,-1),fnB(x1,-1));
      loftAxis(ensureCCW(leftA),'x',x0,x1,out,false,false,ensureCCW(leftB));
      let [rightA,rightB]=reconcile(fnA(x0,1),fnB(x1,1));
      loftAxis(ensureCCW(rightA),'x',x0,x1,out,false,false,ensureCCW(rightB));
    }
  }

  if(rCB-1e-9>rPilot) sweepNotch(mx+rPilot,mx+rCB,false,true);
}

/* Common machine-screw head dimensions (published SHCS datasheet figures,
   "commonly published indicative values") -- auto-fills pilot hole /
   counterbore diameter / counterbore depth from a size pick instead of
   making the user look up head dimensions by hand. Pilot hole is sized as
   a plain clearance hole for the screw's shank; counterbore diameter/depth
   give a bit of clearance over the head so it seats freely. */
const SCREW_PRESETS={
  m3:{label:"M3 socket-head cap screw",mountHoleDia:3.3, /* v0.33.0: the skid's M3 clearance (C7) */counterboreDiameter:6.2,counterboreDepth:3.4},
  m4:{label:"M4 socket-head cap screw",mountHoleDia:4.5,counterboreDiameter:7.8,counterboreDepth:4.4},
  m5:{label:"M5 socket-head cap screw",mountHoleDia:5.5,counterboreDiameter:9.5,counterboreDepth:5.4},
  m6:{label:"M6 socket-head cap screw",mountHoleDia:6.6,counterboreDiameter:11.2,counterboreDepth:6.4},
  "4-40":{label:'#4-40 SAE socket-head cap screw',mountHoleDia:3.0,counterboreDiameter:5.3,counterboreDepth:3.1},
  "6-32":{label:'#6-32 SAE socket-head cap screw',mountHoleDia:3.7,counterboreDiameter:6.4,counterboreDepth:3.8},
  "8-32":{label:'#8-32 SAE socket-head cap screw',mountHoleDia:4.4,counterboreDiameter:7.6,counterboreDepth:4.5}
};

/* keyframe-based length-wise assembly: a sorted list of {x, poly}
   stations, lofted pairwise, with caps only at the true x=0/length
   ends. Handles end tapering AND the local mounting-pad flare (a
   short widened + stepped landing so each bolt hole sits inside its
   own reinforced pad) with the
   same mechanism. */
function buildStations(P,cs,prof,mounts,holeCu,bodyHoles){
  bodyHoles = bodyHoles!==false;
  const length=P.sliderLength;
  const taper=P.taperEnds && cs.plateLike!==false && P.style!=='tube' && P.style!=='competition' && P.style!=='doubletube';
  const tLen=Math.min(P.taperLength, length*0.4);
  // when a through-hole cu is in play, EVERY variant of this profile used
  // below (the plain profile, its scaled taper tip, and the widened pad
  // plateau) gets the same harmless T-vertex notch at u=cu -- see
  // insertTVertex -- so whichever pair of them ends up lofted against each
  // other always has matching vertex counts and an exact shared split
  // point, not just the one span that actually bores the hole.
  const basePoly = holeCu!=null ? insertTVertex(prof.poly,holeCu) : prof.poly;
  // taperOrientation ("face the rocks"): the tip's pinch direction across
  // width is entirely a function of scaleAbout's own anchor -- anchoring
  // at u=0 (inboard, the default/"away" behavior) pinches the tip in
  // toward the chassis while the outboard edge stays full-width; anchoring
  // at u=uMax instead pinches the tip in toward the INBOARD side while the
  // outboard (rock-facing) edge stays full-width. Same reflect-the-anchor
  // technique as taperedRailWidthFactor's u flip, just applied to the
  // scale anchor instead of a sampled u. Doesn't touch x/length at all --
  // "away" (default) reproduces every existing style's shipped tip shape.
  const anchorU=(P.taperOrientation==='toward') ? cs.uMax : 0;
  const anchor=[anchorU, Math.min(...basePoly.map(p=>p[1]))];
  const tip=scaleAbout(basePoly,0.32,anchor);
  const st=[];
  const push=(x,poly)=>{ st.push({x:clamp(x,0,length),poly}); };

  if(taper && tLen>0.5){ push(0,tip); push(tLen,basePoly); } else { push(0,basePoly); }

  if(P.padEnabled && bodyHoles && cs.plateLike && prof.tag==='main'){
    let padPoly=ensureCCW(thickenOpen(plateCenterline(P,cs.uMax+P.padExtra),cs.plateT));
    if(holeCu!=null) padPoly=insertTVertex(padPoly,holeCu);
    const padStep=Math.max(0.75,Math.min(P.padLength*0.3,2));
    const sorted=mounts.slice().sort((a,b)=>a-b);
    for(const mx of sorted){
      const a=mx-P.padLength/2, b=mx+P.padLength/2;
      push(a-padStep,basePoly); push(a,padPoly); push(b,padPoly); push(b+padStep,basePoly);
    }
  }

  if(taper && tLen>0.5){ push(length-tLen,basePoly); push(length,tip); } else { push(length,basePoly); }

  st.sort((a,b)=>a.x-b.x);
  const dedup=[st[0]];
  for(let i=1;i<st.length;i++) if(st[i].x-dedup[dedup.length-1].x>1e-6) dedup.push(st[i]);
  return dedup;
}

/* ---- frame-mount tab: a standalone, independently-sized rectangular tab
   running along the slider's inboard edge, standing at P.mountTabAngle
   (default 90deg / perpendicular) to the slider body -- promoted to a
   first-class part rather than the small per-mount L-bracket leg above.
   Built the same way as everything else in this file: a straight
   centerline thickened by thickenOpen(), lofted along x with the usual
   deliberate overlap into the slider body so the slicer fuses the two. ---- */
function mountTabSpan(P){
  /* COMBINED-APP HOOK (default off): with the Match-skid frame mount the tab
     spans exactly the skid's rail-contact face, supplied by src/link/match-tab.js.
     Absent on every standalone config, so nothing below changes. */
  if(P._tabSpan) return P._tabSpan.slice();
  const length=P.sliderLength;
  /* 'pattern': the tab sizes and positions itself from the active frame
     hardware pattern -- front-most hole minus the pattern's end margin to
     rear-most hole plus the same. Without this, a full-length tab would run
     a tall wall the whole slider, and a custom span has to be re-typed every
     time the pattern's anchor moves; either way a hole can end up outside
     the tab, which is the one failure this mode makes impossible. */
  if(P.mountTabLengthMode==='pattern'){
    const pe=railPatternEntries(P);
    if(pe.length){
      const pat=railPatternOf(P), m=Math.max(2,(pat&&pat.endMargin)||8);
      const xs=pe.map(e=>e.x);
      let a=Math.min.apply(null,xs)-m, b=Math.max.apply(null,xs)+m;
      const x0=clamp(a,0,length), x1=clamp(b,0,length);
      if(x1-x0>=1) return [x0,x1];
    }
  }
  if(P.mountTabLengthMode==='custom'){
    const len=clamp(P.mountTabLength,1,length);
    const center=length/2+(P.mountTabOffsetX||0);
    let x0=center-len/2, x1=center+len/2;
    if(x0<0){ x1-=x0; x0=0; }
    if(x1>length){ x0-=(x1-length); x1=length; }
    return [clamp(Math.min(x0,x1),0,length), clamp(Math.max(x0,x1),0,length)];
  }
  return [0,length];
}
/* ---- frame-mount tab's own, independent hole-position list (Goal 3 of
   tab-independent-through-bolt-counterbore-and-spacing-spec.md) ----------
   P.tabMountPositions holds each hole's offset in mm from the tab's OWN
   local start (x0 below) -- not the slider body's global x origin the
   shared P.mountPositions list uses -- so the tab's hole count/spacing can
   differ freely from the body's, and repositioning the tab (custom length/
   offset) never requires re-editing hole positions to keep them inside the
   new span. Unset/empty (every config saved before this feature shipped)
   falls back to the previous derived behavior -- the shared mounts list
   filtered down to whatever already falls inside the tab's current span --
   so existing saved builds/URLs keep identical hole positions until the
   user actually edits the tab's own list for the first time. */
/* Entries are `number` (offset only -- inset inherits the global Tab hole
   inset) or `{x,h}` where h is this hole's OWN inset in mm from the free
   edge. Same blank-inherits rule as the frame bolts' own heights. */
function tabMountEntriesFor(P,mounts,x0,x1){
  /* An active frame hardware pattern replaces the editable list outright.
     Holes are NOT clamped into the span the way user-typed ones are -- a
     clamped pattern hole would silently stack on its neighbour and still
     look plausible in the preview. Anything outside the tab is dropped and
     reported (railPatternFit) so the status note can say so. */
  const pe=railPatternEntries(P);
  if(pe.length){
    /* Every hole is cut in the tab, including the ones that have dropped
       into the body: where the two overlap the screw has to pass through
       both, so both get bored (railPatternBodySpecs handles the body side). */
    const out=[];
    for(const e of pe){
      if(e.x<x0-1e-6||e.x>x1+1e-6) continue;
      out.push({x:e.x,h:e.inset,id:e.id,role:e.role,inRail:e.inRail,pat:true});
    }
    return out;
  }
  const raw=(P.tabMountPositions&&P.tabMountPositions.length)
    ? P.tabMountPositions.map(m=>{ const e=mountEntry(m); return {x:x0+e.x,h:e.h}; })
    : mounts.filter(mx=>mx>=x0-1e-6 && mx<=x1+1e-6).map(mx=>({x:mx,h:null}));
  const out=[];
  for(const e of raw){ const c=clamp(e.x,x0,x1); if(!out.some(o=>Math.abs(o.x-c)<0.01)) out.push({x:c,h:e.h}); }
  return out;
}
function tabMountPositionsFor(P,mounts,x0,x1){ return tabMountEntriesFor(P,mounts,x0,x1).map(e=>e.x); }
/* ---- frame-mount tab edge flattening + front/back tilt (Changes 1 & 2 of
   tab-flatten-and-tilt-spec.md) --------------------------------------------
   Both changes only ever touch the V (height) coordinate of the tab's two
   centerline points -- the U offset (how far out the tab reaches, set by
   Tab angle) is untouched by either, so this is layered on top of the
   pre-existing centerline math rather than replacing it. Pulled into its
   own function so buildMountTab (the tab's own loft + holes) and
   buildTabDropBridge (the drop-gap bridge, which needs to know the tab's
   own un-dropped attach height to embed its lower edge correctly) can't
   drift out of sync with each other or with the status-note tilt-clamp
   warning -- all three call this and get the same answer.
     topAt(x)    -- attach edge (where the tab meets the body), V-coord
     bottomAt(x) -- free/frame edge (where the mounting holes sit), V-coord
     tiltClamped -- true if the requested tilt(s) had to be softened to
                    keep every station's vertical extent at/above the
                    MOUNT_TAB_MIN_EXTENT floor
   Byte-identical to the pre-existing hardcoded formula whenever both
   flatten flags are off and both tilts are 0 (the default state), so
   mountTabDropZ=0/mountTabFlatten*=off/mountTabTilt*=0 reproduces every
   existing saved configuration exactly, same guarantee every other
   frame-mount-tab parameter in this file already makes. */
const MOUNT_TAB_MIN_EXTENT=2; // mm -- "a few mm" floor the spec calls for
function mountTabEdgeProfile(P,cs,x0,x1,tabMounts,holeR){
  const phi=(clamp(P.mountTabAngle,60,120)-90)*Math.PI/180; // deviation from perpendicular
  const thick=Math.max(0.6,P.mountTabThickness);
  const reach=Math.max(1,P.mountTabWidth);
  const [w0,w1]=P._tabWhole||[x0,x1]; // v0.52.0: a piece of a cut tab keeps the whole tab's tilt and flat heights
  const overlap=tabOverlapFor(P,cs,w0,w1);
  const d=overlap+reach;
  const vExtentDefault=d*Math.cos(phi); // today's fixed top->bottom V offset
  const defaultTopAt=x=>inboardTopAt(P,cs,x)-overlap;

  const flattenTop=!!P.mountTabFlattenTop, flattenBottom=!!P.mountTabFlattenBottom;
  const topTiltDeg=P.mountTabTopTilt||0, bottomTiltDeg=P.mountTabBottomTilt||0;
  let result;
  if(!flattenTop && !flattenBottom && !topTiltDeg && !bottomTiltDeg){
    result={topAt:defaultTopAt, bottomAt:x=>defaultTopAt(x)+vExtentDefault, tiltClamped:false, phi,overlap,reach,d};
    return applyTabCornerFillet(P,x0,x1,result,tabMounts,holeR);
  }

  // sample the same stations the actual loft below uses, so the flattened
  // height (a minimum) and the tilt-extent clamp (a min-over-x check) both
  // see exactly the set of x's the geometry is actually built at.
  const Nx=clamp(Math.round((w1-w0)/6),8,48);
  const xs=[]; for(let i=0;i<=Nx;i++) xs.push(w0+(w1-w0)*i/Nx);
  const xMid=(w0+w1)/2;

  // Change 1 -- flatten: pick the flattened TOP height as the minimum of
  // the body's real edge across the tab's span, so the flat attach line is
  // guaranteed to stay embedded in material everywhere rather than
  // floating clear of it at the taper's low points (no separate embedment
  // warning is needed -- it can't happen by construction). The flattened
  // BOTTOM height has no such embedment constraint (it's the free edge,
  // not attached to the body), so it's simply frozen at the tab's own
  // mid-length station, matching the generic "value computed once" default
  // the spec describes for the flatten height.
  const topConst = flattenTop ? Math.min(...xs.map(defaultTopAt)) : null;
  const bottomConst = flattenBottom ? defaultTopAt(xMid)+vExtentDefault : null;
  const topAt0 = x=> flattenTop ? topConst : defaultTopAt(x);
  // bottom "still derives its shape however it currently does relative to
  // the top" when it isn't itself flattened -- i.e. topAt0(x)+the same
  // fixed vertical reach as always, whether or not topAt0 is itself flat.
  const bottomAt0 = x=> flattenBottom ? bottomConst : (topAt0(x)+vExtentDefault);

  // Change 2 -- tilt: a linear shear about the tab's own mid-length
  // station (so the tilt rotates about the tab's center rather than
  // moving its footprint), applied on top of whichever edge value Change 1
  // left in place. Positive tilt raises the edge toward the front (x=0,
  // matching thicknessFront/taperPeakPosition's existing x=0-is-front
  // convention) and lowers it toward the rear (x=length) -- hence the
  // (xMid-x) term rather than (x-xMid).
  const topTiltRad=clamp(topTiltDeg,-15,15)*Math.PI/180;
  const bottomTiltRad=clamp(bottomTiltDeg,-15,15)*Math.PI/180;
  const extentAt=(x,s)=> (bottomAt0(x)+Math.tan(bottomTiltRad)*s*(xMid-x))
                        - (topAt0(x)+Math.tan(topTiltRad)*s*(xMid-x));
  // Soft-clamp the EFFECTIVE tilt (scale both angles' tangents by the same
  // factor s in [0,1]) rather than rejecting the value outright, matching
  // how every other geometry-protecting limit in this file behaves (e.g.
  // the disconnected-tab warning is informational, not a hard block).
  let scale=1;
  if(topTiltRad!==0 || bottomTiltRad!==0){
    const minExtentAt=s=>Math.min(...xs.map(x=>extentAt(x,s)));
    if(minExtentAt(1)<MOUNT_TAB_MIN_EXTENT){
      let lo=0,hi=1;
      for(let i=0;i<24;i++){
        const mid=(lo+hi)/2;
        if(minExtentAt(mid)>=MOUNT_TAB_MIN_EXTENT) lo=mid; else hi=mid;
      }
      scale=lo;
    }
  }
  const tiltClamped=scale<0.999;
  const topAt=x=>topAt0(x)+Math.tan(topTiltRad)*scale*(xMid-x);
  const bottomAt=x=>bottomAt0(x)+Math.tan(bottomTiltRad)*scale*(xMid-x);
  return applyTabCornerFillet(P,x0,x1,{topAt,bottomAt,tiltClamped,phi,overlap,reach,d},tabMounts,holeR);
}
/* Enhancement 1 for the frame-mount tab: folds the tab's own 4 corner
   radii (cornerRadiusTab*) into whichever topAt/bottomAt pair
   mountTabEdgeProfile already produced (default, flattened, and/or
   tilted -- this wraps the FINAL result either way, so corner rounding
   composes with every other tab edge feature). "Top" (attach edge, near
   the body) rounds by moving topAt TOWARD bottomAt near the tab's own x0/
   x1 ends; "bottom" (free/hole edge) rounds by moving bottomAt toward
   topAt -- each independently capped at 45% of the tab's own (un-rounded)
   vertical extent at that x, so the two can never cross. All-zero radii
   (every existing config) returns the input unchanged. */
function applyTabCornerFillet(P,x0,x1,ep,tabMounts,holeR){
  const cr=resolveCornerRadii(P);
  if(!cr.tabTopFront&&!cr.tabTopRear&&!cr.tabBottomFront&&!cr.tabBottomRear) return ep;
  // Enhancement 1 -- same hole-clearance clamp the body's own corners get
  // (clampCornerRadiiForHoles), applied against the tab's OWN hole list/
  // radius so a large-but-span-legal tab radius can't crush a tab hole
  // that sits close to a true corner either.
  if(tabMounts&&tabMounts.length){
    const clamped=clampCornerRadiiForHoles(x0,x1,tabMounts,holeR||0,cr.tabTopFront,cr.tabTopRear,cr.tabBottomFront,cr.tabBottomRear);
    cr.tabTopFront=clamped[0]; cr.tabTopRear=clamped[1]; cr.tabBottomFront=clamped[2]; cr.tabBottomRear=clamped[3];
    if(!cr.tabTopFront&&!cr.tabTopRear&&!cr.tabBottomFront&&!cr.tabBottomRear) return ep;
  }
  const rawTopAt=ep.topAt, rawBottomAt=ep.bottomAt;
  const topAt=x=>{
    const t=rawTopAt(x), b=rawBottomAt(x), ext=Math.max(0.01,b-t), cap=ext*0.45;
    return t+Math.min(cornerInset(x,x0,x1,cr.tabTopFront,cr.tabTopRear),cap);
  };
  const bottomAt=x=>{
    const t=rawTopAt(x), b=rawBottomAt(x), ext=Math.max(0.01,b-t), cap=ext*0.45;
    return b-Math.min(cornerInset(x,x0,x1,cr.tabBottomFront,cr.tabBottomRear),cap);
  };
  return Object.assign({},ep,{topAt,bottomAt});
}
/* Cuts a hole through a swept solid the same way throughHoleCut does, but
   sliced by the OTHER local coordinate: throughHoleCut removes a u-band
   across the material's full v-extent (a hole that pierces "down" through
   a plate's top face, footprint in the x,u plane); this removes a v-band
   across the material's full u-extent (a hole that pierces "sideways"
   through a thin wall's own thickness, footprint in the x,v plane) --
   exactly what a frame-mount tab's bolt holes need, since the tab is a
   thin U-thickness wall swept along x, not a U-wide plate. Same dense-
   sample-plus-breakpoint-plus-reconcile structure as throughHoleCut, with
   u/v swapped throughout (clipVHalf instead of clipPolygonHalf, breakpoints
   keyed off each profile vertex's own v rather than u) -- reusing clipVHalf
   rather than re-deriving a v-based half-plane clip from scratch. See
   tab-through-bore-boss-removal-spec.md, Goal 1: this is what makes the
   tab's own wall genuinely lose material at each hole, instead of relying
   (as buildMountTab used to) purely on a separately-added annularPrism that
   never actually removed anything from the wall it sat next to. */
function vBandHoleCut(profileAt,mx,cv,r,steps,out,capLo,capHi){
  const n=Math.max(8,steps|0);
  const xs=[]; for(let i=0;i<=n;i++) xs.push(mx-r+2*r*i/n);
  const refPoly=profileAt(mx);
  const EPS=1e-7;
  for(const p of refPoly){
    const pv=p[1];
    const wl=cv-pv;
    if(wl>=-EPS && wl<=r+EPS){ const dx=Math.sqrt(Math.max(0,r*r-wl*wl)); xs.push(mx-dx,mx+dx); }
    const wr=pv-cv;
    if(wr>=-EPS && wr<=r+EPS){ const dx=Math.sqrt(Math.max(0,r*r-wr*wr)); xs.push(mx-dx,mx+dx); }
  }
  xs.sort((a,b)=>a-b);
  const dedup=[xs[0]];
  for(let i=1;i<xs.length;i++) if(xs[i]-dedup[dedup.length-1]>1e-7) dedup.push(xs[i]);

  function padToMatch(shortP,longP){
    const diff=longP.length-shortP.length;
    if(diff<=0) return shortP;
    if(!shortP.length) return shortP; // nothing to pad FROM -- the caller skips a degenerate half
    const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const MEPS=1e-6;
    let startExtra=0;
    while(startExtra<diff && d(longP[startExtra],shortP[0])>MEPS) startExtra++;
    const endExtra=diff-startExtra;
    const padded=[];
    for(let i=0;i<startExtra;i++) padded.push(shortP[0]);
    for(const p of shortP) padded.push(p);
    for(let i=0;i<endExtra;i++) padded.push(shortP[shortP.length-1]);
    return padded;
  }
  function reconcile(a,b){
    if(a.length===b.length) return [a,b];
    if(a.length<b.length) return [padToMatch(a,b),b];
    return [a,padToMatch(b,a)];
  }

  for(let i=0;i<dedup.length-1;i++){
    const x0=dedup[i], x1=dedup[i+1];
    const w0=Math.sqrt(Math.max(0,r*r-(x0-mx)*(x0-mx)));
    const w1=Math.sqrt(Math.max(0,r*r-(x1-mx)*(x1-mx)));
    const lo=(i===0)&&capLo, hi=(i===dedup.length-2)&&capHi;
    const polyA=profileAt(x0), polyB=profileAt(x1);
    // A clipped half comes back EMPTY when the hole's own disc sits wholly
    // outside the band's local v-extent at that station -- which a tilted
    // or dropped tab can produce. Lofting that is meaningless (no material
    // on that side of the hole there) and reconcile() used to throw on it.
    // The real guard is the v-fit filter in buildMountTab; this is the
    // backstop that keeps a bad combination from killing the whole build.
    const loA0=clipVHalf(polyA,cv-w0,-1), loB0=clipVHalf(polyB,cv-w1,-1);
    if(loA0.length && loB0.length){
      let [loA,loB]=reconcile(loA0,loB0);
      loA=ensureCCW(loA); loB=ensureCCW(loB);
      loftAxis(loA,'x',x0,x1,out,lo,hi,loB);
    }
    const hiA0=clipVHalf(polyA,cv+w0,1), hiB0=clipVHalf(polyB,cv+w1,1);
    if(hiA0.length && hiB0.length){
      let [hiA,hiB]=reconcile(hiA0,hiB0);
      hiA=ensureCCW(hiA); hiB=ensureCCW(hiB);
      loftAxis(hiA,'x',x0,x1,out,lo,hi,hiB);
    }
  }
}

/* v-axis analog of counterboreCut, for the frame-mount tab's own holes --
   same relationship vBandHoleCut has to throughHoleCut. Building this as
   a genuine second implementation (notchPolygon/clipPolygonStep re-
   derived for v) would be a lot of fragile, easy-to-get-subtly-wrong
   duplication of an already-proven routine, so instead this reuses
   counterboreCut ITSELF via a coordinate transpose: counterboreCut's own
   "cu" (the hole's own radius axis) and "vStep" (the depth/step axis) are
   just axis LABELS -- feed it profile points as [ourV, ourU] instead of
   [ourU, ourV] and its "cu" becomes our v (correct: our holes vary along
   the tab's length, not its thickness) while its "vStep"/localTop becomes
   our u (correct: the counterbore steps in from the wall's own U
   thickness, not its length). Swapping two coordinates is a reflection
   though (flips 2D orientation), so the raw output triangles come back
   mirrored -- corrected on the way out by swapping each triangle's Y/Z
   (world axes point3 maps our u/v onto, for axis='x') AND reversing its
   two non-shared vertices, which together undo the reflection exactly
   (a reflection composed with a reflection is a proper, shape-preserving
   transform) rather than leaving the geometry inside-out. */
function vCounterboreCut(profileAt,mx,cv,rPilot,rCB,localU,depth,steps,out){
  const swapYZ=p=>[p[0],p[2],p[1]];
  const tProfileAt=x=>profileAt(x).map(p=>[p[1],p[0]]);
  const tOut=[];
  counterboreCut(tProfileAt,mx,cv,rPilot,rCB,localU,depth,steps,tOut);
  for(let i=0;i<tOut.length;i+=9){
    const A=swapYZ([tOut[i],tOut[i+1],tOut[i+2]]);
    const B=swapYZ([tOut[i+3],tOut[i+4],tOut[i+5]]);
    const C=swapYZ([tOut[i+6],tOut[i+7],tOut[i+8]]);
    out.push(A[0],A[1],A[2], C[0],C[1],C[2], B[0],B[1],B[2]);
  }
}

/* Sweeps ONE u-band of the frame-mount tab's own wall thickness the full
   length of the tab, splicing in a genuine vBandHoleCut at every active
   mount that falls inside this band -- the missing piece per
   tab-through-bore-boss-removal-spec.md, Goal 1. profileAtBand(x) returns
   this band's own (u,v) cross-section at x (already clipped to the band's
   own u-range by the caller, e.g. via clipPolygonHalf); activeMounts is
   [{mx,cz}] for every mount whose hole (at THIS band's own radius) actually
   fits inside [x0,x1]. Structurally identical to buildSliderMesh's own
   continuously-varying-style hole splice (see the tapered/arch branch) --
   dense sample list, exact breakpoints at every hole's disc edges, hole
   cut spliced in only across its own disc span, plain material lofted
   everywhere else. */
function sweepMountTabBand(profileAtBand,activeMounts,r,x0,x1,out,cutFn,extraXs){
  cutFn = cutFn || ((profileAt,mx,cz,rr,oout)=>vBandHoleCut(profileAt,mx,cz,rr,14,oout,false,false));
  const Nx=clamp(Math.round((x1-x0)/6),8,48);
  const baseXs=[]; for(let i=0;i<=Nx;i++) baseXs.push(x0+(x1-x0)*i/Nx);
  const xs=baseXs.filter(x=>!activeMounts.some(m=>Math.abs(x-m.mx)<r-1e-6));
  for(const m of activeMounts){ xs.push(clamp(m.mx-r,x0,x1)); xs.push(clamp(m.mx+r,x0,x1)); }
  // Enhancement 1 -- extra dense samples inside the tab's own rounded-
  // corner zones (see cornerBreakpoints), purely additional loft
  // resolution, same as every other plain station here.
  if(extraXs&&extraXs.length) for(const ex of extraXs) xs.push(clamp(ex,x0,x1));
  xs.push(x0,x1);
  xs.sort((a,b)=>a-b);
  const dedupXs=[xs[0]];
  for(let i=1;i<xs.length;i++) if(xs[i]-dedupXs[dedupXs.length-1]>1e-6) dedupXs.push(xs[i]);


  // Every station -- every plain solid one AND (except for its own real
  // cut value) every vBandHoleCut boundary station too -- gets notched
  // with the SAME global set of every active mount's hole-center v. A
  // single shared constant sidesteps any question of "which stations
  // actually need this mount's own vertex": with everyone notched
  // identically, any two stations this sweep ever hands to the SAME
  // loftAxis/vBandHoleCut call are automatically vertex-for-vertex
  // consistent, since notchLongEdges is a pure function of (poly4, cvs)
  // and cvs never varies here. The corner-clamping notchLongEdges already
  // does for a cv that doesn't truly belong on a given station's own edge
  // (see its own comment) is what makes the "notch everywhere, whether or
  // not this particular mount's hole is anywhere nearby" approach cheap
  // to get right -- a station far from every hole just carries a handful
  // of harmless near-corner duplicates.
  const allCvs=Array.from(new Set(activeMounts.map(m=>m.cz)));
  const notchedPolys=dedupXs.map(x=>notchLongEdges(profileAtBand(x),allCvs));

  for(let i=1;i<dedupXs.length;i++){
    const prevX=dedupXs[i-1], x=dedupXs[i];
    const capLo=Math.abs(prevX-x0)<1e-9, capHi=Math.abs(x-x1)<1e-9;
    const hit=activeMounts.find(m=>Math.abs(prevX-(m.mx-r))<1e-6 && Math.abs(x-(m.mx+r))<1e-6);
    if(hit){
      // Notch with the SAME full allCvs set the neighboring plain-loft
      // segments use (notchedPolys), not just the "other" mounts' cv --
      // vBandHoleCut's own v-clipping (clipVHalf) at hit.cz is safe to
      // hand an already-notched-at-cz polygon, since clipPolygonHalf
      // explicitly skips inserting a degenerate duplicate whenever the
      // edge already touches the cut value exactly at one of its own
      // endpoints (see its own comment) -- so this is a no-op there.
      // vCounterboreCut/counterboreCut, though, is NOT safe to shortchange
      // this way: its own outer-tip boundary stations (x=mx-rCB, x=mx+rCB)
      // use the caller's profileAt output completely RAW, with no clip or
      // insertion of their own (see counterboreCut's rawAtX0/rawAtX1
      // handling) -- they rely entirely on the caller already having
      // notched in every value the neighboring plain segment carries.
      // Passing "others" (excluding hit's own cz) left that raw tip one
      // point short of notchedPolys at exactly x=mx-rCB/mx+rCB, which is
      // the root cause of the missing-edge set found there; allCvs closes
      // that gap for both cut functions at once.
      cutFn(x=>notchLongEdges(profileAtBand(x),allCvs),hit.mx,hit.cz,r,out,hit);
    } else {
      loftAxis(notchedPolys[i-1],'x',prevX,x,out,capLo,capHi,notchedPolys[i]);
    }
  }
}

/* The tab band with frame-pattern holes cut by the solid-boolean pass
   instead of the hand-spliced loft sweep.

   Why a second path at all: sweepMountTabBand keys each hole to its own
   x-interval [mx-r, mx+r] and cuts a segment only when that interval is
   exactly one mount's -- so two holes sharing an x (a vertical stack) leave
   at most one of them cut, and three stacked leave none, because no
   consecutive station pair matches any single mount any more. Vertical
   stacks are exactly what a real link mount looks like (this pattern has
   two of them), so the sweep simply can't express it. Rather than rework
   that carefully-tuned splice -- every existing tab build depends on it
   byte-for-byte -- pattern holes go through buildCutBody, the same convex-
   cutter boolean the body's own through-bolts and strap slots already use,
   where overlapping cutters are the normal case.

   Built in tab-local x (0..x1-x0) so buildCutBody's own end caps land on
   the tab's real ends, then translated back along x. */
function buildPatternTabBand(fullPolyAt,x0,x1,mounts,holeR,rCB,cbDepth,thick,extraXs,out){
  const L=x1-x0;
  const profAt=xp=>fullPolyAt(xp+x0);
  const baseXs=[0,L];
  if(extraXs&&extraXs.length) for(const ex of extraXs) baseXs.push(clamp(ex-x0,0,L));
  // enough plain stations that a filleted or tilted edge still reads as a
  // curve between the cut patches
  const n=Math.max(8,Math.ceil(L/3));
  for(let i=0;i<=n;i++) baseXs.push(L*i/n);
  const uHi=thick/2+1, uLo=-thick/2-1;   // overshoot both faces: a through bore
  const cutters=[];
  for(const m of mounts){
    const mx=m.mx-x0;
    const solids=[cutterCylinderU(mx,m.cz,holeR,uLo,uHi,32)];
    let rad=holeR;
    if(cbDepth>0&&rCB>holeR+0.05){
      // counterbore opens on the +u face, the side away from the frame rail
      // -- same face the spliced path's vCounterboreCut uses (cu+thick/2)
      solids.push(cutterCylinderU(mx,m.cz,rCB,thick/2-cbDepth,uHi,32));
      rad=rCB;
    }
    cutters.push({x0:mx-rad,x1:mx+rad,solids});
  }
  const tmp=[];
  buildCutBody(profAt,L,baseXs,cutters,tmp,null);
  for(let i=0;i<tmp.length;i+=3){ out.push(tmp[i]+x0,tmp[i+1],tmp[i+2]); }
}
/* v0.52.0: the standoff tab in pieces, one beside each stretch of whole edge; every hole keeps its place on the frame */
function buildTabPieces(P,cs,mounts,spans,out){
  const [x0,x1]=mountTabSpan(P), all=tabMountEntriesFor(P,mounts,x0,x1), info={reinf:null};
  for(const [a,b] of spans){
    const Q=Object.assign({},P,{_tabSpan:[a,b],_tabWhole:[x0,x1],railPattern:"",tabMountPositions:all.filter(e=>e.x>=a-1e-6&&e.x<=b+1e-6).map(e=>({x:e.x-a,h:e.h}))});
    if(all.length&&!Q.tabMountPositions.length) continue;
    const r=buildMountTab(Q,cs,all.length?mounts:[],out); if(!r) continue;
    const q=r.reinf; if(!q) continue;
    if(!info.reinf) info.reinf=Object.assign({},q,{notes:[...new Set(q.notes||[])]});
    else { const t=info.reinf; t.fillet=Math.max(t.fillet,q.fillet); t.gussets+=q.gussets; t.skipped+=q.skipped; t.notes=[...new Set(t.notes.concat(q.notes||[]))]; }
  }
  return info;
}
function buildMountTab(P,cs,mounts,out){
  const [x0,x1]=mountTabSpan(P);
  if(x1-x0<1) return null;
  // Computed up front (neither depends on ep) so mountTabEdgeProfile's own
  // corner-fillet step (applyTabCornerFillet) can clamp the tab's 4 corner
  // radii against the tab's OWN hole list/radius the same way the body's
  // corners are clamped against its holes -- see clampCornerRadiiForHoles.
  const tabEntries=tabMountEntriesFor(P,mounts,x0,x1);
  const tabMounts=tabEntries.map(e=>e.x);
  const holeR=(P.insertMode?P.insertHoleDia:P.mountHoleDia)/2;
  const ep=mountTabEdgeProfile(P,cs,x0,x1,tabMounts,holeR);
  const phi=ep.phi, thick=Math.max(0.6,P.mountTabThickness), overlap=ep.overlap, reach=ep.reach, d=ep.d;
  // centerline at a given x: the attach point (u=0) sits `overlap` INTO the
  // slider's own local material (same convention as a boss's
  // z0=localTop-overlap) so the tab's attach edge always overlaps real
  // material for the slicer to fuse; the free point runs the full
  // overlap+reach distance out at Tab angle. Both V-coords come from
  // mountTabEdgeProfile so flatten/tilt (when active) are folded in; the
  // U side is untouched by either, exactly as the spec calls for.
  const centerlineAt=x=> [[0,ep.topAt(x)],[d*Math.sin(phi), ep.bottomAt(x)]];
  const fullPolyAt=x=>thickenOpen(centerlineAt(x),thick);

  // holes: the tab's OWN independent hole list (tabMountPositionsFor --
  // P.tabMountPositions, falling back to the legacy shared-list-scoped-to-
  // span derivation for pre-existing configs), each bored straight through
  // the tab's thickness (mirrors the frame-screw hole already built for the
  // small L-bracket's vertical leg). A single shared diameter (the main
  // mounting-hole diameter) covers v1, same allowance the spec gives for
  // the per-mount pad-hole list. (tabMounts/holeR themselves were already
  // computed above, before ep, so applyTabCornerFillet could clamp against
  // them too.)
  const bossR=P.bossOD/2;
  // Per-hole inset (per-bolt-height.md): each hole may carry its own inset
  // from the free edge; a blank one inherits the global Tab hole inset.
  // sweepMountTabBand already supports holes at differing heights -- it
  // notches every station with every active mount's own hole-centre v --
  // so making this fraction per-hole is the whole change on the tab side.
  const fFor=(inset)=>{
    const ins=(inset==null)?P.mountTabHoleInset:inset;
    const sH=clamp((reach-ins)/reach,0.04,0.96);
    return (overlap+sH*reach)/d;
  };
  const sHole=clamp((reach-P.mountTabHoleInset)/reach,0.04,0.96); // fraction of reach, from the base
  const along=overlap+sHole*reach;
  const f=along/d; // DEFAULT fraction (a hole with no inset of its own) --
                    // used for BOTH the U offset (always the fixed
                    // Tab-angle direction, flatten/tilt never touch it) and
                    // the V interpolation between the (possibly
                    // flattened/tilted) edges below, so holes stay the
                    // same true distance in from the free edge along the
                    // tilt, per the spec's "Interaction with holes" note.
  const cx=f*d*Math.sin(phi); // U-position shared by every hole -- Tab
                              // angle/reach/overlap are all mount-
                              // independent, so this never varies by mount.

  // Mount hole style for the tab (tabMountStyle) is now its own independent
  // control, mirroring the body's own Mount hole style selector one-for-
  // one instead of the old single wallBossCylinders checkbox forced flush
  // whenever the body's global mountStyle was Through-bolt. That coupling
  // is intentionally removed: the tab's style is fully independent of the
  // body's now, so any combination (body boss + tab through, or the
  // reverse) is valid. Default "through" reproduces the old default
  // (wallBossCylinders unchecked -- flush, no boss) for backward
  // compatibility with saved configs/URLs.
  const wantThroughTab = P.tabMountStyle==='through';
  // Counterbore (Goal 2 of tab-independent-through-bolt-counterbore-and-
  // spacing-spec.md): the tab now has its OWN counterbore toggle/diameter/
  // depth/preset (tabCounterboreEnabled/tabCounterboreDiameter/
  // tabCounterboreDepth), independent of the body's counterboreEnabled/
  // counterboreDiameter/counterboreDepth -- only meaningful once the hole
  // is already flush/through (a proud surface boss has nowhere for a head
  // to recess INTO).
  const tabCbOn = wantThroughTab && P.tabCounterboreEnabled;

  const wallULo=cx-thick/2, wallUHi=cx+thick/2; // the wall's own true
                                                 // material thickness, in U

  // Enhancement 1 -- extra x-breakpoints inside the tab's own rounded-
  // corner zones (see cornerBreakpoints/applyTabCornerFillet), fed into
  // both sweeps below so the fillet actually resolves as a curve there
  // too, not just a single kink at x0/x1.
  const tabCr=resolveCornerRadii(P);
  const tabCornerXs=cornerBreakpoints(x0,x1,Math.max(tabCr.tabTopFront,tabCr.tabBottomFront),Math.max(tabCr.tabTopRear,tabCr.tabBottomRear),10);

  // Goal 2: counterbore depth is a genuinely free, per-hole-adjustable
  // value clamped against the TAB's OWN true local thickness
  // (mountTabThickness), with the SAME minWall margin the main body's own
  // counterboreCut uses (max(0.6, pilotRadius*0.3)) -- not the tab's old,
  // different max(0.4,...) constant, and not whatever clamp the main
  // body's own (possibly much thicker or thinner) holes are separately
  // using -- so a tight tab never silently borrows headroom from, or
  // imposes a clamp onto, the main body's own counterbore, or vice versa.
  const cbMinWall=Math.max(0.6,holeR*0.3);
  const cbDepth = tabCbOn ? clamp(P.tabCounterboreDepth,0.2,Math.max(0.2,thick-cbMinWall)) : 0;
  const rCB = tabCbOn ? P.tabCounterboreDiameter/2 : holeR;

  // every hole shares the same fixed centerline fraction f (Tab angle and
  // reach never vary per mount), so a hole's own V-center is the only
  // thing that differs mount to mount. Only mounts whose own disc (at
  // radius rDisc) fits entirely inside the tab's own span get a hole cut
  // here -- same spirit as the pre-existing `mx<x0+1||mx>x1-1` guard, just
  // exact about the actual disc radius instead of a flat 1mm margin, now
  // that a real cut (not just a decorative annulus) depends on it landing
  // cleanly inside the swept length.
  // A hole must also fit inside the band's own local v-extent at its own
  // station, not just inside the tab's x-span: once the tab is tilted or
  // dropped, a hole whose inset puts it near an edge can have its disc
  // hanging off the band, which produces the degenerate cut segments that
  // used to throw inside vBandHoleCut. Drop such a hole and report it.
  let tabHolesDropped=0;
  const vFits=(mx,cz,rDisc)=>{
    const bb=bbox2(fullPolyAt(mx));
    return cz-rDisc>=bb.v0-1e-6 && cz+rDisc<=bb.v1+1e-6;
  };
  const activeMountsFor=(rDisc)=> tabEntries
    .filter(e=>e.x-rDisc>=x0-1e-6 && e.x+rDisc<=x1+1e-6)
    .map(e=>{
      const mx=e.x;
      const fi=fFor(e.h);
      const extentV=ep.bottomAt(mx)-ep.topAt(mx);
      // cu is this hole's own U on the wall band; with a per-hole inset the
      // boss collar and the counterbore's outer face reference move with it
      // instead of sharing one band-wide value.
      // A frame-pattern hole's inset is an ABSOLUTE distance down from the
      // free edge, not a fraction of the band's vertical extent. The
      // fractional form is what every hand-typed inset has always used and
      // it equals a true distance only while that extent is overlap+reach --
      // flattening an edge against a tapering body makes the extent larger,
      // which would shear a measured pattern by a millimetre or so across
      // its height. Only pattern holes take the absolute path, so every
      // saved config keeps byte-identical geometry.
      if(e.pat) return {mx, cz:ep.bottomAt(mx)-e.h, cu:0, custom:true};
      return {mx, cz:ep.topAt(mx)+fi*extentV, cu:fi*d*Math.sin(phi), custom:e.h!=null};
    })
    .filter(m=>{ const ok=vFits(m.mx,m.cz,rDisc); if(!ok) tabHolesDropped++; return ok; });

  const patBand=tabEntries.some(e=>e.pat);
  // every hole that actually got cut, with the radius of whatever is around it
  // (counterbore, or a boss collar), for the reinforcement pieces to keep clear of
  let reinfHoles=[];
  const noteHoles=(list,rr)=>{ reinfHoles=list.map(m=>({x:m.mx,v:m.cz,rCB:rr})); };
  if(patBand){
    const rDisc=Math.max(holeR,tabCbOn?rCB:holeR);
    const activeMounts=activeMountsFor(rDisc);
    noteHoles(activeMounts,wantThroughTab?rDisc:Math.max(rDisc,bossR));
    buildPatternTabBand(fullPolyAt,x0,x1,activeMounts,holeR,tabCbOn?rCB:holeR,tabCbOn?cbDepth:0,thick,tabCornerXs,out);
    if(!wantThroughTab){
      for(const m of activeMounts){
        const mcu=(m.cu!=null)?m.cu:cx;
        annularPrism(m.mx,m.cz,'u',mcu-thick/2-overlap,mcu+thick/2+Math.max(2,bossR*0.6),bossR,holeR,16,out);
      }
    }
  } else if(tabCbOn){
    // ONE full-thickness sweep of the whole wall (wallULo..wallUHi), same
    // as the plain no-counterbore case below, just with vCounterboreCut
    // spliced in at each hole instead of a plain vBandHoleCut -- NOT two
    // independently-closed narrow/wide bands. An earlier version of this
    // built two full-length band sweeps meeting at u=uSplit expecting the
    // shared boundary to double as the counterbore's shelf "for free";
    // in fact each band is already its own complete, independently
    // watertight solid (verified directly), so that boundary came out as
    // two coincident, identically-wound faces the length of the ENTIRE
    // tab -- a real duplicate-geometry defect, not a manifold-checker
    // false positive, since neither face's edges are actually a reverse
    // pair for the other's. A single sweep with the step-and-sever cut
    // confined to each hole's own disc (mirroring how the main body's
    // counterboreCut is spliced into ITS single sweep, never as two
    // separate bands) has no such shared seam to double up: every other
    // station is the same one plain full-thickness quad this function
    // already builds correctly for the no-counterbore case.
    const activeMounts=activeMountsFor(rCB);
    noteHoles(activeMounts,rCB);
    const cutFn=(profileAt,mx,cz,rr,oout,m)=>vCounterboreCut(profileAt,mx,cz,holeR,rCB,((m&&m.cu!=null)?m.cu:cx)+thick/2,cbDepth,14,oout);
    sweepMountTabBand(fullPolyAt, activeMounts, rCB, x0,x1, out, cutFn, tabCornerXs);
  } else {
    const activeMounts=activeMountsFor(holeR);
    noteHoles(activeMounts,wantThroughTab?holeR:Math.max(holeR,bossR));
    sweepMountTabBand(fullPolyAt, activeMounts, holeR, x0,x1, out, undefined, tabCornerXs);
    if(!wantThroughTab){
      // Wall boss cylinders ON: a raised, reinforcing collar proud of the
      // wall's own outboard/frame-facing face. The wall's own sweep above
      // already guarantees a genuine full-depth pilot bore (Goal 1)
      // independent of this toggle; this only ADDS material beyond the
      // wall's own true thickness on top of that, it never substitutes
      // for the through-cut.
      for(const m of activeMounts){
        const mcu=(m.cu!=null)?m.cu:cx;
        const u0=mcu-thick/2-overlap, u1=mcu+thick/2+Math.max(2,bossR*0.6);
        annularPrism(m.mx,m.cz,'u',u0,u1,bossR,holeR,16,out);
      }
    }
    // wantThroughTab (flush, no boss): nothing further -- u1 stops exactly
    // at the wall's own true outboard face (wallUHi) with no added
    // material at all, so the frame-facing surface is a single continuous
    // flat plane at every hole (Goal 3), composing cleanly with the
    // through-cut above (Goal 1) whether or not a counterbore is also on.
  }

  /* Tab reinforcement (default off): fillet + gussets on the plate side of
     the wall, built into the same scratch array so Wall position mirrors
     them with the tab. Needs a straight (90 deg) wall that is not dropped. */
  const rprm=tabReinfParams(P,thick,reach);
  let reinf=null;
  if(rprm){
    if(Math.abs(phi)>1e-3 || (P.mountTabDropZ||0)>0){
      reinf={fillet:0,gussets:0,skipped:0,notes:["Tab reinforcement needs Tab angle 90° and no Tab drop, so it was left off."]};
    } else {
      const uMax=cs.uMax, outboardWall=P.wallPosition==='outboard';
      const surfaceAt=(x,u)=> cs.kind==='tapered' ? (bodyFlipped(P)?bodyTopPlane(P,uMax):taperedRailThicknessAt(P,x,u,uMax)) : inboardTopAt(P,cs,x);
      let minThick=Infinity;
      for(let i=0;i<=8;i++){ const x=clamp(x0+(x1-x0)*i/8,0,P.sliderLength); minThick=Math.min(minThick, cs.kind==='tapered'?taperedRailThicknessAt(P,x,0,uMax):cs.plateT); }
      let reachMin=Infinity;
      for(let i=0;i<=12;i++){ const x=x0+(x1-x0)*i/12; reachMin=Math.min(reachMin,ep.bottomAt(x)-inboardTopAt(P,cs,x)); }
      reinf=buildTabReinforcement(P,{
        x0,x1, xa:x0+Math.max(0,tabCr.tabTopFront), xb:x1-Math.max(0,tabCr.tabTopRear),
        thick, uw:wallUHi, dir:1,
        params:tabReinfParams(P,thick,Math.max(1,reachMin)),
        faceAt:x=>inboardTopAt(P,cs,x), surfaceAt,
        reachAt:x=>ep.bottomAt(x)-inboardTopAt(P,cs,x),
        holes:reinfHoles,
        edgeU:x=>reinfFarEdgeU(P,uMax,P.sliderLength,x,outboardWall),
        minThick
      },out);
    }
  }
  return {reinf};
}

/* ============================================================
   ENHANCEMENT 2 -- raised edge / lip on the flat (up-facing) side
   (rock-slider-enhancements.md)
   A separate solid bonded to the main panel (never carved as an offset of
   the existing panel profile -- see the spec's own resolved decision):
   a thin wall standing "proud" of the flat v=0 face (the side that
   installs facing up, opposite the contoured/outward-toward-the-rocks
   face -- see the spec's Part Orientation Reference), running along one
   width-wise (u) edge for the length of the slider. Follows the body's
   OWN v=0 reference at each x (bodyBottomAt -- including any Enhancement-
   1 corner-rounding lift near the ends) rather than assuming a flat plane
   at v=0 everywhere, so it "stays flush with the panel edge along its
   whole run" exactly as the spec asks, whether or not corner rounding is
   also on.
   lipEdge picks which width-wise edge the wall sits on: 'outboard'
   (default) is the edge away from the frame -- where an item riding on
   top of the slider would slide off "the side of the chassis", per the
   spec's own stated purpose; 'inboard' is provided as a one-setting
   fallback in case a given build's actual up/rocks-facing orientation
   comes out the other way in the slicer/viewer -- flip that instead of
   editing this function. */
/* ---- Lip angle (lip-angle-adjustment.md) ------------------------------
   The lip's top (free) edge as a straight line along x, as height above
   the flat face. Two ways to define it:
     lipAngleMode 'angle'   -- lipHeight at a pivot + lipAngle (+ raises the
                               rear, - raises the front)
     lipAngleMode 'heights' -- lipHeightFront at x=0, lipHeightRear at x=L
   Only the free edge moves; the base never reads this. Clamped to
   [LIP_H_MIN, LIP_H_MAX] so the lip can never go below the flat face.
   A flat line (0 deg, or equal end heights) returns the typed height
   untouched -- that is the identity guarantee for every existing build. */
const LIP_H_MIN=1.0, LIP_H_MAX=40, LIP_ANGLE_MAX=15;
function lipPivotXFor(P,length){
  switch(P.lipPivot){
    case 'front':  return 0;
    case 'rear':   return length;
    case 'custom': return clamp(+P.lipPivotX||0,0,length);
    default:       return length/2;
  }
}
function lipLine(P,length){
  const L=Math.max(1e-6,+length||0);
  let h0,xp,k,angle;
  if(P.lipAngleMode==='heights'){
    const hf=clamp(+P.lipHeightFront||0,0,LIP_H_MAX), hr=clamp(+P.lipHeightRear||0,0,LIP_H_MAX);
    h0=hf; xp=0; k=(hr-hf)/L; angle=Math.atan(k)*180/Math.PI;
  } else {
    h0=Math.max(0,+P.lipHeight||0);
    angle=clamp(+P.lipAngle||0,-LIP_ANGLE_MAX,LIP_ANGLE_MAX);
    xp=lipPivotXFor(P,L); k=Math.tan(angle*Math.PI/180);
  }
  const flat=Math.abs(k)<1e-12;
  const raw=x=>h0+(x-xp)*k;
  const at=x=> flat ? h0 : clamp(raw(x),LIP_H_MIN,LIP_H_MAX);
  // where the line meets a clamp, so the corner lands exactly on a station
  const kinks=[];
  if(!flat) for(const hc of [LIP_H_MIN,LIP_H_MAX]){
    const xc=xp+(hc-h0)/k; if(xc>1e-6&&xc<L-1e-6) kinks.push(xc);
  }
  const rawFront=raw(0), rawRear=raw(L);
  return {at,raw,xp,k,flat,angle,mode:P.lipAngleMode==='heights'?'heights':'angle',
    front:at(0),rear:at(L),rawFront,rawRear,kinks,
    clampedLow: !flat && Math.min(rawFront,rawRear)<LIP_H_MIN-1e-9,
    clampedHigh:!flat && Math.max(rawFront,rawRear)>LIP_H_MAX+1e-9};
}
/* the lip's two u edges [outer, inner] at station x -- the plan edge it
   follows, and (with lipConstWall) a wall measured across that edge */
function lipEdgeUsAt(P,uMax,length,x){
  const thick=Math.max(0.4,+P.lipThickness||0);
  const inboard=P.lipEdge==='inboard';
  const [lo,hi]=bodyFootprintAt(P,x,uMax);
  let th=thick;
  /* lipConstWall: keep the wall's thickness measured ACROSS the edge, not
     along u, so it doesn't thin where the plan edge slants (a taper or a
     rounded corner). Off = today's fixed u extent. */
  if(P.lipConstWall){
    const e=0.25, xa=Math.max(0,x-e), xb=Math.min(length,x+e);
    const fa=bodyFootprintAt(P,xa,uMax), fb=bodyFootprintAt(P,xb,uMax);
    const slope=Math.abs((inboard?(fb[0]-fa[0]):(fb[1]-fa[1]))/Math.max(1e-6,xb-xa));
    th=thick*Math.sqrt(1+Math.min(slope,2)*Math.min(slope,2));
  }
  return inboard ? [lo, Math.min(lo+th,hi)] : [hi, Math.max(hi-th,lo)];
}
/* Relief cuts pocket the flat face right up to the edge, so a rim solid (lip, end wall, end tab) standing there has to reach
   the pocket's floor. reliefUnder: the deepest relief under the strip uA..uB at x (mm below the flat plane), and how much of the
   strip it covers, read off the cutters' own outlines. */
const RIM_FLOOR_MIN=1, RIM_RELIEF_PAD=0.3, RIM_HANG=3;
function convexSpanAt(foot,x){ // the outline's u range at x
  let lo=Infinity, hi=-Infinity;
  for(let i=0;i<foot.length;i++){
    const p=foot[i], q=foot[(i+1)%foot.length]; if(Math.min(p[0],q[0])>x||Math.max(p[0],q[0])<x) continue;
    for(const u of Math.abs(q[0]-p[0])<1e-9?[p[1],q[1]]:[p[1]+(q[1]-p[1])*(x-p[0])/(q[0]-p[0])]){ if(u<lo) lo=u; if(u>hi) hi=u; }
  }
  return lo<=hi?[lo,hi]:null;
}
function reliefUnder(P,uMax,x,uA,uB){
  const a=Math.min(uA,uB), b=Math.max(uA,uB), r={deep:0,cover:0};
  if(!(P.fitCuts&&P.fitCuts.length)) return r;
  for(const c of fitCutsFor(P,uMax)){
    if(c.type!=='relief') continue;
    const foot=reliefFoot(c,uMax);
    for(const dx of [0,-RIM_RELIEF_PAD,RIM_RELIEF_PAD]){
      const sp=convexSpanAt(foot,x+dx); if(!sp) continue;
      const w=Math.min(sp[1],b)-Math.max(sp[0],a); if(w<=1e-6) continue;
      r.deep=Math.max(r.deep,c.reliefDepth); r.cover=Math.max(r.cover,w/Math.max(1e-6,b-a));
    }
  }
  return r;
}
/* mm of slider the relief leaves at a spot: `m` is the slider there, `lift` how far its flat face is already rounded away */
const reliefFloor=(m,deep,lift)=>m-Math.max(0,deep-lift);
/* true where the relief leaves less than RIM_FLOOR_MIN of slider under half of the strip or more: too little to stand on */
function noRimFloor(P,uMax,materialAt,x,uA,uB,lift){
  if(typeof materialAt!=='function') return false;
  const r=reliefUnder(P,uMax,x,uA,uB); if(r.cover<0.6) return false;
  return [0.02,0.5,0.98].filter(f=>{ const t=materialAt(x,uA+(uB-uA)*f); return t!=null&&isFinite(t)&&reliefFloor(t,r.deep,lift)<RIM_FLOOR_MIN; }).length>=2;
}
/* the foot's depth over a relief: 1.2 below the pocket's floor (from the flat face), or up from the rock face without
   breaking into the pocket; always 0.2 short of the far side */
function reliefEmbed(m,deep,lift,down){ return down ? Math.min(1.2,Math.max(0.3,reliefFloor(m,deep,lift)-0.2)) : Math.min(1.2+Math.max(0,deep-lift),Math.max(Math.min(0.3,m*0.5),m-0.2)); }
function buildLip(P,uMax,length,bodyBottomAt,mounts,out,materialAt){
  if(!P.lipEnabled) return;
  const thick=Math.max(0.4,+P.lipThickness||0);
  const line=lipLine(P,length);
  const fullH=Math.max(line.front,line.rear); // tallest point, for zone defaults
  if(!(line.front>0||line.rear>0)||thick<=0||uMax<=0) return;
  const inboard=P.lipEdge==='inboard';
  // follows the (possibly fitment-shaped) plan edge at every station
  const edgeUs=(x)=>lipEdgeUsAt(P,uMax,length,x);
  // small, fixed embed so the wall genuinely penetrates the body's own
  // real material at this edge (the body's own local thickness at uOuter
  // is always >=1.5mm -- see the Outboard/Inboard thickness sliders' own
  // floor -- same "deliberately oversized to overlap" convention every
  // other bonded-on solid in this file already uses, e.g. boss/bracket).
  const EMBED_MAX=1.2;
  let overRelief=false;
  if(typeof materialAt==='function'&&fitCutsFor(P,uMax).some(c=>c.type==='relief'))
    for(let x=0;x<=length&&!overRelief;x+=0.5){ const [uO,uI]=edgeUs(x); overRelief=reliefUnder(P,uMax,x,uO,uI).deep>0; }
  // ...but never deeper than the material under the lip's own footprint
  // allows: at a thin outboard tip (1.45mm by default, under 1mm with end
  // cuts) a fixed 1.2mm foot would poke out through the rock-facing
  // surface. materialAt(x,u) -> mm of body from the flat face to the far
  // (rock-facing) surface; absent (direct/test calls) = today's fixed depth.
  const embedAt=(x)=>{
    if(typeof materialAt!=='function') return EMBED_MAX;
    const [uO,uI]=edgeUs(x), d=uI-uO;
    let m=Infinity;
    for(const f of [0.02,0.5,0.98]){ const t=materialAt(x,uO+d*f); if(t!=null&&isFinite(t)&&t<m) m=t; }
    // leave 0.2mm of skin below the foot; on a sliver thinner than that,
    // sink it half-way so it still bonds without ever reaching the far face
    return isFinite(m) ? Math.min(EMBED_MAX, Math.max(Math.min(0.3,m*0.5), m-0.2)) : EMBED_MAX;
  };

  // ---- resolve cutout zones -> a height(x) step function -------------
  // Manual zones (lipCutoutZones: {start,end|length,mode,height}) take
  // precedence over the auto hole-clearance zones wherever they overlap,
  // so a user can hand-tune a hole's own clearance without fighting the
  // automatic one.
  const manualZones=(P.lipCutoutZones||[]).map(z=>{
    const start=clamp(+z.start||0,0,length);
    const end=(z.end!=null)?clamp(+z.end,0,length):clamp(start+Math.max(0,+z.length||0),0,length);
    const a=Math.min(start,end), b=Math.max(start,end);
    const mode=(z.mode==='lower')?'lower':'remove';
    const h=(mode==='lower')?clamp(z.height!=null?+z.height:fullH*0.5,0,LIP_H_MAX):0;
    return {a,b,h};
  }).filter(z=>z.b>z.a+1e-6);
  const holeMargin=Math.max(3,(+P.mountHoleDia||3.2)/2+2.5);
  const autoZones=(P.lipAutoClearHoles===true)
    ? (mounts||[]).map(mx=>({a:Math.max(0,mx-holeMargin),b:Math.min(length,mx+holeMargin),h:0}))
    : [];
  // the zone that owns x (manual first, then auto); null = plain lip
  const zoneAt=(x)=>{
    for(const z of manualZones) if(x>=z.a-1e-9&&x<=z.b+1e-9) return z;
    for(const z of autoZones) if(x>=z.a-1e-9&&x<=z.b+1e-9) return z;
    return null;
  };
  // a "lower" zone keeps a flat top but can never make the lip TALLER than
  // the sloped line around it; remove/auto zones are 0 everywhere
  const hOf=(z,x)=> z==null ? line.at(x) : Math.min(z.h, line.at(x));

  // every zone edge is an exact breakpoint (so each segment between two
  // consecutive breakpoints is genuinely constant-height -- reading its
  // height at the segment's own midpoint, never exactly at a shared
  // boundary, sidesteps any open/closed-interval ambiguity there), plus a
  // general dense sampling so long constant runs still loft smoothly.
  const bx=new Set([0,length]);
  for(const z of manualZones){ bx.add(z.a); bx.add(z.b); }
  for(const z of autoZones){ bx.add(z.a); bx.add(z.b); }
  for(const xk of line.kinks) bx.add(xk);
  if(overRelief) for(const c of fitCutsFor(P,uMax)) if(c.type==='relief'){
    const fx=reliefFoot(c,uMax).map(p=>p[0]), x1=Math.min(length,Math.max(...fx)+1); // a deep arc is wider than its ends
    for(let x=Math.max(0,Math.ceil(Math.min(...fx)-1));x<x1;x++) bx.add(x);
    for(const x of [c.s-RIM_RELIEF_PAD-0.01,c.s-RIM_RELIEF_PAD,c.s,c.e,c.e+RIM_RELIEF_PAD,c.e+RIM_RELIEF_PAD+0.01]) if(x>0&&x<length) bx.add(x);
  }
  if(!line.flat) for(const z of manualZones) if(z.h>0){
    // where a lower zone's flat top meets the sloped line (the min switches)
    const xc=line.xp+(z.h-line.raw(line.xp))/line.k;
    if(xc>z.a+1e-6&&xc<z.b-1e-6) bx.add(xc);
  }
  const Ngeneral=clamp(Math.round(length/8),20,80);
  for(let i=0;i<=Ngeneral;i++) bx.add(length*i/Ngeneral);
  for(const fx of fitBreakpoints(P,uMax)) bx.add(fx);
  const xs=Array.from(bx).filter(x=>x>=-1e-6&&x<=length+1e-6).sort((a,b)=>a-b);
  const dedup=[xs[0]];
  for(let i=1;i<xs.length;i++) if(xs[i]-dedup[dedup.length-1]>1e-6) dedup.push(xs[i]);

  /* v0.3.5 Lip direction 'down': the same lip, built from the ROCK face and
     standing away from the flat face (w < 0 in riseV's terms). Its root sinks
     up into the body from the rock face by the same limited embed, and its
     free edge is h past the deepest point of the rock face under it. 'up' (or
     no key) is today's code path, untouched. */
  const lipDown=P.lipDir==='down';
  const matAtLip=(x,u)=>{ const t=(typeof materialAt==='function')?materialAt(x,u):null; return (t!=null&&isFinite(t))?t:taperedRailThicknessAt(P,clamp(x,0,length),clamp(u,0,uMax),uMax); };
  const plainQuadAt=(x,h)=>{
    if(lipDown){
      const b=bodyBottomAt(x), embed=embedAt(x);
      const [uOuter,uInner]=edgeUs(x);
      let mMin=Infinity, mMax=-Infinity;
      for(const f of [0,0.02,0.5,0.98,1]){ const m=matAtLip(x,uOuter+(uInner-uOuter)*f); if(m<mMin) mMin=m; if(m>mMax) mMax=m; }
      const v0=riseV(P,uMax,b,-(mMin-embed)), v1=riseV(P,uMax,b,-(mMax+h));
      return ensureCCW([[uOuter,v0],[uInner,v0],[uInner,v1],[uOuter,v1]]);
    }
    // the lip stands proud of the FLAT face; when that face is the top one
    // the whole quad mirrors with it
    const flip=bodyFlipped(P)?bodyTopPlane(P,uMax):null;
    const b=bodyBottomAt(x), embed=embedAt(x);
    const v0=(flip==null)?(b+embed):(flip-b-embed), v1=(flip==null)?(b-h):(flip-b+h);
    const [uOuter,uInner]=edgeUs(x);
    return ensureCCW([[uOuter,v0],[uInner,v0],[uInner,v1],[uOuter,v1]]);
  };
  /* a lip that meets a relief: the same free edge, and a foot that follows the pocket's floor across the lip (thin at the edge,
     deeper inside), with the same points at every station */
  const quadAt=(x,h)=>{
    const q=plainQuadAt(x,h); if(!overRelief) return q;
    const b=bodyBottomAt(x), [uO,uI]=edgeUs(x), deep=reliefUnder(P,uMax,x,uO,uI).deep;
    const face=riseV(P,uMax,b,lipDown?-1e3:1e3), far=q.reduce((t,p)=>Math.abs(p[1]-face)<Math.abs(t-face)?p[1]:t,q[0][1]), near=q.reduce((t,p)=>Math.abs(p[1]-face)>Math.abs(t-face)?p[1]:t,q[0][1]);
    const foot=[0.02,0.25,0.5,0.75,0.98].map(f=>{
      const u=f<0.1?uO:f>0.9?uI:uO+(uI-uO)*f; if(!(deep>0)) return [u,near];
      const m=matAtLip(x,uO+(uI-uO)*f), e=reliefEmbed(m,deep,b,lipDown); return [u,riseV(P,uMax,b,lipDown?-(m-e):-e)];
    });
    return ensureCCW(foot.concat([[uI,far],[uO,far]]));
  };
  const segs=[], gaps=[]; let gap=0, run=0;
  for(let i=1;i<dedup.length;i++){
    const xa=dedup[i-1], xb=dedup[i];
    const z=zoneAt((xa+xb)/2);
    const active=(z==null||z.h>1e-6);
    if(active) run+=xb-xa;
    segs.push({xa,xb,z,ha:hOf(z,xa),hb:hOf(z,xb),active,
      bare:active&&overRelief&&[xa+1e-3,(xa+xb)/2,xb-1e-3].some(x=>{ const [uO,uI]=edgeUs(x); return noRimFloor(P,uMax,materialAt,x,uO,uI,bodyBottomAt(x)); })});
  }
  // stretches with no floor under them are left out; one up to RIM_HANG long (a rounded end) hangs on to the lip beside it
  if(overRelief) for(let i=0;i<segs.length;i++) if(segs[i].bare){
    let j=i; while(j+1<segs.length&&segs[j+1].bare) j++;
    const held=(i>0&&segs[i-1].active)||(j+1<segs.length&&segs[j+1].active);
    if(!held||segs[j].xb-segs[i].xa>RIM_HANG){ for(let k=i;k<=j;k++){ segs[k].active=false; gap+=segs[k].xb-segs[k].xa; } gaps.push([segs[i].xa,segs[j].xb]); }
    i=j;
  }
  // Each segment is lofted at its OWN constant height (evaluated at its
  // midpoint, so it's unambiguous even though its own endpoints sit
  // exactly on a zone edge). A cap only ever closes a TRUE end of a
  // material run -- where the neighbor is absent or fully removed
  // (h<=0) -- exactly like the plain single-height lip case (loftAxis's
  // own capLo/capHi is safe there, since profileLo/profileHi never
  // differ from each other at that single boundary).
  // Two ADJACENT ACTIVE segments of DIFFERENT height (e.g. full-height
  // running into a "lower" zone) are NOT capped on either side -- capping
  // both independently double-counts the embedded (v0) edge they share,
  // since that edge doesn't itself move (only the free/proud v1 edge
  // does), which showed up as duplicate/degenerate edges right at the
  // zone boundary in an earlier version of this function. Instead, a
  // short (RAMP mm) real loft directly between the two segments' own
  // quads bridges the height change -- a genuine non-zero-length
  // varying-profile sweep, the exact same mechanism every ordinary
  // multi-station loft in this file already relies on, so it needs no
  // special-cased cap logic at all.
  const RAMP=0.6;
  for(let i=0;i<segs.length;i++){
    const s=segs[i];
    if(!s.active) continue; // fully removed here -- no material at all
    const prev=segs[i-1], next=segs[i+1];
    const prevActive=!!(prev&&prev.active), nextActive=!!(next&&next.active);
    // heights compared AT the shared boundary: two plain segments on a
    // sloped lip meet at the same height (line.at is continuous), so they
    // stay uncapped and unramped exactly like two equal-height segments
    const prevDiffers=prevActive&&Math.abs(prev.hb-s.ha)>1e-6;
    const nextDiffers=nextActive&&Math.abs(s.hb-next.ha)>1e-6;
    const xa=prevDiffers?s.xa+Math.min(RAMP/2,(s.xb-s.xa)/3):s.xa;
    const xb=nextDiffers?s.xb-Math.min(RAMP/2,(s.xb-s.xa)/3):s.xb;
    loftAxis(quadAt(xa,hOf(s.z,xa)),'x',xa,xb,out,!prevActive,!nextActive,quadAt(xb,hOf(s.z,xb)));
    // the connecting ramp for a differing-height boundary is built ONCE,
    // from the segment ending there (looking forward via nextDiffers) --
    // never again from the segment starting there, or it would double up.
    if(nextDiffers){
      const nHalf=Math.min(RAMP/2,(next.xb-next.xa)/3);
      const nxa=next.xa+nHalf;
      loftAxis(quadAt(xb,hOf(s.z,xb)),'x',xb,nxa,out,false,false,quadAt(nxa,hOf(next.z,nxa)));
    }
  }
  return {gap,run,gaps}; // mm of lip left out over a relief too deep to stand in, of the mm asked for
}

/* ============================================================
   FLAT SLIDER, END WALL / END TAB, EDGE CHAMFER, TAB REINFORCEMENT
   (v0.3.0). Every control here is OFF / neutral by default, and a design
   that never mentions one of these keys builds exactly the geometry it did
   before.

   Words used below: the FLAT face is the face that mounts against the
   chassis or body; the ROCK face is the other, exposed one. "Height" w is
   measured from the flat face, away from the body (w < 0 is inside the
   body). riseV() turns that into the local v coordinate for either
   taperSide.
   ============================================================ */

/* Flat slider: the tapered-rail style with ONE thickness everywhere. All
   it does is set the five thickness fields to the same value (and zero the
   rock-face shaping terms), so every other feature keeps working. */
function flatNormalizeP(P){
  if(!P||!P.flatBody) return P;
  const t=clamp(+P.flatThickness||3.5,0.6,40);
  P.thicknessFront=t; P.thicknessRear=t; P.thicknessPeak=t;
  P.thicknessOutboard=t; P.thicknessInboard=t;
  P.rockFaceExtra=0; P.shoulderWidth=0; P.contourFullness=0;
  return P;
}
/* local v at height w above the flat face, where the flat face sits at
   base b (the same base buildLip's quads use) */
function riseV(P,uMax,b,w){
  return bodyFlipped(P) ? (bodyTopPlane(P,uMax)-b+w) : (b-w);
}
/* embed depth for a rim solid, limited by the material under its footprint
   (same rule buildLip uses for its own foot) */
function rimEmbedAt(materialAt,x,uA,uB){
  const EMBED_MAX=1.2;
  if(typeof materialAt!=='function') return EMBED_MAX;
  let m=Infinity;
  for(const f of [0.02,0.5,0.98]){ const t=materialAt(x,uA+(uB-uA)*f); if(t!=null&&isFinite(t)&&t<m) m=t; }
  return isFinite(m) ? Math.min(EMBED_MAX, Math.max(Math.min(0.3,m*0.5), m-0.2)) : EMBED_MAX;
}
function endFeatureHeight(P,length,rear){
  const h=+P.endWallHeight;
  if(h>0) return clamp(h,0.5,LIP_H_MAX);
  if(P.lipEnabled) return Math.max(0.5,lipLine(P,length).at(rear?length:0));
  return clamp(+P.lipHeight||5,0.5,LIP_H_MAX);
}

/* ---- end wall: a thin wall across the whole width at one end, standing
   on the flat face, following the plan footprint (so it follows a rounded
   corner). A bonded solid, like the lip. */
/* returns {width, built}: the mm across the slider asked for and built (a relief can leave too little to stand on) */
function buildEndWall(P,uMax,length,baseAt,materialAt,out,lipGaps,lay){
  const rear=P.endWallEnd==='rear';
  const thick=clamp(+P.endWallThickness||2.5,0.8,12);
  const H=endFeatureHeight(P,length,rear);
  const a=rear?length-thick:0, b=rear?length:thick;
  const xs=[a,b]; for(let i=1;i<8;i++) xs.push(a+(b-a)*i/8);
  for(const fx of fitBreakpoints(P,uMax)) if(fx>a+1e-6&&fx<b-1e-6) xs.push(fx);
  xs.sort((p,q)=>p-q);
  const ds=[xs[0]]; for(let i=1;i<xs.length;i++) if(xs[i]-ds[ds.length-1]>1e-6) ds.push(xs[i]);
  // where the lip stands, the wall stops 0.3 mm inside it (they fuse there)
  // instead of running through it
  const lipOut=(lipGaps||[]).some(g=>g[1]>a+1e-6&&g[0]<b-1e-6); // no lip here to stop at: it was left out over a relief
  const overRelief=typeof materialAt==='function'&&ds.some(x=>reliefUnder(P,uMax,x,0,uMax).deep>0), NU=24;
  const fullRange=x=>{
    let [lo,hi]=bodyFootprintAt(P,x,uMax);
    if(P.lipEnabled&&!lipOut){
      const [lo2,hi2]=lipEdgeUsAt(P,uMax,length,x);
      if(P.lipEdge==='inboard') lo=Math.min(hi-1,Math.max(lo,hi2-0.3)); else hi=Math.max(lo+1,Math.min(hi,hi2+0.3));
    }
    return [lo,hi];
  };
  let f0=0, f1=1; const [wLo,wHi]=fullRange((a+b)/2), width=wHi-wLo; // the share of the width that is built
  if(overRelief){
    // the stretches across the width with a floor under them; one up to RIM_HANG wide without hangs on to the wall beside it
    const bare=Array.from({length:NU},(_,i)=>ds.filter(x=>{ const [lo,hi]=fullRange(x), d=(hi-lo)/NU; return noRimFloor(P,uMax,materialAt,x,lo+d*i,lo+d*(i+1),baseAt(x)); }).length*4>ds.length*3);
    let best=[0,0];
    for(let i=0;i<NU;i++) if(!bare[i]){ let j=i; while(j<NU&&!bare[j]) j++; if(j-i>best[1]-best[0]) best=[i,j]; i=j; }
    let [i0,i1]=best; if((i1-i0)/NU*width<RIM_HANG) return {width,built:0};
    if(i0/NU*width<=RIM_HANG) i0=0; if((NU-i1)/NU*width<=RIM_HANG) i1=NU;
    f0=i0/NU; f1=i1/NU;
  }
  const range=x=>{ const [lo,hi]=fullRange(x); return f0===0&&f1===1?[lo,hi]:[lo+(hi-lo)*f0,lo+(hi-lo)*f1]; };
  /* over a relief the foot follows the pocket's floor across the width (same point count at every station) */
  const reliefQuad=(x,down)=>{
    const [lo,hi]=range(x), base=baseAt(x), d=(hi-lo)/NU, foot=[], face=[];
    for(let i=0;i<=NU;i++){
      const u=lo+d*i, r=reliefUnder(P,uMax,x,Math.max(lo,u-d),Math.min(hi,u+d)).deep;
      let m=materialAt(x,clamp(u,lo+0.02*(hi-lo),hi-0.02*(hi-lo))); if(!(m!=null&&isFinite(m))) m=taperedRailThicknessAt(P,clamp(x,0,length),u,uMax);
      const e=reliefEmbed(m,r,base,down);
      foot.push([u,riseV(P,uMax,base,down?-(m-e):-e)]); face.push(m);
    }
    const top=riseV(P,uMax,base,down?-(Math.max(...face)+H):H);
    return ensureCCW(foot.concat([[hi,top],[lo,top]]));
  };
  const quad=x=>{
    if(overRelief) return reliefQuad(x,!!P.lipEnabled&&P.lipDir==='down');
    const [lo,hi]=range(x);
    const base=baseAt(x), e=rimEmbedAt(materialAt,x,lo,hi);
    if(P.lipEnabled&&P.lipDir==='down'){
      // v0.3.5: with the lip pointing down the end wall hangs down with it,
      // from the rock face, to the same depth past it
      let mMin=Infinity, mMax=-Infinity;
      for(let i=0;i<=8;i++){ const u=lo+(hi-lo)*i/8; let m=(typeof materialAt==='function')?materialAt(x,u):null; if(!(m!=null&&isFinite(m))) m=taperedRailThicknessAt(P,clamp(x,0,length),u,uMax); if(m<mMin) mMin=m; if(m>mMax) mMax=m; }
      const v0=riseV(P,uMax,base,-(mMin-e)), v1=riseV(P,uMax,base,-(mMax+H));
      return ensureCCW([[lo,v0],[hi,v0],[hi,v1],[lo,v1]]);
    }
    const v0=riseV(P,uMax,base,-e), v1=riseV(P,uMax,base,H);
    return ensureCCW([[lo,v0],[hi,v0],[hi,v1],[lo,v1]]);
  };
  /* v0.50.0: a wall as tall as the end tab's hole closed it. With the new two-angle edge or centred tab the wall carries the hole
     too: a piece with the bore behind the tab, and the wall on either side of it. (Older designs keep their bytes.) */
  if(lay&&lay.rh>0&&(P.twoAngleOn||P.endTabAuto)&&!overRelief&&!(P.lipEnabled&&P.lipDir==='down')&&lay.hh-lay.rh<H+0.4){
    const s=Math.max(lay.W/2-0.3,lay.rh+0.8), u0=lay.uc-s, u1=lay.uc+s, IN=0.3, xm=(a+b)/2;
    if(ds.every(x=>{ const [lo,hi]=bodyFootprintAt(P,x,uMax); return u0>Math.max(lo,range(x)[0])+0.05&&u1<hi-0.05; })){ // it may reach into the lip, never past the edge
      const part=(x,left)=>{ const [lo,hi]=range(x), base=baseAt(x), e=rimEmbedAt(materialAt,x,lo,hi), p=left?lo:u1-IN, q=left?u0+IN:Math.max(hi,u1-IN+0.1), v0=riseV(P,uMax,base,-e), v1=riseV(P,uMax,base,H); return ensureCCW([[p,v0],[q,v0],[q,v1],[p,v1]]); };
      for(const left of [true,false]) for(let i=1;i<ds.length;i++) loftAxis(part(ds[i-1],left),'x',ds[i-1],ds[i],out,i===1,i===ds.length-1,part(ds[i],left));
      const [lo,hi]=range(xm), base=baseAt(xm), e=rimEmbedAt(materialAt,xm,lo,hi), top=Math.max(H,lay.hh+lay.rh+1.2);
      const ring=starRing([[u0,-e],[u1,-e],[u1,top],[u0,top]],lay.uc,lay.hh,lay.rh,24), toV=p=>[p[0],riseV(P,uMax,base,p[1])];
      let o=ring.outer.map(toV), n=ring.inner.map(toV); if(polyArea(o)<0){ o=o.slice().reverse(); n=n.slice().reverse(); }
      ringPrismX(o,n,a,b,out);
      return {width,built:width};
    }
  }
  for(let i=1;i<ds.length;i++) loftAxis(quad(ds[i-1]),'x',ds[i-1],ds[i],out,i===1,i===ds.length-1,quad(ds[i]));
  return {width,built:width*(f1-f0)};
}

/* ---- end tab: a small upright tab with a cross hole (axis along x)
   standing on the end wall, partly past the slider's end face. */
function endTabLayout(P,uMax,length){
  const notes=[];
  const rear=P.endWallEnd==='rear';
  let W=clamp(+P.endTabWidth||9,4,30);
  const Ht=clamp(+P.endTabHeight||14.5,6,40);
  const T=clamp(+P.endTabThickness||5,2,10);
  const prot=clamp(+P.endTabProtrude||0,0,6);
  const xa=rear?length-T+prot:-prot, xb=rear?length+prot:T-prot;
  const pa=clamp(xa,0,length), pb=clamp(xb,0,length);
  let loMax=0, hiMin=uMax;
  for(let i=0;i<=8;i++){ const [lo,hi]=bodyFootprintAt(P,pa+(pb-pa)*i/8,uMax); loMax=Math.max(loMax,lo); hiMin=Math.min(hiMin,hi); }
  const room=hiMin-loMax-1.6;
  if(W>room){ W=Math.max(4,room); notes.push(`End tab narrowed to ${W.toFixed(1)} mm to fit the slider's width at that end.`); }
  const ucWant=(P.endTabOffsetU==null||P.endTabOffsetU==="")?20:+P.endTabOffsetU;
  const ucLo=loMax+0.8+W/2, ucHi=hiMin-0.8-W/2;
  let uc;
  if(ucHi<ucLo) uc=(loMax+hiMin)/2; else uc=clamp(ucWant,ucLo,ucHi);
  if(Math.abs(uc-ucWant)>0.05) notes.push(`End tab moved to ${uc.toFixed(1)} mm from the inboard edge so it stays on the plate.`);
  let rh=clamp(+P.endTabHoleDia||0,0,10)/2, hh=+P.endTabHoleHeight;
  if(!(hh>0)) hh=10;
  if(rh>0){
    const lo=rh+2, hi=Ht-rh-2, cy=Ht-W/2;
    const avail=h=>h<=cy?W/2:Math.sqrt(Math.max(0,(W/2)*(W/2)-(h-cy)*(h-cy)));
    let h=clamp(hh,lo,Math.max(lo,hi));
    while(h>lo+1e-9 && avail(h)<rh+1.5) h=Math.max(lo,h-0.25);
    if(hi<lo || avail(h)<rh+1.5){ rh=0; notes.push("End tab hole dropped: the tab is too small to hold it."); }
    else { if(Math.abs(h-hh)>0.05) notes.push(`End tab hole moved to ${h.toFixed(1)} mm high so it keeps wall around it.`); hh=h; }
  }
  return {rear,W,Ht,T,prot,uc,rh,hh,xa,xb,loMax,hiMin,notes};
}
/* star-shaped ring between a convex outer polygon and a circle inside it,
   with matched point counts so the cap is a clean strip of quads */
function starRing(outer,cx,cy,rIn,nUni){
  const ang=p=>Math.atan2(p[1]-cy,p[0]-cx);
  const ents=outer.map(p=>({a:ang(p),pt:p}));
  const va=ents.map(e=>e.a);
  const nearV=a=>va.some(b=>{ let d=Math.abs(a-b); d=Math.min(d,2*Math.PI-d); return d<0.04; });
  for(let i=0;i<nUni;i++){
    const a=-Math.PI+2*Math.PI*(i+0.5)/nUni;
    if(nearV(a)) continue;
    const dx=Math.cos(a), dy=Math.sin(a);
    let hit=null;
    for(let k=0;k<outer.length;k++){
      const p=outer[k], q=outer[(k+1)%outer.length];
      const ex=q[0]-p[0], ey=q[1]-p[1], den=dx*ey-dy*ex;
      if(Math.abs(den)<1e-12) continue;
      const t=((p[0]-cx)*ey-(p[1]-cy)*ex)/den, s=((p[0]-cx)*dy-(p[1]-cy)*dx)/den;
      if(t>0&&s>=-1e-9&&s<=1+1e-9){ hit=[cx+dx*t,cy+dy*t]; break; }
    }
    if(hit) ents.push({a,pt:hit});
  }
  ents.sort((p,q)=>p.a-q.a);
  return {outer:ents.map(e=>e.pt), inner:ents.map(e=>[cx+rIn*Math.cos(e.a),cy+rIn*Math.sin(e.a)])};
}
/* prism with a matched-point hole, along x (same winding as annularPrism) */
function ringPrismX(outer,inner,lo,hi,out){
  const T=(A,B,C)=>out.push(A[0],A[1],A[2],B[0],B[1],B[2],C[0],C[1],C[2]);
  const n=outer.length, P3=(l,p)=>point3('x',l,p);
  for(let i=0;i<n;i++){
    const j=(i+1)%n, oa=outer[i], ob=outer[j], ia=inner[i], ib=inner[j];
    const P00=P3(lo,oa), P01=P3(lo,ob), P10=P3(hi,oa), P11=P3(hi,ob);
    T(P00,P01,P11); T(P00,P11,P10);
    const Q00=P3(lo,ia), Q01=P3(lo,ib), Q10=P3(hi,ia), Q11=P3(hi,ib);
    T(Q01,Q00,Q10); T(Q01,Q10,Q11);
    T(P3(hi,oa),P3(hi,ob),P3(hi,ib)); T(P3(hi,oa),P3(hi,ib),P3(hi,ia));
    T(P3(lo,oa),P3(lo,ib),P3(lo,ob)); T(P3(lo,oa),P3(lo,ia),P3(lo,ib));
  }
}
function buildEndTab(P,uMax,length,baseAt,lay,out,materialAt,wallOn){
  const {rear,W,Ht,uc,rh,hh,xa,xb}=lay;
  const base=baseAt(clamp((xa+xb)/2,0,length));
  let wb=wallOn?0:-0.8;
  if(typeof materialAt==='function'){ // over a relief its foot goes down to the pocket's floor
    const xs=[clamp(xa,0,length),clamp((xa+xb)/2,0,length),clamp(xb,0,length)], us=[uc-W/2,uc,uc+W/2];
    const deep=Math.max(...[0,0.25,0.5,0.75,1].map(f=>reliefUnder(P,uMax,xs[0]+(xs[2]-xs[0])*f,us[0],us[2]).deep));
    if(deep>0){
      const xi=xs[0]+(xs[2]-xs[0])*(rear?0.25:0.75), lift=baseAt(xi), bare=noRimFloor(P,uMax,materialAt,xi,us[0],us[2],lift);
      const standsOnWall=wallOn&&!(P.lipEnabled&&P.lipDir==='down');
      if(bare){ if(!standsOnWall) return false; } // nothing under it at all
      else {
        const matAt=x=>Math.min(...us.map(u=>{ const t=materialAt(x,u); return t!=null&&isFinite(t)?t:Infinity; })), cut=Math.max(0,deep-lift);
        // short of the rock face at both of its faces, but always into the floor
        const e=Math.min(Math.max(reliefEmbed(Math.min(...xs.map(matAt)),deep,lift,false),cut+0.4),Math.max(0.3,matAt(xi)-0.2)); if(isFinite(e)) wb=-e;
      }
    }
  }
  const cy=Ht-W/2, r=W/2;
  const outW=[[uc-r,wb],[uc+r,wb],[uc+r,cy]];
  const K=14; for(let i=1;i<K;i++){ const a=Math.PI*i/K; outW.push([uc+r*Math.cos(a),cy+r*Math.sin(a)]); }
  outW.push([uc-r,cy]);
  const toV=p=>[p[0],riseV(P,uMax,base,p[1])];
  if(!(rh>0)){
    loftAxis(ensureCCW(outW.map(toV)),'x',xa,xb,out,true,true);
    return true;
  }
  const ring=starRing(outW,uc,hh,rh,24);
  let o=ring.outer.map(toV), n=ring.inner.map(toV);
  if(polyArea(o)<0){ o=o.slice().reverse(); n=n.slice().reverse(); }
  ringPrismX(o,n,xa,xb,out);
  return true;
}

/* ---- tab reinforcement ------------------------------------------------
   Pieces that spread a frame tab's load into the body: a concave fillet
   along the junction, triangular gussets, and a deeper foot. All are bonded
   solids on the PLATE side of the tab wall; nothing is ever added on the
   face that sits against the rail. */
function tabReinfParams(P,thick,reach){
  const mode=P&&P.tabReinfMode;
  if(mode!=='auto'&&mode!=='custom') return null;
  if(mode==='auto'){
    const noz=+P.nozzle||0.6;
    const gt=Math.max(1.6,2*noz,0.6*thick);
    const H=Math.max(2,Math.min(0.75*reach,12));
    return {mode,fillet:true,R:clamp(thick*0.5,1.5,3),gusset:true,gt,H,Lg:H,pitch:30,ends:true,deep:true};
  }
  return {mode,fillet:P.tabFilletOn!==false, R:clamp(+P.tabFilletRadius||2,0.5,6),
    gusset:P.tabGussetOn!==false, gt:clamp(+P.tabGussetThickness||2.4,1.2,6),
    H:clamp(+P.tabGussetHeight||10,2,30), Lg:clamp(+P.tabGussetLength||10,2,30),
    pitch:clamp(+P.tabGussetPitch||30,10,80), ends:P.tabGussetEnds!==false, deep:P.tabEmbedDeep!==false};
}
/* how far the tab's foot sinks into the plate */
function tabOverlapFor(P,cs,x0,x1){
  const thick=Math.max(0.6,P.mountTabThickness);
  const base=Math.max(2,thick*0.5);
  const prm=tabReinfParams(P,thick,Math.max(1,P.mountTabWidth));
  if(!prm||!prm.deep||cs.kind!=='tapered') return base;
  let m=Infinity;
  for(let i=0;i<=8;i++){
    const x=clamp(x0+(x1-x0)*i/8,0,P.sliderLength);
    m=Math.min(m,taperedRailThicknessAt(P,x,0,cs.uMax),taperedRailThicknessAt(P,x,Math.min(cs.uMax,thick*0.5),cs.uMax));
  }
  return clamp(m-0.6,base,3.0);
}
/* v0.8.1: the rim pieces that hold the body (lip, end wall, end tab) are
   never reinforced, and tab reinforcement keeps RIM_REINF_CLEAR mm away
   from them so the body's own wall still drops in beside them. */
const RIM_REINF_CLEAR=3;
function rimOnFlatFace(P){
  return (P._lipActiveThisSide!=null) ? !!P._lipActiveThisSide : true;
}
/* x range tab reinforcement may use: short of an end wall or end tab */
function rimReinfXRange(P,length){
  let xLo=-Infinity, xHi=Infinity, inner=null;
  if(!rimOnFlatFace(P)) return {xLo,xHi,why:""};
  const parts=[];
  // a lip pointing down takes the end wall down with it, off the flat face
  if(P.endWallOn&&!(P.lipEnabled&&P.lipDir==='down')){ inner=clamp(+P.endWallThickness||2.5,0.8,12); parts.push("end wall"); }
  if(P.endTabOn){
    const T=clamp(+P.endTabThickness||5,2,10), prot=clamp(+P.endTabProtrude||0,0,6);
    inner=Math.max(inner||0,Math.max(0,T-prot)); parts.push("end tab");
  }
  if(inner!=null){ if(P.endWallEnd==='rear') xHi=length-inner-RIM_REINF_CLEAR; else xLo=inner+RIM_REINF_CLEAR; }
  return {xLo,xHi,why:parts.join(" and ")};
}
/* the far plate edge (u, in the tab's own frame: the wall at u = 0 side
   unless outboardWall) that tab reinforcement must stay inside, pulled in
   from a lip standing on that edge. Callers keep 1 mm off the edge given. */
function reinfFarEdgeU(P,uMax,length,x,outboardWall){
  const xc=clamp(x,0,length);
  let [lo,hi]=bodyFootprintAt(P,xc,uMax);
  if(P.lipEnabled&&P.lipDir!=='down'&&rimOnFlatFace(P)){
    const lipIn=P.lipEdge==='inboard';
    if(lipIn===!!outboardWall){
      const uI=lipEdgeUsAt(P,uMax,length,xc)[1];
      if(lipIn) lo=Math.max(lo,uI+RIM_REINF_CLEAR-1.0); else hi=Math.min(hi,uI-RIM_REINF_CLEAR+1.0);
    }
  }
  return outboardWall?uMax-lo:hi;
}
function planGussetXs(xa,xb,gt,pitch,ends){
  const span=xb-xa;
  if(span<gt+1) return [];
  if(ends){
    const a0=xa+0.5+gt/2, b0=xb-0.5-gt/2;
    if(b0-a0<1) return [(xa+xb)/2];
    const n=Math.max(2,Math.round((b0-a0)/pitch)+1), r=[];
    for(let i=0;i<n;i++) r.push(a0+(b0-a0)*i/(n-1));
    return r;
  }
  const n=Math.max(1,Math.floor(span/pitch)), r=[];
  for(let i=0;i<n;i++) r.push(xa+span*(i+0.5)/n);
  return r;
}
/* root = { x0,x1, xa,xb (usable range), thick, uw (u of the wall's plate-side face),
            dir (+1/-1: which way the tab rises from the face, in v), params,
            faceAt(x)->v, surfaceAt(x,u)->v, reachAt(x), holes:[{x,v,rCB}],
            edgeU(x)->u of the plate's far edge, minThick }
   Returns { fillet:R|0, gussets:n, skipped:n, notes:[...] } */
function buildTabReinforcement(P,root,out){
  const prm=root.params||tabReinfParams(P,root.thick,root.reachMin||10);
  const info={fillet:0,gussets:0,skipped:0,notes:[]};
  if(!prm) return info;
  const dir=root.dir>=0?1:-1, uw=root.uw;
  let xa=root.xa!=null?root.xa:root.x0, xb=root.xb!=null?root.xb:root.x1;
  const rim=rimReinfXRange(P,P.sliderLength);
  if(rim.xLo>xa||rim.xHi<xb){
    xa=Math.max(xa,rim.xLo); xb=Math.min(xb,rim.xHi);
    info.notes.push(`Tab reinforcement stops ${RIM_REINF_CLEAR} mm short of the ${rim.why} so the body still fits.`);
  }
  if(xb-xa<2) return info;
  const holes=root.holes||[];
  const surf=root.surfaceAt||((x)=>root.faceAt(x));
  const sink=Math.min(0.6,0.4*(root.minThick>0?root.minThick:3));
  const holeW=h=>(h.v-root.faceAt(h.x))*dir;
  const baseV=(xs,us)=>{
    let b=dir>0?Infinity:-Infinity;
    for(const x of xs) for(const u of us){ const s=surf(x,u); b=dir>0?Math.min(b,s):Math.max(b,s); }
    return b-dir*sink;
  };
  if(prm.fillet){
    let R=prm.R, why="";
    for(const h of holes){ const r2=holeW(h)-h.rCB-0.8; if(r2<R){ R=r2; why="so the screw holes stay clear"; } }
    let room=Infinity;
    for(let i=0;i<=8;i++) room=Math.min(room,root.edgeU(xa+(xb-xa)*i/8)-uw-1.0);
    if(room<R){ R=room; why="to fit the plate"; }
    if(R<0.8){ info.notes.push("Fillet skipped: there is no room for it beside the screw holes."); }
    else {
      if(R<prm.R-0.05) info.notes.push(`Fillet reduced to ${R.toFixed(1)} mm ${why}.`);
      const n=Math.max(2,Math.ceil((xb-xa)/4)), M=6;
      const polyAt=x=>{
        const f=root.faceAt(x), b=baseV([x],[uw,uw+R*0.5,uw+R]);
        const pts=[[uw-0.3,b],[uw+R,b],[uw+R,f]];
        for(let i=1;i<M;i++){ const t=-Math.PI/2-(Math.PI/2)*i/M; pts.push([uw+R+R*Math.cos(t), f+dir*(R+R*Math.sin(t))]); }
        pts.push([uw,f+dir*R],[uw-0.3,f+dir*R]);
        return ensureCCW(pts);
      };
      for(let i=1;i<=n;i++){
        const xA=xa+(xb-xa)*(i-1)/n, xB=xa+(xb-xa)*i/n;
        loftAxis(polyAt(xA),'x',xA,xB,out,i===1,i===n,polyAt(xB));
      }
      info.fillet=R;
    }
  }
  if(prm.gusset){
    const gt=prm.gt;
    const want=planGussetXs(xa,xb,gt,prm.pitch,prm.ends);
    const zones=holes.map(h=>({a:h.x-h.rCB-1.0,b:h.x+h.rCB+1.0,w:holeW(h)-h.rCB}));
    const reachOver=(c)=>Math.min(root.reachAt(c-gt/2),root.reachAt(c),root.reachAt(c+gt/2));
    const sizeAt=(c)=>{
      const H=Math.min(prm.H,0.75*reachOver(c));
      let Lg=Math.min(prm.Lg,root.edgeU(c-gt/2)-uw-1.0,root.edgeU(c+gt/2)-uw-1.0);
      return {H,Lg};
    };
    const blocked=(c,H)=>zones.some(z=>z.w<H+0.8 && c+gt/2+0.8>z.a && c-gt/2-0.8<z.b);
    const placed=[];
    let skipped=0;
    for(const c0 of want){
      const sz0=sizeAt(c0);
      let found=null;
      const maxShift=prm.pitch/3;
      for(let s=0;s<=maxShift+1e-9 && found==null;s+=0.5){
        for(const sg of (s===0?[1]:[1,-1])){
          const c=c0+sg*s;
          if(c-gt/2<xa+0.3||c+gt/2>xb-0.3) continue;
          if(placed.some(p=>Math.abs(p-c)<gt+1)) continue;
          const sz=sizeAt(c);
          if(blocked(c,sz.H)) continue;
          found=c; break;
        }
      }
      if(found==null||sz0.H<2) skipped++; else placed.push(found);
    }
    let built=0;
    for(const c of placed){
      const {H,Lg}=sizeAt(c);
      if(Lg<3||H<2){ skipped++; continue; }
      const xs=[c-gt/2,c,c+gt/2];
      const b=baseV(xs,[uw,uw+Lg*0.5,uw+Lg]);
      let fExt=dir>0?-Infinity:Infinity;
      for(const x of xs){ const f=root.faceAt(x); fExt=dir>0?Math.max(fExt,f):Math.min(fExt,f); }
      const poly=ensureCCW([[uw-0.3,b],[uw+Lg,b],[uw-0.3,fExt+dir*H]]);
      loftAxis(poly,'x',c-gt/2,c+gt/2,out,true,true);
      built++;
    }
    info.gussets=built; info.skipped=skipped;
    if(skipped>0) info.notes.push(`${skipped} gusset${skipped===1?"":"s"} skipped — a screw hole or the plate edge is in the way.`);
  }
  return info;
}
/* the rim features after the lip: end wall + end tab (+ its reinforcement) */
function buildEndFeatures(P,uMax,length,baseAt,materialAt,out,lipGaps){
  const info={notes:[],endTab:null,reinf:null};
  const wall=P.endWallOn?buildEndWall(P,uMax,length,baseAt,materialAt,out,lipGaps,P.endTabOn?endTabLayout(P,uMax,length):null):null, wallOn=!!wall&&wall.built>0;
  if(wall) info.wallGap=wall.width-wall.built>0.05?wall:null;
  if(P.endTabOn){
    const lay=endTabLayout(P,uMax,length);
    info.tabLeftOut=!buildEndTab(P,uMax,length,baseAt,lay,out,materialAt,wallOn);
    info.endTab=lay;
    for(const n of lay.notes) info.notes.push(n);
    if((P.twoAngleOn||P.endTabAuto)&&lay.rh>0&&lay.uc+lay.rh>lipClearAtEnd(P,uMax,length)&&endFeatureHeight(P,length,lay.rear)>lay.hh-lay.rh) info.notes.push("The lip covers part of the end tab's hole. Move the tab inboard, widen the slider or lower the lip.");
    if(!P.endWallOn) info.notes.push("End tab without an end wall: only the plate holds it.");
    // v0.8.1: the end tab holds the body, so it gets no fillet or gussets
    // (they stood in the body's way); Tab reinforcement is for frame tabs only
  }
  return info;
}

function buildSliderMesh(P){
  // flat slider: one uniform thickness (a copy, so the caller's P is never changed)
  if(P.flatBody) P=flatNormalizeP(Object.assign({},P));
  else if(flatSidedOn(P)) P=undersideNormalizeP(Object.assign({},P));
  const out=[];
  const length=P.sliderLength;
  // An empty mounting-point list is a legal, buildable state (the blocker
  // that used to stop update() before the build is gone) -- it means "no
  // body holes", exactly like bodyMountHolesEnabled=false, so it must NOT
  // fabricate a centre mount here or deleting the last row would silently
  // drill a hole the user never asked for.
  const rawMounts=(P.mountPositions&&P.mountPositions.length)?P.mountPositions.slice():[];
  // guard against literal duplicate entries in the editable mount list --
  // two identical x positions would otherwise emit two fully coincident
  // boss/bracket solids at the same spot (degenerate overlapping faces).
  const mounts=[]; for(const mx of rawMounts) if(!mounts.some(m=>Math.abs(m-mx)<0.01)) mounts.push(mx);
  // computed before crossSectionPolygons (rather than after, as it used to
  // be) because Smooth Arch's own thickness field is a function of the
  // mount list itself -- every other style ignores the second argument.
  const cs=crossSectionPolygons(P,mounts);
  // Enhancement 1 (rounded corners) -- resolved once, reused by the body
  // loft below, buildMountTab (independently, since the tab has its own
  // 4 corners), and the lip (Enhancement 2), which needs to know the
  // body's own -- possibly filleted -- bottom edge to stay flush with it.
  const cr=resolveCornerRadii(P);
  /* v0.38.0: with the taper underneath, the body's corner rounding only finds the section's lowest point. That does next to
     nothing on a tapered tip, but it would cut a step into a level one, so the new shapes go without. */
  if(shapedUnderside(P)&&bodyFlipped(P)) cr.bodyTopFront=cr.bodyTopRear=cr.bodyBottomFront=cr.bodyBottomRear=0;

  // Body mount holes toggle: when off, the main slider body is a plain,
  // hole-free lofted bar -- no bosses, through-holes, local pads or
  // L-brackets on the body itself (the frame-mount tab below is entirely
  // independent and unaffected). Defaults true for backward compatibility
  // with saved configs/URLs that predate this toggle.
  const bodyHoles = P.bodyMountHolesEnabled!==false && (P.mountPositions&&P.mountPositions.length>0);

  const overlap=Math.max(2,cs.plateT*0.5);
  const bossR=P.bossOD/2;
  const holeR=(P.insertMode?P.insertHoleDia:P.mountHoleDia)/2;
  const frameHoleR=P.frameHoleDia/2;
  // Enhancement 1 -- clamp the body's own 4 corner radii against every
  // active mount hole's own clearance (see clampCornerRadiiForHoles)
  // before they're used below, so a large-but-span-legal radius can never
  // crush a hole that happens to sit close to a true corner.
  if(bodyHoles){
    const clamped=clampCornerRadiiForHoles(0,length,mounts,holeR,cr.bodyTopFront,cr.bodyTopRear,cr.bodyBottomFront,cr.bodyBottomRear);
    cr.bodyTopFront=clamped[0]; cr.bodyTopRear=clamped[1]; cr.bodyBottomFront=clamped[2]; cr.bodyBottomRear=clamped[3];
  }
  // through-bolt now works on every style (not just Flat) -- see
  // throughHoleCut/clipPolygonHalf above, which cut against whatever the
  // real local material shape is instead of assuming a flat rectangular
  // slab.
  const wantThrough=(bodyHoles && P.mountStyle==='through');
  // a single canonical u-position for every through-hole on a plate-like
  // (or tapered-rail) slider, clamped against the NARROWEST material (the
  // un-padded profile) so it's guaranteed to sit on real material in every
  // station variant -- padding only ever makes the plate wider, never
  // narrower, at the mount. Round-profile styles ignore this and pin to
  // their own true circle center instead (see cuFor below).
  const holeCu = wantThrough ? clamp(P.holeOffset,holeR+1.5,cs.uMax-holeR-1.5) : null;
  /* v0.40.0 Pockets: a first build without them shows where everything else sits; only the body is built again */
  let relief=null, bodyEnd=0;
  if(P.pocketsOn&&cs.kind==='tapered'&&!P._plain){
    const plain=buildSliderMesh(Object.assign({},P,{_plain:true})), rest=plain.pos.subarray(plain.bodyEnd), cut=bodyKeepOuts(P,cs.uMax,wantThrough?holeCu:null,holeR,mounts);
    const round=cr.bodyTopFront||cr.bodyTopRear||cr.bodyBottomFront||cr.bodyBottomRear;
    const profAt=x=>{ const p=taperedRailProfileAt(P,x,cs.uMax,28); return round?applyBodyCornerFillet(p,x,0,length,cr.bodyTopFront,cr.bodyTopRear,cr.bodyBottomFront,cr.bodyBottomRear):p; };
    const cells=pocketCells(P,cs.uMax,cut.concat(addOnKeepOuts(P,rest,cs.uMax)),profAt);
    const nudge=P._nudge||0;
    if(nudge){ const d=0.037*nudge; for(const c of cells){ c.x0+=d; c.x1-=d*0.7; } }
    relief={plain,cells};
    if(!cells.length) return Object.assign(plain,{cells});
  }
  const throughDone=new Set(); // "mx#tag" keys that actually got a real through-hole cut
  const cutKey=(mx,tag)=>mx+'#'+tag;
  // where a hole/boss sits across the width for a given profile: the
  // shared body hole-offset line for plate-like/tapered styles, or the
  // profile's own true center for a round tube (pinned the same way boss
  // placement already is, so a bore always lands on the round solid).
  const cuFor=(prof)=> cs.plateLike ? holeCu : prof.cu;

  if(cs.kind==='tapered' || cs.kind==='arch'){
    // continuously-varying thickness along x -- sample many stations and
    // loft them consecutively, instead of the tip/base/pad keyframe scheme
    // buildStations() uses for the constant-thickness plate styles (that
    // scheme assumes one base polygon reused along nearly the whole span,
    // which doesn't hold here). No local-pad support for either style
    // (greyed out in the UI) but through-bolt (and counterbore) work here
    // too, by sampling the same continuous thickness(x,u) field densely
    // across each hole's footprint instead of assuming a constant
    // cross-section. Shared between tapered-rail and Smooth Arch -- the
    // only style-specific bit is which per-x profile sampler feeds the
    // sweep below.
    /* v0.3.4: with the Extra smooth (C2) curve the long curves are sampled
       every ~2 mm along and ~1.5 mm across (chord error under 0.01 mm at a
       60 mm radius) instead of ~6 mm; otherwise today's counts exactly. */
    const smoothC2 = cs.kind==='tapered' && P.taperCurve==='c2';
    const uSegs = smoothC2 ? Math.max(28,Math.ceil(cs.uMax/1.5)) : 28;
    const rawProfAt0 = cs.kind==='tapered'
      ? (x)=>taperedRailProfileAt(P,x,cs.uMax,uSegs)
      : (x)=>smoothArchProfileAt(P,x,cs.uMax,28,mounts);
    // Enhancement 1 -- fold the body's own corner fillet into every
    // sampled cross-section, so it flows through the exact same dense
    // sweep/hole-splice machinery below with no further changes there.
    const rawProfAt = (cr.bodyTopFront||cr.bodyTopRear||cr.bodyBottomFront||cr.bodyBottomRear)
      ? (x)=>applyBodyCornerFillet(rawProfAt0(x),x,0,length,cr.bodyTopFront,cr.bodyTopRear,cr.bodyBottomFront,cr.bodyBottomRear)
      : rawProfAt0;
    const Nx=smoothC2 ? clamp(Math.round(length/2),24,240) : clamp(Math.round(length/6),24,60);
    const baseXs=[]; for(let i=0;i<=Nx;i++) baseXs.push(length*i/Nx);
    // extra dense samples inside each rounded corner's own zone, so the
    // fillet actually resolves as a curve in the final loft rather than a
    // single kink at x=0/length -- see cornerBreakpoints.
    const cornerXs=cornerBreakpoints(0,length,Math.max(cr.bodyTopFront,cr.bodyBottomFront),Math.max(cr.bodyTopRear,cr.bodyBottomRear),10);
    const cutCu = wantThrough ? holeCu : null;
    const cbOn = wantThrough && P.counterboreEnabled && P.mountAxis!=='u';
    // Integrated (through-body) frame mount and/or battery strap slots:
    // route the body through the patch-local solid-boolean builder instead
    // of the hand-spliced loft below. Body through-bolt holes (if also on)
    // become vertical cutters in the same pass so every hole type composes.
    const boltSpecs=integratedBoltSpecs(P,cs.uMax);
    const slotSpecs=strapSlotSpecs(P,cs.uMax);
    const shaped=planShapingActive(P,cs.uMax);
    const reliefCutters=fitReliefCutters(P,cs.uMax).concat(relief?pocketCutters(P,cs.uMax,relief.cells):[]);
    if(boltSpecs.length || slotSpecs.length || shaped || reliefCutters.length){
      const cutters=reliefCutters.slice();
      const vTop=400;
      for(const b of boltSpecs){
        const far=b.frameOutboard?-1:cs.uMax+1, near=b.frameOutboard?cs.uMax+1:-1;
        const dir=b.frameOutboard?-1:1;
        const seatU=b.uFrame+dir*b.seat;
        const solids=[];
        if(b.hasHead){
          const pa=seatU+dir*0.5;
          solids.push(cutterCylinderU(b.mx,b.vc,b.r,Math.min(near,pa),Math.max(near,pa),32));
          const flare=Math.max(0,+P.intPocketChamfer||0);
          if(flare>0){
            // v0.3.4 Pocket rim flare: the head pocket opens from its own
            // diameter at the seat to diameter + 2*flare at the rock-face end,
            // so its rim meets the rock face at a softer angle. Convex, so it
            // goes through the same boolean pass.
            const u0=Math.min(seatU,far), u1=Math.max(seatU,far);
            solids.push(cutterFrustumU(b.mx,b.vc,u0===seatU?b.R:b.R+flare,u0===seatU?b.R+flare:b.R,u0,u1,32));
          } else solids.push(cutterCylinderU(b.mx,b.vc,b.R,Math.min(seatU,far),Math.max(seatU,far),32));
        } else {
          solids.push(cutterCylinderU(b.mx,b.vc,b.r,-1,cs.uMax+1,32));
        }
        const xr=b.hasHead?b.R+Math.max(0,+P.intPocketChamfer||0):b.R;
        cutters.push({x0:b.mx-xr,x1:b.mx+xr,solids});
      }
      for(const sl of slotSpecs){
        cutters.push({x0:sl.cx-sl.len/2,x1:sl.cx+sl.len/2,solids:[cutterPrismV(stadiumFootprint(sl.cx,sl.cu,sl.len,sl.wid,10),-1,vTop)]});
      }
      if(wantThrough && (P.mountAxis!=='u'||relief)){ // with pockets: the same holes as the plain body gets
        const cbR2 = cbOn ? Math.max(holeR,P.counterboreDiameter/2) : holeR;
        for(const mx of mounts){
          { const need=relief?holeR:cbR2; if(!(mx-need-1>0 && mx+need+1<length)) continue; }
          const solids=[cutterCylinderV(mx,holeCu,holeR,-1,vTop,24)];
          if(cbOn && P.counterboreDiameter/2>holeR+0.05){
            const localTop=bodyFlipped(P)?bodyTopPlane(P,cs.uMax):taperedRailThicknessAt(P,mx,holeCu,cs.uMax);
            const minWall=Math.max(0.6,holeR*0.3);
            const depth=clamp(P.counterboreDepth,0.2,Math.max(0.2,localTop-minWall));
            solids.push(cutterCylinderV(mx,holeCu,P.counterboreDiameter/2,localTop-depth,vTop,24));
          }
          cutters.push({x0:mx-cbR2,x1:mx+cbR2,solids});
          throughDone.add(cutKey(mx,'main'));
        }
      }
      const stationXs=baseXs.concat(cornerXs,padBreakpoints(P),fitBreakpoints(P,cs.uMax),endCutBreakpoints(P),rampBreakpoints(P),Array.isArray(P._extraStations)?P._extraStations:[]).filter(x=>x>=0&&x<=length);
      buildCutBody(rawProfAt,length,stationXs,cutters,out,(x)=>bodyFootprintAt(P,x,cs.uMax),!!relief);
    } else {
    const cutMounts = wantThrough
      ? mounts.filter(mx=>mx-holeR-1>0+1e-6 && mx+holeR+1<length-1e-6).sort((a,b)=>a-b)
      : [];
    const cbR = cbOn ? P.counterboreDiameter/2 : holeR;
    // dense sample list plus the two edges of every hole footprint (using
    // the counterbore's own wider radius when it's on, since that's the
    // true extent of the disturbed region), so the loft never has to guess
    // where a bore starts/ends -- same idea as buildStations() splicing in
    // pad-edge stations for the plate styles.
    // drop any dense sample that happens to fall strictly inside a hole's
    // own disturbance span BEFORE adding the exact breakpoints -- without
    // this, a baseXs sample coincidentally landing inside [mx-cbR,mx+cbR]
    // (common: dense-sample spacing and hole spacing aren't related) would
    // split that span into 3+ dedup points instead of 2 adjacent ones, and
    // the "hitMount" adjacency check below would never match, silently
    // leaving that one mount's hole uncut (solid material, no bore) while
    // every other mount cuts fine -- verified this was a real, silent gap
    // even for a single plain through-bolt radius (no counterbore), not
    // just the counterbore case, so fixed for both.
    const xs=baseXs.filter(x=>!cutMounts.some(mx=>Math.abs(x-mx)<cbR-1e-6));
    for(const mx of cutMounts){ xs.push(mx-cbR); xs.push(mx+cbR); }
    for(const cx of cornerXs) xs.push(cx);
    for(const ex of endCutBreakpoints(P)) if(ex>=0&&ex<=length) xs.push(ex);
    for(const ex of rampBreakpoints(P)) if(!cutMounts.some(mx=>Math.abs(ex-mx)<cbR-1e-6)) xs.push(ex);
    // COMBINED-APP HOOK 4b (default off): the copied skid bottom's own corners and arcs
    if(Array.isArray(P._extraStations)) for(const ex of P._extraStations) if(ex>=0&&ex<=length) xs.push(ex);
    xs.sort((a,b)=>a-b);
    const dedupXs=[xs[0]];
    for(let i=1;i<xs.length;i++) if(xs[i]-dedupXs[dedupXs.length-1]>1e-6) dedupXs.push(clamp(xs[i],0,length));
    // every sampled station gets the same harmless T-vertex notch at
    // u=cutCu (see insertTVertex) so whichever station ends up flanking a
    // hole's edge already has a vertex exactly matching what
    // clipPolygonHalf produces there -- the same mechanism buildStations
    // uses for the keyframe styles.
    const profAt=x=>{
      const poly=rawProfAt(x);
      return cutCu!=null ? insertTVertex(poly,cutCu) : poly;
    };
    let prevPoly=null, prevX=0;
    for(let i=0;i<dedupXs.length;i++){
      const x=dedupXs[i];
      const poly=profAt(x);
      if(i>0){
        const capLo=prevX<=1e-9, capHi=x>=length-1e-9;
        const hitMount=cutMounts.find(mx=>Math.abs(prevX-(mx-cbR))<1e-6 && Math.abs(x-(mx+cbR))<1e-6);
        if(hitMount!=null){
          if(cbOn){
            const localTop=(cs.kind==='tapered')
              ?(bodyFlipped(P)?bodyTopPlane(P,cs.uMax):taperedRailThicknessAt(P,hitMount,cutCu,cs.uMax))
              :archTopAt(P,hitMount,cutCu,cs.uMax,mounts);
            counterboreCut(profAt,hitMount,cutCu,holeR,P.counterboreDiameter/2,localTop,P.counterboreDepth,14,out);
          } else {
            throughHoleCut(xx=>profAt(xx),hitMount,cutCu,holeR,14,out,false,false);
          }
          throughDone.add(cutKey(hitMount,'main'));
        } else {
          loftAxis(prevPoly,'x',prevX,x,out,capLo,capHi,poly);
        }
      }
      prevPoly=poly; prevX=x;
    }
    } // end plain (no integrated-mount/strap-slot cutters) path
  } else {
  for(const prof of cs.profiles){
    const isPlateMain=cs.plateLike && prof.tag==='main';
    const cCu = wantThrough ? cuFor(prof) : null;
    const stations=buildStations(P,cs,prof,mounts,cCu,bodyHoles);
    for(let i=0;i<stations.length-1;i++){
      const a=stations[i], b=stations[i+1];
      // a through-bolt hole can only be cut into a CONSTANT cross-section
      // span (same polygon reused at both ends, e.g. the flat interior of
      // a pad, or the plain mid-span away from tapered ends) -- find every
      // mount whose hole footprint fits entirely inside this span (there
      // can be more than one when pads are off and several mounts share
      // one long uncut span). Every station's own polygon was already
      // pre-notched with a T-vertex at cCu (see buildStations), so the
      // solid segments flanking the cut and the hole-cut's own left/right
      // chains all share an exact edge-for-edge boundary at the hand-off --
      // not just this one span's endpoints.
      // Counterbore (Goal 3): the disturbed x-span around a mount is the
      // WIDER of the two bore radii, since that's the true extent of
      // anything cut there -- everything else about the hand-off logic
      // below is unchanged, just measured against cbR instead of holeR.
      const cbOn = wantThrough && P.counterboreEnabled && P.mountAxis!=='u';
      const cbR = cbOn ? Math.max(holeR,P.counterboreDiameter/2) : holeR;
      let cutList=[];
      if(wantThrough && a.poly===b.poly){
        cutList=mounts.filter(mx=>!throughDone.has(cutKey(mx,prof.tag)) && mx-cbR-1>a.x+1e-6 && mx+cbR+1<b.x-1e-6).sort((p,q)=>p-q);
      }
      if(cutList.length){
        let curX=a.x;
        for(const mx of cutList){
          // uncapped hand-off at mx-cbR/mx+cbR: the solid segment's
          // side walls and the hole-cut's left+right side walls reference
          // the SAME boundary polygon there (just split at u=cCu), so
          // their edges pair up on their own -- exactly like every other
          // interior loft joint in this file. Capping both sides here
          // would double up that boundary and break manifoldness (verified
          // by hand).
          loftAxis(a.poly,'x',curX,mx-cbR,out,(curX===a.x&&i===0),false,a.poly);
          if(cbOn){
            const spans=verticalSpanAt(a.poly,cCu);
            const localTop=spans.length?spans[spans.length-1]:a.poly.reduce((m,p)=>Math.max(m,p[1]),0);
            counterboreCut(()=>a.poly,mx,cCu,holeR,P.counterboreDiameter/2,localTop,P.counterboreDepth,14,out);
          } else {
            throughHoleCut(()=>a.poly,mx,cCu,holeR,14,out,false,false);
          }
          throughDone.add(cutKey(mx,prof.tag));
          curX=mx+cbR;
        }
        loftAxis(a.poly,'x',curX,b.x,out,false,i===stations.length-2,a.poly);
      } else {
        loftAxis(a.poly,'x',a.x,b.x,out,i===0,i===stations.length-2,b.poly);
      }
    }
  }
  }

  bodyEnd=out.length;
  if(relief){ // everything but the body is as in the first build
    const rest=relief.plain.pos.subarray(relief.plain.bodyEnd), pos=new Float32Array(out.length+rest.length); pos.set(out); pos.set(rest,out.length);
    /* now and then a wall lands so close to a loft station that the cut leaves a hairline: move the walls a few hundredths and cut again */
    if((P._nudge||0)<4&&manifoldReport(pos).unpaired>manifoldReport(relief.plain.pos).unpaired) return buildSliderMesh(Object.assign({},P,{_nudge:(P._nudge||0)+1}));
    return Object.assign(relief.plain,{pos,bodyEnd,cells:relief.cells});
  }
  for(const mx of mounts){
    if(bodyHoles) for(const prof of cs.profiles){
      const isPlateMain=cs.plateLike && prof.tag==='main';
      const localUMax=(P.padEnabled&&isPlateMain)?(cs.uMax+P.padExtra):cs.uMax;
      // the actual material at this mount's pad footprint, so the boss's
      // resting height is read off the REAL local surface -- not the
      // plate's overall max height, which is only right for a flat plate.
      // angled/boatside/stepwing all vary in height across u, so a boss at
      // an outboard-offset cu can otherwise miss the surface entirely.
      const matPoly=cs.kind==='tapered' ? taperedRailProfileAt(P,mx,cs.uMax,28)
        : cs.kind==='arch' ? smoothArchProfileAt(P,mx,cs.uMax,28,mounts)
        : (P.padEnabled&&isPlateMain)?ensureCCW(thickenOpen(plateCenterline(P,localUMax),cs.plateT)):prof.poly;
      const wasThrough=throughDone.has(cutKey(mx,prof.tag));
      // a through-cut mount MUST read back the exact same u position the
      // hole was actually bored at (cuFor(prof), computed the same way up
      // front) rather than re-deriving it here against this mount's own
      // localUMax -- padding can widen that range and yield a different
      // clamped value, which would place the boss-skip/bracket math off
      // from where the material is actually open.
      const cu=wasThrough ? cuFor(prof) : ((prof.cu!=null)?prof.cu:clamp(P.holeOffset,holeR+1.5,localUMax-holeR-1.5));

      let localTop, z0, z1;
      if(P.mountAxis==='u' && !wasThrough){
        // horizontal mount: the boss/hole bores through sideways and stands
        // proud past the OUTBOARD edge instead of the top surface -- for a
        // bracket or pin that comes in from the side rather than from above.
        const bb=bbox2(matPoly);
        const cv=(prof.cv!=null)?prof.cv:(bb.v0+bb.v1)/2;
        const u0h=bb.u1-overlap, u1h=bb.u1+P.groundClearanceGap;
        if(u1h-u0h<1) continue;
        annularPrism(mx,cv,'u',u0h,u1h,bossR,holeR,20,out);
        localTop=bb.v1; z0=u0h; z1=u1h; // reused below only for the bracket's own math when applicable
      } else if(!wasThrough){
        const spans=verticalSpanAt(matPoly,cu);
        localTop=spans.length?spans[spans.length-1]:prof.topV;
        z0=localTop-overlap; z1=localTop+P.groundClearanceGap;
        if(z1-z0<1) continue;
        annularPrism(mx,cu,'v',z0,z1,bossR,holeR,20,out);
      } else {
        // through-bolt mount: the hole already exists, flush, in the plate
        // itself -- no raised boss, so the outer surface stays smooth and
        // there's nothing proud to snag on a rock.
        const spans=verticalSpanAt(matPoly,cu);
        localTop=spans.length?spans[spans.length-1]:prof.topV;
        z0=localTop; z1=localTop+P.groundClearanceGap;
      }

      if(P.bracketEnabled && prof.tag!=='upper' && P.mountAxis!=='u'){
        if(wasThrough){
          // flush brace: just the wall reaching up to the frame rail, with
          // its own hole for the screw into the frame -- the "screws that
          // go into the skid" bolt already runs straight through the plate
          // via the through-hole above, so no separate boss/tab is needed.
          const vLegU0=cu-P.bracketThick/2, vLegU1=cu+P.bracketThick/2;
          const legHalf=P.bracketLeg/2, hx0=mx-legHalf, hx1=mx+legHalf;
          const rectV=ensureCCW([[hx0,localTop-overlap],[hx1,localTop-overlap],[hx1,z1+overlap],[hx0,z1+overlap]]);
          loftAxis(rectV,'u',vLegU0,vLegU1,out,true,true);
          const frameHoleZ=z1-P.bracketThick*0.9;
          annularPrism(mx,frameHoleZ,'u',vLegU0-overlap,vLegU1+overlap,Math.max(bossR*0.7,frameHoleR+2.5),frameHoleR,16,out);
        } else {
          // a small 90-degree bracket standing at this mount: a horizontal
          // leg overlapping the slider's own pad/boss (shares its hole),
          // and a vertical leg reaching up to the frame rail with its own
          // horizontal hole for the screw that goes into the frame.
          const legHalf=P.bracketLeg/2;
          const hx0=mx-legHalf, hx1=mx+legHalf, hu0=cu-legHalf, hu1=cu+legHalf;
          const legZ0=Math.max(z0, z1-P.bracketThick);
          const rectH=ensureCCW([[hu0,legZ0],[hu1,legZ0],[hu1,z1],[hu0,z1]]);
          loftAxis(rectH,'x',hx0,hx1,out,true,true);
          annularPrism(mx,cu,'v',legZ0-1,z1+1,bossR*0.92,holeR,16,out);

          const vLegU0=cu-P.bracketThick/2, vLegU1=cu+P.bracketThick/2;
          const rectV=ensureCCW([[hx0,z1-P.bracketThick],[hx1,z1-P.bracketThick],[hx1,z1+overlap],[hx0,z1+overlap]]);
          loftAxis(rectV,'u',vLegU0,vLegU1,out,true,true);
          const frameHoleZ=z1-P.bracketThick*0.9;
          annularPrism(mx,frameHoleZ,'u',vLegU0-overlap,vLegU1+overlap,Math.max(bossR*0.7,frameHoleR+2.5),frameHoleR,16,out);
        }
      }
    }
    if(cs.kind==='double'){
      // structural web tying the lower/upper tubes together at each mount
      // -- not itself a mounting hole, so it stays regardless of the Body
      // mount holes toggle (a double-tube slider needs the two rails
      // physically joined either way).
      const lo=cs.profiles.find(p=>p.tag==='lower'), hi=cs.profiles.find(p=>p.tag==='upper');
      const webHalf=4, x0=Math.max(0,mx-webHalf), x1=Math.min(length,mx+webHalf);
      const centerline=[[lo.cu,lo.cv-overlap],[hi.cu,hi.cv+overlap]];
      const webPoly=thickenOpen(centerline,cs.plateT);
      loftAxis(webPoly,'x',x0,x1,out,true,true);
    }
  }

  let tabInfo=null, rimInfo=null, lipInfo=null;
  if(P.mountTabEnabled && cs.plateLike && !integratedMountActive(P)){
    // built into its own scratch array so "Wall position" can mirror it --
    // holes included -- across the plate's own u-midline before merging it
    // in, the same directed-edge winding-flip technique mirrorY uses for
    // the L+R export pair below, just reflecting the local width axis
    // (inboard<->outboard) instead of negating world Y. This is a
    // per-part local-space flip, not the whole-assembly mirror, which is
    // why it happens here rather than reusing mirrorY directly.
    let tabOut=[];
    const tabPieces=typeof P._tabBuild==='function'?null:(inboardLands(P,cs.uMax)||{}).tabs;
    /* COMBINED-APP HOOK (default off): Match skid -- the mirrored tab is built
       by src/link/match-tab.js from the skid's rail interface. */
    if(typeof P._tabBuild==='function') tabInfo=P._tabBuild(P,cs,mounts,tabOut);
    else if(tabPieces) tabInfo=buildTabPieces(P,cs,mounts,tabPieces,tabOut);
    else tabInfo=buildMountTab(P,cs,mounts,tabOut);
    // Tab vertical drop: a pure post-build translation of the tab's own
    // vertices (see translateV) -- buildMountTab itself is never touched,
    // so mountTabDropZ=0 reproduces today's geometry byte-for-byte. Only
    // when the drop is large enough to pull the tab out of the body's own
    // overlap zone (see buildTabDropBridge) does the optional bridge web
    // get added, into this same scratch array so it moves with the tab if
    // Wall position later mirrors it.
    const dropZ=clamp(P.mountTabDropZ||0,0,40);
    if(dropZ>0){
      tabOut=translateV(tabOut,-dropZ);
      if(dropZ>overlap && P.mountTabBridgeGap){
        for(const [tx0,tx1] of tabPieces||[mountTabSpan(P)]) if(tx1-tx0>=1) buildTabDropBridge(tabPieces?Object.assign({},P,{_tabWhole:mountTabSpan(P)}):P,cs,tx0,tx1,dropZ,overlap,tabOut);
      }
    }
    const tabTris=(P.wallPosition==='outboard') ? mirrorU(tabOut,cs.uMax) : tabOut;
    for(let i=0;i<tabTris.length;i++) out.push(tabTris[i]);
  }

  // Enhancement 2 -- raised edge/lip, bonded on as its own solid (see
  // buildLip's own header comment). _lipActiveThisSide lets the UI layer
  // (which builds this side's mesh, then separately mirrors or rebuilds
  // for the other side to honor Left/Right/Both -- buildSliderMesh only
  // ever produces ONE side's geometry per call) turn the lip off for just
  // one side without touching lipEnabled itself; unset (every direct/test
  // call) defaults to "on", i.e. today's only caller-visible behavior.
  const lipActiveThisSide = (P._lipActiveThisSide!=null) ? P._lipActiveThisSide : true;
  const rimOn=!!(P.lipEnabled||P.endWallOn||P.endTabOn);
  const rimAt=out.length; // everything from here on in pos is the lip, end wall and end tab (dims.js: the height without them)
  if(rimOn && lipActiveThisSide){
    const bodyBottomAt = (x)=>{
      const localSpan = cs.kind==='tapered' ? taperedRailThicknessAt(P,x,0,cs.uMax)
        : cs.kind==='arch' ? archTopAt(P,x,0,cs.uMax,mounts)
        : cs.plateT;
      const cap=localSpan*0.45;
      return Math.min(cornerInset(x,0,length,cr.bodyBottomFront,cr.bodyBottomRear),cap);
    };
    // only REAL drilled body holes are auto-cleared -- never a stale mount
    // list left over after Body mount holes was turned off
    // Tapered rail: read the lip's base and its bond depth off the SAME
    // filleted station profile the body is lofted from, at the lip's own
    // u, instead of the generic inset above. The generic one caps the
    // corner lift against the INBOARD thickness (the thickest edge), while
    // the body's own fillet caps against the THINNEST -- so with rounded
    // corners the lip's base used to sit up to ~2mm off the real flat face
    // at the ends, and its foot came out through the rock-facing surface.
    // materialAt(x,u) = mm of body between the flat face and the far,
    // rock-facing surface, which buildLip uses to limit the embed.
    let lipBaseAt=bodyBottomAt, materialAt=null;
    if(cs.kind==='tapered'){
      const hasFillet=cr.bodyTopFront||cr.bodyTopRear||cr.bodyBottomFront||cr.bodyBottomRear;
      const profCache=new Map();
      const profAt=(x)=>{ let p=profCache.get(x); if(!p){ p=taperedRailProfileAt(P,x,cs.uMax,(cs.kind==='tapered'&&P.taperCurve==='c2')?Math.max(28,Math.ceil(cs.uMax/1.5)):28);
        if(hasFillet) p=applyBodyCornerFillet(p,x,0,length,cr.bodyTopFront,cr.bodyTopRear,cr.bodyBottomFront,cr.bodyBottomRear);
        profCache.set(x,p); } return p; };
      const flipV=bodyFlipped(P)?bodyTopPlane(P,cs.uMax):null;
      const lipThk=Math.max(0.4,+P.lipThickness||0);
      const lipMidU=(x)=>{ const [lo,hi]=bodyFootprintAt(P,x,cs.uMax);
        return P.lipEdge==='inboard' ? lo+Math.min(lipThk,hi-lo)/2 : hi-Math.min(lipThk,hi-lo)/2; };
      if(hasFillet) lipBaseAt=(x)=>{
        const c=verticalSpanAt(profAt(x),lipMidU(x));
        if(c.length<2) return bodyBottomAt(x);
        return (flipV==null) ? c[0] : flipV-c[c.length-1];
      };
      materialAt=(x,u)=>{ const c=verticalSpanAt(profAt(x),u); return c.length<2 ? null : c[c.length-1]-c[0]; };
    }
    /* COMBINED-APP HOOK (default off): auto-clear also clears the Match-skid tab's holes */
    const lipMounts=P._lipExtraClear ? (bodyHoles?mounts:[]).concat(P._lipExtraClear) : (bodyHoles?mounts:[]);
    if(P.lipEnabled) lipInfo=buildLip(P,cs.uMax,length,lipBaseAt,lipMounts,out,materialAt);
    // end wall / end tab share the lip's base and side gating
    if(P.endWallOn||P.endTabOn) rimInfo=buildEndFeatures(P,cs.uMax,length,lipBaseAt,materialAt,out,lipInfo&&lipInfo.gaps);
  }

  return {pos:new Float32Array(out), bodyEnd, rimAt, cs, mounts, bossR, holeR, tabInfo, rimInfo, lipInfo:lipInfo||null, reinf:(tabInfo&&tabInfo.reinf)||null, endReinf:(rimInfo&&rimInfo.reinf)||null};
}



/* ============================================================
   INTEGRATED (THROUGH-BODY) FRAME MOUNT + BATTERY STRAP SLOTS
   ------------------------------------------------------------
   Every other hole in this file is spliced into the loft by hand, which
   only works for bores whose footprint lines up with one sweep axis. The
   integrated frame bolts run ACROSS the width (u axis) at a fixed height
   through a body whose rock-facing top surface curves in both x and u, so
   each bore tunnels through the thick frame-side shoulder and then breaks
   out through the contoured face as an elongated oval pocket (exactly the
   look of a through-body mount). Strap slots punch straight through (v)
   anywhere across the width. Neither fits the axis-aligned splice
   machinery, so this block adds a small, self-contained BSP solid-boolean
   (the classic csg.js algorithm) that is applied ONLY to short x-"patches"
   of the body around each cutter. Everything outside those patches is the
   exact same loft as before; the patch seams are re-stitched with a
   T-junction repair pass so the final body is a single watertight,
   2-manifold shell (verified by the test harness).
   ============================================================ */
const CSG_EPS=2e-4;
function csgPlane(a,b,c){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  const L=Math.hypot(nx,ny,nz); if(!(L>1e-12)) return null;
  nx/=L; ny/=L; nz/=L;
  return {n:[nx,ny,nz], w:nx*a[0]+ny*a[1]+nz*a[2]};
}
// polygon = {v:[[x,y,z],...], p:{n,w}} (convex, planar, CCW seen from outside)
function csgPoly(verts){
  // Newell normal -- robust for any convex polygon, even with collinear runs
  let nx=0,ny=0,nz=0;
  for(let i=0;i<verts.length;i++){
    const a=verts[i], b=verts[(i+1)%verts.length];
    nx+=(a[1]-b[1])*(a[2]+b[2]); ny+=(a[2]-b[2])*(a[0]+b[0]); nz+=(a[0]-b[0])*(a[1]+b[1]);
  }
  const L=Math.hypot(nx,ny,nz); if(!(L>1e-10)) return null;
  nx/=L; ny/=L; nz/=L;
  let w=0; for(const v of verts) w+=nx*v[0]+ny*v[1]+nz*v[2]; w/=verts.length;
  return {v:verts, p:{n:[nx,ny,nz], w}};
}
function csgFlipPoly(pl){ return {v:pl.v.slice().reverse(), p:{n:[-pl.p.n[0],-pl.p.n[1],-pl.p.n[2]], w:-pl.p.w}}; }
function csgSplit(plane,poly,cf,cb,front,back){
  const n=plane.n, w=plane.w, vs=poly.v, cnt=vs.length;
  let type=0; const types=new Array(cnt);
  for(let i=0;i<cnt;i++){
    const t=n[0]*vs[i][0]+n[1]*vs[i][1]+n[2]*vs[i][2]-w;
    const ty=t<-CSG_EPS?2:(t>CSG_EPS?1:0);
    type|=ty; types[i]=ty;
  }
  if(type===0){ (n[0]*poly.p.n[0]+n[1]*poly.p.n[1]+n[2]*poly.p.n[2]>0?cf:cb).push(poly); return; }
  if(type===1){ front.push(poly); return; }
  if(type===2){ back.push(poly); return; }
  const f=[],b=[];
  for(let i=0;i<cnt;i++){
    const j=(i+1)%cnt, ti=types[i], tj=types[j], vi=vs[i], vj=vs[j];
    if(ti!==2) f.push(vi);
    if(ti!==1) b.push(vi);
    if((ti|tj)===3){
      const di=n[0]*vi[0]+n[1]*vi[1]+n[2]*vi[2]-w, dj=n[0]*vj[0]+n[1]*vj[1]+n[2]*vj[2]-w;
      const t=di/(di-dj);
      const p=[vi[0]+(vj[0]-vi[0])*t, vi[1]+(vj[1]-vi[1])*t, vi[2]+(vj[2]-vi[2])*t];
      f.push(p); b.push(p);
    }
  }
  if(f.length>=3) front.push({v:f,p:poly.p});
  if(b.length>=3) back.push({v:b,p:poly.p});
}
// v0.28.0 (X1): the BSP solid (CSGNode, csgSubtract, csgUnion) that was here was never called; the cuts below split polygons directly.
function trisToCsgPolys(tris){
  const out=[];
  for(let i=0;i<tris.length;i+=9){
    const pl=csgPoly([[tris[i],tris[i+1],tris[i+2]],[tris[i+3],tris[i+4],tris[i+5]],[tris[i+6],tris[i+7],tris[i+8]]]);
    if(pl) out.push(pl);
  }
  return out;
}
/* signed volume of a closed polygon set; flips everything if inside-out */
function csgOrientOutward(polys){
  let vol=0;
  for(const pl of polys){ const a=pl.v[0]; for(let i=1;i+1<pl.v.length;i++){ const b=pl.v[i], c=pl.v[i+1];
    vol+=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]); } }
  return vol<0 ? polys.map(csgFlipPoly) : polys;
}
/* closed cylinder along local u, circle in the (x,v) plane */
function cutterCylinderU(cx,cv,r,u0,u1,segs){
  segs=segs||32;
  const ring=[]; for(let i=0;i<segs;i++){ const t=TAU*(i+0.5)/segs; ring.push([cx+r*Math.cos(t), cv+r*Math.sin(t)]); }
  const tris=[];
  loftAxis(ensureCCW(ring),'u',u0,u1,tris,false,false);
  const polys=trisToCsgPolys(tris);
  // single convex n-gon caps (flatter than a fan, fewer BSP splits)
  const capLo=csgPoly(ring.map(p=>[p[0],u0,p[1]])), capHi=csgPoly(ring.map(p=>[p[0],u1,p[1]]));
  const fix=(pl,wantSign)=> (pl.p.n[1]*wantSign<0)?csgFlipPoly(pl):pl;
  polys.push(fix(capLo,-1), fix(capHi,1));
  return csgOrientOutward(polys);
}
/* closed cone frustum along local u (radius r0 at u0, r1 at u1); every face is
   planar and oriented outward from the axis, so it's a valid convex cutter */
function cutterFrustumU(cx,cv,r0,r1,u0,u1,segs){
  segs=segs||32;
  const ring=(r,u)=>{ const o=[]; for(let i=0;i<segs;i++){ const t=TAU*(i+0.5)/segs; o.push([cx+r*Math.cos(t),u,cv+r*Math.sin(t)]); } return o; };
  const A=ring(r0,u0), B=ring(r1,u1), polys=[];
  for(let i=0;i<segs;i++){ const j=(i+1)%segs; const q=csgPoly([A[i],A[j],B[j],B[i]]); if(q) polys.push(q); }
  const cA=csgPoly(A.slice()), cB=csgPoly(B.slice()); if(cA) polys.push(cA); if(cB) polys.push(cB);
  const c=[cx,(u0+u1)/2,cv];
  return polys.map(pl=>{ let mx=0,my=0,mz=0; for(const v of pl.v){ mx+=v[0]; my+=v[1]; mz+=v[2]; } const n=pl.v.length;
    const d=(mx/n-c[0])*pl.p.n[0]+(my/n-c[1])*pl.p.n[1]+(mz/n-c[2])*pl.p.n[2]; return d<0?csgFlipPoly(pl):pl; });
}
/* closed cylinder along local v, circle in the (x,u) plane */
function cutterCylinderV(cx,cu,r,v0,v1,segs){
  segs=segs||32;
  const ring=[]; for(let i=0;i<segs;i++){ const t=TAU*(i+0.5)/segs; ring.push([cx+r*Math.cos(t), cu+r*Math.sin(t)]); }
  return cutterPrismV(ring,v0,v1);
}
/* closed vertical prism from a convex (x,u) footprint */
function cutterPrismV(foot,v0,v1){
  foot=ensureCCW(foot);
  const tris=[];
  loftAxis(foot,'v',v0,v1,tris,false,false);
  const polys=trisToCsgPolys(tris);
  const capLo=csgPoly(foot.map(p=>[p[0],p[1],v0])), capHi=csgPoly(foot.map(p=>[p[0],p[1],v1]));
  const fix=(pl,wantSign)=> (pl.p.n[2]*wantSign<0)?csgFlipPoly(pl):pl;
  polys.push(fix(capLo,-1), fix(capHi,1));
  return csgOrientOutward(polys);
}
/* stadium (rounded-end slot) footprint in (x,u), long axis along x */
function stadiumFootprint(cx,cu,len,wid,segs){
  segs=segs||10;
  const r=Math.max(0.2,wid/2), half=Math.max(0,len/2-r), pts=[];
  for(let i=0;i<=segs;i++){ const t=-Math.PI/2+Math.PI*i/segs; pts.push([cx+half+r*Math.cos(t), cu+r*Math.sin(t)]); }
  for(let i=0;i<=segs;i++){ const t=Math.PI/2+Math.PI*i/segs; pts.push([cx-half+r*Math.cos(t), cu+r*Math.sin(t)]); }
  return pts;
}

/* ---- parameter resolution for the integrated mount ---------------- */
function integratedMountActive(P){ return P.frameMountStyle==='integrated'; }
/* Frame bolt list entries are `number` (position only -- height inherits
   the global Bolt height) or `{x,h}` (own height in mm above the flat
   face). A plain number is what every config saved before per-bolt heights
   contains, and inheriting is exactly what those configs meant, so old
   URLs/presets reproduce identical geometry with no migration step.
   Same blank-inherits-the-global semantics the per-corner radius
   overrides already use (see resolveCornerRadii's pick()). */
function mountEntry(m){
  return (m&&typeof m==='object') ? {x:+m.x||0, h:(m.h==null||m.h==="")?null:+m.h}
                                  : {x:+m||0, h:null};
}
function integratedMountEntries(P){
  const L=P.sliderLength;
  const raw=(P.intMountPositions&&P.intMountPositions.length)?P.intMountPositions:evenMountPositions(3,L);
  const out=[];
  for(const m of raw){
    const e=mountEntry(m); e.x=clamp(e.x,0,L);
    if(!out.some(o=>Math.abs(o.x-e.x)<0.01)) out.push(e);
  }
  return out.sort((a,b)=>a.x-b.x);
}
/* Position-only view, for the callers that only place pads/breakpoints. */
function integratedMountPositions(P){ return integratedMountEntries(P).map(e=>e.x); }
/* Resolved per-bolt geometry, shared by the mesh builder, the 2D preview
   and the status-note warnings so they can never disagree. */
function integratedBoltSpecs(P,uMax){
  if(!integratedMountActive(P) && !railPatternActive(P)) return [];
  const L=P.sliderLength;
  const r=Math.max(0.5,(+P.intBoltDia||3.2)/2);
  const R=Math.max(r,(+P.intHeadDia||0)/2);
  /* intBoreStyle 'plain' forces the single full-width bore (the else-branch
     in the cutter below) regardless of the head diameter, instead of that
     behaviour only appearing when head dia happens to equal bolt dia. */
  const hasHead=(P.intBoreStyle!=='plain')&&R>r+0.05;
  const frameOutboard=P.intFrameSide==='outboard';
  /* Floor matches the Seat wall control's own minimum (1.0). It used to be
     0.8, which no UI build can produce -- only a P with the field missing --
     and at exactly 0.8 the pilot's cap and the pocket's mouth land close
     enough to shave a sliver off the boolean on a flipped body. Nothing
     saved sits between the two values, so raising it changes no build. */
  const seat=clamp(+P.intSeatWall||0,1.0,uMax);
  const specs=[];
  /* Frame hardware pattern: every bolt height comes from ONE reference --
     the body's own inboard top at the topmost hole's station -- minus that
     hole's fixed inset. Because the reference is shared, the group keeps
     its exact internal geometry whatever the thickness field does; the
     whole pattern rides up or down together or not at all. Deliberately
     NOT clamped into local material: a bolt that doesn't fit reports
     fitsWall=false and the status note names it. */
  const flipped=bodyFlipped(P);
  /* Top surface at a station, and the material hanging below it. With the
     taper on top those are the same number (the body's belly is at v=0);
     with the taper underneath the top is one flat plane and the belly is
     what moves, so the two have to be asked for separately. */
  const topVAt=(xx)=>flipped?bodyTopPlane(P,uMax):taperedRailThicknessAt(P,clamp(xx,0,L),frameOutboard?uMax:0,uMax);
  const matAt=(xx)=>taperedRailThicknessAt(P,clamp(xx,0,L),frameOutboard?uMax:0,uMax);
  /* A pattern routes its own holes: whichever of them land inside the body
     are bored here, whatever the mount style, and the rest belong to the
     tab. Reported rather than clamped, as everywhere else a pattern is
     involved -- fitsWall is judged against this station's real material. */
  if(railPatternActive(P)){
    const routed=railPatternBodySpecs(P,uMax);
    if(P.frameMountStyle!=='integrated') return routed;
    const byId={}; routed.forEach(b=>{ byId[b.patId]=true; });
    const hs=railPatternHoleHeights(P,uMax);
    for(const e of hs){
      const mx=e.x;
      if(!(mx>=R+0.6 && mx<=L-R-0.6)) continue;
      if(byId[e.id]) continue;                       // already bored above
      const localH=matAt(mx);
      const vTopHere=topVAt(mx), vBot=vTopHere-localH;
      specs.push({mx,vc:e.v,r,R,hasHead,seat,frameOutboard,uFrame:frameOutboard?uMax:0,localH,
                  fitsWall:false,hFace:vTopHere-e.v,want:vTopHere-e.v,
                  custom:true,patId:e.id,role:e.role,inset:e.inset});
    }
    return routed.concat(specs).sort((a,b)=>a.mx-b.mx);
  }
  for(const e of integratedMountEntries(P)){
    const mx=clamp(e.x,R+0.6,L-R-0.6);
    const uFrame=frameOutboard?uMax:0;
    const localH=matAt(mx);
    // per-bolt height when this row has one, otherwise the global default.
    // The clamp below was already per bolt (localH varies along a tapered
    // rail) -- it just had nothing but a single global value to clamp.
    // Bolt height is measured from the FLAT face either way; with the taper
    // underneath that face is the top one, so the height runs downward from
    // it and the arithmetic mirrors with it.
    const want=(e.h==null)?(+P.intBoltHeight||0):e.h;
    const vTopHere=topVAt(mx), vBot=vTopHere-localH;
    const vc=flipped ? clamp(vTopHere-want, vBot+r+0.8, Math.max(vBot+r+0.8,vTopHere-r-0.8))
                     : clamp(want, r+0.8, Math.max(r+0.8,localH-r-0.8));
    const fitsWall = localH >= 2*r+1.6-1e-6 && want <= localH-r-0.8+1e-6;
    specs.push({mx,vc,r,R,hasHead,seat,frameOutboard,uFrame,localH,fitsWall,
                hFace:flipped?(vTopHere-vc):vc,want,custom:e.h!=null});
  }
  return specs;
}
function strapSlotSpecs(P,uMax){
  if(!P.strapSlotsEnabled) return [];
  const L=P.sliderLength;
  const len=clamp(+P.strapSlotLength||20,3,L-2), wid=clamp(+P.strapSlotWidth||3,0.8,uMax-1);
  const inset=clamp(+P.strapSlotInset||3.5,wid/2+0.6,uMax-wid/2-0.6);
  const count=clamp((+P.strapCount|0)||1,1,4);
  const spacing=Math.max(len+2,+P.strapSpacing||0);
  const cx0=L/2+(+P.strapOffsetX||0);
  const us=[];
  const lay=P.strapLayout||'pair';
  if(lay==='pair'||lay==='inboard') us.push(inset);
  if(lay==='pair'||lay==='outboard') us.push(uMax-inset);
  if(lay==='center') us.push(uMax/2);
  const out=[];
  for(let k=0;k<count;k++){
    const cx=clamp(cx0+(k-(count-1)/2)*spacing, len/2+1, L-len/2-1);
    // v0.50.0: along a two-angle edge the outboard slot keeps its inset from the edge at the slot's narrow end
    const cut=P._twoAngle?uMax-Math.min(bodyFootprintAt(P,cx-len/2,uMax)[1],bodyFootprintAt(P,cx+len/2,uMax)[1]):0;
    for(const u of us) out.push({cx,cu:cut&&u===uMax-inset?Math.max(wid/2+0.6,u-cut):cut&&lay==='center'?u-cut/2:u,len,wid});
  }
  return out;
}
/* thickness bump along x at each integrated bolt (0..1) */
/* Pad profile along x for one bolt, 0..1 at distance d from its center.
   intPadShape:
     smooth  -- short flat top around the head, long S-curve blend (original)
     plateau -- long flat top, short smooth ramps at each end
     linear  -- straight-line ramp to a point (triangular pad)
     dome    -- circular arc (full at center, steep at the ends)
     step    -- nearly square block with ~1mm ramps */
function padShapeFactor(shape,d,half,headR){
  if(d>=half) return 0;
  const t=1-d/half; // 1 at center, 0 at the pad's end
  switch(shape){
    case 'plateau': { const core=half*0.72; if(d<=core) return 1; return easeSharp(1-(d-core)/Math.max(1e-6,half-core),0.8); }
    case 'linear': return t;
    case 'dome': return Math.sqrt(Math.max(0,1-(d/half)*(d/half)));
    case 'step': { const ramp=Math.min(1.2,half*0.3); if(d<=half-ramp) return 1; return easeSharp((half-d)/ramp,1); }
    default: {
      const core=Math.min(half*0.45,Math.max(1,headR+1.5));
      if(d<=core) return 1; return easeSharp(1-(d-core)/Math.max(1e-6,half-core),0.5);
    }
  }
}
/* intPadBlend: 'merge' -- overlapping pads fuse at the pad height (max);
   'add' -- overlapping pads stack (sum, capped at 3x the boost) */
/* v0.3.4 Long blend (intPadShape:'long'): ONE envelope for the whole bolt
   group -- full height from the first bolt to the last (plus the head core),
   then a long C2 smootherstep ramp toward each tip. Pad ramp (intPadRamp):
   'auto' (or blank) = all the room to that tip (the gentlest slope there is);
   a number = that length in mm, never past the tip. */
function longPadRampLen(P,room){
  const v=P.intPadRamp;
  const auto=(v==null||v===''||v==='auto'||!isFinite(+v));
  const want=auto?room:Math.max(0.5,+v);
  return Math.max(0.5,Math.min(want,Math.max(0.5,room)));
}
function longPadEnvelope(P,x){
  const xs=integratedMountPositions(P); if(!xs.length) return 0;
  const L=P.sliderLength, headR=(+P.intHeadDia||6)/2, core=Math.max(1,headR+1.5);
  const a=clamp(xs[0]-core,0,L), b=clamp(xs[xs.length-1]+core,0,L);
  if(x>=a&&x<=b) return 1;
  if(x<a){ const r=longPadRampLen(P,a); return smootherstep(1-(a-x)/r); }
  const r=longPadRampLen(P,L-b); return smootherstep(1-(x-b)/r);
}
function integratedPadFactor(P,x){
  if(!integratedMountActive(P)) return 0;
  const boost=+P.intPadBoost||0; if(boost<=0) return 0;
  if(P.intPadShape==='long') return longPadEnvelope(P,x);
  const half=Math.max(2,(+P.intPadLength||30)/2);
  const headR=(+P.intHeadDia||6)/2, shape=P.intPadShape||'smooth';
  const add=P.intPadBlend==='add';
  let acc=0;
  for(const mx of integratedMountPositions(P)){
    const f=padShapeFactor(shape,Math.abs(x-mx),half,headR);
    acc = add ? acc+f : Math.max(acc,f);
  }
  return add ? Math.min(acc,3) : acc;
}
/* extra loft stations so pad ramps resolve as curves */
function padBreakpoints(P){
  if(!integratedMountActive(P) || !((+P.intPadBoost||0)>0)) return [];
  const L=P.sliderLength, half=Math.max(2,(+P.intPadLength||30)/2), xs=[];
  const n=Math.min(120,Math.max(8,Math.ceil(2*half/1.5)));
  for(const mx of integratedMountPositions(P)) for(let i=0;i<=n;i++){ const x=mx-half+2*half*i/n; if(x>0&&x<L) xs.push(x); }
  if(P.intPadShape==='step'){ const r=Math.min(1.2,half*0.3); for(const mx of integratedMountPositions(P)) for(const sg of [-1,1]) for(let i=0;i<=6;i++){ const x=mx+sg*(half-r*i/6); if(x>0&&x<L) xs.push(x); } }
  if(P.intPadShape==='long'){
    // the envelope's own ramps are long and smooth: a station every ~1.5 mm
    // over each ramp and the plateau edges resolves them without facets
    const ps=integratedMountPositions(P); if(ps.length){
      const headR=(+P.intHeadDia||6)/2, core=Math.max(1,headR+1.5);
      const a=clamp(ps[0]-core,0,L), b=clamp(ps[ps.length-1]+core,0,L);
      const ra=longPadRampLen(P,a), rb=longPadRampLen(P,L-b);
      for(const [s0,s1] of [[a-ra,a],[b,b+rb]]){ const n=Math.min(160,Math.max(4,Math.ceil((s1-s0)/1.5))); for(let i=0;i<=n;i++){ const x=s0+(s1-s0)*i/n; if(x>0&&x<L) xs.push(x); } }
    }
  }
  return xs;
}

/* ============================================================
   BODY FITMENT SHAPING (plan view -- looking at the flat face)
   Curved cuts along the inboard or outboard edge to clear a body's
   inner fenders, rocker lips, body mounts etc., plus rounded plan corners.
     fitCuts: [{edge:'inboard'|'outboard', shape:'arc'|'notch'|'rampIn'|'rampOut',
                start, end, depth, radius, type:'through'|'relief', reliefDepth}]
   'through' cuts move the edge itself (every loft station samples only
   the remaining width, so edges stay smooth curves and the body stays a
   plain loft). 'relief' cuts only pocket reliefDepth down from the flat
   face, as convex cutters through the same boolean pass as the bolts.
   ============================================================ */
function normFitCut(c,L,uMax){
  const a=clamp(+c.start||0,0,L), b=clamp(+c.end||0,0,L);
  return {edge:c.edge==='outboard'?'outboard':'inboard', shape:['arc','notch','rampIn','rampOut'].includes(c.shape)?c.shape:'arc',
    s:Math.min(a,b), e:Math.max(a,b), depth:clamp(+c.depth||0,0,uMax), radius:Math.max(0.3,+c.radius||0),
    type:c.type==='relief'?'relief':'through', reliefDepth:Math.max(0.2,+c.reliefDepth||0)};
}
function fitCutsFor(P,uMax){
  const L=P.sliderLength;
  return (P.fitCuts||[]).map(c=>normFitCut(c,L,uMax)).filter(c=>c.e-c.s>0.5&&c.depth>0.05);
}
const easeCos=t=>{ t=clamp(t,0,1); return (1-Math.cos(Math.PI*t))/2; };
/* how far a cut eats into the width at x (0 outside the cut) */
function fitCutDepthAt(c,x){
  const L=c.e-c.s, d=c.depth;
  if(c.shape==='arc'){
    if(x<=c.s||x>=c.e) return 0;
    const R=(L*L/4+d*d)/(2*d), m=(c.s+c.e)/2;
    return Math.max(0,Math.sqrt(Math.max(0,R*R-(x-m)*(x-m)))-(R-d));
  }
  const rt=Math.min(c.radius,Math.max(0.3,L/2));
  if(c.shape==='notch'){
    if(x<=c.s||x>=c.e) return 0;
    const t=Math.min(x-c.s,c.e-x);
    return t>=rt ? d : d*easeCos(t/rt);
  }
  if(c.shape==='rampIn'){ // deepest at the end, smooth return after it
    if(x<=c.s) return 0;
    if(x<=c.e) return d*(x-c.s)/Math.max(1e-6,L);
    return x<c.e+c.radius ? d*(1-easeCos((x-c.e)/c.radius)) : 0;
  }
  // rampOut: deepest at the start, smooth lead-in before it
  if(x>=c.e) return 0;
  if(x>=c.s) return d*(c.e-x)/Math.max(1e-6,L);
  return x>c.s-c.radius ? d*easeCos(1-(c.s-x)/c.radius) : 0;
}
function planCornerRadii(P){
  return {fi:Math.max(0,+P.planCornerFrontInboard||0), fo:Math.max(0,+P.planCornerFrontOutboard||0),
          ri:Math.max(0,+P.planCornerRearInboard||0), ro:Math.max(0,+P.planCornerRearOutboard||0)};
}
function planShapingActive(P,uMax){
  const pc=planCornerRadii(P);
  return (pc.fi||pc.fo||pc.ri||pc.ro)>0 || fitCutsFor(P,uMax==null?P.sliderWidth:uMax).some(c=>c.type==='through');
}
/* v0.52.0: with the two-angle edge, an inboard Through cut keeps clear of the frame hardware: the edge stays whole beside each
   frame screw (the whole tab with Match skid, whose tab is one piece) and the standoff tab is left out where the edge is cut.
   Returns { lands:[[a,b]] kept whole, tabs:[[a,b]] pieces of standoff tab } or null when no such cut is there. */
const LAND_WALL=3.5;
function inboardLands(P,uMax){
  if(!P._twoAngle||(P.wallPosition==='outboard'&&!integratedMountActive(P))||!(P.fitCuts||[]).some(c=>c.edge==='inboard'&&c.type!=='relief')) return null;
  const key=[P.fitCuts,P.intMountPositions,P.tabMountPositions,P.mountPositions,P._tabSpan,P.wallPosition,P.frameMountStyle,P.mountTabEnabled,P.sliderLength,uMax], m=P.__lands;
  if(m&&m.key.every((k,i)=>k===key[i])) return m.val;
  const L=P.sliderLength, val={lands:[],tabs:null}, integ=integratedMountActive(P);
  const keep=(x,h)=>val.lands.push([x-h,x+h]);
  if(integ){ if(P.intFrameSide!=='outboard'){ const h=Math.max(+P.intBoltDia||0,+P.intHeadDia||0)/2+Math.max(0,+P.intPocketChamfer||0)+LAND_WALL; for(const x of integratedMountPositions(P)) keep(x,h); } }
  else if(P.mountTabEnabled){
    const [a,b]=mountTabSpan(P);
    if(P._tabSpan) val.lands.push([a-1,b+1]);
    else {
      const h=Math.max(+P.mountHoleDia||0,P.insertMode?+P.insertHoleDia||0:0,P.tabCounterboreEnabled?+P.tabCounterboreDiameter||0:0,P.tabMountStyle!=='through'?+P.bossOD||0:0)/2+LAND_WALL, xs=tabMountPositionsFor(P,P.mountPositions||[],a,b);
      for(const x of xs) keep(x,h);
      const cuts=fitCutsFor(P,uMax).filter(c=>c.edge==='inboard'&&c.type==='through'), cutAt=x=>cuts.some(c=>fitCutDepthAt(c,x)>0.05)&&!val.lands.some(l=>x>=l[0]&&x<=l[1]);
      let from=null; val.tabs=[];
      const n=Math.max(1,Math.ceil((b-a)/0.5));
      for(let i=0;i<=n+1;i++){ const x=a+(b-a)*i/n, on=i<=n&&!cutAt(x); if(on&&from==null) from=x; if(!on&&from!=null){ val.tabs.push([from,a+(b-a)*(i-1)/n]); from=null; } }
      const holds=t=>xs.some(x=>x>=t[0]-1e-6&&x<=t[1]+1e-6);
      if(val.tabs.length<2) val.tabs=val.tabs.length&&val.tabs[0][0]<=a&&val.tabs[0][1]>=b-1e-9?null:val.tabs; // not cut anywhere: one tab, as without the cut
      if(val.tabs) val.tabs=val.tabs.filter(t=>t[1]-t[0]>=2&&(holds(t)||!xs.length)); // a piece with no screw holds nothing
    }
  }
  val.lands=val.lands.map(l=>[Math.max(0,l[0]),Math.min(L,l[1])]).filter(l=>l[1]>l[0]);
  try{ Object.defineProperty(P,'__lands',{value:{key,val},enumerable:false,configurable:true,writable:true}); }catch(e){}
  return val;
}
/* 0 on a kept piece of edge, rising to 1 over the cut's own corner radius */
const landRamp=c=>Math.max(2,+c.radius||0);
function landFactor(lands,x,r){
  let f=1; for(const [a,b] of lands){ const d=x<a?a-x:x>b?x-b:0; if(d<r) f=Math.min(f,easeCos(d/r)); }
  return f;
}
function bodyFootprintAt(P,x,uMax){
  if(!(P.fitCuts&&P.fitCuts.length) && !(P.planCornerFrontInboard>0||P.planCornerFrontOutboard>0||P.planCornerRearInboard>0||P.planCornerRearOutboard>0)) return [0,uMax];
  const L=P.sliderLength;
  let lo=0, hi=0;
  const keep=inboardLands(P,uMax);
  for(const c of fitCutsFor(P,uMax)){
    if(c.type!=='through') continue;
    let d=fitCutDepthAt(c,x);
    if(keep&&d>0&&c.edge==='inboard') d*=landFactor(keep.lands,x,landRamp(c));
    if(c.edge==='inboard') lo=Math.max(lo,d); else hi=Math.max(hi,d);
  }
  const pc=planCornerRadii(P), half=uMax/2;
  const corner=(r,dx)=>{ r=Math.min(r,half,L/2); return (r>0&&dx<r) ? r-Math.sqrt(Math.max(0,r*r-(r-dx)*(r-dx))) : 0; };
  lo=Math.max(lo,corner(pc.fi,x),corner(pc.ri,L-x));
  hi=Math.max(hi,corner(pc.fo,x),corner(pc.ro,L-x));
  const minW=Math.min(1.5,uMax*0.5);
  if(lo+hi>uMax-minW){ const k=(uMax-minW)/(lo+hi); lo*=k; hi*=k; }
  if(lo===0&&hi===0) return [0,uMax];
  return [lo,uMax-hi];
}
function fitBreakpoints(P,uMax){
  const L=P.sliderLength, xs=[], keep=inboardLands(P,uMax);
  for(const c of fitCutsFor(P,uMax)){
    if(c.type!=='through') continue;
    let a=c.s, b=c.e;
    if(c.shape==='rampIn') b=Math.min(L,c.e+c.radius);
    if(c.shape==='rampOut') a=Math.max(0,c.s-c.radius);
    const n=Math.min(240,Math.max(8,Math.ceil((b-a)/0.6)));
    for(let i=0;i<=n;i++) xs.push(a+(b-a)*i/n);
    if(c.shape==='notch'){ const rt=Math.min(c.radius,(c.e-c.s)/2); for(let i=1;i<10;i++){ xs.push(c.s+rt*i/10, c.e-rt*i/10); } }
    if(c.shape==='rampIn'||c.shape==='rampOut'){ const x0=c.shape==='rampIn'?c.e:c.s-c.radius; for(let i=0;i<=10;i++) xs.push(x0+c.radius*i/10); }
    if(keep&&c.edge==='inboard') for(const l of keep.lands) for(let i=0;i<=8;i++){ const d=landRamp(c)*i/8; xs.push(l[0]-d,l[1]+d); }
  }
  const pc=planCornerRadii(P);
  const zone=(r,front)=>{ r=Math.min(r,uMax/2,L/2); if(!(r>0)) return; for(let i=0;i<=16;i++){ const dx=r*(1-Math.cos(Math.PI/2*i/16)); xs.push(front?dx:L-dx); } };
  zone(Math.max(pc.fi,pc.fo),true); zone(Math.max(pc.ri,pc.ro),false);
  return xs.filter(x=>x>=0&&x<=L);
}
/* convex relief-pocket cutters (partial depth from the flat face). Arc is
   exact (a big disk); notch = rounded rectangle; ramps = triangles. */
function reliefFoot(c,uMax){
  const inb=c.edge==='inboard', sgn=inb?1:-1, edgeU=inb?0:uMax, outU=edgeU-sgn*1.5;
  let foot;
  const L=c.e-c.s;
  if(c.shape==='arc'){
    const R=(L*L/4+c.depth*c.depth)/(2*c.depth), m=(c.s+c.e)/2, cu=edgeU+sgn*(c.depth-R);
    const N=64; foot=[]; for(let i=0;i<N;i++){ const t=TAU*(i+0.5)/N; foot.push([m+R*Math.cos(t),cu+R*Math.sin(t)]); }
  } else if(c.shape==='notch'){
    const x0=c.s, x1=c.e, uA=outU, uB=edgeU+sgn*c.depth;
    const uLo=Math.min(uA,uB), uHi=Math.max(uA,uB), rr=Math.max(0.2,Math.min(c.radius,L/2-0.05,(uHi-uLo)/2-0.05));
    foot=[]; const arc=(cx,cu,a0)=>{ for(let i=0;i<=6;i++){ const t=a0+Math.PI/2*i/6; foot.push([cx+rr*Math.cos(t),cu+rr*Math.sin(t)]); } };
    arc(x1-rr,uHi-rr,0); arc(x0+rr,uHi-rr,Math.PI/2); arc(x0+rr,uLo+rr,Math.PI); arc(x1-rr,uLo+rr,1.5*Math.PI);
  } else if(c.shape==='rampIn'){
    foot=[[c.s,outU],[c.e,outU],[c.e,edgeU+sgn*c.depth]];
  } else {
    foot=[[c.s,outU],[c.e,outU],[c.s,edgeU+sgn*c.depth]];
  }
  return foot;
}
function fitReliefCutters(P,uMax){
  const out=[];
  for(const c of fitCutsFor(P,uMax)){
    if(c.type!=='relief') continue;
    const foot=reliefFoot(c,uMax);
    const xs=foot.map(p=>p[0]);
    // a relief pocket is measured down from the flat face, same as the lip
    const vT=bodyFlipped(P)?bodyTopPlane(P,uMax):null;
    out.push({x0:Math.min(...xs),x1:Math.max(...xs),
      solids:[(vT==null)?cutterPrismV(foot,-1,c.reliefDepth):cutterPrismV(foot,vT-c.reliefDepth,vT+1)]});
  }
  return out;
}


/* ---- v0.40.0 Pockets (Slider_Underside_and_Drag_Spec.md part C), off by default ----
   Pockets open in the FLAT face, so nothing on the rock side can catch. Each is a rounded box with a level floor, `pocketSkin`
   short of the rock face at its thinnest spot, and keeps clear of everything bolted, bored or bonded on: those places are read
   from the parts themselves (`keep`: boxes in x, u). The files lie on the frame-side face unless the flat face is already
   down, so the walls that have to bridge run along x there and across the width otherwise: 14 mm at most. */
const POCKET_BRIDGE=14, POCKET_MIN_DEEP=2;
function printsFlatDown(P){
  const tab=P.frameMountStyle==='skid'||!!P._tabBuild||(P.mountTabEnabled&&!integratedMountActive(P)), down=P.lipEnabled&&P.lipDir==='down';
  if(tab||P.endWallOn||P.endTabOn||(P.lipEnabled&&!down)) return false; // something stands on the flat face
  if(!bodyFlipped(P)) return true;
  return !!down&&!(P.bodyMountHolesEnabled!==false&&(P.mountPositions||[]).length&&P.mountStyle!=='through'); // turned over only for a down lip
}
function pocketNumbers(P){
  const n=(v,d,lo,hi)=>clamp(v===''||v==null||!isFinite(+v)?d:+v,lo,hi);
  return {skin:n(P.pocketSkin,3,2,10),rib:n(P.pocketRib,2.4,1.2,10),border:n(P.pocketBorder,6,3,20),cell:n(P.pocketCell,30,8,60),infill:n(P.pocketInfill,15,0,100)/100};
}
/* the plan boxes {x0,x1,u0,u1} taken by the holes, slots and reliefs cut into the body */
function bodyKeepOuts(P,uMax,holeCu,holeR,mounts){
  const k=[], flare=Math.max(0,+P.intPocketChamfer||0);
  for(const b of integratedBoltSpecs(P,uMax)){ const r=b.hasHead?b.R+flare:b.R; k.push({x0:b.mx-r,x1:b.mx+r,u0:-1,u1:uMax+1}); }
  for(const q of strapSlotSpecs(P,uMax)) k.push({x0:q.cx-q.len/2,x1:q.cx+q.len/2,u0:q.cu-q.wid/2,u1:q.cu+q.wid/2});
  for(const c of fitReliefCutters(P,uMax)){ let a=Infinity,b=-Infinity; for(const pl of c.solids[0]) for(const v of pl.v){ a=Math.min(a,v[1]); b=Math.max(b,v[1]); } k.push({x0:c.x0,x1:c.x1,u0:a,u1:b}); }
  if(holeCu!=null) for(const mx of mounts){ const r=P.counterboreEnabled?Math.max(holeR,P.counterboreDiameter/2):holeR; k.push({x0:mx-r,x1:mx+r,u0:holeCu-r,u1:holeCu+r}); }
  return k;
}
/* the same for what is bonded on (tab, gussets, lip, end wall, bosses): the plan boxes of its triangles, u mapped to the body that reach the flat face */
function addOnKeepOuts(P,tris,uMax){
  const k=[], vT=bodyFlipped(P)?bodyTopPlane(P,uMax):null, L=P.sliderLength, seen=new Set();
  for(let i=0;i<tris.length;i+=9){
    const xs=[tris[i],tris[i+3],tris[i+6]], us=[tris[i+1],tris[i+4],tris[i+7]], ss=[tris[i+2],tris[i+5],tris[i+8]].map(v=>vT==null?v:vT-v);
    const b={x0:Math.min(...xs),x1:Math.max(...xs),u0:Math.min(...us),u1:Math.max(...us)};
    if(b.u1<0||b.u0>uMax||b.x1<0||b.x0>L) continue;
    if(Math.max(...ss)<-0.5) continue;
    const key=[b.x0,b.x1,b.u0,b.u1].map(q=>Math.round(q*10)).join(); if(!seen.has(key)){ seen.add(key); k.push(b); }
  }
  return k;
}
/* profAt(x): the section as lofted, with its chamfer and rounded ends */
function pocketCells(P,uMax,keep,profAt){
  const N=pocketNumbers(P), L=P.sliderLength, flat=printsFlatDown(P), maxU=flat?POCKET_BRIDGE:N.cell, maxX=flat?N.cell:POCKET_BRIDGE, minU=5, minX=6;
  const feet=new Map(), nx=Math.floor(L), vT=bodyFlipped(P)?bodyTopPlane(P,uMax):null, polys=[], thk=new Map();
  const T=(x,u)=>{ const q=x+'_'+Math.round(u*1000); let t=thk.get(q); if(t==null){ const c=verticalSpanAt(polys[x]||(polys[x]=profAt(x)),u); t=c.length<2?0:vT==null?c[c.length-1]:vT-c[0]; thk.set(q,t); } return t; };
  // the outline's narrowest within a border's length either way, so an edge cut's end walls keep the border too
  const foot=x=>{ let f=feet.get(x); if(!f){ f=[0,uMax]; for(let d=-N.border;d<=N.border;d+=0.5){ const h=bodyFootprintAt(P,clamp(x+d,0,L),uMax); f=[Math.max(f[0],h[0]),Math.min(f[1],h[1])]; } feet.set(x,f); } return f; };
  const over=(k,a,b)=>k.u1+N.rib>a&&k.u0-N.rib<b;
  const row=(ua,ub)=>{ // one row of cells between ua and ub: where it is thick and clear enough, split to size
    const ks=keep.filter(k=>over(k,ua,ub)), us=[0,0.25,0.5,0.75,1].map(q=>ua+(ub-ua)*q), room=new Array(nx+1).fill(-1), out=[];
    for(let x=Math.ceil(N.border);x<=L-N.border;x++){ const f=foot(x); if(f[0]+N.border>ua+1e-6&&f[0]>0||f[1]-N.border<ub-1e-6&&f[1]<uMax) continue; let m=Infinity; for(const u of us) m=Math.min(m,T(x,u)); room[x]=m-N.skin; }
    for(const k of ks) for(let x=Math.max(0,Math.floor(k.x0-N.rib)+(Number.isInteger(k.x0-N.rib)?1:1));x<k.x1+N.rib&&x<=nx;x++) room[x]=-1;
    for(let a=0;a<=nx;a++){ if(room[a]<POCKET_MIN_DEEP) continue; let b=a; while(b<nx&&room[b+1]>=POCKET_MIN_DEEP) b++;
      const len=b-a, n=Math.max(1,Math.ceil((len+N.rib)/(maxX+N.rib))), c=(len-(n-1)*N.rib)/n;
      if(c>=minX) for(let i=0;i<n;i++){ const x0=a+i*(c+N.rib), x1=x0+c; let d=Infinity; for(let x=Math.floor(x0);x<=Math.ceil(x1);x++) d=Math.min(d,room[clamp(x,a,b)]); out.push({x0,x1,u0:ua,u1:ub,deep:Math.floor(d*20)/20}); }
      a=b; }
    return out; };
  let best={cells:[],score:0};
  for(let in0=N.border;in0<=N.border+10;in0+=1) for(let n0=Math.max(1,Math.ceil((uMax-N.border-in0+N.rib)/(maxU+N.rib)-1e-9)),n=n0;n<n0+3;n++){
    const w=(uMax-N.border-in0-(n-1)*N.rib)/n; if(w<minU||w>maxU+1e-9) continue;
    let cells=[]; for(let i=0;i<n;i++) cells=cells.concat(row(in0+i*(w+N.rib),in0+i*(w+N.rib)+w));
    const g=pocketWeight(cells,0.4,flat); if(g.saved>best.score+1e-6) best={cells,score:g.saved};
  }
  return best.cells;
}
/* An estimate of what pockets do to the plastic used, in mm³: they leave out infill and one skin, and add walls and a floor.
   1.2 mm walls; 1 mm floors and lids when the flat face is on the bed. even = the infill above which they save. */
function pocketWeight(cells,f,flat){
  const w=1.2, t=flat?1:w; let vol=0,open=0,wall=0;
  for(const c of cells){ const a=c.x1-c.x0, b=c.u1-c.u0; vol+=a*b*c.deep; open+=a*b*t; wall+=2*(a+b)*c.deep*w; }
  const saved=q=>open+q*Math.max(0,vol-open)-(1-q)*(wall+open), d=saved(1)-saved(0);
  return {vol,saved:saved(f),even:d>0?clamp(-saved(0)/d,0,1):1};
}
function pocketCutters(P,uMax,cells){
  const vT=bodyFlipped(P)?bodyTopPlane(P,uMax):null;
  return cells.map(c=>{ const r=Math.min(2,(c.x1-c.x0)/3,(c.u1-c.u0)/3), foot=[];
    [[c.x1-r,c.u1-r,0],[c.x0+r,c.u1-r,1],[c.x0+r,c.u0+r,2],[c.x1-r,c.u0+r,3]].forEach(([cx,cu,q])=>{ for(let i=0;i<=4;i++){ const t=Math.PI/2*(q+i/4); foot.push([cx+r*Math.cos(t),cu+r*Math.sin(t)]); } });
    return {x0:c.x0,x1:c.x1,solids:[vT==null?cutterPrismV(foot,-1,c.deep):cutterPrismV(foot,vT-c.deep,vT+1)]}; });
}
/* tolerance vertex welder with a numeric spatial hash: returns id for p,
   reusing any existing vertex within q on every axis */
function makeWelder(q,verts){
  const map=new Map();
  const hk=(i,j,k)=>((i*73856093)^(j*19349663)^(k*83492791));
  return (p)=>{
    const bx=Math.round(p[0]/q), by=Math.round(p[1]/q), bz=Math.round(p[2]/q);
    const own=map.get(hk(bx,by,bz));
    if(own) for(const id of own){ const v=verts[id]; if(Math.abs(v[0]-p[0])<=q&&Math.abs(v[1]-p[1])<=q&&Math.abs(v[2]-p[2])<=q) return id; }
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      if(!dx&&!dy&&!dz) continue;
      const arr=map.get(hk(bx+dx,by+dy,bz+dz)); if(!arr) continue;
      for(const id of arr){ const v=verts[id]; if(Math.abs(v[0]-p[0])<=q&&Math.abs(v[1]-p[1])<=q&&Math.abs(v[2]-p[2])<=q) return id; }
    }
    const id=verts.length; verts.push([p[0],p[1],p[2]]);
    const k=hk(bx,by,bz); let arr=map.get(k); if(!arr){arr=[];map.set(k,arr);} arr.push(id);
    return id;
  };
}
/* ---- welding + T-junction repair + triangulation --------------------
   Turns a mixed list of convex polygons (plain loft triangles plus BSP
   output) into a clean triangle soup whose every edge is shared by
   exactly two faces: coincident vertices are welded, any vertex lying on
   another polygon's edge is inserted into that edge, and each polygon is
   ear-clipped without ever creating zero-area slivers. */
function repairAndTriangulate(polys,out){
  // weld radius: well above boolean round-off (so sub-micron slivers from
  // planes grazing a vertex collapse away) and far below any real feature
  const q=1e-4;
  const verts=[];
  const vid=makeWelder(q,verts);
  let loops=[];
  for(const pl of polys){
    const ids=[];
    for(const v of pl.v){ const id=vid(v); if(!ids.length||ids[ids.length-1]!==id) ids.push(id); }
    while(ids.length>1&&ids[0]===ids[ids.length-1]) ids.pop();
    if(ids.length>=3) loops.push({ids,n:pl.p.n});
  }
  // spatial grid for on-edge vertex lookup
  const cs=0.75, grid=new Map();
  const gk=(i,j,k)=>((i*73856093)^(j*19349663)^(k*83492791));
  verts.forEach((v,id)=>{ const k=gk(Math.floor(v[0]/cs),Math.floor(v[1]/cs),Math.floor(v[2]/cs)); let a=grid.get(k); if(!a){a=[];grid.set(k,a);} a.push(id); });
  const tol=2e-4;
  const onEdge=(a,b)=>{
    const A=verts[a], B=verts[b];
    const dx=B[0]-A[0], dy=B[1]-A[1], dz=B[2]-A[2], L2=dx*dx+dy*dy+dz*dz;
    if(L2<1e-12) return [];
    const i0=Math.floor((Math.min(A[0],B[0])-tol)/cs), i1=Math.floor((Math.max(A[0],B[0])+tol)/cs);
    const j0=Math.floor((Math.min(A[1],B[1])-tol)/cs), j1=Math.floor((Math.max(A[1],B[1])+tol)/cs);
    const k0=Math.floor((Math.min(A[2],B[2])-tol)/cs), k1=Math.floor((Math.max(A[2],B[2])+tol)/cs);
    const hits=[];
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)for(let k=k0;k<=k1;k++){
      const cell=grid.get(gk(i,j,k)); if(!cell) continue;
      for(const id of cell){
        if(id===a||id===b) continue;
        { const P0=verts[id]; if(Math.floor(P0[0]/cs)!==i||Math.floor(P0[1]/cs)!==j||Math.floor(P0[2]/cs)!==k) continue; }
        const P=verts[id];
        const t=((P[0]-A[0])*dx+(P[1]-A[1])*dy+(P[2]-A[2])*dz)/L2;
        if(t<=1e-7||t>=1-1e-7) continue;
        const ex=A[0]+dx*t-P[0], ey=A[1]+dy*t-P[1], ez=A[2]+dz*t-P[2];
        if(ex*ex+ey*ey+ez*ez<=tol*tol) hits.push([t,id]);
      }
    }
    hits.sort((p,q2)=>p[0]-q2[0]);
    return hits.map(h=>h[1]);
  };
  for(const lp of loops){
    const ids=lp.ids, nids=[];
    for(let i=0;i<ids.length;i++){ const a=ids[i], b=ids[(i+1)%ids.length]; nids.push(a); for(const m of onEdge(a,b)) if(nids[nids.length-1]!==m) nids.push(m); }
    lp.ids=nids;
  }
  const push=(a,b,c)=>{ const A=verts[a],B=verts[b],C=verts[c]; out.push(A[0],A[1],A[2],B[0],B[1],B[2],C[0],C[1],C[2]); };
  for(const lp of loops){
    let ids=lp.ids.slice(); const n=lp.n;
    const area=(a,b,c)=>{ const A=verts[a],B=verts[b],C=verts[c];
      const ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2],vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2];
      return ((uy*vz-uz*vy)*n[0]+(uz*vx-ux*vz)*n[1]+(ux*vy-uy*vx)*n[2])/2; };
    let guard=0;
    while(ids.length>3 && guard++<10000){
      // best ear = largest positive area (convex input => always exists)
      let bi=-1, ba=1e-10;
      for(let i=0;i<ids.length;i++){
        const ip=ids[(i-1+ids.length)%ids.length], inx=ids[(i+1)%ids.length];
        const a=area(ip,ids[i],inx);
        if(!(a>ba)) continue;
        // the new diagonal prev->next must not run over another (collinear)
        // vertex, or that vertex would silently drop out of the fan
        let blocked=false;
        for(const o of ids){ if(o===ip||o===inx||o===ids[i]) continue; if(Math.abs(area(ip,o,inx))<1e-9){
          const A=verts[ip],B=verts[inx],O=verts[o];
          const t=((O[0]-A[0])*(B[0]-A[0])+(O[1]-A[1])*(B[1]-A[1])+(O[2]-A[2])*(B[2]-A[2]))/((B[0]-A[0])**2+(B[1]-A[1])**2+(B[2]-A[2])**2);
          if(t>0&&t<1){ blocked=true; break; } } }
        if(!blocked){ ba=a; bi=i; }
      }
      if(bi<0) break;
      push(ids[(bi-1+ids.length)%ids.length],ids[bi],ids[(bi+1)%ids.length]);
      ids.splice(bi,1);
    }
    if(ids.length===3 && area(ids[0],ids[1],ids[2])>1e-10) push(ids[0],ids[1],ids[2]);
  }
}

/* Directed-edge manifold report for a triangle soup (vertices welded at
   1e-4mm): every directed edge must have exactly one reverse partner. */
function manifoldReport(pos){
  const q=1e-4, nv=pos.length/3, id=new Int32Array(nv);
  { let cap=1; while(cap<nv*2) cap<<=1; const slot=new Int32Array(cap).fill(-1), K=new Float64Array(nv*3); let n=0;
    for(let v=0;v<nv;v++){ const x=Math.round(pos[v*3]/q), y=Math.round(pos[v*3+1]/q), z=Math.round(pos[v*3+2]/q);
      let h=(Math.imul(x|0,73856093)^Math.imul(y|0,19349663)^Math.imul(z|0,83492791))&(cap-1);
      for(;;){ const s=slot[h]; if(s<0){ slot[h]=n; K[n*3]=x; K[n*3+1]=y; K[n*3+2]=z; id[v]=n++; break; }
        if(K[s*3]===x&&K[s*3+1]===y&&K[s*3+2]===z){ id[v]=s; break; } h=(h+1)&(cap-1); } } }
  const edges=new Map(); let tris=0, degenerate=0; const M=67108864;
  for(let v=0;v<nv;v+=3){
    const a=id[v], b=id[v+1], c=id[v+2];
    if(a===b||b===c||a===c){ degenerate++; continue; }
    tris++;
    for(const d of [a*M+b,b*M+c,c*M+a]) edges.set(d,(edges.get(d)||0)+1);
  }
  let unpaired=0, dup=0;
  for(const [d,c] of edges){ if(c>1) dup++; const b=d%M, a=(d-b)/M; if((edges.get(b*M+a)||0)!==c) unpaired++; }
  return {tris,degenerate,unpaired,dup,ok:unpaired===0&&dup===0};
}

/* ---- convex-cutter boolean against a heightfield body ----------------
   The full BSP subtract above fragments a finely-lofted curved surface
   badly (every little top-surface triangle's plane slices every other
   polygon), so the body builder uses a much tighter special case instead:
     - every cutter is a CONVEX solid (a bore, a head pocket, a slot), so
       "is this piece inside the cutter" is just a walk through its face
       planes, splitting only polygons that genuinely cross it;
     - the body inside a patch is a heightfield between a bottom and a top
       triangulated surface over the (x,u) rectangle, so "is this cutter
       piece inside the body" is a clip against the one or two surface
       triangles whose (x,u) footprint it overlaps.
   Result surface = body faces outside every cutter + cutter faces inside
   the body and outside every other cutter (flipped). */
function convexCutter(polys){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
  for(const pl of polys) for(const v of pl.v){ if(v[0]<x0)x0=v[0]; if(v[0]>x1)x1=v[0]; if(v[1]<y0)y0=v[1]; if(v[1]>y1)y1=v[1]; if(v[2]<z0)z0=v[2]; if(v[2]>z1)z1=v[2]; }
  return {polys, planes:polys.map(p=>p.p), bb:[x0,x1,y0,y1,z0,z1]};
}
function polyBBox(pl){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
  for(const v of pl.v){ if(v[0]<x0)x0=v[0]; if(v[0]>x1)x1=v[0]; if(v[1]<y0)y0=v[1]; if(v[1]>y1)y1=v[1]; if(v[2]<z0)z0=v[2]; if(v[2]>z1)z1=v[2]; }
  return [x0,x1,y0,y1,z0,z1];
}
function clipOutsideConvex(poly,cut){
  const b=polyBBox(poly), c=cut.bb, e=1e-6;
  if(b[1]<c[0]-e||b[0]>c[1]+e||b[3]<c[2]-e||b[2]>c[3]+e||b[5]<c[4]-e||b[4]>c[5]+e) return [poly];
  // entirely in front of any one face plane -> untouched
  for(const pl of cut.planes){
    let allFront=true;
    for(const v of poly.v){ if(pl.n[0]*v[0]+pl.n[1]*v[1]+pl.n[2]*v[2]-pl.w < CSG_EPS){ allFront=false; break; } }
    if(allFront) return [poly];
  }
  const out=[]; let rem=poly;
  for(const pl of cut.planes){
    const f=[],bk=[];
    csgSplit(pl,rem,f,f,f,bk);
    for(const q of f) out.push(q);
    if(!bk.length) return out;
    rem=bk[0];
  }
  return out; // whatever survived every plane is inside -> removed
}
function heightfieldIndex(tris){
  const cell=1.0, grid=new Map(), items=[];
  let dom=[Infinity,-Infinity,Infinity,-Infinity];
  for(const t of tris){
    const [a,b,c]=t;
    const pl=csgPlane(a,b,c); if(!pl) continue;
    // three inward vertical edge planes
    const edges=[];
    const pts=[a,b,c];
    let okTri=true;
    for(let i=0;i<3;i++){
      const p=pts[i], q=pts[(i+1)%3], r=pts[(i+2)%3];
      let nx=(q[1]-p[1]), ny=-(q[0]-p[0]);
      const L=Math.hypot(nx,ny); if(L<1e-12){ okTri=false; break; }
      nx/=L; ny/=L;
      let w=nx*p[0]+ny*p[1];
      if(nx*r[0]+ny*r[1]-w<0){ nx=-nx; ny=-ny; w=-w; }
      edges.push({n:[nx,ny,0],w});
    }
    if(!okTri) continue;
    const bx0=Math.min(a[0],b[0],c[0]), bx1=Math.max(a[0],b[0],c[0]), bu0=Math.min(a[1],b[1],c[1]), bu1=Math.max(a[1],b[1],c[1]);
    const minV=Math.min(a[2],b[2],c[2]), maxV=Math.max(a[2],b[2],c[2]);
    const id=items.length; items.push({pl,edges,bb:[bx0,bx1,bu0,bu1],minV,maxV});
    dom=[Math.min(dom[0],bx0),Math.max(dom[1],bx1),Math.min(dom[2],bu0),Math.max(dom[3],bu1)];
    for(let i=Math.floor(bx0/cell);i<=Math.floor(bx1/cell);i++) for(let j=Math.floor(bu0/cell);j<=Math.floor(bu1/cell);j++){
      const k=i+','+j; let arr=grid.get(k); if(!arr){arr=[];grid.set(k,arr);} arr.push(id);
    }
  }
  return {cell,grid,items,dom};
}
/* keep the part of poly on the BACK side of the heightfield (the side
   opposite its outward normals: below the top surface / above the bottom) */
function clipHeightfieldBack(poly,H,isTop){
  const b=polyBBox(poly), cell=H.cell, e=1e-6;
  if(b[1]<H.dom[0]-e||b[0]>H.dom[1]+e||b[3]<H.dom[2]-e||b[2]>H.dom[3]+e) return [];
  const ids=new Set();
  const w=H.wide?1e-5:0; // v0.40.0: a wall on a whole mm (give or take rounding) looks at the triangles on both sides of it
  for(let i=Math.floor((b[0]-w)/cell);i<=Math.floor((b[1]+w)/cell);i++) for(let j=Math.floor((b[2]-w)/cell);j<=Math.floor((b[3]+w)/cell);j++){
    const arr=H.grid.get(i+','+j); if(arr) for(const id of arr) ids.add(id);
  }
  if(!ids.size) return [];
  let inDomain = b[0]>=H.dom[0]-e && b[1]<=H.dom[1]+e && b[2]>=H.dom[2]-e && b[3]<=H.dom[3]+e;
  if(inDomain && H.footAt){
    // shaped plan outline: the surface only tiles the true footprint, so
    // the shortcut is valid only where that footprint covers the polygon
    const n=Math.min(60,Math.max(2,Math.ceil((b[1]-b[0])/0.4)));
    for(let i=0;i<=n&&inDomain;i++){ const f=H.footAt(b[0]+(b[1]-b[0])*i/n); if(f[0]>b[2]-0.02||f[1]<b[3]+0.02) inDomain=false; }
  }
  if(inDomain){
    let lim=isTop?Infinity:-Infinity;
    for(const id of ids){ const it=H.items[id]; if(isTop) lim=Math.min(lim,it.minV); else lim=Math.max(lim,it.maxV); }
    if(isTop ? b[5]<=lim-1e-4 : b[4]>=lim+1e-4) {
      // fully on the kept side of every candidate triangle -- but the
      // candidates must actually cover the footprint (they do inside the
      // domain rectangle, which is fully tiled by the surface)
      return [poly];
    }
  }
  const out=[];
  for(const id of ids){
    const it=H.items[id];
    const bb=it.bb;
    if(bb[1]<b[0]-e||bb[0]>b[1]+e||bb[3]<b[2]-e||bb[2]>b[3]+e) continue;
    let rem=poly, dead=false;
    for(const ed of it.edges){
      const f=[],bk=[];
      // inside the triangle's prism = front of the inward edge plane;
      // a piece lying IN the plane goes to whichever side its normal faces
      csgSplit(ed,rem,f,bk,f,bk);
      if(!f.length){ dead=true; break; }
      rem=f[0];
    }
    if(dead) continue;
    const f=[],bk=[];
    csgSplit(it.pl,rem,f,f,f,bk);
    for(const q of bk) out.push(q);
  }
  return out;
}

/* ---- the cut body builder -------------------------------------------
   profAt(x) -> CCW (u,v) cross-section (fillets already folded in);
   baseXs: the normal dense station list;
   cutters: [{x0,x1,solids:[convex polygon sets]}] */
function buildCutBody(profAt,length,baseXs,cutters,out,footAt,wide){
  const margin=1.2;
  const ranges=cutters.map(c=>({a:Math.max(0,c.x0-margin), b:Math.min(length,c.x1+margin), cs:[c]})).sort((p,q2)=>p.a-q2.a);
  const patches=[];
  for(const r of ranges){
    const last=patches[patches.length-1];
    if(last && r.a<=last.b+0.5){ last.b=Math.max(last.b,r.b); last.cs.push(...r.cs); }
    else patches.push({a:r.a,b:r.b,cs:r.cs.slice()});
  }
  for(const p of patches){ if(p.a<0.6) p.a=0; if(p.b>length-0.6) p.b=length; }
  let xs=baseXs.filter(x=>!patches.some(p=>x>p.a+1e-6&&x<p.b-1e-6));
  for(const p of patches){
    xs.push(p.a,p.b);
    const n=Math.max(2,Math.ceil((p.b-p.a)/0.8));
    for(let i=1;i<n;i++) xs.push(p.a+(p.b-p.a)*i/n);
  }
  xs.sort((a,b)=>a-b);
  const d=[xs[0]]; for(let i=1;i<xs.length;i++) if(xs[i]-d[d.length-1]>1e-6) d.push(clamp(xs[i],0,length));
  xs=d;
  const polys=[];
  const plain=[];
  const profs=xs.map(x=>profAt(x));
  for(let i=1;i<xs.length;i++){
    const x0=xs[i-1], x1=xs[i], mid=(x0+x1)/2;
    if(patches.some(p=>mid>p.a&&mid<p.b)) continue;
    loftAxis(profs[i-1],'x',x0,x1,plain,x0<=1e-9,x1>=length-1e-9,profs[i]);
  }
  // the plain loft is already watertight on its own and meets each patch
  // at an untouched station ring, so it goes straight to the output --
  // only the (much smaller) patch geometry needs repair/stitching.
  for(let i=0;i<plain.length;i++) out.push(plain[i]);
  /* v0.52.0: a slanted edge can cross a cutter right on a triangle's border and leave the skin open there; then the patch is
     cut again with the wide search, which looks at the triangles on both sides. A patch that closes the first time keeps its bytes. */
  for(const pt of patches){ let q=cutPatch(pt,!!wide); if(q.open&&!wide){ const q2=cutPatch(pt,true); if(q2.open<q.open) q=q2; } for(let i=0;i<q.tris.length;i++) out.push(q.tris[i]); }
  function cutPatch(pt,wide){
    polys.length=0;
    const tris=[];
    const i0=xs.findIndex(x=>Math.abs(x-pt.a)<1e-6), i1=xs.findIndex(x=>Math.abs(x-pt.b)<1e-6);
    for(let i=i0+1;i<=i1;i++) loftAxis(profs[i-1],'x',xs[i-1],xs[i],tris,i===i0+1,i===i1,profs[i]);
    const body=trisToCsgPolys(tris);
    const topT=[], botT=[];
    for(const pl of body){
      if(pl.p.n[2]>1e-7) topT.push(pl.v); else if(pl.p.n[2]<-1e-7) botT.push(pl.v);
    }
    const Htop=heightfieldIndex(topT), Hbot=heightfieldIndex(botT);
    if(footAt){ Htop.footAt=footAt; Hbot.footAt=footAt; }
    Htop.wide=Hbot.wide=!!wide;
    const solids=[]; for(const c of pt.cs) for(const s of c.solids) solids.push(convexCutter(s));
    // body faces outside every cutter
    for(const pl of body){
      const onA = pt.a>1e-9 && pl.v.every(v=>Math.abs(v[0]-pt.a)<1e-7);
      const onB = pt.b<length-1e-9 && pl.v.every(v=>Math.abs(v[0]-pt.b)<1e-7);
      if(onA||onB) continue; // temporary closing caps at interior seams
      let pieces=[pl], xa=Infinity, xb=-Infinity; for(const v of pl.v){ if(v[0]<xa) xa=v[0]; if(v[0]>xb) xb=v[0]; }
      for(const c of solids){ if(xb<c.bb[0]-1e-6||xa>c.bb[1]+1e-6) continue; const nx=[]; for(const q of pieces) for(const r of clipOutsideConvex(q,c)) nx.push(r); pieces=nx; if(!pieces.length) break; }
      for(const q of pieces) polys.push(q);
    }
    // cutter faces inside the body and outside every other cutter
    solids.forEach((c,ci)=>{
      for(const pl of c.polys){
        let pieces=[];
        for(const q of clipHeightfieldBack(pl,Htop,true)) for(const r of clipHeightfieldBack(q,Hbot,false)) pieces.push(r);
        solids.forEach((o,oi)=>{ if(oi===ci||!pieces.length||o.bb[1]<c.bb[0]-1e-6||o.bb[0]>c.bb[1]+1e-6) return; const nx=[]; for(const q of pieces) for(const r of clipOutsideConvex(q,o)) nx.push(r); pieces=nx; });
        for(const q of pieces) polys.push(csgFlipPoly(q));
      }
    });
    const soup=[];
    repairAndTriangulate(polys,soup);
    const seam=x=>pt.a>1e-9&&Math.abs(x-pt.a)<1e-3||pt.b<length-1e-9&&Math.abs(x-pt.b)<1e-3, info={};
    const fixed=stitchCracks(soup,0.01,wide?80:6,info);
    return {tris:fixed,open:info.open.filter(([a,b])=>!(seam(a[0])&&seam(b[0]))).length};
  }
}
/* ---- final crack stitching ------------------------------------------
   Independent boolean clips compute the same intersection point from two
   different polygons, and at grazing angles those copies can land a few
   tenths of a micron apart -- enough to leave hairline open edges. This
   pass only touches vertices that sit on an open (unpaired) edge: nearby
   open-edge vertices are merged, open-edge vertices lying on another open
   edge are inserted into it, and zero-area / cancelling faces are dropped.
   Real geometry (all features >= ~0.1mm) is never affected. */
function stitchCracks(soup,tol,rounds,info){
  tol=tol||0.01;
  const q=1e-4, V=[];
  const weld=makeWelder(q,V);
  const vid=(x,y,z)=>weld([x,y,z]);
  let T=[];
  for(let i=0;i<soup.length;i+=9) T.push([vid(soup[i],soup[i+1],soup[i+2]),vid(soup[i+3],soup[i+4],soup[i+5]),vid(soup[i+6],soup[i+7],soup[i+8])]);
  const clean=()=>{
    const seen=new Map(), keep=[];
    for(const t of T){
      if(t[0]===t[1]||t[1]===t[2]||t[0]===t[2]) continue;
      const A=V[t[0]],B=V[t[1]],C=V[t[2]];
      const cx=(B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]), cy=(B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]), cz=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);
      if(Math.hypot(cx,cy,cz)<1e-12) { keep.push(t); continue; } // collinear: kept for now, handled by split below
      keep.push(t);
    }
    // cancel exact duplicate / opposite-duplicate faces
    const NK=V.length+1;
    const key=t=>{ const s=t.slice().sort((a,b)=>a-b); return (s[0]*NK+s[1])*NK+s[2]; };
    const par=t=>{ const m=Math.min(...t), i=t.indexOf(m); return t[(i+1)%3]<t[(i+2)%3]?1:-1; };
    const groups=new Map();
    keep.forEach((t,i)=>{ const k=key(t); let g=groups.get(k); if(!g){g=[];groups.set(k,g);} g.push(i); });
    const drop=new Set();
    for(const [k,g] of groups){
      if(g.length<2) continue;
      const pos=g.filter(i=>par(keep[i])>0), neg=g.filter(i=>par(keep[i])<0);
      // opposite pairs cancel (zero-thickness fin); same-direction extras dropped
      const n=Math.min(pos.length,neg.length);
      for(let i=0;i<n;i++){ drop.add(pos[i]); drop.add(neg[i]); }
      for(let i=n+1;i<pos.length;i++) drop.add(pos[i]);
      for(let i=n+1;i<neg.length;i++) drop.add(neg[i]);
    }
    T=keep.filter((_,i)=>!drop.has(i));
  };
  const openEdges=()=>{
    const E=new Map(), N=V.length+1;
    for(const t of T) for(let e=0;e<3;e++){ const d=t[e]*N+t[(e+1)%3]; E.set(d,(E.get(d)||0)+1); }
    const open=[];
    for(const [d,c] of E){ const a=Math.floor(d/N), b=d-a*N; if((E.get(b*N+a)||0)<c) open.push([a,b]); }
    return open;
  };
  for(let iter=0;iter<(rounds||6);iter++){
    clean();
    let open=openEdges();
    if(!open.length) break;
    // 1) merge open-edge vertices closer than tol
    const bv=[...new Set(open.flat())];
    const parent=new Map(bv.map(v=>[v,v]));
    const find=v=>{ while(parent.get(v)!==v){ parent.set(v,parent.get(parent.get(v))); v=parent.get(v);} return v; };
    const cell=tol, grid=new Map();
    for(const v of bv){ const p=V[v]; const k=Math.floor(p[0]/cell)+','+Math.floor(p[1]/cell)+','+Math.floor(p[2]/cell); let a=grid.get(k); if(!a){a=[];grid.set(k,a);} a.push(v); }
    let merged=0;
    for(const v of bv){ const p=V[v]; const i0=Math.floor(p[0]/cell), j0=Math.floor(p[1]/cell), k0=Math.floor(p[2]/cell);
      for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)for(let dk=-1;dk<=1;dk++){ const a=grid.get((i0+di)+','+(j0+dj)+','+(k0+dk)); if(!a) continue;
        for(const w of a){ if(w===v) continue; const r=V[w]; if(Math.hypot(r[0]-p[0],r[1]-p[1],r[2]-p[2])<tol){ const ra=find(v), rb=find(w); if(ra!==rb){ parent.set(rb,ra); merged++; } } } } }
    if(merged){ T=T.map(t=>t.map(v=>parent.has(v)?find(v):v)); clean(); open=openEdges(); if(!open.length) break; }
    // 2) split open edges at open-edge vertices lying on them
    const bset=[...new Set(open.flat())];
    const NN=V.length+1, edgeTri=new Map(); T.forEach((t,i)=>{ for(let e=0;e<3;e++) edgeTri.set(t[e]*NN+t[(e+1)%3],i); });
    const splits=new Map(); // tri index -> {edge:[a,b], m}
    for(const [a,b] of open){
      const A=V[a],B=V[b]; const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],L2=dx*dx+dy*dy+dz*dz; if(L2<1e-14) continue;
      let best=null;
      for(const m of bset){ if(m===a||m===b) continue; const P=V[m];
        const t=((P[0]-A[0])*dx+(P[1]-A[1])*dy+(P[2]-A[2])*dz)/L2; if(t<=1e-6||t>=1-1e-6) continue;
        const ex=A[0]+dx*t-P[0],ey=A[1]+dy*t-P[1],ez=A[2]+dz*t-P[2];
        if(ex*ex+ey*ey+ez*ez<tol*tol && (!best||t<best.t)) best={t,m}; }
      if(best){ const ti=edgeTri.get(a*NN+b); if(ti!=null && !splits.has(ti)) splits.set(ti,{a,b,m:best.m}); }
    }
    if(!splits.size && !merged) break;
    const nt=[];
    T.forEach((t,i)=>{ const s=splits.get(i); if(!s){ nt.push(t); return; }
      const e=t.indexOf(s.a), c=t[(e+2)%3];
      nt.push([s.a,s.m,c],[s.m,s.b,c]); });
    T=nt;
  }
  clean();
  // sliver removal: collapse a very short edge, or flip a needle triangle
  // (all three points nearly collinear) against its neighbour across the
  // long edge -- keeps the shell closed while dropping zero-area faces
  const triArea=t=>{ const A=V[t[0]],B=V[t[1]],C=V[t[2]];
    const ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2],vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2];
    return 0.5*Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx); };
  const dist=(a,b)=>Math.hypot(V[a][0]-V[b][0],V[a][1]-V[b][1],V[a][2]-V[b][2]);
  let lastSlivers=Infinity;
  for(let pass=0;pass<40;pass++){
    let changed=false;
    const slivers=[]; for(let i=0;i<T.length;i++) if(triArea(T[i])<1e-6) slivers.push(i);
    if(!slivers.length) break;
    if(slivers.length>=lastSlivers && pass>6) break; // no longer making progress
    lastSlivers=Math.min(lastSlivers,slivers.length);
    const NS=V.length+1, edgeOwner=new Map();
    T.forEach((t,i)=>{ for(let e=0;e<3;e++) edgeOwner.set(t[e]*NS+t[(e+1)%3],i); });
    const dead=new Set(), touched=new Set(), remap=new Map();
    for(const i of slivers){
      if(dead.has(i)) continue;
      const t=T[i]; if(triArea(t)>=1e-6) continue;
      if(t.some(v=>touched.has(v))) continue;
      let e=0, best=-1; for(let k=0;k<3;k++){ const l=dist(t[k],t[(k+1)%3]); if(l>best){best=l;e=k;} }
      const a=t[e], b=t[(e+1)%3], c=t[(e+2)%3];
      const dab=dist(a,b), dbc=dist(b,c), dca=dist(c,a), shortest=Math.min(dab,dbc,dca);
      if(shortest<0.004){
        let p0,p1; if(dab===shortest){p0=a;p1=b;} else if(dbc===shortest){p0=b;p1=c;} else {p0=c;p1=a;}
        remap.set(p1,p0); touched.add(p0); touched.add(p1); dead.add(i); changed=true;
        continue;
      }
      const j=edgeOwner.get(b*NS+a);
      if(j==null||dead.has(j)||j===i) continue;
      const u=T[j], ej=u.indexOf(b), d=u[(ej+2)%3];
      if(d===c||touched.has(d)) continue;
      T[i]=[a,d,c]; T[j]=[d,b,c];
      dead.add(i); dead.add(j); for(const v of [a,b,c,d]) touched.add(v); changed=true;
    }
    if(remap.size) for(const tt of T) for(let k=0;k<3;k++){ const r=remap.get(tt[k]); if(r!=null) tt[k]=r; }
    if(!changed) break;
    clean();
  }
  if(info) info.open=openEdges().map(([a,b])=>[V[a],V[b]]);
  const out=new Array(T.length*9);
  let o=0; for(const t of T) for(const v of t){ out[o++]=V[v][0]; out[o++]=V[v][1]; out[o++]=V[v][2]; }
  return out;
}


function mapToWorld(P,pos){
  const out=new Float32Array(pos.length);
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i], u=pos[i+1], v=pos[i+2];
    const Y=P.refMode==='body' ? (P.bodyWidth/2-(P.sliderWidth-u)) : (P.chassisWidth/2+u);
    out[i]=x; out[i+1]=Y; out[i+2]=v;
  }
  let minZ=Infinity;
  for(let i=2;i<out.length;i+=3) if(out[i]<minZ) minZ=out[i];
  if(isFinite(minZ)) for(let i=2;i<out.length;i+=3) out[i]-=minZ;
  return out;
}
function mirrorY(pos){
  const out=new Float32Array(pos.length);
  for(let i=0;i<pos.length;i+=9){
    out[i]=pos[i]; out[i+1]=-pos[i+1]; out[i+2]=pos[i+2];
    out[i+3]=pos[i+6]; out[i+4]=-pos[i+7]; out[i+5]=pos[i+8];
    out[i+6]=pos[i+3]; out[i+7]=-pos[i+4]; out[i+8]=pos[i+5];
  }
  return out;
}
/* Mirrors a flat (x,u,v) triangle-soup array across the slider's own
   u-midline (u -> uMax-u) instead of negating world Y like mirrorY above --
   same directed-edge winding-flip pattern (vertex 2/3 swapped per
   triangle), just reflecting the local width axis. Used to flip which edge
   of the plate the frame-mount tab/wall is built on ("Wall position")
   without re-deriving a mirror transform from scratch. Operates on plain
   arrays (buildSliderMesh's `out` accumulator), not just Float32Array. */
function mirrorU(arr,uMax){
  const out=new Array(arr.length);
  for(let i=0;i<arr.length;i+=9){
    out[i]=arr[i]; out[i+1]=uMax-arr[i+1]; out[i+2]=arr[i+2];
    out[i+3]=arr[i+6]; out[i+4]=uMax-arr[i+7]; out[i+5]=arr[i+8];
    out[i+6]=arr[i+3]; out[i+7]=uMax-arr[i+4]; out[i+8]=arr[i+5];
  }
  return out;
}
/* Translates a flat (x,u,v) triangle-soup array straight down/up along the
   local v axis -- which maps directly to world Z in mapToWorld (modulo its
   whole-mesh min-Z normalization, which is exactly what makes "Tab vertical
   drop" visually put the dropped tab below the slider body: dragging the
   tab's own v lower makes it the new min-Z, so the rest of the mesh shifts
   up relative to it). Used for "Tab vertical drop", a pure post-build move
   of the frame-mount tab's own vertices (holes included, since they're
   already part of the same scratch array) with no change to winding --
   unlike mirrorU/mirrorY, a plain translation doesn't reflect anything, so
   triangle vertex order is left exactly alone. Operates on plain arrays,
   like mirrorU, not just Float32Array. */
function translateV(arr,dz){
  const out=new Array(arr.length);
  for(let i=0;i<arr.length;i++) out[i]=(i%3===2)?arr[i]+dz:arr[i];
  return out;
}
/* "Bridge drop gap": when Tab vertical drop pulls the tab's own base far
   enough that it's no longer embedded in the slider body's overlap zone,
   this adds a thin web at the tab's attach line -- always u=0, since
   buildMountTab's centerlineAt's FIRST point never moves with
   mountTabAngle, only its second/free-edge point does -- spanning from
   solidly inside the body's own material down to solidly inside the
   dropped tab's material. Reuses the same "-overlap"/"embed into real
   material" convention every boss/tab attach point in this file already
   uses (z0=localTop-overlap) rather than any boolean/CSG. Built directly
   in already-dropped local coordinates (not built flush then translated
   like the tab itself), since a straight line only needs its two boundary
   v-values -- one solidly on each side of the gap:
     top = inboardTopAt(x)-overlapBody   (embedded up into the body, same
           depth every other reinforcement in this file embeds by)
     bot = tabTopAt(x)+overlapTab-dropZ  (= the tab's own dropped attach
           edge, tabTopAt(x)-dropZ, plus overlapTab -- embedded down into
           the dropped tab's own material by that same margin). tabTopAt
           comes from mountTabEdgeProfile rather than raw inboardTopAt so
           this stays correct when Change 1 (flatten) has moved the tab's
           own attach edge off the body's real profile -- reduces to the
           original inboardTopAt(x)-dropZ exactly when flatten/tilt are off.
   Only called once dropZ has already been confirmed > overlapBody, so
   top>bot always holds here in the (still byte-identical) default case;
   flatten/tilt are additive tab-shape controls, not drop/bridge controls,
   so no extra guard is added for their combination with a nonzero drop. */
function buildTabDropBridge(P,cs,x0,x1,dropZ,overlapBody,out){
  const thick=Math.max(0.6,P.mountTabThickness);
  const halfT=thick/2;
  const ep=mountTabEdgeProfile(P,cs,x0,x1);
  const overlapTab=ep.overlap;
  const rectAt=x=>{
    const top=inboardTopAt(P,cs,x)-overlapBody;
    const bot=ep.topAt(x)+overlapTab-dropZ;
    return ensureCCW([[-halfT,bot],[halfT,bot],[halfT,top],[-halfT,top]]);
  };
  /* The web spans the gap the drop opened -- which is exactly the band a
     dropped pattern hole sits in, so laid down blindly it walls straight
     over the holes. Leave a window at each one instead: the bridge is a
     thin stiffener, and a gap per hole costs it nothing. */
  const windows=[];
  if(railPatternActive(P)){
    const r=(P.insertMode?P.insertHoleDia:P.mountHoleDia)/2;
    const cb=(P.tabCounterboreEnabled&&P.tabMountStyle==='through')?Math.max(r,(+P.tabCounterboreDiameter||0)/2):r;
    for(const h of railPatternHoleHeights(P,cs.uMax)){
      const bot=ep.topAt(h.x)+overlapTab-dropZ, top=inboardTopAt(P,cs,h.x)-overlapBody;
      if(h.v>Math.min(bot,top)-cb && h.v<Math.max(bot,top)+cb)
        windows.push([h.x-cb-0.6,h.x+cb+0.6]);
    }
    windows.sort((a,b)=>a[0]-b[0]);
  }
  const segs=[];
  let cur=x0;
  for(const w of windows){
    const a=Math.max(x0,w[0]), b=Math.min(x1,w[1]);
    if(b<=cur) continue;
    if(a>cur) segs.push([cur,a]);
    cur=Math.max(cur,b);
  }
  if(cur<x1) segs.push([cur,x1]);
  for(const [sa,sb] of segs){
    if(sb-sa<0.4) continue;
    const Nx=clamp(Math.round((sb-sa)/8),2,32);
    let prevPoly=null,prevX=0;
    for(let i=0;i<=Nx;i++){
      const x=sa+(sb-sa)*i/Nx;
      const poly=rectAt(x);
      if(i>0) loftAxis(prevPoly,'x',prevX,x,out,i===1,i===Nx,poly);
      prevPoly=poly; prevX=x;
    }
  }
}
function concatTris(...arrs){
  const n=arrs.reduce((s,a)=>s+a.length,0), out=new Float32Array(n);
  let o=0; for(const a of arrs){out.set(a,o); o+=a.length;} return out;
}

/* ---- estimated volume of the local-space mesh, via divergence theorem ---- */
function meshVolume(pos){
  let v=0;
  for(let i=0;i<pos.length;i+=9){
    const ax=pos[i],ay=pos[i+1],az=pos[i+2], bx=pos[i+3],by=pos[i+4],bz=pos[i+5], cx=pos[i+6],cy=pos[i+7],cz=pos[i+8];
    v+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx));
  }
  return Math.abs(v/6);
}

/* ============================================================
   VEHICLE / STYLE / QUICK-BUILD DATA (v0.24.0: the material table is gone)
   ============================================================ */

const VEHICLE_PRESETS=[
  {label:"1/24 micro crawler",set:{chassisWidth:45,railSpacing:34,wheelbase:100,bodyWidth:70,bodyRockerHeight:18,frontOverhang:12,rearOverhang:12,sliderLength:55,sliderWidth:6,mountHoleDia:2.0,bossOD:6,thicknessFront:1.5,thicknessRear:1.5,thicknessOutboard:1.5,thicknessPeak:5,thicknessInboard:5.5}},
  {label:"1/18 mini crawler",set:{chassisWidth:55,railSpacing:42,wheelbase:130,bodyWidth:90,bodyRockerHeight:24,frontOverhang:16,rearOverhang:16,sliderLength:75,sliderWidth:9,mountHoleDia:2.5,bossOD:8,thicknessFront:2,thicknessRear:2,thicknessOutboard:2,thicknessPeak:6.5,thicknessInboard:7}},
  {label:"1/10 trail chassis",set:{chassisWidth:70,railSpacing:56,wheelbase:313,bodyWidth:150,bodyRockerHeight:45,frontOverhang:40,rearOverhang:40,sliderLength:230,sliderWidth:38,mountHoleDia:3.3,bossOD:12,thicknessFront:4,thicknessRear:4,thicknessOutboard:4,thicknessPeak:11,thicknessInboard:14}},
  {label:"1/8 scale crawler",set:{chassisWidth:95,railSpacing:76,wheelbase:420,bodyWidth:200,bodyRockerHeight:60,frontOverhang:55,rearOverhang:55,sliderLength:300,sliderWidth:24,mountHoleDia:4.0,bossOD:16,thicknessFront:5.5,thicknessRear:5.5,thicknessOutboard:5.5,thicknessPeak:15,thicknessInboard:16}},
  {label:"Custom (enter dimensions below)",set:null}
];

/* ============================================================
   FRAME HARDWARE PATTERNS
   A fixed, real-chassis hole pattern, expressed once here and reused by
   BOTH frame-mount styles. Unlike every other hole list in this file, a
   pattern is deliberately static: its holes keep their exact spacing and
   heights no matter what the user does to slider length, thickness, tab
   reach or vehicle scale, because they have to line up with hardware that
   already exists on the truck. Nothing here is ever re-spaced, and nothing
   here is silently clamped -- a pattern that doesn't fit the current body
   raises a status warning instead of quietly moving a hole.

   Coordinates, per pattern:
     x  mm along the chassis, 0 at the pattern's front-most hole, +x rearward
     y  mm ABOVE the frame rail's lower edge
   The rail's lower edge is the datum because that is the line the slider
   body's top face sits at -- it's the one feature both mount styles share.

   inRail:true marks a hole that exists in the frame rail but NOT in the
   bolt-on bracket (i.e. above the bracket's own top edge). Those only make
   sense on a tab tall enough to reach them, which is what railPatternSet
   ("all" vs "bracket") selects.

   role is what the fastener through that hole actually does on the truck,
   so a subset can be picked by function rather than by hole id.
   ============================================================ */
/* Shipped with no patterns: the engine below stays dormant until an entry
   is added here (see the pattern fields documented above). */
const RAIL_PATTERNS=[];
const RAIL_ROLE_LABEL={frontUpper:"front upper link",frontLower:"front lower link / skid",
                       rearLower:"rear lower link / skid",rearUpper:"rear upper link"};
const RAIL_PATTERN_SETS=[
  {id:"all",     label:"All holes (needs a tall tab)"},
  {id:"bracket", label:"Bracket holes only (below the rail's top holes)"},
  {id:"lower",   label:"Skid / lower-link screws only"}
];
function railPatternById(id){ for(const p of RAIL_PATTERNS) if(p.id===id) return p; return null; }
/* Hole-x extent of a pattern, before any anchor/mirror. */
function railPatternSpan(pat){
  const xs=pat.holes.map(h=>h.x);
  return {lo:Math.min.apply(null,xs), hi:Math.max.apply(null,xs)};
}
/* The anchor actually used. The typed value is kept verbatim in the field,
   but the group is held on the slider so shortening the slider slides the
   pattern along instead of pushing holes off the end and dropping them --
   position is the one freedom a pattern has, and a dropped hole is worse
   than a moved group. When the slider is too short to hold the pattern at
   all the typed value is used unchanged and the status note says so. */
function railPatternAnchorEff(P){
  const pat=railPatternOf(P); const a=+P.railPatternAnchorX||0;
  if(!pat) return a;
  const L=+P.sliderLength||0, sp=railPatternSpan(pat);
  const m=(pat.boltDia||3.5)/2+0.8;
  const lo=m-sp.lo, hi=L-m-sp.hi;
  /* Align keeps the group placed by policy rather than by a number, so
     changing the slider's length re-places it instead of stranding it at a
     position that no longer exists. 'fixed' is the typed value. */
  const al=P.railPatternAlign||'fixed';
  let base=a;
  if(al==='front')  base=lo;
  else if(al==='rear') base=hi;
  else if(al==='centre') base=(L-(sp.hi-sp.lo))/2-sp.lo;
  return (hi<lo) ? base : clamp(base,lo,hi);
}
/* Shortest slider this pattern's holes can sit on. */
function railPatternMinLength(P){
  const pat=railPatternOf(P); if(!pat) return 0;
  const sp=railPatternSpan(pat);
  return (sp.hi-sp.lo)+2*((pat.boltDia||3.5)/2+0.8);
}
/* Pattern-local x -> slider x, shared by the holes and the bottom outline
   so a mirrored pattern can't have its outline facing the other way. */
function railPatternToX(P,x){
  const pat=railPatternOf(P); if(!pat) return x;
  const sp=railPatternSpan(pat);
  return railPatternAnchorEff(P)+(P.railPatternFlip?(sp.hi-x):x);
}
function railPatternOf(P){ return P&&P.railPattern ? railPatternById(P.railPattern) : null; }
function railPatternHoleSet(pat,set){
  if(!pat) return [];
  if(set==="lower")   return pat.holes.filter(h=>h.role==="frontLower"||h.role==="rearLower");
  if(set==="bracket") return pat.holes.filter(h=>!h.inRail);
  return pat.holes.slice();
}
/* Resolved pattern, in slider coordinates.
     x       mm from the slider's front (x=0), via railPatternAnchorX
     y       mm above the rail's lower edge (the pattern's own datum)
     inset   mm DOWN from the pattern's top reference -- this is the single
             quantity both mount styles consume: the tab reads it as a hole
             inset from its free edge, the through-body body reads it as a
             depth below its own inboard top face. topRef is the same number
             for every hole, so the group can never shear.
   Returns [] when no pattern is selected, which is what every call site
   uses to fall back to the ordinary editable lists. */
function railPatternEntries(P){
  const pat=railPatternOf(P); if(!pat) return [];
  const hs=railPatternHoleSet(pat,P.railPatternSet||"all");
  if(!hs.length) return [];
  const margin=(P.railPatternMargin==null||P.railPatternMargin==="")?(pat.topMargin||3):(+P.railPatternMargin||0);
  const topRef=Math.max.apply(null,hs.map(h=>h.y))+margin;
  return hs.map(h=>({
    id:h.id, role:h.role, inRail:!!h.inRail,
    x: railPatternToX(P,h.x),
    y: h.y, inset: topRef-h.y, topRef
  })).sort((u,v)=>u.x-v.x);
}
/* How far the tab's free edge stands above the slider body's top face --
   equivalently, how far the body's own inboard top must sit above the
   rail's lower edge for the through-body style. 0 when no pattern. */
function railPatternTopRef(P){ const e=railPatternEntries(P); return e.length?e[0].topRef:0; }
/* The body settings that would put every selected hole inside real material,
   for the through-body style.

   Thickness alone often isn't enough, and the reason is worth stating: every
   bolt is measured down from ONE reference -- the body's own top at the
   topmost hole's station. A hole only a few mm below that reference needs
   the body to be within those few mm of the same height at its own station,
   however far apart the two sit. Raising Inboard thickness scales the whole
   field, so it lifts the reference just as fast as the hole and the gap
   never closes; what has to change is the length taper. So the search walks
   the tips up toward the peak (flattening the field along x) and, for each
   step, scans for the least Inboard thickness that fits.

   Returns null when no pattern drives an integrated build, false when even a
   flat field at the ceiling can't do it, otherwise the settings to apply. */
function railPatternBodyFit(P,uMax,maxT){
  if(!railPatternActive(P)||P.frameMountStyle!=='integrated') return null;
  const hi=maxT||40, W=uMax||P.sliderWidth;
  const peak=+P.thicknessPeak||11, f0=+P.thicknessFront||4, r0=+P.thicknessRear||4;
  const want=railPatternEntries(P).length;
  const fits=(T,tf,tr)=>{
    const Q=Object.assign({},P,{thicknessInboard:T,thicknessFront:tf,thicknessRear:tr});
    const sp=integratedBoltSpecs(Q,W);
    return sp.length===want && sp.every(b=>b.fitsWall);
  };
  for(let lam=0;lam<=1.0001;lam+=0.05){
    const tf=Math.min(peak,f0+(peak-f0)*lam), tr=Math.min(peak,r0+(peak-r0)*lam);
    for(let T=4;T<=hi+1e-9;T+=0.5){
      if(fits(T,tf,tr)) return {thicknessInboard:Math.round(T*10)/10,
                                thicknessFront:Math.round(tf*10)/10,
                                thicknessRear:Math.round(tr*10)/10,
                                tipsRaised:lam>1e-9};
    }
  }
  return false;
}
function railPatternActive(P){ return railPatternEntries(P).length>0; }
function railPatternTabOn(P){ return !!P.mountTabEnabled && P.frameMountStyle!=='integrated'; }
/* Absolute v of each pattern hole in the body's own frame.

   With a tab, every inset is measured from the tab's free edge, and the
   free edge is the body's top plus the tab's reach less its drop -- so a
   drop doesn't move the holes relative to each other, it raises the BODY
   relative to the rail. That is what lets the lower-link screws end up
   inside the body while the upper ones stay in the tab: the same pattern,
   with the waterline moved. Without a tab the reference is the body's own
   top at the topmost hole's station. */
function railPatternHoleHeights(P,uMax){
  const pe=railPatternEntries(P); if(!pe.length) return [];
  uMax=uMax==null?P.sliderWidth:uMax;
  let ref;
  if(railPatternTabOn(P)){
    const sp=mountTabSpan(P), xMid=(sp[0]+sp[1])/2;
    ref=bodyTopAtX(P,xMid,uMax)+Math.max(1,+P.mountTabWidth||1)-(+P.mountTabDropZ||0);
  } else {
    const top=pe.reduce((a,b)=>b.inset<a.inset?b:a);
    ref=bodyTopAtX(P,clamp(top.x,0,P.sliderLength),uMax)+ (0);
    return pe.map(e=>Object.assign({},e,{v:ref-e.inset}));
  }
  return pe.map(e=>Object.assign({},e,{v:ref-e.inset}));
}
/* Where each pattern hole stands relative to the body's material:
     inBody   -- fully borable here, with a wall left above and below
     covered  -- the body's material is in the way at that height, but a
                 bore would break out of the top or bottom face. The tab
                 cuts its own hole and the screw still can't get through,
                 which is the one case worth shouting about.
   Everything else is clear of the body and belongs to the tab. */
function railPatternHoleFit(P,uMax){
  const hs=railPatternHoleHeights(P,uMax); if(!hs.length) return [];
  uMax=uMax==null?P.sliderWidth:uMax;
  const L=P.sliderLength;
  const r=Math.max(0.5,(+P.intBoltDia||3.2)/2);
  const uFrame=(P.intFrameSide==='outboard')?uMax:0;
  return hs.map(e=>{
    const mx=clamp(e.x,0,L);
    const localH=taperedRailThicknessAt(P,mx,uFrame,uMax);
    const vTop=bodyTopAtX(P,mx,uMax), vBot=vTop-localH;
    const inBody=e.v>=vBot+r+0.8-1e-6 && e.v<=vTop-r-0.8+1e-6;
    const covered=e.v>vBot-r && e.v<vTop+r;
    return Object.assign({},e,{inBody,covered,blocked:covered&&!inBody,vTop,vBot,localH});
  });
}
/* Body rise AND inboard thickness that sink every hole of the given roles
   into the body with nothing left stranded behind it.

   Two variables, because one is never enough. The rise decides which side
   of the body's top face each hole falls on; the thickness decides whether
   the body reaches down far enough to hold the ones below it. And the two
   pull against each other -- raising the body to swallow a low hole also
   pushes its underside up past an even lower one.

   Note what this cannot do: the body's top is a single plane, so it has to
   land in a gap between two holes at least 2*(bolt radius + 0.8) tall. On
   this pattern the rear-lower and front-upper holes are 3.47mm apart, so
   there is no rise that keeps one below the plane and the other above it --
   the search will pull the front-upper hole into the body as well rather
   than report failure, which is the right answer and worth knowing. */
function railPatternSinkFit(P,uMax,maxT,roles){
  const want=roles||['frontLower','rearLower'];
  const W=uMax||P.sliderWidth, hi=maxT||40;
  const reach=Math.max(1,+P.mountTabWidth||1);
  const t0=Math.max(4,+P.thicknessInboard||4);
  const order=[]; for(let T=t0;T<=hi+1e-9;T+=0.5) order.push(T);
  for(let T=t0-0.5;T>=4;T-=0.5) order.push(T);
  for(const T of order){
    const QT=Object.assign({},P,{thicknessInboard:T});
    const plane=bodyTopPlane(QT,W);
    for(let d=0;d<=Math.min(40,reach-4)+1e-9;d+=0.25){
      const Q=Object.assign({},QT,{mountTabDropZ:d,railPatternBodyRise:d});
      try{ Object.defineProperty(Q,'__topPlane',{value:plane,enumerable:false,configurable:true,writable:true}); }catch(e){}
      const fit=railPatternHoleFit(Q,W);
      if(!fit.length) return null;
      if(fit.some(h=>h.blocked)) continue;
      if(want.every(rr=>fit.filter(h=>h.role===rr).every(h=>h.inBody)))
        return {bodyRise:Math.round(d*4)/4, thicknessInboard:Math.round(T*10)/10,
                inBody:fit.filter(h=>h.inBody).map(h=>h.id)};
    }
  }
  return null;
}
/* Pattern holes that land inside the body's material and therefore have to
   be bored through it, whatever the mount style. A hole in the tab's own
   band is cut there as usual; one that has dropped into the body was, until
   now, simply filled in by it. */
function railPatternBodySpecs(P,uMax){
  const hs=railPatternHoleHeights(P,uMax); if(!hs.length) return [];
  uMax=uMax==null?P.sliderWidth:uMax;
  const L=P.sliderLength;
  /* Where a tab is present the two shells overlap, and a hole in the
     overlap has to be bored through BOTH of them or the union stays solid.
     Boring them at identical radii leaves two coincident cylinder walls --
     valid solids, but a duplicate surface the mesh checker rightly objects
     to and a slicer has to reconcile. Widening the body's bore by a hair
     separates them; the tab's bore is the one the screw actually sees, so
     the fit is unchanged. */
  const grow=railPatternTabOn(P)?0.05:0;
  const rFit=Math.max(0.5,(+P.intBoltDia||3.2)/2);   // decides whether it fits
  const r=rFit+grow;                                  // what actually gets cut
  const R=Math.max(r,(+P.intHeadDia||0)/2+grow);
  const hasHead=(P.intBoreStyle!=='plain')&&R>r+0.05;
  const frameOutboard=P.intFrameSide==='outboard';
  const seat=clamp(+P.intSeatWall||0,1.0,uMax);
  const uFrame=frameOutboard?uMax:0;
  const out=[];
  for(const e of hs){
    const mx=e.x;
    if(!(mx>=R+0.6 && mx<=L-R-0.6)) continue;
    const localH=taperedRailThicknessAt(P,clamp(mx,0,L),uFrame,uMax);
    const vTopHere=bodyTopAtX(P,clamp(mx,0,L),uMax), vBot=vTopHere-localH;
    // only holes genuinely inside this station's material, with a wall left
    // on both sides -- anything else belongs to the tab, or to nothing
    if(!(e.v>=vBot+rFit+0.8-1e-6 && e.v<=vTopHere-rFit-0.8+1e-6)) continue;
    out.push({mx,vc:e.v,r,R,hasHead,seat,frameOutboard,uFrame,localH,fitsWall:true,
              hFace:vTopHere-e.v,want:vTopHere-e.v,custom:true,
              patId:e.id,role:e.role,inset:e.inset,inBody:true});
  }
  return out;
}
/* Settings a pattern owns outright, folded into P the moment it's read so
   the geometry, the previews, the status notes and the tests can never see
   a different answer from each other.
     tab reach  -- the free edge has to stand exactly topRef above the body's
                   top face, otherwise every inset below it means a different
                   absolute height. (The reach control is greyed out to match.)
     flatten    -- with either edge free to track the body's taper, a fixed
                   inset is NOT a fixed height, which is the whole point of a
                   pattern. Both edges are frozen and both tilts zeroed. */
function railPatternNormalizeP(P){
  if(!railPatternActive(P)) return P;
  if(P.frameMountStyle==='tab'){
    P.mountTabWidth=railPatternTopRef(P);
    // the FREE edge is what every inset is measured from, so it is always
    // frozen, and so is the attach edge
    P.mountTabFlattenTop=true;
    P.mountTabFlattenBottom=true;
    P.mountTabTopTilt=0; P.mountTabBottomTilt=0;
    P.mountTabAngle=90;
    /* The tab's drop and the body's rise are the same number seen from
       opposite ends: dropping the tab by D leaves the body's top face D
       above the rail line, which is what sinks the lower holes into it.
       One control, stated the way the part is actually described. */
    P.mountTabDropZ=Math.max(0,+P.railPatternBodyRise||0);
  }
  return P;
}

/* v0.50.0: an outboard edge of two straight parts, for a cab whose sides run in at two angles. x=0 is the front.
   sliderWidth stays the widest point (the rear) and sliderLength the length; two overlapping "Ramp out" cuts make the edge,
   since bodyFootprintAt takes the deeper one at each x. They replace the outboard Through cuts and are marked `twoAngle`. */
function twoAngleNormalizeP(P){
  if(!P||!P.twoAngleOn) return P;
  const L=Math.max(11,+P.sliderLength||0), W=+P.sliderWidth||0, b=clamp(+P.edgeBendAt||0,5,L-5), tan=d=>Math.tan(clamp(+d||0,0,20)*Math.PI/180);
  const r=tan(P.edgeAngleRear), f=Math.max(r,tan(P.edgeAngleFront));
  const cut=(end,depth)=>({edge:"outboard",shape:"rampOut",type:"through",start:0,end,depth,radius:1,reliefDepth:3,twoAngle:true});
  const cuts=[cut(L,r*L)];
  if(f-r>1e-6) cuts.push(cut(b+r*(L-b)/f, f*b+r*(L-b)));
  // an outboard Relief keeps its depth from the edge that has moved in
  const inset=x=>x>=b?r*(L-x):r*(L-b)+f*(b-x), moved=c=>c.edge==="outboard"?Object.assign({},c,{depth:+c.depth+inset(clamp((+c.start+ +c.end)/2,0,L))}):c;
  P.fitCuts=(P.fitCuts||[]).filter(c=>c.edge!=="outboard"||c.type==="relief").map(moved).concat(cuts.filter(c=>c.depth>0.05));
  P._twoAngle={bend:b,rear:r,front:f,frontWidth:W-(f*b+r*(L-b)),cuts:P.fitCuts.filter(c=>c.twoAngle).length};
  return P;
}
/* v0.50.0: a taller lip needs a thicker wall: 2.5 mm up to 7 high, 5 at 20, in steps of 0.5 */
function lipAutoThickness(h){ return Math.ceil((2.5+2.5*Math.max(0,h-7)/13)*2-1e-6)/2; }
/* how far out from the frame side the end tab's hole can go before an outboard lip covers it */
function lipClearAtEnd(P,uMax,L){
  if(!P.lipEnabled||P.lipEdge==="inboard"||P.lipDir==="down") return Infinity;
  const rear=P.endWallEnd!=="front", d=Math.max(P.endWallOn?+P.endWallThickness||2.5:0,(+P.endTabThickness||5)-(+P.endTabProtrude||0)); let m=Infinity;
  for(let i=0;i<=10;i++) m=Math.min(m,lipEdgeUsAt(P,uMax,L,rear?L-d*i/10:d*i/10)[0]);
  return m;
}
/* the sizes left on Auto, after the outline is known */
function rimAutoNormalizeP(P){
  if(!P) return P;
  if(P.lipThicknessAuto&&P.lipEnabled){ const q=lipLine(P,P.sliderLength); P.lipThickness=lipAutoThickness(Math.max(q.front,q.rear)); }
  if(P.endTabAuto&&P.endTabOn){ // centred on the straight part of that end
    const L=P.sliderLength, W=P.sliderWidth, rear=P.endWallEnd!=="front", cap=v=>clamp(+v||0,0,W/2);
    const cO=cap(rear?P.planCornerRearOutboard:P.planCornerFrontOutboard), cI=cap(rear?P.planCornerRearInboard:P.planCornerFrontInboard), c=Math.max(cO,cI);
    const [lo,hi]=bodyFootprintAt(P,rear?L-c:c,W); let u=(lo+cI+Math.max(lo+cI,hi-cO))/2;
    u=Math.max(lo+(+P.endTabWidth||9)/2+0.8,Math.min(u,lipClearAtEnd(P,W,L)-(+P.endTabHoleDia||0)/2-0.8)); // the hole stays clear of a lip coming round the corner
    P.endTabOffsetU=Math.floor(u*10+1e-6)/10;
  }
  return P;
}

/* v0.63.0: the slider a fresh page opens with, as a quick build, and the same slider with flat sloped sides */
const FRESH_SHAPE={
  sliderLength:230, sliderWidth:38, flatBody:false, taperPeakPosition:0.5, taperSharpness:0.5, taperSide:"under", taperOrientation:"away",
  thicknessFront:4, thicknessRear:4, thicknessPeak:11, thicknessOutboard:4, thicknessInboard:14, rockFaceExtra:0, shoulderWidth:0, contourFullness:0,
  undersideShape:"curved", edgeSlope:8, sideAngle:17, ridgeRound:6, edgeChamfer:1.5,
  frameMountStyle:"tab", holeOffset:12, bodyMountHolesEnabled:false, bracketEnabled:false, counterboreEnabled:false, insertMode:false,
  mountTabEnabled:true, mountTabLengthMode:"full", mountTabLength:150, mountTabOffsetX:0, mountTabWidth:16, mountTabThickness:5, mountTabAngle:90, mountTabHoleInset:6,
  mountTabDropZ:0, mountTabBridgeGap:false, mountTabFlattenTop:false, mountTabFlattenBottom:false, mountTabTopTilt:0, mountTabBottomTilt:0,
  wallPosition:"inboard", tabMountStyle:"through", tabCounterboreEnabled:false, tabCounterboreScrewPreset:"custom",
  roundCornersEnabled:true, cornerRadiusBody:3, cornerRadiusTab:3,
  planCornerFrontInboard:0, planCornerFrontOutboard:0, planCornerRearInboard:0, planCornerRearOutboard:0,
  lipEnabled:false, endShapeEnabled:false, strapSlotsEnabled:false };
const FRESH_MOUNTS={style:"tapered-rail",frameMount:"auto",mountPositions:[48,99,150],tabMountPositions:[],fitCuts:[]};
const QUICK_BUILDS=[
  Object.assign({name:"Curved underside",desc:"The slider a fresh page opens with: flat on top, deepest next to the frame, and curved up to a thin outboard edge.",set:FRESH_SHAPE},FRESH_MOUNTS),
  Object.assign({name:"Flat-sided underside",desc:"The same slider with flat sloped faces underneath instead of the curve. It slides off a rock soonest.",set:Object.assign({},FRESH_SHAPE,{undersideShape:"flat"})},FRESH_MOUNTS),
  {name:"Tapered Rail w/ Frame Tab",desc:"Thin tips and outer edge, thick near the frame, plus a full-length parametric frame-mount tab instead of small per-mount brackets.",style:"tapered-rail",mounts:4,set:{
    taperPeakPosition:0.5, taperSharpness:0.5, taperSide:"top",
    thicknessFront:4, thicknessRear:4, thicknessPeak:11, thicknessOutboard:4, thicknessInboard:12,
    holeOffset:10, bracketEnabled:false, bodyMountHolesEnabled:true,
    mountTabEnabled:true, mountTabLengthMode:"full", mountTabLength:150, mountTabOffsetX:0,
    mountTabWidth:16, mountTabThickness:5, mountTabAngle:90, mountTabHoleInset:6,
    frameMountStyle:"tab", rockFaceExtra:0, shoulderWidth:0, contourFullness:0, strapSlotsEnabled:false
  }},
  {name:"Through-body mount",desc:"No standoff tab: frame bolts run sideways through a full, thick frame-side shoulder and open into recessed head pockets on the rock face. One long, smooth curve along the rock face, with no bump at each bolt.",style:"tapered-rail",mounts:3,intMounts:[50,180],set:{
    taperPeakPosition:0.5, taperSharpness:0.9, taperSide:"top",
    thicknessFront:5, thicknessRear:5, thicknessPeak:12, thicknessOutboard:4, thicknessInboard:13,
    bodyMountHolesEnabled:false, bracketEnabled:false, mountTabEnabled:false,
    rockFaceExtra:1.5, shoulderWidth:4, contourFullness:0.45,
    frameMountStyle:"integrated", intFrameSide:"inboard", intBoltDia:3.2, intHeadDia:6.2, intBoltHeight:6.5, intSeatWall:4,
    intPadBoost:4, intPadLength:32, intPadShape:"long", intPadBlend:"merge", intPadRamp:"auto",
    taperCurve:"c2", intPocketChamfer:1,
    strapSlotsEnabled:false
  }},
  {name:"Flat slider + frame tabs",
   desc:"A plain flat plate with no smoothing on the rock face, plus a full-length frame tab with reinforcement (joint fillet, gussets and a deeper foot) so the tab doesn't snap off where it meets the plate. Flat face up, so it works as a standoff tab or a Match-skid tab.",
   style:"tapered-rail",frameMount:"auto",mounts:3,tabMountPositions:[],fitCuts:[],set:{
    sliderLength:200, sliderWidth:36, flatBody:true, flatThickness:4, taperSide:"under", rockFaceExtra:0, shoulderWidth:0, contourFullness:0,
    frameMountStyle:"tab", bodyMountHolesEnabled:true, bracketEnabled:false, mountStyle:"through", mountAxis:"v", counterboreEnabled:false,
    holeOffset:12, mountHoleDia:3.4,
    mountTabEnabled:true, mountTabLengthMode:"full", mountTabWidth:14, mountTabThickness:4, mountTabAngle:90, mountTabHoleInset:6,
    mountTabDropZ:0, mountTabBridgeGap:false, mountTabFlattenTop:false, mountTabFlattenBottom:false, mountTabTopTilt:0, mountTabBottomTilt:0,
    wallPosition:"inboard", tabMountStyle:"through", tabCounterboreEnabled:true, tabCounterboreScrewPreset:"custom", tabCounterboreDiameter:6, tabCounterboreDepth:2,
    tabReinfMode:"auto",
    roundCornersEnabled:true, cornerRadiusBody:3, cornerRadiusTab:3,
    lipEnabled:false, endShapeEnabled:false, strapSlotsEnabled:false,
    planCornerFrontInboard:0, planCornerFrontOutboard:0, planCornerRearInboard:0, planCornerRearOutboard:0
  }},
  {name:"Cab-only wagon slider",
   desc:"Flat plate for a cab-only wagon body: tapered outboard edge with a rounded rear corner, a lip along that edge with an end wall, a cross-drilled end tab, a chamfer on the rock-face edge, and a reinforced frame tab on the inboard edge for the rails. Starting values, not a copy of any part: caliper your cab and adjust before printing.",
   style:"tapered-rail",frameMount:"tab",mountPositions:[],tabMountPositions:[33,103],set:{
    sliderLength:127, sliderWidth:43, flatBody:true, flatThickness:3.5, taperSide:"under", rockFaceExtra:0, shoulderWidth:0, contourFullness:0,
    frameMountStyle:"tab", bodyMountHolesEnabled:false, bracketEnabled:false, counterboreEnabled:false, mountHoleDia:3.4, insertMode:false,
    mountTabEnabled:true, mountTabLengthMode:"full", mountTabWidth:12, mountTabThickness:3.5, mountTabAngle:90, mountTabHoleInset:6,
    mountTabDropZ:0, mountTabBridgeGap:false, mountTabFlattenTop:false, mountTabFlattenBottom:false, mountTabTopTilt:0, mountTabBottomTilt:0,
    wallPosition:"inboard", tabMountStyle:"through", tabCounterboreEnabled:true, tabCounterboreScrewPreset:"custom", tabCounterboreDiameter:6, tabCounterboreDepth:2,
    tabReinfMode:"auto",
    roundCornersEnabled:false,
    planCornerFrontInboard:0, planCornerFrontOutboard:0, planCornerRearInboard:0, planCornerRearOutboard:17.5,
    lipEnabled:true, lipSide:"both", lipEdge:"outboard", lipHeight:7, lipThickness:2, lipAngleMode:"angle", lipAngle:0, lipPivot:"center",
    lipAutoClearHoles:false, lipConstWall:true,
    edgeChamfer:2,
    endWallOn:true, endWallEnd:"rear", endWallThickness:2.5, endWallHeight:"",
    endTabOn:true, endTabWidth:9, endTabHeight:14.5, endTabThickness:5, endTabProtrude:2, endTabOffsetU:20, endTabHoleDia:3.2, endTabHoleHeight:10,
    endShapeEnabled:false, strapSlotsEnabled:false
  }, fitCuts:[{edge:"outboard",shape:"rampOut",type:"through",start:0,end:108,depth:7,radius:1,reliefDepth:3}]},
  {name:"Cab-only slider, two-angle sides",
   desc:"Flat plate for a cab whose sides run in at two angles, with a lip along the outboard edge and a smooth rock face that ramps up at both ends. Change the length, the width and the lip height to fit. Starting values from a photo, not a copy of any part: caliper your cab and adjust before printing.",
   style:"tapered-rail",frameMount:"auto",mountPositions:[],tabMountPositions:[33,103],across:157.3,bottomZ:12,link:{boltDia:3.3,cbOn:true,cbScrew:"m3",cbDia:6.2,cbDepth:2},set:{ // across: over both sliders at the back, so the width starts right for the frame; bottomZ: Slider height over the skid's belly
    sliderLength:125, sliderWidth:41, flatBody:true, flatThickness:4, taperSide:"under", rockFaceExtra:0, shoulderWidth:0, contourFullness:0,
    twoAngleOn:true, edgeAngleRear:2.7, edgeAngleFront:7.1, edgeBendAt:51,
    frameMountStyle:"tab", bodyMountHolesEnabled:false, bracketEnabled:false, counterboreEnabled:false, mountHoleDia:3.4, insertMode:false,
    mountTabEnabled:true, mountTabLengthMode:"full", mountTabWidth:12, mountTabThickness:5.5, mountTabAngle:90, mountTabHoleInset:6,
    mountTabDropZ:0, mountTabBridgeGap:false, mountTabFlattenTop:false, mountTabFlattenBottom:false, mountTabTopTilt:0, mountTabBottomTilt:0,
    wallPosition:"inboard", tabMountStyle:"through", tabCounterboreEnabled:true, tabCounterboreScrewPreset:"custom", tabCounterboreDiameter:6, tabCounterboreDepth:2,
    tabReinfMode:"auto",
    roundCornersEnabled:false,
    planCornerFrontInboard:0, planCornerFrontOutboard:0, planCornerRearInboard:0, planCornerRearOutboard:9.5,
    lipEnabled:true, lipSide:"both", lipEdge:"outboard", lipHeight:7, lipThickness:2.5, lipThicknessAuto:true, lipAngleMode:"angle", lipAngle:0, lipPivot:"center",
    lipAutoClearHoles:false, lipConstWall:true,
    edgeChamfer:2,
    endWallOn:true, endWallEnd:"rear", endWallThickness:2.5, endWallHeight:"",
    endTabOn:true, endTabAuto:true, endTabWidth:9, endTabHeight:14.5, endTabThickness:5, endTabProtrude:2, endTabOffsetU:16, endTabHoleDia:3.2, endTabHoleHeight:10,
    endShapeEnabled:true, endMirror:true, endCutAngleFront:20, endCutTipFront:2, endCutSoft:3, strapSlotsEnabled:false
  }, fitCuts:[]}
];
/* v0.52.0: a new underside and frame mount for the slider in use; the outline, edge cuts, lip, end wall and end tab stay as they are */
const BOTTOMS=[
  {name:"Shaped, through-body mount",frameMount:"integrated",set:(()=>{ const s=Object.assign({},QUICK_BUILDS.find(b=>b.name==="Through-body mount").set,{flatBody:false,undersideShape:"curved",rampOn:false,taperSide:"under"});
    delete s.strapSlotsEnabled; return s; })()},
  {name:"Flat plate, frame tab",frameMount:"auto",set:{flatBody:true,flatThickness:4,undersideShape:"curved",rampOn:false,taperSide:"under",rockFaceExtra:0,shoulderWidth:0,contourFullness:0,taperCurve:"std",intPocketChamfer:0,
    mountTabEnabled:true,tabReinfMode:"auto"}}
];

