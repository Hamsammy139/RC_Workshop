/* ============================================================================
   src/battery/battery-core.js — v0.9.0: the Battery tray tab's geometry, VERBATIM from the standalone RC Battery Tray
   generator (battery_tray_designer.html, frozen in oracles/battery_tray_designer_frozen-2026-11-29.html): from
   "const TAU" up to its STL EXPORT section. build.js wraps it with battery-ui.js in BatteryTrayApp (prefix bt-), so its
   names (polyArea, loftAxis, QUICK_BUILDS...) never meet the other apps'. Pure: no DOM.
   tests/battery/battery-tests.js builds every case through this file and through the frozen standalone: same bytes.
   v0.26.0 (Battery_Tray_Wall_Mount_Holes_Spec.md): two additions, both off on every saved tray, so the standalone's bytes
   still come out for every design that doesn't use them: P.floorHolesOn === false (no floor holes, no bosses, the floor on
   the bed) and wall mount holes (P.wallHolesX / P.wallHolesY, see wallHoleLayout and buildWallLattice below).
   ========================================================================== */
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ============================================================
   GEOMETRY CORE  (pure -- no DOM access below this block until the
   UI-WIRING marker further down)
   Coordinate convention, local tray space (x,u,v):
     x — along the tray's length, 0..floorL
     u — across the tray's width, 0..floorW
     v — height, 0 at the chassis-rail contact face, upward
   Reuses the same loft/annular-prism primitives and "deliberately
   overlapping additive solids, no CSG" convention as the companion
   rock-slider / tire-insert generators in this project family.
   ============================================================ */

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
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    const P00=point3(axis,lo,profileLo[i]), P01=point3(axis,lo,profileLo[j]);
    const P10=point3(axis,hi,profileHi[i]), P11=point3(axis,hi,profileHi[j]);
    T(P00,P01,P11); T(P00,P11,P10);
  }
  if(capLo) for(const [a,b,c] of triangulate(profileLo))
    T(point3(axis,lo,profileLo[c]),point3(axis,lo,profileLo[b]),point3(axis,lo,profileLo[a]));
  if(capHi) for(const [a,b,c] of triangulate(profileHi))
    T(point3(axis,hi,profileHi[a]),point3(axis,hi,profileHi[b]),point3(axis,hi,profileHi[c]));
}

function annularPrism(cu,cv,axis,lo,hi,rOuter,rInner,segs,out){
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
      T(point3(axis,hi,oa),point3(axis,hi,ob),point3(axis,hi,ib));
      T(point3(axis,hi,oa),point3(axis,hi,ib),point3(axis,hi,ia));
      T(point3(axis,lo,oa),point3(axis,lo,ib),point3(axis,lo,ob));
      T(point3(axis,lo,oa),point3(axis,lo,ia),point3(axis,lo,ib));
    }
  }
  if(rInner<=0){
    for(let i=0;i<segs;i++){
      const j=(i+1)%segs, oa=outerAt(i), ob=outerAt(j);
      T(point3(axis,hi,[cu,cv]),point3(axis,hi,oa),point3(axis,hi,ob));
      T(point3(axis,lo,[cu,cv]),point3(axis,lo,ob),point3(axis,lo,oa));
    }
  }
}

/* generic axis-aligned rectangle in whatever 2D profile plane the caller
   is working in (x,y for the floor; y,z or x,z for a wall run) */
function rectPoly(a0,a1,b0,b1){ return ensureCCW([[a0,b0],[a1,b0],[a1,b1],[a0,b1]]); }
function chamferRect(a0,a1,b0,b1,c){
  c=Math.max(0,Math.min(c,(a1-a0)/2-0.15,(b1-b0)/2-0.15));
  if(c<0.05) return rectPoly(a0,a1,b0,b1);
  return ensureCCW([
    [a0+c,b0],[a1-c,b0],[a1,b0+c],
    [a1,b1-c],[a1-c,b1],[a0+c,b1],
    [a0,b1-c],[a0,b0+c]
  ]);
}
/* same corner math as chamferRect, but each of the 4 corners is chamfered
   independently (sel.bl/br/tr/tl) -- used by bandedFloor so only the cells
   that actually sit on the tray's true outer corner get the chamfer;
   interior cells bordering a hole/slot cutout stay square. */
function chamferRectSel(a0,a1,b0,b1,c,sel){
  c=Math.max(0,Math.min(c,(a1-a0)/2-0.15,(b1-b0)/2-0.15));
  if(c<0.05||!(sel.bl||sel.br||sel.tr||sel.tl)) return rectPoly(a0,a1,b0,b1);
  const pts=[];
  if(sel.bl) pts.push([a0,b0+c],[a0+c,b0]); else pts.push([a0,b0]);
  if(sel.br) pts.push([a1-c,b0],[a1,b0+c]); else pts.push([a1,b0]);
  if(sel.tr) pts.push([a1,b1-c],[a1-c,b1]); else pts.push([a1,b1]);
  if(sel.tl) pts.push([a0+c,b1],[a0,b1-c]); else pts.push([a0,b1]);
  return ensureCCW(pts);
}

