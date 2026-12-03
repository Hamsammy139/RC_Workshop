/* ============================================================================
   src/bumper/standoff.js — the Standoff Designer geometry core as SO.* (the crossing bars)
   Ported VERBATIM from the standalone RC Skid Plate Designer v0.5.0 (index.html lines 2393–2910).
   Runs inside the BumperApp scope (build.js), after src/bumper/deps.js; tests/bumper/bumper-tests.js proves the
   meshes, checks and exports byte-identical to the frozen standalone app (oracles/skid_plate_designer_v0.5.0_*.html).
   ========================================================================== */

/* ---------- E13 crossing bars: the Standoff Designer's geometry core, ported VERBATIM from
   RC-standoff-generator/standoff-designer.html (const TAU ... buildMesh), wrapped in its own scope as SO.*
   tests/run_tests.js proves it equal to the original (tests/standoff-designer_ref.html). ---------- */
const SO = (function () {
const TAU=Math.PI*2;
const N=96; // baseline angular segments for every ring; bumped up for fluted/knurled (see partSegs)

/* clamp a manually-typed number field into [min,max] -- HTML min/max only
   stop the spinner arrows, not the keyboard, so every free-entry
   dimension field is read through this before it ever reaches geometry
   math. NaN/empty (mid-edit, e.g. field cleared to retype) falls back to
   min rather than propagating a NaN into the mesh. */
function clampNum(v,min,max){
  if(!isFinite(v)) return min;
  return Math.max(min,Math.min(max,v));
}

/* ============================================================
   GEOMETRY CORE
   -------------------------------------------------------------
   Two independent axes of variation, composed like a lathe cut:
     - a Z-PROFILE: the part's nominal radius as a function of Z
       (constant / stepped / tapered for the outer wall; the bore's
       through/blind/counterbore/chamfer breakpoints), exactly the
       pattern the original bore profile already used.
     - a THETA-SHAPE: the actual radius at a given (theta, zNominal)
       given that Z-profile's nominal radius at that Z (round /
       square / hex / fluted / D-flat / knurled for the outer wall;
       round / hex / D-flat for the bore).
   Every ring in the mesh is built by sampling a theta-shape function
   at a given nominal radius and Z; walls are extruded between
   consecutive Z-profile breakpoints (connectRings), and a same-Z
   radius jump (a shoulder, a counterbore step, a chamfer corner)
   is just another pair of breakpoints -- connectRings builds a flat
   annulus for those exactly like it builds a sloped wall for the
   others, no special-casing needed. When a ring's nominal radius
   collapses to 0 (blind floor, or a face the bore never reaches),
   it's fanned to a single apex point instead of a coincident ring,
   so the mesh stays free of zero-area degenerate triangles.

   Verified in a headless harness: mesh volume (divergence theorem)
   is checked against an analytic or numerically-integrated volume
   for every shape x bore-shape x chamfer x step/taper x through/
   blind/counterbore x interior-mode combination, and every mesh is
   confirmed edge-manifold (every directed edge paired with its
   exact opposite exactly once).
   ============================================================ */

function roundedSquarePoly(size,filletR){
  const a=size/2, r=Math.max(0,Math.min(filletR||0,a-0.001)), pts=[];
  if(r>0.001){
    const segs=8;
    const arc=(cx,cy,a0,a1)=>{ for(let k=0;k<=segs;k++){ const ang=a0+(a1-a0)*k/segs; pts.push([cx+r*Math.cos(ang),cy+r*Math.sin(ang)]); } };
    arc(a-r,-(a-r),-Math.PI/2,0);
    arc(a-r,a-r,0,Math.PI/2);
    arc(-(a-r),a-r,Math.PI/2,Math.PI);
    arc(-(a-r),-(a-r),Math.PI,3*Math.PI/2);
  } else {
    pts.push([a,-a],[a,a],[-a,a],[-a,-a]);
  }
  return pts;
}
function hexPoly(size){
  const apothem=size/2, R=apothem/Math.cos(Math.PI/6), pts=[];
  for(let k=0;k<6;k++){ const ang=Math.PI/6+k*Math.PI/3; pts.push([R*Math.cos(ang),R*Math.sin(ang)]); }
  return pts;
}
function rayPolyRadius(theta,poly){
  const dx=Math.cos(theta), dy=Math.sin(theta), n=poly.length;
  for(let i=0;i<n;i++){
    const p0=poly[i], p1=poly[(i+1)%n];
    const ex=p1[0]-p0[0], ey=p1[1]-p0[1];
    const D=ex*dy-ey*dx;
    if(Math.abs(D)<1e-9) continue;
    const t=(ex*p0[1]-ey*p0[0])/D, s=(dx*p0[1]-dy*p0[0])/D;
    if(s>=-1e-9&&s<=1+1e-9&&t>1e-9) return t;
  }
  return 0;
}

/* ---- angular segment count for one part. Round/square/hex/D-flat need
   only the baseline N; fluted and (especially) knurled have many more
   angular features than N=96 can resolve without visible aliasing, so
   segment count scales with feature count, capped to keep triangle
   counts sane. Rectangle is a plain 4-corner polygon (no periodic
   detail), but uniform angular sampling doesn't land exactly on its
   corners the way it happens to for a square/hex at N=96 (their corner
   angles are exact multiples of 360/N) -- for a non-square rectangle
   the corners fall between samples, chipping a small triangle off each
   corner, and that chip grows with the width:depth aspect ratio (a
   narrow, elongated rect wastes most of its uniform angular samples on
   the long edges' shallow angular span and starves the corners of
   resolution). Scaling segment count with aspect ratio keeps that
   corner-chip error negligible at any proportions, same "more samples
   where the shape needs them" idea as the flute/knurl cases above.
   Bore shape never needs more than the baseline -- hex/D-flat bores
   are low-frequency -- and outer/bore rings that get stitched into the
   same end-cap annulus always share this one value, which is required
   for connectRings' index-for-index zipping to stay angularly aligned. ---- */
function partSegs(P){
  if(P.shape==="knurled") return Math.max(N,Math.min(1440,P.knurlCount*10));
  if(P.shape==="fluted") return Math.max(N,Math.min(960,P.fluteCount*24));
  if(P.shape==="rect"){
    const ar=Math.max(P.rectW,P.rectD)/Math.max(0.05,Math.min(P.rectW,P.rectD));
    return Math.max(N,Math.min(960,Math.round(N*Math.min(ar,10))));
  }
  return N;
}

/* ---- outer theta-shape: radius at a given angle, for a ring whose
   Z-profile nominal radius is rNominal (== outerSize/2 in the plain
   constant-profile case; a smaller value on a chamfer ring; the zone
   radius on a stepped/tapered ring -- always round in that case, per
   the scope note above). Depths (flute/flat/knurl) are absolute mm,
   not scaled with rNominal, so they shrink correctly along with the
   ring on a chamfer bevel. ---- */
/* ---- rectangle outer shape: width (X) and depth (Y) entered directly,
   independent of one another (not derived from a single diameter). Its
   chamfer ring needs a size at a given Z-profile "rNominal" the same way
   every other shape does; since rect has two independent dimensions, not
   one, rectRref (half the SMALLER of width/depth) is the reference radius
   outerZProfile computes chamfer breakpoints against, and rectDimsAtNominal
   recovers the per-ring width/depth by applying that same inset (R - r)
   uniformly to both dimensions -- so a rect's chamfer ring is still a
   plain (smaller) rectangle, and its cross-section area (w*d) stays exact
   with no numeric integration needed even mid-chamfer. */
function rectPoly(w,d){ return [[w/2,-d/2],[w/2,d/2],[-w/2,d/2],[-w/2,-d/2]]; }
function rectRref(P){ return Math.min(P.rectW,P.rectD)/2; }
function rectDimsAtNominal(rNominal,P){
  const inset=rectRref(P)-rNominal;
  return { w:Math.max(0.05,P.rectW-2*inset), d:Math.max(0.05,P.rectD-2*inset) };
}
function outerRadiusTheta(theta,rNominal,P){
  if(P.shape==="square") return rayPolyRadius(theta,roundedSquarePoly(rNominal*2,P.filletOn?P.filletR:0));
  if(P.shape==="hex") return rayPolyRadius(theta,hexPoly(rNominal*2));
  if(P.shape==="rect"){ const {w,d}=rectDimsAtNominal(rNominal,P); return rayPolyRadius(theta,rectPoly(w,d)); }
  if(P.shape==="fluted") return Math.max(0.02,rNominal-P.fluteDepth*(1-Math.cos(P.fluteCount*theta))/2);
  if(P.shape==="knurled") return Math.max(0.02,rNominal-P.knurlDepth*(1-Math.cos(P.knurlCount*theta))/2);
  if(P.shape==="dflat"){
    const d=Math.max(0.02,rNominal-P.flatDepth);
    let r=rNominal;
    const apply=(ang)=>{ const c=Math.cos(theta-ang); if(c>1e-9){ const rr=d/c; if(rr<r) r=rr; } };
    apply(0);
    if(P.flatCount===2) apply(Math.PI);
    return r;
  }
  return rNominal; // round
}
/* min/max radial extent for a ring of nominal radius rNominal -- linear
   in rNominal for every shape, which is what lets outerMinRadius/
   outerMaxRadius below check only Z-profile breakpoints (see their
   comments for why that's exact, not just a heuristic sample). */
function outerMinRadiusAtNominal(rNominal,P){
  if(P.shape==="fluted") return Math.max(0.02,rNominal-P.fluteDepth);
  if(P.shape==="knurled") return Math.max(0.02,rNominal-P.knurlDepth);
  if(P.shape==="dflat") return Math.max(0.02,rNominal-P.flatDepth);
  if(P.shape==="rect"){ const {w,d}=rectDimsAtNominal(rNominal,P); return Math.min(w,d)/2; } // tightest spot: nearest flat face
  return rNominal; // round/square/hex: apothem == rNominal by construction
}
function outerMaxRadiusAtNominal(rNominal,P){
  if(P.shape==="square") return rNominal*Math.SQRT2;
  if(P.shape==="hex") return rNominal/Math.cos(Math.PI/6);
  if(P.shape==="rect"){ const {w,d}=rectDimsAtNominal(rNominal,P); return Math.hypot(w,d)/2; } // corner-to-corner half-diagonal
  return rNominal; // round/fluted/knurled/dflat all top out at rNominal
}
/* cross-sectional area of a ring of nominal radius rNominal -- exact
   closed forms for round/square/hex (self-similar, area ~ rNominal^2),
   and a high-resolution numeric polar-area integral (composite
   Simpson's rule) for fluted/dflat/knurled, whose absolute-mm depth
   offsets break that self-similarity. This numeric integrator is
   intentionally independent code from the mesh-building ring sampler,
   so it's a genuine check, not the same formula computing its own
   answer. */
function polarArea(rFunc,segs){
  segs = segs||2000; if(segs%2) segs++;
  const h=TAU/segs; let sum=rFunc(0)**2+rFunc(TAU)**2;
  for(let i=1;i<segs;i++){ sum += (i%2===0?2:4)*rFunc(i*h)**2; }
  return (h/3)*sum/2;
}
function outerCrossSectionArea(rNominal,P){
  if(P.shape==="square"){ const s=2*rNominal, rf=Math.min(P.filletOn?P.filletR:0,rNominal-0.001); return s*s-(4-Math.PI)*Math.max(0,rf)*Math.max(0,rf); }
  if(P.shape==="hex") return (Math.sqrt(3)/2)*(2*rNominal)*(2*rNominal);
  if(P.shape==="rect"){ const {w,d}=rectDimsAtNominal(rNominal,P); return w*d; } // exact at every ring, chamfered or not
  if(P.shape==="fluted"||P.shape==="dflat"||P.shape==="knurled") return polarArea(t=>outerRadiusTheta(t,rNominal,P));
  return Math.PI*rNominal*rNominal;
}

/* ---- outer Z-profile: [z,rNominal] breakpoints from bottom (Z=0) to
   top (Z=length). Stepped/tapered OD is round-shape-only (scope note:
   square/hex corner alignment and the combinatorics of stepping a
   fluted/knurled/D-flat profile were out of scope for this pass) and
   is mutually exclusive with the rim chamfer in this revision (see the
   chamfer tooltip) -- both of those are enforced in the UI, and this
   function ignores chamfer whenever it's in stepped/tapered mode as a
   defensive backstop. A same-Z entry pair (the stepped shoulder, or a
   chamfer's corner) is a real Z-profile jump, not a special case. ---*/
function outerZProfile(P){
  const L=P.length, R=P.shape==="rect"?rectRref(P):P.outerSize/2;
  if(P.shape==="round"&&P.odProfileMode==="stepped"){
    const r1=P.odStepD1/2, r2=P.odStepD2/2, l1=Math.max(0.05,Math.min(P.odStepL1,L-0.05));
    return [[0,r1],[l1,r1],[l1,r2],[L,r2]];
  }
  if(P.shape==="round"&&P.odProfileMode==="tapered"){
    return [[0,P.odTaperD0/2],[L,P.odTaperD1/2]];
  }
  const chB=(P.outerChamferMode==="bottom"||P.outerChamferMode==="both")?Math.max(0,Math.min(P.outerChamferSize,L*0.49,R-0.03)):0;
  const chT=(P.outerChamferMode==="top"||P.outerChamferMode==="both")?Math.max(0,Math.min(P.outerChamferSize,L*0.49,R-0.03)):0;
  const pts=[[0,R-chB]];
  if(chB>0.01) pts.push([chB,R]);
  if(chT>0.01) pts.push([L-chT,R]);
  pts.push([L,R-chT]);
  return pts;
}
function outerMinRadius(P){ let m=Infinity; for(const[,r]of outerZProfile(P)) m=Math.min(m,outerMinRadiusAtNominal(r,P)); return m; }
function outerMaxRadius(P){ let m=0; for(const[,r]of outerZProfile(P)) m=Math.max(m,outerMaxRadiusAtNominal(r,P)); return m; }
/* volume between two Z-profile breakpoints: an exact cone-frustum
   formula when the cross-section is a plain circle (round shape, so
   area is a clean function of r alone), otherwise a numeric Simpson
   integration of outerCrossSectionArea along z (handles a chamfer
   bevel on a square/hex/fluted/dflat/knurled ring, where area isn't
   simply proportional to r^2 because of the shape's absolute-mm
   offsets). Reduces to the plain area*height case when r0===r1. */
function outerSegVolume(z0,r0,z1,r1,P){
  const h=z1-z0; if(Math.abs(h)<1e-9) return 0;
  if(Math.abs(r1-r0)<1e-9) return outerCrossSectionArea(r0,P)*h;
  if(P.shape==="round") return Math.PI*h*(r0*r0+r0*r1+r1*r1)/3;
  const steps=20, dz=h/steps; let sum=0;
  for(let i=0;i<=steps;i++){ const r=r0+(r1-r0)*i/steps, w=(i===0||i===steps)?1:(i%2===0?2:4); sum+=w*outerCrossSectionArea(r,P); }
  return sum*dz/3;
}
function outerVolume(P){ let v=0; const prof=outerZProfile(P); for(let i=0;i<prof.length-1;i++){ v+=outerSegVolume(prof[i][0],prof[i][1],prof[i+1][0],prof[i+1][1],P); } return v; }

/* ---- bore theta-shape (round/hex/dflat) -- the MAIN bore body and the
   COUNTERBORE/recess each get their own independently-selectable shape
   now (P.boreShape for the plain bore, P.cbShape for the wider recess at
   an end -- e.g. a round shaft bore through a hex nut pocket, the usual
   real-world combo for locking a bolt with an inset nut), rather than one
   shape applying uniformly through both. Every bore-related function that
   builds or measures a ring is passed a 'kind' tag ("main" or "cb") from
   the Z-profile breakpoint it came from (see boreProfile below) and
   dispatches to P.boreShape or P.cbShape accordingly; cbShape only offers
   round/hex (no D-flat -- a nut pocket has no reason for one), so the
   dflat branch below is only ever reached for kind="main". Hex is sized
   across-flats to rNominal (matching the outer hex convention -- for a
   counterbore this means the size field is the nut's across-flats width,
   entered directly, exactly as requested); a D-flat bore cuts one flat
   inward from the round bore wall by boreFlatDepth. ---- */
function boreRadiusTheta(theta,rNominal,P,kind){
  const shape = kind==="cb" ? P.cbShape : P.boreShape;
  if(shape==="hex") return rayPolyRadius(theta,hexPoly(rNominal*2));
  if(shape==="dflat"){
    const d=Math.max(0.02,rNominal-P.boreFlatDepth);
    const c=Math.cos(theta);
    return c>1e-9 ? Math.min(rNominal,d/c) : rNominal;
  }
  return rNominal;
}
function boreMaxRadiusAtNominal(rNominal,kind,P){
  const shape = kind==="cb" ? P.cbShape : P.boreShape;
  if(shape==="hex") return rNominal/Math.cos(Math.PI/6);
  return rNominal; // round or dflat -- dflat only ever cuts inward
}
function boreCrossSectionArea(rNominal,kind,P){
  const shape = kind==="cb" ? P.cbShape : P.boreShape;
  if(shape==="hex") return (Math.sqrt(3)/2)*(2*rNominal)*(2*rNominal);
  if(shape==="dflat") return polarArea(t=>boreRadiusTheta(t,rNominal,P,kind));
  return Math.PI*rNominal*rNominal;
}

/* bore Z-profile: array of [z,r,kind] breakpoints, z increasing from 0
   (bottom, print-bed side) to the part's length -- a blind bore's last
   point sits at r=0 (kind irrelevant there; see buildPartTris's capFan
   handling). kind is "cb" for a counterbore/recess breakpoint, "main"
   for the plain bore body -- every non-jump (h>0) segment is guaranteed
   to have the same kind at both ends, since kind only ever changes at a
   same-Z jump (the counterbore step), so downstream volume code can just
   read one endpoint's kind per segment. */
function boreProfile(P){
  const L=P.length, pts=[];
  const cbBottomOn=(P.cbMode==="bottom"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  const cbTopOn=P.through&&(P.cbMode==="top"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  let afterBottomZ=0;
  if(cbBottomOn){
    const maxD=P.through?L*0.9:Math.max(0.1,P.blindDepth*0.9);
    const d=Math.min(P.cbDepth,maxD);
    pts.push([0,P.cbR,"cb"],[d,P.cbR,"cb"],[d,P.mainR,"main"]);
    afterBottomZ=d;
  } else {
    pts.push([0,P.mainR,"main"]);
    afterBottomZ=0;
  }
  if(P.through){
    if(cbTopOn){
      const maxD=Math.max(0.1,L-afterBottomZ-0.5);
      const d=Math.min(P.cbDepth,maxD);
      const z1=Math.max(L-d,afterBottomZ);
      pts.push([z1,P.mainR,"main"],[z1,P.cbR,"cb"],[L,P.cbR,"cb"]);
    } else {
      pts.push([L,P.mainR,"main"]);
    }
  } else {
    const bd=Math.max(afterBottomZ+0.2,Math.min(P.blindDepth,L-0.2));
    pts.push([bd,P.mainR,"main"],[bd,0,"main"]);
  }
  return pts;
}
/* wraps boreProfile with optional entry chamfers at either end -- a
   chamfer widens the mouth (removes more wall material there), so it's
   an outward taper: [0, r0+ch] -> [ch, r0] at the bottom, mirrored at
   the top. Disabled (defensively, even if UI state disagrees) at any
   end that already has an active counterbore, and 'top' only applies
   on a through bore, same rule as counterbore's own top/both gating --
   since chamfer only ever touches a non-counterbored end, its inserted
   breakpoints are always kind "main". Each chamfer is clamped against
   the distance to its neighboring breakpoint so it can never overtake a
   nearby counterbore step or a shallow blind floor. */
function boreProfileWithChamfer(P){
  const prof=boreProfile(P);
  if(!P.hasBore) return prof;
  const cbBottomOn=(P.cbMode==="bottom"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  const cbTopOn=P.through&&(P.cbMode==="top"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  let out=prof.slice();
  if(!cbBottomOn&&(P.boreChamferMode==="bottom"||P.boreChamferMode==="both")){
    const nextZ=out.length>1?out[1][0]:P.length;
    const ch=Math.max(0,Math.min(P.boreChamferSize,nextZ*0.9));
    if(ch>0.01){ const r0=out[0][1]; out[0]=[0,r0+ch,"main"]; out.splice(1,0,[ch,r0,"main"]); }
  }
  if(P.through&&!cbTopOn&&(P.boreChamferMode==="top"||P.boreChamferMode==="both")){
    const n=out.length, prevZ=n>1?out[n-2][0]:0, rTop=out[n-1][1];
    const ch=Math.max(0,Math.min(P.boreChamferSize,(P.length-prevZ)*0.9));
    if(ch>0.01){ out[n-1]=[P.length,rTop+ch,"main"]; out.splice(n-1,0,[P.length-ch,rTop,"main"]); }
  }
  return out;
}
function boreSegVolume(z0,r0,z1,r1,kind,P){
  const h=z1-z0; if(Math.abs(h)<1e-9) return 0;
  if(Math.abs(r1-r0)<1e-9) return boreCrossSectionArea(r0,kind,P)*h;
  const shape = kind==="cb" ? P.cbShape : P.boreShape;
  if(shape==="round") return Math.PI*h*(r0*r0+r0*r1+r1*r1)/3;
  const steps=20, dz=h/steps; let sum=0;
  for(let i=0;i<=steps;i++){ const r=r0+(r1-r0)*i/steps, w=(i===0||i===steps)?1:(i%2===0?2:4); sum+=w*boreCrossSectionArea(r,kind,P); }
  return sum*dz/3;
}
function boreVolume(P){
  if(!P.hasBore) return 0;
  const prof=boreProfileWithChamfer(P); let v=0;
  for(let i=0;i<prof.length-1;i++) v+=boreSegVolume(prof[i][0],prof[i][1],prof[i+1][0],prof[i+1][1],prof[i][2],P);
  return v;
}
function analyticVolume(P){ return outerVolume(P)-boreVolume(P); }

/* ---- wall stock: the minimum (outer boundary - bore boundary)
   distance anywhere along the part. Both outerMinRadiusAtNominal and
   boreMaxRadiusAtNominal are LINEAR in their nominal radius for every
   shape here, and each nominal radius is itself piecewise-LINEAR in Z
   (the Z-profile breakpoints) -- so their difference is piecewise-
   linear in Z too, which means its minimum is mathematically
   guaranteed to land on a breakpoint of the combined (outer union
   bore) breakpoint set. Sampling exactly those z's is therefore exact,
   not just a heuristic check. At an exact same-Z jump (a shoulder, a
   chamfer corner, a counterbore step) both sides are sampled, and the
   tighter (outer-min-side) / wider (bore-max-side) reading is used at
   that instant, which is the conservative (never overstates wall
   stock) choice at a discontinuity. ---- */
function computeWallStock(P){
  if(!P.hasBore) return outerMinRadius(P);
  const oProf=outerZProfile(P), bProf=boreProfileWithChamfer(P);
  const zs=new Set([0,P.length]);
  oProf.forEach(([z])=>zs.add(z)); bProf.forEach(([z])=>zs.add(z));
  const sampleOuterMin=(z)=>{
    for(let i=0;i<oProf.length-1;i++){
      const [z0,r0]=oProf[i],[z1,r1]=oProf[i+1];
      if(z>=z0-1e-6&&z<=z1+1e-6){
        if(Math.abs(z1-z0)<1e-9) return outerMinRadiusAtNominal(Math.min(r0,r1),P);
        return outerMinRadiusAtNominal(r0+(r1-r0)*(z-z0)/(z1-z0),P);
      }
    }
    return outerMinRadiusAtNominal(oProf[oProf.length-1][1],P);
  };
  // bore side is kind-aware: at a same-Z jump the two sides can now be
  // DIFFERENT shapes (a round main bore stepping into a hex counterbore),
  // so each side must be transformed through boreMaxRadiusAtNominal with
  // its OWN kind before comparing -- picking the max raw radius first
  // (as the outer side safely can, since one kind applies throughout)
  // would be wrong here.
  const sampleBoreMax=(z)=>{
    for(let i=0;i<bProf.length-1;i++){
      const [z0,r0,k0]=bProf[i],[z1,r1,k1]=bProf[i+1];
      if(z>=z0-1e-6&&z<=z1+1e-6){
        if(Math.abs(z1-z0)<1e-9) return Math.max(boreMaxRadiusAtNominal(r0,k0,P),boreMaxRadiusAtNominal(r1,k1,P));
        return boreMaxRadiusAtNominal(r0+(r1-r0)*(z-z0)/(z1-z0),k0,P);
      }
    }
    const last=bProf[bProf.length-1];
    return boreMaxRadiusAtNominal(last[1],last[2],P);
  };
  let minWall=Infinity;
  for(const z of zs) minWall=Math.min(minWall, sampleOuterMin(z)-sampleBoreMax(z));
  return minWall;
}

function ringAt(r,z,segs){
  const pts=[];
  for(let i=0;i<segs;i++){ const t=TAU*i/segs; pts.push([r*Math.cos(t),r*Math.sin(t),z]); }
  return pts;
}
function buildThetaRing(thetaFn,rNominal,z,P,segs,extra){
  const pts=[];
  for(let i=0;i<segs;i++){ const t=TAU*i/segs; const r=thetaFn(t,rNominal,P,extra); pts.push([r*Math.cos(t),r*Math.sin(t),z]); }
  return pts;
}
function connectRings(ringA,ringB,out,flip){
  const n=ringA.length;
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    const a0=ringA[i],a1=ringA[j],b0=ringB[i],b1=ringB[j];
    if(!flip){ out.push(a0,a1,b1); out.push(a0,b1,b0); }
    else { out.push(a0,b1,a1); out.push(a0,b0,b1); }
  }
}
/* fan of triangles from a ring down to a single apex point -- the
   non-degenerate half of what connectRings would build against a
   coincident (r=0) ring, built directly instead (see header comment). */
function capFan(ring,apex,out,flip){
  const n=ring.length;
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    if(!flip) out.push(ring[i],ring[j],apex);
    else out.push(ring[i],apex,ring[j]);
  }
}
/* one part's triangle soup, as an array of [x,y,z] points (every 3 = 1 tri).
   Outer wall: extruded along outerZProfile's breakpoints (round/stepped/
   tapered Z-variation) with outerRadiusTheta's angular shape (square/
   hex/fluted/dflat/knurled) at each ring -- flip=false throughout,
   including at a same-Z shoulder/chamfer-corner jump, which is provably
   correct regardless of whether the radius increases or decreases at
   that jump (see the geometry design notes kept alongside this file's
   verification harness): each breakpoint pair is ordered bottom-side-
   then-top-side, and connectRings' winding for two coplanar rings in
   that order always faces outward on whichever side has less material,
   the same relationship the plain constant-radius wall already relied
   on. Bore wall: same idea with boreRadiusTheta, flip=true throughout
   (unchanged orientation convention from the original bore code), now
   walking boreProfileWithChamfer's breakpoints instead of the bare
   through/blind/counterbore profile. */
function buildPartTris(P){
  const out=[];
  const segs=partSegs(P);

  const oProf=outerZProfile(P);
  for(let i=0;i<oProf.length-1;i++){
    const [z0,r0]=oProf[i], [z1,r1]=oProf[i+1];
    if(Math.abs(z0-z1)<1e-9&&Math.abs(r0-r1)<1e-9) continue;
    connectRings(buildThetaRing(outerRadiusTheta,r0,z0,P,segs),buildThetaRing(outerRadiusTheta,r1,z1,P,segs),out,false);
  }
  const outerBottomR=oProf[0][1], outerTopR=oProf[oProf.length-1][1];
  const outerBottom=buildThetaRing(outerRadiusTheta,outerBottomR,0,P,segs);
  const outerTop=buildThetaRing(outerRadiusTheta,outerTopR,P.length,P,segs);

  // no interior bore at all (solid disc/shim): skip the bore-wall profile
  // entirely -- both end radii stay at 0, so the caps below fan straight
  // across the full face, same as the "face never reaches r=0" case did.
  let bottomInnerR=0, topInnerR=0, bottomInnerRing=null, topInnerRing=null;
  if(P.hasBore){
    const prof=boreProfileWithChamfer(P);
    for(let i=0;i<prof.length-1;i++){
      const [z0,r0,k0]=prof[i], [z1,r1,k1]=prof[i+1];
      if(Math.abs(z0-z1)<1e-9&&Math.abs(r0-r1)<1e-9) continue;
      // a same-Z jump between different kinds (the counterbore step) is
      // exactly the same "connect two differently-shaped coplanar rings"
      // technique already proven for the outer-to-bore end-cap annulus --
      // e.g. a round main bore stepping into a hex counterbore pocket.
      if(r1<1e-6) capFan(buildThetaRing(boreRadiusTheta,r0,z0,P,segs,k0),[0,0,z1],out,true);
      else if(r0<1e-6) capFan(buildThetaRing(boreRadiusTheta,r1,z1,P,segs,k1),[0,0,z0],out,false);
      else connectRings(buildThetaRing(boreRadiusTheta,r0,z0,P,segs,k0),buildThetaRing(boreRadiusTheta,r1,z1,P,segs,k1),out,true);
    }
    bottomInnerR=prof[0][1]; topInnerR=prof[prof.length-1][1];
    if(bottomInnerR>=1e-6) bottomInnerRing=buildThetaRing(boreRadiusTheta,bottomInnerR,0,P,segs,prof[0][2]);
    if(topInnerR>=1e-6) topInnerRing=buildThetaRing(boreRadiusTheta,topInnerR,P.length,P,segs,prof[prof.length-1][2]);
  }
  if(bottomInnerR<1e-6) capFan(outerBottom,[0,0,0],out,true);
  else connectRings(outerBottom,bottomInnerRing,out,true);
  if(topInnerR<1e-6) capFan(outerTop,[0,0,P.length],out,false);
  else connectRings(outerTop,topInnerRing,out,false);
  return out;
}
function trisToFloat32(tris){
  const arr=new Float32Array(tris.length*3);
  for(let i=0;i<tris.length;i++){ arr[i*3]=tris[i][0]; arr[i*3+1]=tris[i][1]; arr[i*3+2]=tris[i][2]; }
  return arr;
}
/* full export/preview mesh: one part, or an array of `qty` copies laid
   out on a square-ish grid with `gutter` mm between neighbours. Copies
   are simply translated, non-overlapping prints -- no boolean fusion
   needed since they never touch. */
function buildMesh(P){
  const oneTris=buildPartTris(P);
  if(P.exportMode!=="array"||P.qty<=1){
    return {pos:trisToFloat32(oneTris),partCount:1,footprint:outerMaxRadius(P)*2};
  }
  const qty=P.qty;
  const cols=P.gridColsMode==="custom" ? Math.max(1,Math.min(qty,P.gridCols)) : Math.ceil(Math.sqrt(qty));
  const rows=Math.ceil(qty/cols);
  const cell=outerMaxRadius(P)*2+P.gutter;
  const totalW=(cols-1)*cell, totalH=(rows-1)*cell;
  const all=[];
  for(let k=0;k<qty;k++){
    const cx=k%cols, cy=Math.floor(k/cols);
    const dx=cx*cell-totalW/2, dy=cy*cell-totalH/2;
    for(const p of oneTris) all.push([p[0]+dx,p[1]+dy,p[2]]);
  }
  return {pos:trisToFloat32(all),partCount:qty,footprint:Math.max(totalW,totalH)+outerMaxRadius(P)*2};
}
  return { N, TAU, clampNum, partSegs, outerRadiusTheta, outerZProfile, outerMinRadius, outerMaxRadius, outerVolume, boreProfile, boreProfileWithChamfer, boreVolume,
    analyticVolume, computeWallStock, buildPartTris, trisToFloat32, buildMesh };
})();