/* Floor plate with rectangular cutouts (mount-hole bosses + bottom strap
   slots), built the exact same "many small watertight boxes, no CSG" way
   buildWallRunX/Y already cut their slots through a wall -- split the
   outer rectangle into a lattice of X x Y cells at every cutout's
   boundaries, then loft whichever cells don't fall inside a cutout as
   their own independently-capped box. A solid cell simply doesn't extend
   past its own edge, so the cutout's side wall is exposed automatically;
   no separate "bore wall" step is needed for rectangular openings. Circular
   mount holes are approximated by the *inscribed* square of the boss
   radius (half-side = bossR/sqrt2) rather than the true circle -- that
   square sits entirely inside the boss's own solid annulus (bossR ring),
   so the annularPrism boss supplies the rest of the circular material and
   the true circular bore (radius holeR) ends up open either way. Fixes the
   "mount holes don't go through" bug: the floor used to be one solid
   rectangle with no hole cut at all, so it silently filled back in the
   bore the boss annulus had opened up. */
function bandedFloor(P,floorL,floorW,holeRects,z0,zTop,out){
  if(!holeRects.length){
    const poly=P.chamferOn?chamferRect(0,floorL,0,floorW,P.chamferSize):rectPoly(0,floorL,0,floorW);
    loftAxis(poly,'v',z0,zTop,out,true,true);
    return;
  }
  const xs=new Set([0,floorL]), ys=new Set([0,floorW]);
  for(const h of holeRects){
    xs.add(clamp(h.x0,0,floorL)); xs.add(clamp(h.x1,0,floorL));
    ys.add(clamp(h.y0,0,floorW)); ys.add(clamp(h.y1,0,floorW));
  }
  const xsA=[...xs].sort((a,b)=>a-b), ysA=[...ys].sort((a,b)=>a-b);
  for(let i=0;i<xsA.length-1;i++){
    const xa=xsA[i], xb=xsA[i+1];
    if(xb-xa<0.05) continue;
    for(let j=0;j<ysA.length-1;j++){
      const ya=ysA[j], yb=ysA[j+1];
      if(yb-ya<0.05) continue;
      const cx=(xa+xb)/2, cy=(ya+yb)/2;
      let inHole=false;
      for(const h of holeRects){
        if(cx>h.x0+1e-6&&cx<h.x1-1e-6&&cy>h.y0+1e-6&&cy<h.y1-1e-6){inHole=true;break;}
      }
      if(inHole) continue;
      const atX0=Math.abs(xa-0)<1e-6, atX1=Math.abs(xb-floorL)<1e-6;
      const atY0=Math.abs(ya-0)<1e-6, atY1=Math.abs(yb-floorW)<1e-6;
      const poly=P.chamferOn
        ? chamferRectSel(xa,xb,ya,yb,P.chamferSize,{bl:atX0&&atY0,br:atX1&&atY0,tr:atX1&&atY1,tl:atX0&&atY1})
        : rectPoly(xa,xb,ya,yb);
      loftAxis(poly,'v',z0,zTop,out,true,true);
    }
  }
}

/* Bottom (through-floor) strap slot rectangles -- independent of the
   side-wall strap slots, for a strap that loops under the tray and over
   the top of the pack. X group = slots near the front/rear ends, each
   running across the width (strap travels lengthwise); Y group = slots
   near the left/right ends, each running across the length (strap
   travels widthwise). With a saddle-pack divider present, an X slot would
   otherwise run straight through the printed divider wall -- per the
   feature request, that case is resolved by keeping the X slots to the
   outer thirds of the floor (splitting each end's slot into a left-cell
   and right-cell opening either side of the divider) rather than cutting
   through it; the Y group never crosses the divider since its slots sit
   near the left/right Y edges, away from the centerline. */
function bottomSlotRects(P,floorL,floorW,holePts,bossR){
  const rects=[];
  if(!P.bottomStrapOn||(!P.bottomStrapX&&!P.bottomStrapY)) return {rects,clearMin:null,bossConflict:false};
  // width = the opening's cross/strap-width dimension (existing control);
  // depth = the opening's other dimension, along the direction of travel
  // -- used to be derived as clamp(width*0.35,5,12) with no way to dial
  // it in on its own; now it's the independent "Bottom slot length"
  // control instead, per the feature request.
  const w=Math.max(4,P.bottomSlotWidth), depth=Math.max(2,P.bottomSlotLength);
  const wt=P.wallThickness, edgeMargin=wt+1.5;
  const insetX=Math.min(P.bottomSlotInset,floorL/2-depth/2-edgeMargin-0.5);
  const insetY=Math.min(P.bottomSlotInset,floorW/2-depth/2-edgeMargin-0.5);

  if(P.bottomStrapX && insetX>0){
    const cxs=[edgeMargin+Math.max(insetX,depth/2),floorL-edgeMargin-Math.max(insetX,depth/2)];
    for(const cx of cxs){
      if(P.saddleOn){
        const cy0=floorW/2, gap=P.dividerGap/2;
        const lY0=edgeMargin, lY1=cy0-gap-1, rY0=cy0+gap+1, rY1=floorW-edgeMargin;
        if(lY1-lY0>3) rects.push({x0:cx-depth/2,x1:cx+depth/2,y0:lY0,y1:Math.min(lY1,lY0+w)});
        if(rY1-rY0>3) rects.push({x0:cx-depth/2,x1:cx+depth/2,y0:Math.max(rY0,rY1-w),y1:rY1});
      } else {
        const half=Math.min(w/2,floorW/2-edgeMargin);
        if(half>2) rects.push({x0:cx-depth/2,x1:cx+depth/2,y0:floorW/2-half,y1:floorW/2+half});
      }
    }
  }
  if(P.bottomStrapY && insetY>0){
    const cys=[edgeMargin+Math.max(insetY,depth/2),floorW-edgeMargin-Math.max(insetY,depth/2)];
    const half=Math.min(w/2,floorL/2-edgeMargin);
    if(half>2) for(const cy of cys) rects.push({x0:floorL/2-half,x1:floorL/2+half,y0:cy-depth/2,y1:cy+depth/2});
  }
  for(const r of rects){ r.x0=clamp(r.x0,0,floorL); r.x1=clamp(r.x1,0,floorL); r.y0=clamp(r.y0,0,floorW); r.y1=clamp(r.y1,0,floorW); }

  let clearMin=Infinity, bossConflict=false;
  for(const r of rects){
    for(const [hx,hy] of holePts){
      const dx=Math.max(r.x0-hx,0,hx-r.x1), dy=Math.max(r.y0-hy,0,hy-r.y1);
      const d=Math.hypot(dx,dy)-bossR;
      if(d<clearMin) clearMin=d;
      if(d<0.3) bossConflict=true;
    }
    const edgeClear=Math.min(r.x0,floorL-r.x1,r.y0,floorW-r.y1);
    if(edgeClear<clearMin) clearMin=edgeClear;
  }
  if(clearMin===Infinity) clearMin=null;
  return {rects,clearMin,bossConflict};
}

/* Distance from a point to the tray's own outer boundary -- the four
   straight edges, and (when the corner chamfer is on) the four diagonal
   chamfer cut-lines too. Each chamfer line is just a half-plane
   (x+y=c near the (0,0) corner, etc.), so its signed distance formula
   is well-behaved everywhere on the floor, not just near that corner:
   far from a given corner the sum is large and that half-plane simply
   isn't the binding constraint, so no local/regional branching is
   needed -- taking the min across all 8 candidates is the true
   distance to the resulting (rectangle-with-cut-corners) octagon.
   Used by the "Hole edge clear" check (mount-hole insets down to the
   tray edge) and by the X/Y mount-hole offset clamp. */
function floorEdgeClearance(floorL,floorW,chamferOn,chamferSize,x,y){
  let d=Math.min(x,floorL-x,y,floorW-y);
  if(chamferOn){
    const c=Math.max(0,Math.min(chamferSize,floorL/2-0.15,floorW/2-0.15));
    if(c>=0.05){
      const SQ2=Math.SQRT2;
      d=Math.min(d,(x+y-c)/SQ2);
      d=Math.min(d,((floorL-x)+y-c)/SQ2);
      d=Math.min(d,((floorL-x)+(floorW-y)-c)/SQ2);
      d=Math.min(d,(x+(floorW-y)-c)/SQ2);
    }
  }
  return d;
}

function evenXPositions(count,length,inset){
  const n=Math.max(1,count|0);
  const lo=Math.min(inset,length/2-0.5), hi=Math.max(length-inset,length/2+0.5);
  if(n===1) return [length/2];
  const out=[]; for(let i=0;i<n;i++) out.push(lo+(hi-lo)*i/(n-1));
  return out;
}

/* deliberate-overlap margin at every joint -- sized off the actual print
   settings and capped at half the thinnest wall it's plunging into, the
   same convention this project's tire-insert generator settled on after
   a flat 0.3mm margin proved too thin to reliably beat a slicer's own
   mesh-union noise floor. */
function ov(P){
  return clamp(P.nozzle*1.5, 0.3, Math.min(P.wallThickness,P.floorThickness)*0.5);
}

function footprint(P){
  const pocketL=P.battLength+2*P.clearance;
  const pocketWtot=P.battWidth+2*P.clearance;
  const floorL=pocketL+2*P.wallThickness;
  const floorW=pocketWtot+2*P.wallThickness;
  return {pocketL,pocketWtot,floorL,floorW};
}

function mountHolePositions(P,floorL,floorW,bossR){
  const total=clamp(Math.round(P.holeCount),2,6);
  const pairs=Math.floor(total/2), rem=total-pairs*2;
  const axisY=P.holeAxis==='y'; // columns spaced across the width, paired along the length
  const colLen=axisY?floorW:floorL;   // axis the columns are spaced along
  const spanLen=axisY?floorL:floorW;  // axis the rail-spacing pair sits across
  const inset=Math.min(P.holeInset,colLen/2-2);
  const cs=pairs>0?evenXPositions(pairs,colLen,inset):[];
  const holeR=P.holeDia/2;
  const offRaw=P.railSpacing/2;
  const offMax=Math.max(2,spanLen/2-P.holeInset-holeR-0.5);
  const off=Math.max(2,Math.min(offRaw,offMax));
  const clampedByFit=offRaw>offMax+0.01;
  let pts=[];
  for(const c of cs){
    if(axisY){ pts.push([floorL/2-off,c]); pts.push([floorL/2+off,c]); }
    else { pts.push([c,floorW/2-off]); pts.push([c,floorW/2+off]); }
  }
  if(rem===1) pts.push([floorL/2,floorW/2]);

  // X/Y offset -- translates the whole pattern from the default (centered)
  // position computed above. Axis/rail-spacing/inset still define the
  // pattern's shape; offset just slides it, the way you'd slide a stencil
  // rather than redraw it. Hard-clamped per point (margin = boss radius
  // plus a hair) so an extreme offset can't push a hole's boss off the
  // tray or make bandedFloor/annularPrism build nonsense geometry --
  // clampedByOffset flags when that clamp actually engaged, same
  // bad/warn-surfacing idea as clampedByFit above. A boss that's
  // technically on the tray but now clipping the outer wall/corner is
  // caught separately by the finer, chamfer-aware "Hole edge clear"
  // metric (floorEdgeClearance) computed by the caller.
  const margin=Math.max((bossR||0)+0.5, holeR+1.5);
  let clampedByOffset=false;
  if(P.holeOffX||P.holeOffY){
    pts=pts.map(([x,y])=>{
      const nx=x+(P.holeOffX||0), ny=y+(P.holeOffY||0);
      const lo1=Math.min(margin,floorL/2), hi1=Math.max(floorL-margin,floorL/2);
      const lo2=Math.min(margin,floorW/2), hi2=Math.max(floorW-margin,floorW/2);
      const cx=clamp(nx,lo1,hi1), cy=clamp(ny,lo2,hi2);
      if(Math.abs(cx-nx)>0.01||Math.abs(cy-ny)>0.01) clampedByOffset=true;
      return [cx,cy];
    });
  }
  return {pts,clampedByFit,clampedByOffset,spacingUsed:2*off}; // v0.29.0: the spacing the holes got, for the check message
}

function slotRangesAlong(len,count,width){
  if(count<=0) return [];
  const inset=Math.max(width*0.7,len*0.12,width/2+1);
  const xs=evenXPositions(count,len,inset);
  return xs.map(x=>[x-width/2,x+width/2]);
}

/* wall running along X at a fixed [y0,y1] band, from xA..xB. With no
   slots it's one capped box; with slots it's three vertical bands
   (continuous below, gapped at the slot height, continuous above) so a
   slot is a real enclosed opening through the wall rather than a notch
   open at the rim. Every box is independently capped and deliberately
   overlapped into its neighbors -- same "many small watertight solids,
   let the slicer union them" convention as the rest of this file family. */
function buildWallRunX(y0,y1,xA,xB,z0,z1,slotRanges,slotZ0,slotZ1,o,out){
  if(xB-xA<0.1) return;
  if(!slotRanges.length){ loftAxis(rectPoly(y0,y1,z0,z1),'x',xA,xB,out,true,true); return; }
  if(slotZ0-z0>0.2) loftAxis(rectPoly(y0,y1,z0,slotZ0+o),'x',xA,xB,out,true,true);
  if(z1-slotZ1>0.2) loftAxis(rectPoly(y0,y1,slotZ1-o,z1),'x',xA,xB,out,true,true);
  const sorted=slotRanges.slice().sort((a,b)=>a[0]-b[0]);
  let cx=xA; const segs=[];
  for(const [s0,s1] of sorted){
    const a=clamp(s0,xA,xB), b=clamp(s1,xA,xB);
    if(a>cx) segs.push([cx,a]);
    cx=Math.max(cx,b);
  }
  if(cx<xB) segs.push([cx,xB]);
  for(const [a,b] of segs) if(b-a>0.3) loftAxis(rectPoly(y0,y1,slotZ0,slotZ1),'x',a,b,out,true,true);
}
/* same idea, extruded along Y instead of X (left/right walls) */
function buildWallRunY(x0,x1,yA,yB,z0,z1,slotRanges,slotZ0,slotZ1,o,out){
  if(yB-yA<0.1) return;
  if(!slotRanges.length){ loftAxis(rectPoly(x0,x1,z0,z1),'u',yA,yB,out,true,true); return; }
  if(slotZ0-z0>0.2) loftAxis(rectPoly(x0,x1,z0,slotZ0+o),'u',yA,yB,out,true,true);
  if(z1-slotZ1>0.2) loftAxis(rectPoly(x0,x1,slotZ1-o,z1),'u',yA,yB,out,true,true);
  const sorted=slotRanges.slice().sort((a,b)=>a[0]-b[0]);
  let cy=yA; const segs=[];
  for(const [s0,s1] of sorted){
    const a=clamp(s0,yA,yB), b=clamp(s1,yA,yB);
    if(a>cy) segs.push([cy,a]);
    cy=Math.max(cy,b);
  }
  if(cy<yB) segs.push([cy,yB]);
  for(const [a,b] of segs) if(b-a>0.3) loftAxis(rectPoly(x0,x1,slotZ0,slotZ1),'u',a,b,out,true,true);
}

/* lid + latch: a cap plate sized to the tray's own outer footprint,
   resting on the wall tops, with a shallow skirt that friction-fits just
   inside the pocket opening for retention. Exported as its own separate
   (non-fused) solid at its true assembled height, same "multiple solids
   in one STL" convention already used by this project family's
   split-piece and twin-rail features. */
function buildLid(P,floorL,floorW,wallZtop){
  const out=[];
  const wt=P.wallThickness, o=ov(P);
  const lipDepth=Math.min(4,P.wallHeight*0.3);
  const fitClear=0.35;
  const lidT=P.floorThickness;
  const innerL0=wt+fitClear, innerL1=floorL-wt-fitClear;
  const innerW0=wt+fitClear, innerW1=floorW-wt-fitClear;
  if(innerL1-innerL0<2||innerW1-innerW0<2) return new Float32Array(0);
  const capPoly=P.chamferOn?chamferRect(0,floorL,0,floorW,P.chamferSize):rectPoly(0,floorL,0,floorW);
  loftAxis(capPoly,'v',wallZtop,wallZtop+lidT,out,true,true);
  const skirtT=Math.max(1.2,wt*0.5);
  const zA=wallZtop-lipDepth, zB=wallZtop+0.2;
  buildWallRunX(innerW0,innerW0+skirtT,innerL0,innerL1,zA,zB,[],0,0,o,out);
  buildWallRunX(innerW1-skirtT,innerW1,innerL0,innerL1,zA,zB,[],0,0,o,out);
  buildWallRunY(innerL0,innerL0+skirtT,innerW0+skirtT,innerW1-skirtT,zA,zB,[],0,0,o,out);
  buildWallRunY(innerL1-skirtT,innerL1,innerW0+skirtT,innerW1-skirtT,zA,zB,[],0,0,o,out);
  return new Float32Array(out);
}

/* ---------- v0.26.0: wall mount holes ----------
   Round, flush holes straight through the walls, for bolting the tray to a bulkhead or a side plate. Built the floor's
   way (no CSG): a wall with holes is a lattice of capped boxes in its own plane (along x Z), split at every opening's
   edges (strap slots and hole squares), and each hole's square is filled back in by a ring (annularPrism) running
   through the wall's thickness, so the bore stays round. The square is the inscribed square of the ring (half-side
   rW/sqrt2); rW is at least r*sqrt2 + 0.3 so the square always covers the bore. A wall with no holes keeps
   buildWallRunX / buildWallRunY, unchanged.
   Groups: X walls (run along X, at Y = 0 "y0" and Y = floorW "y1"); Y walls (run along Y, at X = 0 "x0" and
   X = floorL "x1"). Each group: off / both / one wall, a count, C-C spacing, an offset along the wall and a height
   (the hole's centre above the floor top). Both walls of a pair get the same positions. */
const WALL_HOLE_SIDES={X:["y0","y1"],Y:["x0","x1"]};
function wallHoleR(P){ const r=Math.max(0.5,(P.wallHoleDia||3.2)/2); return {r,rW:Math.max(r+1.5,r*Math.SQRT2+0.3)}; }
function wallHoleLayout(P,floorL,floorW,zFloorTop,wallZtop,slots){
  const out={X:null,Y:null,r:0,rW:0,issues:[],count:0};
  if(!(P.wallHeight>0.001)) return out;
  const {r,rW}=wallHoleR(P); out.r=r; out.rW=rW;
  const wt=P.wallThickness, H=P.wallHeight;
  for(const g of ["X","Y"]){
    const mode=P["wallHoles"+g]; if(!mode||mode==="off") continue;
    const sides=mode==="both"?WALL_HOLE_SIDES[g]:WALL_HOLE_SIDES[g].filter(s=>s===mode); if(!sides.length) continue;
    const len=g==="X"?floorL:floorW, n=clamp(Math.round(P["wallHoleCount"+g]||1),1,4);
    const sp=n>1?Math.max(0,+P["wallHoleSpacing"+g]||0):0, c=len/2+(+P["wallHoleOff"+g]||0);
    const h=+P["wallHoleHeight"+g]||0, z=zFloorTop+h;
    const along=[]; for(let i=0;i<n;i++) along.push(c+(i-(n-1)/2)*sp);
    out[g]={sides,along,z,n,len}; out.count+=n*sides.length;
    // clearances (mm of wall left round each ring; below 0 the ring runs into it)
    const add=(kind,clear)=>out.issues.push({g,kind,clear});
    for(const a of along){
      add("floor",h-rW); add("top",H-h-rW);
      add("corner",Math.min(a-rW-wt,len-wt-a-rW));
      const sl=g==="X"?slots.fr:slots.lr;
      for(const [s0,s1] of sl){ const dx=Math.max(s0-a,0,a-s1), dz=Math.max(slots.z0-z,0,z-slots.z1); add("slot",Math.hypot(dx,dz)-rW); }
      if(g==="Y"&&P.saddleOn) add("divider",Math.abs(a-floorW/2)-P.dividerGap/2-rW);
    }
    for(let i=1;i<n;i++) add("hole",along[i]-along[i-1]-2*rW);
  }
  return out;
}
/* a wall run with openings: boxes in the (along, Z) plane, thickness [t0,t1]. axis 'x' = an X wall (extruded along X,
   profile in (y, z)); axis 'u' = a Y wall (extruded along Y, profile in (x, z)). holes: [{a, z}] centres. */
function buildWallLattice(axis,t0,t1,aA,aB,z0,z1,slotRanges,slotZ0,slotZ1,holes,rW,r,out){
  if(aB-aA<0.1) return;
  const s=rW/Math.SQRT2, rects=[];
  for(const [s0,s1] of slotRanges) rects.push({a0:s0,a1:s1,z0:slotZ0,z1:slotZ1});
  for(const h of holes) rects.push({a0:h.a-s,a1:h.a+s,z0:h.z-s,z1:h.z+s});
  const as=new Set([aA,aB]), zs=new Set([z0,z1]);
  for(const q of rects){ as.add(clamp(q.a0,aA,aB)); as.add(clamp(q.a1,aA,aB)); zs.add(clamp(q.z0,z0,z1)); zs.add(clamp(q.z1,z0,z1)); }
  const A=[...as].sort((x,y)=>x-y), Z=[...zs].sort((x,y)=>x-y);
  for(let i=0;i<A.length-1;i++){ const a0=A[i],a1=A[i+1]; if(a1-a0<0.05) continue;
    for(let j=0;j<Z.length-1;j++){ const za=Z[j],zb=Z[j+1]; if(zb-za<0.05) continue;
      const ca=(a0+a1)/2, cz=(za+zb)/2;
      if(rects.some(q=>ca>q.a0+1e-6&&ca<q.a1-1e-6&&cz>q.z0+1e-6&&cz<q.z1-1e-6)) continue;
      loftAxis(rectPoly(t0,t1,za,zb),axis,a0,a1,out,true,true); } }
  // the rings run through the wall's thickness: annularPrism's axis is the wall's normal ('u' = Y for an X wall, 'x' for a Y wall)
  for(const h of holes) annularPrism(h.a,h.z,axis==='x'?'u':'x',t0,t1,rW,r,24,out);
}

function buildTrayMesh(P){
  const out=[];
  const {floorL,floorW}=footprint(P);
  const o=ov(P), wt=P.wallThickness;
  // v0.26.0: floor holes off -> no bosses to stand on, so the floor goes to the bed (the riser is ignored)
  const floorHolesOn=P.floorHolesOn!==false, riser=floorHolesOn?P.riser:0;
  const z0=riser, zFloorTop=riser+P.floorThickness;
  const wallZ0=zFloorTop-o, wallZtop=zFloorTop+P.wallHeight;

  // chassis-mount hole geometry computed up front -- the floor plate now
  // needs it to cut its own cutouts (see bandedFloor)
  const bossR=Math.max(P.holeDia/2+3,4.5), holeR=P.holeDia/2;
  const {pts:holePts,clampedByFit,clampedByOffset,spacingUsed}=floorHolesOn?mountHolePositions(P,floorL,floorW,bossR):{pts:[],clampedByFit:false,clampedByOffset:false,spacingUsed:null};
  const bossHalf=bossR/Math.SQRT2; // inscribed square -- see bandedFloor doc comment
  const mountRects=holePts.map(([hx,hy])=>({x0:hx-bossHalf,x1:hx+bossHalf,y0:hy-bossHalf,y1:hy+bossHalf}));
  const {rects:bottomSlots,clearMin:bottomSlotClearMin,bossConflict:bottomSlotBossConflict}=
    bottomSlotRects(P,floorL,floorW,holePts,bossR);

  // Hole edge clear -- distance from each mount hole's boss to the tray's
  // own outer boundary (straight edges + chamfer cuts), minus the boss
  // radius. Lets Hole inset go all the way down toward the tray edge
  // (down to 0.5mm) while still surfacing a bad/warn note, instead of
  // silently letting the boss punch through the outer wall or a
  // chamfered corner -- same bad/warn-surfacing convention already used
  // for Boss wall and Floor slot clear.
  let holeEdgeClearMin=Infinity;
  for(const [hx,hy] of holePts){
    const d=floorEdgeClearance(floorL,floorW,P.chamferOn,P.chamferSize,hx,hy)-bossR;
    if(d<holeEdgeClearMin) holeEdgeClearMin=d;
  }
  if(!isFinite(holeEdgeClearMin)) holeEdgeClearMin=null;

  // floor plate -- lattice-cut around the mount-hole bosses and any bottom
  // strap slots (bug fix: this used to be one solid rectangle with no
  // holes cut at all, see bandedFloor's doc comment)
  bandedFloor(P,floorL,floorW,[...mountRects,...bottomSlots],z0,zFloorTop,out);

  // chassis-mount standoff bosses, deliberately overlapping up into the
  // floor (same overlap-boss trick as the source rock-slider file) with a
  // through-hole for the mounting screw -- this tube also supplies the
  // hole's actual bore wall (inner radius holeR); the floor cutout above
  // just has to not re-fill it, which the inscribed square guarantees
  const bossZ1=zFloorTop+Math.min(o,P.floorThickness*0.6);
  for(const [hx,hy] of holePts) annularPrism(hx,hy,'v',0,bossZ1,bossR,holeR,20,out);

  // Wall height 0 = a flat floor-only plate: no side walls, no divider,
  // no wall-cut strap slots, and no lid (nothing for a lid to close
  // over) -- mount bosses and bottom strap holes above are unaffected,
  // they're built off the floor regardless of wall height.
  const wallsOn=P.wallHeight>0.001;

  // strap-retention slots (only for the two slotted strap styles, and
  // only when there's a wall to cut them into)
  const slotOn=wallsOn&&(P.strapStyle==='velcro'||P.strapStyle==='ziptie');
  const slotsFR=slotOn&&P.strapSlotPosition==='front-rear';
  const slotsLR=slotOn&&P.strapSlotPosition==='sides';
  const slotH=clamp(P.wallHeight*0.28,3,9);
  const slotZc=zFloorTop+P.wallHeight*0.42;
  const slotZ0=slotZc-slotH/2, slotZ1=slotZc+slotH/2;
  const frSlots=slotsFR?slotRangesAlong(floorL,P.strapSlotCount,P.strapSlotWidth):[];
  const lrSlots=slotsLR?slotRangesAlong(floorW,P.strapSlotCount,P.strapSlotWidth):[];

  // v0.26.0: wall mount holes (only where a wall has some; the other walls are built exactly as before)
  const WH=wallHoleLayout(P,floorL,floorW,zFloorTop,wallZtop,{fr:frSlots,lr:lrSlots,z0:slotZ0,z1:slotZ1});
  const holesOn=(g,side)=>WH[g]&&WH[g].sides.includes(side)?WH[g].along.map(a=>({a,z:WH[g].z})):null;
  const wallX=(y0,y1,side)=>{ const h=holesOn("X",side);
    if(h) buildWallLattice('x',y0,y1,0,floorL,wallZ0,wallZtop,frSlots,slotZ0,slotZ1,h,WH.rW,WH.r,out);
    else buildWallRunX(y0,y1,0,floorL,wallZ0,wallZtop,frSlots,slotZ0,slotZ1,o,out); };
  const wallY=(x0,x1,side)=>{ const h=holesOn("Y",side);
    if(h) buildWallLattice('u',x0,x1,wt-o,floorW-wt+o,wallZ0,wallZtop,lrSlots,slotZ0,slotZ1,h,WH.rW,WH.r,out);
    else buildWallRunY(x0,x1,wt-o,floorW-wt+o,wallZ0,wallZtop,lrSlots,slotZ0,slotZ1,o,out); };

  if(wallsOn){
    // picture-frame wall: front/back run the tray's full length (and so
    // already cover the corners); left/right run only the inner span
    // between them, extended by `o` so they deliberately overlap into the
    // front/back walls rather than merely touching them.
    wallX(0,wt,"y0");                 // front (X wall at Y = 0)
    wallX(floorW-wt,floorW,"y1");     // rear (X wall at Y = floorW)
    wallY(0,wt,"x0");                 // left (Y wall at X = 0)
    wallY(floorL-wt,floorL,"x1");     // right (Y wall at X = floorL)

    // saddle-pack center divider
    if(P.saddleOn){
      const cy=floorW/2;
      buildWallRunX(cy-P.dividerGap/2,cy+P.dividerGap/2,wt-o,floorL-wt+o,wallZ0,wallZtop,[],0,0,o,out);
    }
  }

  let lidPos=null;
  if(P.strapStyle==='lid' && wallsOn) lidPos=buildLid(P,floorL,floorW,wallZtop);

  return {pos:new Float32Array(out),lidPos,floorL,floorW,zFloorTop,wallZtop,holePts,bossR,holeR,
    clampedByFit,clampedByOffset,spacingUsed,holeEdgeClearMin,slotZ0,slotZ1,frSlots,lrSlots,
    bottomSlots,bottomSlotClearMin,bottomSlotBossConflict,wallsOn,floorHolesOn,wallHoles:WH};
}

function concatTris(...arrs){
  const n=arrs.reduce((s,a)=>s+a.length,0), out=new Float32Array(n);
  let o=0; for(const a of arrs){out.set(a,o); o+=a.length;} return out;
}

/* estimated volume of a local-space mesh, via the divergence theorem */
function meshVolume(pos){
  let v=0;
  for(let i=0;i<pos.length;i+=9){
    const ax=pos[i],ay=pos[i+1],az=pos[i+2], bx=pos[i+3],by=pos[i+4],bz=pos[i+5], cx=pos[i+6],cy=pos[i+7],cz=pos[i+8];
    v+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx));
  }
  return Math.abs(v/6);
}

/* ============================================================
   PRESET / QUICK-BUILD DATA (v0.24.0: the material table is gone)
   ============================================================ */

const BATTERY_PRESETS=[
  {label:"2S shorty (~72×35×26mm)",set:{battLength:72,battWidth:35,battHeight:26}},
  {label:"2S standard (~139×47×25mm)",set:{battLength:139,battWidth:47,battHeight:25}},
  {label:"3S standard (~139×47×38mm)",set:{battLength:139,battWidth:47,battHeight:38}},
  {label:"3S saddle / twin-cell (~139×47×25mm)",set:{battLength:139,battWidth:47,battHeight:25}},
  {label:"4S shorty (~72×35×52mm)",set:{battLength:72,battWidth:35,battHeight:52}},
  {label:"2S/3S hardcase LiPo (~140×48×25mm)",set:{battLength:140,battWidth:48,battHeight:25}},
  {label:"NiMH stick pack (~139×46×25mm)",set:{battLength:139,battWidth:46,battHeight:25}},
  {label:"— custom (enter dimensions below) —",set:null}
];

const QUICK_BUILDS=[
  {name:"Slot-in shorty tray",desc:"2S shorty, velcro loop-through slots, low profile.",
    set:{battLength:72,battWidth:35,battHeight:26,clearance:1.5,strapStyle:"velcro",strapSlotPosition:"sides",wallHeight:16,saddleOn:false}},
  {name:"Saddle-pack dual cradle",desc:"Twin-cell 3S saddle with a printed center divider.",
    set:{battLength:139,battWidth:47,battHeight:25,clearance:1.5,saddleOn:true,dividerGap:4,strapStyle:"velcro",strapSlotPosition:"front-rear",wallHeight:16}},
  {name:"Low-profile hardcase tray",desc:"Hardcase 2S/3S, zip-tie slots, shortened walls.",
    set:{battLength:140,battWidth:48,battHeight:25,clearance:1.2,saddleOn:false,strapStyle:"ziptie",strapSlotPosition:"sides",wallHeight:12}},
  {name:"Adjustable universal tray",desc:"Generous clearance and open rails for swapping pack sizes.",
    set:{battLength:139,battWidth:47,battHeight:30,clearance:3,saddleOn:false,strapStyle:"open",wallHeight:14}}
];
