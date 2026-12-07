/* ============================================================================
   src/bodymount/bodymount-core.js -- Body Mount Generator, geometry + data. Pure: no DOM.
   The geometry (additive mount types, tie-brace, rail-saddle CSG) is v0.4's, unchanged, so
   every design v0.4 can build gives the same STL bytes (tests/golden). Loaded inside the
   BodyMountApp wrapper by build.js; tests load it in Node with names.js (fnv1a, canonicalJSON).
   ========================================================================== */
const TAU=Math.PI*2;

/* ============================================================
   GEOMETRY CORE
   Additive triangle-soup technique: every feature (chassis boss,
   shaft, pad/plate) is its own independently-capped solid, pushed
   into one shared buffer. Pieces are allowed to overlap where they
   join -- there's no true CSG boolean, same approach the tire
   insert designer this app is styled after uses for its ribs/rings.
   ============================================================ */

function matVec(R,p){
  return [R[0][0]*p[0]+R[0][1]*p[1]+R[0][2]*p[2],
          R[1][0]*p[0]+R[1][1]*p[1]+R[1][2]*p[2],
          R[2][0]*p[0]+R[2][1]*p[1]+R[2][2]*p[2]];
}
function matMul(A,B){
  const R=[[0,0,0],[0,0,0],[0,0,0]];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++) R[i][j]=A[i][0]*B[0][j]+A[i][1]*B[1][j]+A[i][2]*B[2][j];
  return R;
}
const IDENT=[[1,0,0],[0,1,0],[0,0,1]];
function rotX(deg){const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [[1,0,0],[0,c,-s],[0,s,c]];}
function rotY(deg){const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [[c,0,s],[0,1,0],[-s,0,c]];}
function rotZ(deg){const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [[c,-s,0],[s,c,0],[0,0,1]];}
/* rotation carrying local +Z onto direction (dx,dy,dz) */
function alignZTo(dx,dy,dz){
  const len=Math.hypot(dx,dy,dz);
  if(len<1e-9) return IDENT;
  const vx=dx/len,vy=dy/len,vz=dz/len;
  const ax=-vy,ay=vx,az=0, s=Math.hypot(ax,ay,az), c=vz;
  if(s<1e-9) return c>0?IDENT:[[1,0,0],[0,-1,0],[0,0,-1]];
  const kx=ax/s,ky=ay/s,kz=az/s,t=1-c;
  return [[c+kx*kx*t,kx*ky*t-kz*s,kx*kz*t+ky*s],
          [ky*kx*t+kz*s,c+ky*ky*t,ky*kz*t-kx*s],
          [kz*kx*t-ky*s,kz*ky*t+kx*s,c+kz*kz*t]];
}
/* plain-loop append -- out.push(...bigArray) blows V8's spread/apply
   argument-count ceiling once a revolve gets into the tens of thousands
   of numbers (a long leaning shaft at high segment count gets there), so
   every bulk append into the shared triangle buffer goes through this. */
function pushAll(dst,src){ for(let i=0;i<src.length;i++) dst.push(src[i]); }
function transformArr(localTris,R,T){
  const out=new Array(localTris.length);
  for(let i=0;i<localTris.length;i+=3){
    const q=matVec(R,[localTris[i],localTris[i+1],localTris[i+2]]);
    out[i]=q[0]+T[0]; out[i+1]=q[1]+T[1]; out[i+2]=q[2]+T[2];
  }
  return out;
}
function revolveLocal(prof,segs){
  const out=[],n=prof.length;
  const P=(i,t)=>[prof[i][0]*Math.cos(t),prof[i][0]*Math.sin(t),prof[i][1]];
  for(let j=0;j<segs;j++){
    const t0=TAU*j/segs,t1=TAU*(j+1)/segs;
    for(let i=0;i<n;i++){
      const k=(i+1)%n, a=P(i,t0),b=P(k,t0),c=P(k,t1),d=P(i,t1);
      out.push(a[0],a[1],a[2],c[0],c[1],c[2],b[0],b[1],b[2]);
      out.push(a[0],a[1],a[2],d[0],d[1],d[2],c[0],c[1],c[2]);
    }
  }
  return out;
}
function boxBounds(x0,x1,y0,y1,z0,z1){
  const v=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  const quads=[[1,2,6,5],[0,4,7,3],[3,7,6,2],[0,1,5,4],[4,5,6,7],[0,3,2,1]];
  const out=[];
  for(const [a,b,c,d] of quads){ out.push(...v[a],...v[b],...v[c]); out.push(...v[a],...v[c],...v[d]); }
  return out;
}
function boxLocal(cx,cy,cz,sx,sy,sz){ return boxBounds(cx-sx/2,cx+sx/2,cy-sy/2,cy+sy/2,cz-sz/2,cz+sz/2); }
/* flat plate (W x L x T, bottom at z=0) with a rectangular through-slot
   centred in it, built as 4 boxes framing the slot -- no polygon-with-hole
   triangulation needed. */
function slottedPlateLocal(W,L,T,slotLenX,slotWidY){
  const hx=slotLenX/2,hy=slotWidY/2,hw=W/2,hl=L/2, out=[];
  pushAll(out,boxBounds(-hw,-hx,-hl,hl,0,T));
  pushAll(out,boxBounds(hx,hw,-hl,hl,0,T));
  pushAll(out,boxBounds(-hx,hx,hy,hl,0,T));
  pushAll(out,boxBounds(-hx,hx,-hl,-hy,0,T));
  return out;
}

/* ---- profile builders (r,z) ---- */
function arcPts(P,cx,cz,r,a0,a1,n){ for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;P.push([cx+r*Math.cos(a),cz+r*Math.sin(a)]);} }

function bossProfile(bossR,holeR,bossH,attach,csR,csDepth){
  const P=[[holeR,0],[bossR,0],[bossR,bossH]];
  if(attach==="countersink"&&csR>holeR&&csDepth>0&&csDepth<bossH){ P.push([csR,bossH],[holeR,bossH-csDepth]); }
  else P.push([holeR,bossH]);
  return P;
}
function pinShaftProfile(shaftR,tipR,L,o){
  o=o||{};
  const taper=!!o.taper, tR=taper?tipR:shaftR;
  const groove=!!o.groove, gDepth=o.grooveDepth||0, gWidth=o.grooveWidth||0, gFromTop=o.grooveFromTop||0;
  const fillet=Math.max(0,Math.min(o.baseFillet||0,shaftR*0.9,L*0.4));
  const tip=o.tipStyle||"chamfer";
  const rAt=z=>shaftR+(tR-shaftR)*Math.max(0,Math.min(1,z/L));
  const N=Math.max(24,Math.round(L*1.5));
  const P=[[0,0]];
  if(fillet>0.05) arcPts(P,shaftR-fillet,fillet,fillet,Math.PI,Math.PI/2,8); else P.push([shaftR,0]);
  const gTop=L-gFromTop, gBot=gTop-gWidth;
  for(let i=1;i<N;i++){
    const z=L*i/N; if(z<fillet) continue;
    let r=rAt(z);
    if(groove&&z>=gBot&&z<=gTop&&gWidth>0.05){ const u=(z-gBot)/gWidth; r-=gDepth*Math.sin(Math.PI*u); }
    P.push([Math.max(0.15,r),z]);
  }
  const rTip=rAt(L);
  if(tip==="dome"){ const dh=Math.min(rTip*0.85,L*0.3); P.push([rTip,L-dh]); arcPts(P,0,L-dh,rTip,0,Math.PI/2,12); }
  else if(tip==="chamfer"){ const ch=Math.min(rTip*0.6,1.2); P.push([rTip,L-ch],[Math.max(0.15,rTip-ch),L]); }
  else P.push([rTip,L]);
  P.push([0,L]);
  return P;
}
function discPadProfile(padR,padT,holeR,edgeR){
  const R=Math.max(0,Math.min(edgeR,padT*0.9,padR*0.4));
  const P=[];
  if(holeR>0.1){ P.push([holeR,0],[padR-R,0]); if(R>0.05) arcPts(P,padR-R,padT-R,R,-Math.PI/2,0,10); else P.push([padR,padT]); P.push([holeR,padT]); }
  else{ P.push([0,0],[padR-R,0]); if(R>0.05) arcPts(P,padR-R,padT-R,R,-Math.PI/2,0,10); else P.push([padR,padT]); P.push([0,padT]); }
  return P;
}
function magnetPadProfile(outerR,magnetR,pocketDepth,floorT,edgeR,flush){
  const R=Math.max(0,Math.min(edgeR,floorT*0.6,outerR*0.3));
  if(flush||pocketDepth<=0.05){ const P=[[0,0],[outerR-R,0]]; if(R>0.05) arcPts(P,outerR-R,floorT-R,R,-Math.PI/2,0,10); else P.push([outerR,floorT]); P.push([0,floorT]); return P; }
  const topZ=floorT+pocketDepth;
  const P=[[0,floorT],[magnetR,floorT],[magnetR,topZ],[outerR-R,topZ]];
  if(R>0.05) arcPts(P,outerR-R,topZ-R,R,-Math.PI/2,0,10); else P.push([outerR,topZ]);
  P.push([0,topZ]);
  return P;
}
function velcroPadProfile(padR,padT,lipT,lipH){
  if(lipH<=0.05||lipT<=0.05) return [[0,0],[padR,0],[padR,padT],[0,padT]];
  const inR=Math.max(0.5,padR-lipT);
  return [[0,0],[padR,0],[padR,padT+lipH],[inR,padT+lipH],[inR,padT],[0,padT]];
}

/* Straight 2-point-per-end tie-brace: a reinforced bar with a bolted pad at
   each end (4 bolts total), for tying two chassis mounting points together
   instead of leaving a mount unsupported. Reuses the same boss/hole profile
   as every other mount type, and the same additive-overlap approach (bar +
   4 independently-capped bosses, allowed to overlap where they meet). */
function buildBrace(P){
  const out=[];
  const segs=96;
  const bossR=P.bossD/2, holeR=P.holeD/2;
  const csR=holeR+1.6, csDepth=Math.min(P.bossH*0.6,1.6);
  const halfL=P.braceLength/2, halfW=P.flangeSpacing/2;
  const barInset=bossR*0.6;
  const barLen=Math.max(4,P.braceLength-2*barInset);
  const barWid=P.flangeSpacing+P.bossD*0.55;
  pushAll(out,boxLocal(0,0,P.bossH/2,barLen,barWid,P.bossH));
  const bossTris=revolveLocal(bossProfile(bossR,holeR,P.bossH,P.attach,csR,csDepth),segs);
  for(const sx of [-1,1]) for(const sy of [-1,1]) pushAll(out,transformArr(bossTris,IDENT,[sx*halfL,sy*halfW,0]));
  return {pos:new Float32Array(out), leanDeg:0, length:P.braceLength, degenerate:false};
}

/* ---- assemble the whole mount for the current parameters ---- */
function buildAssembly(P){
  if(P.mountType==="brace") return buildBrace(P);
  if(P.mountType==="railsaddle") return buildRailSaddleCached(P.rs);
  const out=[];
  const segs=96;
  const bossR=P.bossD/2, holeR=P.holeD/2;
  const csR=holeR+1.6, csDepth=Math.min(P.bossH*0.6,1.6);

  let anchorZ, flangeUsed=P.flange&&P.mountType!=="adjustable";
  if(P.mountType==="adjustable"){
    const slotLen=Math.min(P.slotLen,P.plateW-6), slotWid=Math.min(P.slotWid,P.plateL-4);
    pushAll(out,slottedPlateLocal(P.plateW,P.plateL,P.plateT,Math.max(2,slotLen),Math.max(1.5,slotWid)));
    anchorZ=P.plateT;
  } else if(flangeUsed){
    const prof=bossProfile(bossR,holeR,P.bossH,P.attach,csR,csDepth);
    const bossTris=revolveLocal(prof,segs);
    for(const s of [-1,1]) pushAll(out,transformArr(bossTris,IDENT,[0,s*P.flangeSpacing/2,0]));
    pushAll(out,boxLocal(0,0,P.bossH/2,Math.max(3,P.bossD*0.85),P.flangeSpacing+P.bossD*0.55,P.bossH));
    anchorZ=P.bossH;
  } else {
    pushAll(out,revolveLocal(bossProfile(bossR,holeR,P.bossH,P.attach,csR,csDepth),segs));
    anchorZ=P.bossH;
  }

  const anchor=[0,0,anchorZ], target=[P.offX,P.offY,P.offZ];
  const dir=[target[0]-anchor[0],target[1]-anchor[1],target[2]-anchor[2]];
  let L=Math.hypot(dir[0],dir[1],dir[2]);
  const degenerate=L<1; if(degenerate) L=1;
  const Rshaft=alignZTo(dir[0]||0,dir[1]||0,dir[2]||1);

  const isPin=(P.mountType==="post"||P.mountType==="adjustable"||P.mountType==="side");
  const shaftR=P.shaftD/2, tipR=P.shaftTaper?P.shaftTipD/2:shaftR;
  const rs=P.rockSlide?1:0, fillet=P.baseFillet+rs*0.8;

  if(isPin){
    const prof=pinShaftProfile(shaftR,tipR,L,{taper:P.shaftTaper,groove:P.groove,grooveDepth:P.grooveDepth,
      grooveWidth:P.grooveWidth,grooveFromTop:P.grooveFromTop,tipStyle:P.tipStyle,baseFillet:fillet});
    pushAll(out,transformArr(revolveLocal(prof,segs),Rshaft,anchor));
  } else {
    const shaftProf=pinShaftProfile(shaftR,tipR,L,{taper:P.shaftTaper,groove:false,baseFillet:fillet,tipStyle:"flat"});
    pushAll(out,transformArr(revolveLocal(shaftProf,segs),Rshaft,anchor));
    const Rpad=matMul(matMul(rotX(P.tiltX),rotY(P.tiltY)),rotZ(P.padYaw));
    let padProf, edgeR=0.6+rs*1.4;
    if(P.mountType==="lowprofile") padProf=discPadProfile(P.padD/2,P.padThickness,P.padHoleD/2,edgeR);
    else if(P.mountType==="magnetic"){
      const magnetR=P.magnetD/2+P.pocketClearance, outerR=Math.max(P.padD||0,P.bossD, (magnetR+2.5)*2)/2;
      padProf=magnetPadProfile(Math.max(outerR,magnetR+2.5),magnetR,P.magnetT+0.15,P.floorT,edgeR,P.pocketStyle==="flush");
    } else if(P.mountType==="velcro") padProf=velcroPadProfile(P.vPadD/2,1.6,P.vLipT,P.vLipH);
    else padProf=discPadProfile(P.padD/2,P.padThickness,0,edgeR);
    pushAll(out,transformArr(revolveLocal(padProf,segs),Rpad,target));
  }

  let final=out;
  if(P.mountType==="side"){
    final=new Array(out.length);
    for(let i=0;i<out.length;i+=3){ final[i]=out[i+2]; final[i+1]=out[i+1]; final[i+2]=-out[i]; }
  }
  return {pos:new Float32Array(final), leanDeg:Math.acos(Math.max(-1,Math.min(1,dir[2]/L)))*180/Math.PI, length:L, degenerate};
}

/* ============================================================
   RAIL SADDLE MOUNT -- geometry
   A saddle that straddles the top edge of a frame rail, bolted
   sideways through it, with a stepped body post on top.

   Unlike the other mount types (additive, overlapping solids), this
   one needs real holes cut through walls and a pin, so it uses a
   small inline BSP boolean kernel (after Evan Wallace's csg.js, MIT),
   followed by a T-junction repair pass so the exported STL is a
   single watertight manifold.

   Coordinates (rail frame, before export transform):
     X across the rail, + = inboard      Y along the rail, 0 = anchor hole
     Z up, 0 = top edge of the frame rail (slot ceiling)
   ============================================================ */
const RS_TAU=Math.PI*2, RS_EPS=1e-5;

/* ---------- BSP boolean kernel ---------- */
function rsPlane(vs){
  let nx=0,ny=0,nz=0,cx=0,cy=0,cz=0; const L=vs.length;
  for(let i=0;i<L;i++){
    const a=vs[i],b=vs[(i+1)%L];
    nx+=(a[1]-b[1])*(a[2]+b[2]); ny+=(a[2]-b[2])*(a[0]+b[0]); nz+=(a[0]-b[0])*(a[1]+b[1]);
    cx+=a[0]; cy+=a[1]; cz+=a[2];
  }
  const l=Math.hypot(nx,ny,nz);
  if(l<1e-10) return null;
  nx/=l; ny/=l; nz/=l;
  return {n:[nx,ny,nz], w:(nx*cx+ny*cy+nz*cz)/L};
}
function rsFlipPlane(p){ return {n:[-p.n[0],-p.n[1],-p.n[2]], w:-p.w}; }
function rsPoly(vs){ const p=rsPlane(vs); return p?{v:vs,p}:null; }
function rsPolys(list){ const out=[]; for(const vs of list){ const q=rsPoly(vs); if(q) out.push(q); } return out; }
function rsFlipPoly(q){ return {v:q.v.slice().reverse(), p:rsFlipPlane(q.p)}; }

function rsSplit(pl,poly,cf,cb,f,b){
  const n=pl.n,w=pl.w,vs=poly.v,L=vs.length;
  let pt=0; const ts=new Array(L), ds=new Array(L);
  for(let i=0;i<L;i++){
    const v=vs[i], d=n[0]*v[0]+n[1]*v[1]+n[2]*v[2]-w;
    ds[i]=d; const t=d<-RS_EPS?2:(d>RS_EPS?1:0); ts[i]=t; pt|=t;
  }
  if(pt===0){ const pn=poly.p.n; ((n[0]*pn[0]+n[1]*pn[1]+n[2]*pn[2])>0?cf:cb).push(poly); }
  else if(pt===1) f.push(poly);
  else if(pt===2) b.push(poly);
  else{
    const F=[],B=[];
    for(let i=0;i<L;i++){
      const j=(i+1)%L, ti=ts[i], tj=ts[j], vi=vs[i], vj=vs[j];
      if(ti!==2) F.push(vi);
      if(ti!==1) B.push(vi);
      if((ti|tj)===3){
        const t=ds[i]/(ds[i]-ds[j]);
        const v=[vi[0]+(vj[0]-vi[0])*t, vi[1]+(vj[1]-vi[1])*t, vi[2]+(vj[2]-vi[2])*t];
        F.push(v); B.push(v);
      }
    }
    if(F.length>=3) f.push({v:F,p:poly.p});
    if(B.length>=3) b.push({v:B,p:poly.p});
  }
}
class RsBSP{
  constructor(polys){ this.pl=null; this.f=null; this.b=null; this.ps=[]; if(polys) this.build(polys); }
  invert(){
    const st=[this];
    while(st.length){
      const nd=st.pop();
      nd.ps=nd.ps.map(rsFlipPoly);
      if(nd.pl) nd.pl=rsFlipPlane(nd.pl);
      const t=nd.f; nd.f=nd.b; nd.b=t;
      if(nd.f) st.push(nd.f); if(nd.b) st.push(nd.b);
    }
  }
  clipPolygons(polys){
    if(!this.pl) return polys.slice();
    let F=[],B=[];
    for(const p of polys) rsSplit(this.pl,p,F,B,F,B);
    if(this.f) F=this.f.clipPolygons(F);
    if(this.b) B=this.b.clipPolygons(B); else B=[];
    return F.length?(B.length?F.concat(B):F):B;
  }
  clipTo(bsp){
    const st=[this];
    while(st.length){ const nd=st.pop(); nd.ps=bsp.clipPolygons(nd.ps); if(nd.f) st.push(nd.f); if(nd.b) st.push(nd.b); }
  }
  allPolygons(){
    const out=[], st=[this];
    while(st.length){ const nd=st.pop(); for(const p of nd.ps) out.push(p); if(nd.f) st.push(nd.f); if(nd.b) st.push(nd.b); }
    return out;
  }
  build(polys){
    const st=[[this,polys]];
    while(st.length){
      const [nd,ps]=st.pop(); if(!ps.length) continue;
      if(!nd.pl) nd.pl=ps[0].p;
      const F=[],B=[];
      for(const p of ps) rsSplit(nd.pl,p,nd.ps,nd.ps,F,B);
      if(F.length){ if(!nd.f) nd.f=new RsBSP(); st.push([nd.f,F]); }
      if(B.length){ if(!nd.b) nd.b=new RsBSP(); st.push([nd.b,B]); }
    }
  }
}
function rsBounds(polys){
  const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
  for(const q of polys) for(const v of q.v) for(let k=0;k<3;k++){ if(v[k]<mn[k])mn[k]=v[k]; if(v[k]>mx[k])mx[k]=v[k]; }
  return {mn,mx};
}
function rsOverlap(a,b,pad){
  for(let k=0;k<3;k++) if(a.mx[k]+pad<b.mn[k]||b.mx[k]+pad<a.mn[k]) return false;
  return true;
}
/* Polygons of A entirely outside B's bounding box can't be affected by
   the boolean, so they skip the BSP work -- big speed-up for small cutters. */
function rsPartition(a,bb){
  const near=[],far=[];
  for(const q of a){
    let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
    for(const v of q.v) for(let k=0;k<3;k++){ if(v[k]<mn[k])mn[k]=v[k]; if(v[k]>mx[k])mx[k]=v[k]; }
    (rsOverlap({mn,mx},bb,1e-3)?near:far).push(q);
  }
  return {near,far};
}
/* point-in-solid by ray casting (used only when a boolean's operands don't touch) */
function rsInside(polys,pt){
  const d=[1,0.0013,0.0021]; let hits=0;
  for(const q of polys){
    const n=q.p.n, den=n[0]*d[0]+n[1]*d[1]+n[2]*d[2]; if(Math.abs(den)<1e-12) continue;
    const t=(q.p.w-(n[0]*pt[0]+n[1]*pt[1]+n[2]*pt[2]))/den; if(t<=0) continue;
    const X=[pt[0]+d[0]*t,pt[1]+d[1]*t,pt[2]+d[2]*t];
    let sgn=0,ok=true; const L=q.v.length;
    for(let i=0;i<L&&ok;i++){
      const a=q.v[i],b=q.v[(i+1)%L];
      const e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], w=[X[0]-a[0],X[1]-a[1],X[2]-a[2]];
      const c=[e[1]*w[2]-e[2]*w[1],e[2]*w[0]-e[0]*w[2],e[0]*w[1]-e[1]*w[0]];
      const s=Math.sign(c[0]*n[0]+c[1]*n[1]+c[2]*n[2]);
      if(s!==0){ if(sgn===0) sgn=s; else if(s!==sgn) ok=false; }
    }
    if(ok) hits++;
  }
  return (hits&1)===1;
}
function rsUnion(a,b){
  if(!a.length) return b.slice(); if(!b.length) return a.slice();
  const pa=rsPartition(a,rsBounds(b)), pb=rsPartition(b,rsBounds(a));
  if(!pa.near.length||!pb.near.length){
    // no surfaces meet: disjoint, or one fully inside the other
    if(rsInside(a,b[0].v[0])) return a.slice();
    if(rsInside(b,a[0].v[0])) return b.slice();
    return a.concat(b);
  }
  const A=new RsBSP(pa.near),B=new RsBSP(pb.near);
  A.clipTo(B); B.clipTo(A); B.invert(); B.clipTo(A); B.invert();
  A.build(B.allPolygons());
  const r=A.allPolygons(); for(const q of pa.far) r.push(q); for(const q of pb.far) r.push(q); return r;
}
function rsSubtract(a,b){
  if(!a.length||!b.length) return a.slice();
  const pa=rsPartition(a,rsBounds(b)), pb=rsPartition(b,rsBounds(a));
  if(!pa.near.length||!pb.near.length){
    if(rsInside(a,b[0].v[0])) return a.concat(b.map(rsFlipPoly)); // cutter fully inside: cavity
    return a.slice();
  }
  const A=new RsBSP(pa.near),B=new RsBSP(pb.near);
  A.invert(); A.clipTo(B); B.clipTo(A); B.invert(); B.clipTo(A); B.invert();
  A.build(B.allPolygons()); A.invert();
  const r=A.allPolygons(); for(const q of pa.far) r.push(q); return r;
}
function rsIntersect(a,b){
  if(!a.length||!b.length) return [];
  const A=new RsBSP(a),B=new RsBSP(b);
  A.invert(); B.clipTo(A); B.invert(); A.clipTo(B); B.clipTo(A);
  A.build(B.allPolygons()); A.invert();
  return A.allPolygons();
}

/* ---------- primitives (convex polygons, CCW seen from outside) ---------- */
function rsBox(x0,x1,y0,y1,z0,z1){
  const v=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  return rsPolys([[0,3,2,1],[4,5,6,7],[0,1,5,4],[3,7,6,2],[0,4,7,3],[1,2,6,5]].map(f=>f.map(i=>v[i])));
}
function rsCirclePts(cx,cy,r,N,ph){ const a=[]; ph=ph||0; for(let i=0;i<N;i++){ const t=ph+RS_TAU*i/N; a.push([cx+r*Math.cos(t),cy+r*Math.sin(t)]); } return a; }
/* rounded rectangle (w along X, d along Y). r=0 -> 4 sharp corners; K=1 -> chamfered corners */
function rsRRectPts(cx,cy,w,d,r,K){
  const hw=w/2,hd=d/2;
  r=Math.max(0,Math.min(r,hw-0.01,hd-0.01));
  if(r<1e-4) return [[cx+hw,cy-hd],[cx+hw,cy+hd],[cx-hw,cy+hd],[cx-hw,cy-hd]];
  const cs=[[hw-r,-hd+r,-Math.PI/2],[hw-r,hd-r,0],[-hw+r,hd-r,Math.PI/2],[-hw+r,-hd+r,Math.PI]];
  const a=[];
  for(const [ox,oy,a0] of cs) for(let k=0;k<=K;k++){ const t=a0+(Math.PI/2)*k/K; a.push([cx+ox+r*Math.cos(t),cy+oy+r*Math.sin(t)]); }
  return a;
}
/* loft of same-count rings stacked along +Z (two rings may share a z to make a flat step) */
function rsLoftZ(rings){
  const N=rings[0].pts.length, V=rings.map(r=>r.pts.map(p=>[p[0],p[1],r.z])), faces=[];
  faces.push(V[0].slice().reverse());
  faces.push(V[V.length-1].slice());
  for(let k=0;k<V.length-1;k++){
    const A=V[k],B=V[k+1];
    for(let i=0;i<N;i++){ const j=(i+1)%N; faces.push([A[i],A[j],B[j],B[i]]); }
  }
  return rsPolys(faces);
}
/* map a Z-built solid onto another axis; all maps are proper rotations (winding preserved) */
function rsMapPolys(polys,fn){ return rsPolys(polys.map(q=>q.v.map(fn))); }
function rsAlongX(polys,cy,cz){ return rsMapPolys(polys,p=>[p[2],p[0]+cy,p[1]+cz]); }
function rsAlongY(polys,cx,cz){ return rsMapPolys(polys,p=>[p[1]+cx,p[2],p[0]+cz]); }
/* revolve-style loft from an (axial position, radius) profile */
function rsProfileSolid(prof,N,ph){
  const rings=[];
  for(const [w,r] of prof){
    const last=rings[rings.length-1];
    if(last && Math.abs(last.z-w)<1e-9 && Math.abs(last.r-r)<1e-9) continue;
    rings.push({z:w,r,pts:rsCirclePts(0,0,Math.max(0.05,r),N,ph)});
  }
  return rsLoftZ(rings);
}

/* ---------- polygons -> welded, T-junction-free triangles ---------- */
function rsTriangulate(polys){
  const TOL=1e-4, CELL=1e-3, grid=new Map(), verts=[];
  const hk=(x,y,z)=>((x*73856093)^(y*19349663)^(z*83492791));
  function vid(p){
    const gx=Math.floor(p[0]/CELL),gy=Math.floor(p[1]/CELL),gz=Math.floor(p[2]/CELL);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      const arr=grid.get(hk(gx+dx,gy+dy,gz+dz)); if(!arr) continue;
      for(const id of arr){ const q=verts[id]; if(Math.abs(q[0]-p[0])<TOL&&Math.abs(q[1]-p[1])<TOL&&Math.abs(q[2]-p[2])<TOL) return id; }
    }
    const id=verts.length; verts.push(p);
    const k=hk(gx,gy,gz); let arr=grid.get(k); if(!arr){arr=[];grid.set(k,arr);} arr.push(id);
    return id;
  }
  let IP=[];
  for(const q of polys){
    const L=[];
    for(const v of q.v){ const id=vid(v); if(L[L.length-1]!==id) L.push(id); }
    while(L.length>1&&L[0]===L[L.length-1]) L.pop();
    if(L.length>=3) IP.push(L);
  }
  const KEY=(a,b)=>a*2097152+b;
  for(let iter=0;iter<8;iter++){
    const E=new Set();
    for(const L of IP) for(let i=0;i<L.length;i++) E.add(KEY(L[i],L[(i+1)%L.length]));
    const cand=new Set(); let open=0;
    for(const L of IP) for(let i=0;i<L.length;i++){ const a=L[i],b=L[(i+1)%L.length]; if(!E.has(KEY(b,a))){ cand.add(a); cand.add(b); open++; } }
    if(!open) break;
    const C=[...cand]; let inserted=0;
    // v0.5: bucket the candidates in a coarse grid so each edge tests only the ones near it. They are
    // then tested in the same order as the full list, so the result is identical -- only faster.
    const CS=2, CG=new Map(), ord=new Map(), gk=(x,y,z)=>x+","+y+","+z;
    C.forEach((c,i)=>{ ord.set(c,i); const P=verts[c]; const k=gk(Math.floor(P[0]/CS),Math.floor(P[1]/CS),Math.floor(P[2]/CS)); let a=CG.get(k); if(!a){a=[];CG.set(k,a);} a.push(c); });
    const nearOf=(lo,hi)=>{
      const x0=Math.floor(lo[0]/CS),x1=Math.floor(hi[0]/CS),y0=Math.floor(lo[1]/CS),y1=Math.floor(hi[1]/CS),z0=Math.floor(lo[2]/CS),z1=Math.floor(hi[2]/CS);
      if((x1-x0+1)*(y1-y0+1)*(z1-z0+1)>C.length) return C;
      const near=[];
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){ const a=CG.get(gk(x,y,z)); if(a) for(const c of a) near.push(c); }
      return near.sort((u,v)=>ord.get(u)-ord.get(v));
    };
    IP=IP.map(L=>{
      const out=[];
      for(let i=0;i<L.length;i++){
        const a=L[i],b=L[(i+1)%L.length]; out.push(a);
        if(E.has(KEY(b,a))) continue;
        const A=verts[a],B=verts[b], d=[B[0]-A[0],B[1]-A[1],B[2]-A[2]], L2=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];
        if(L2<1e-12) continue;
        const lo=[Math.min(A[0],B[0])-TOL,Math.min(A[1],B[1])-TOL,Math.min(A[2],B[2])-TOL];
        const hi=[Math.max(A[0],B[0])+TOL,Math.max(A[1],B[1])+TOL,Math.max(A[2],B[2])+TOL];
        const hits=[];
        for(const c of nearOf(lo,hi)){
          if(c===a||c===b) continue;
          const P=verts[c];
          if(P[0]<lo[0]||P[0]>hi[0]||P[1]<lo[1]||P[1]>hi[1]||P[2]<lo[2]||P[2]>hi[2]) continue;
          const t=((P[0]-A[0])*d[0]+(P[1]-A[1])*d[1]+(P[2]-A[2])*d[2])/L2;
          if(t<=1e-7||t>=1-1e-7) continue;
          const ex=P[0]-A[0]-t*d[0],ey=P[1]-A[1]-t*d[1],ez=P[2]-A[2]-t*d[2];
          if(ex*ex+ey*ey+ez*ez<TOL*TOL*4) hits.push([t,c]);
        }
        if(hits.length){ hits.sort((u,v)=>u[0]-v[0]); for(const h of hits) out.push(h[1]); inserted+=hits.length; }
      }
      return out;
    });
    if(!inserted) break;
  }
  const pos=[];
  const P3=i=>verts[i];
  for(const L of IP){
    const n=L.length;
    if(n===3){ for(const i of L) pos.push(...P3(i)); continue; }
    let coll=false;
    for(let i=0;i<n&&!coll;i++){
      const a=P3(L[(i+n-1)%n]),b=P3(L[i]),c=P3(L[(i+1)%n]);
      const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-b[0],c[1]-b[1],c[2]-b[2]];
      const cx=u[1]*v[2]-u[2]*v[1],cy=u[2]*v[0]-u[0]*v[2],cz=u[0]*v[1]-u[1]*v[0];
      if(cx*cx+cy*cy+cz*cz<1e-14) coll=true;
    }
    if(coll){
      const c=[0,0,0]; for(const i of L){ const p=P3(i); c[0]+=p[0]/n; c[1]+=p[1]/n; c[2]+=p[2]/n; }
      for(let i=0;i<n;i++) pos.push(...c,...P3(L[i]),...P3(L[(i+1)%n]));
    } else {
      const a=P3(L[0]);
      for(let i=1;i<n-1;i++) pos.push(...a,...P3(L[i]),...P3(L[i+1]));
    }
  }
  return pos;
}

/* ---------- parameters -> derived dimensions + checks ---------- */
const RS_NUTS={m2:{F:4.0,T:1.6},m25:{F:5.0,T:2.0},m3:{F:5.5,T:2.4}};
function rsHoleList(R){
  let raw=[];
  if(R.holeMode==="list") raw=String(R.holeList||"").split(/[,;\s]+/).filter(s=>s!=="").map(Number).filter(Number.isFinite).slice(0,16);
  else for(let i=0;i<Math.max(0,Math.round(R.holeN));i++) raw.push(i*R.holePitch);
  const skip=new Set(String(R.holeSkip||"").split(/[,;\s]+/).map(s=>parseInt(s,10)).filter(n=>n>0));
  const ai=raw.length?Math.min(Math.max(1,Math.round(R.anchor)||1),raw.length)-1:0;
  const a0=raw.length?raw[ai]:0;
  return raw.map((y,i)=>({y:y-a0,idx:i+1,skip:skip.has(i+1),anchor:i===ai}));
}
function rsDerive(R){
  const D={issues:[]};
  const bad=m=>D.issues.push({cls:"bad",msg:m}), warn=m=>D.issues.push({cls:"warn",msg:m}), info=m=>D.issues.push({cls:"",msg:m});
  const noz=R.nozzle||0.4;
  D.slotW=R.slotManual?R.slotW:R.railT+R.slotClr; D.railT=R.railT;
  D.slotDepth=R.slotDepth; D.innerDepth=Math.min(R.innerDepth,R.slotDepth); D.capT=R.capT;
  D.tipH=(R.tipStyle==="flat")?0:R.tipH;
  D.pinR=R.pinD/2; D.tipR=Math.min(R.tipD/2,D.pinR);
  if(R.heightMode==="total"){ D.riserH=R.bodyZ-R.capT-R.pinH-D.tipH; D.bodyZ=R.bodyZ; }
  else { D.riserH=R.riserH; D.bodyZ=R.capT+R.riserH+R.pinH+D.tipH; }
  if(D.riserH<-1e-6) bad(`Body-hole height is too low: base cap + pin + tip already reach ${(R.capT+R.pinH+D.tipH).toFixed(1)} mm. Raise the height or shorten the pin/tip.`);
  D.riserH=Math.max(0,D.riserH);
  D.noRiser=D.riserH<0.05;
  D.riserTop=R.capT+D.riserH; D.pinTop=D.riserTop+R.pinH;
  if(R.riserShape==="round"){ D.rw=D.rd=R.riserD; } else { D.rw=R.riserD; D.rd=R.riserD2; }
  if(!D.noRiser && Math.min(D.rw,D.rd)<R.pinD+0.01) warn("Riser is narrower than the pin -- the pin will be flush or overhang the riser.");
  D.px=R.postX; D.py=R.postY;
  // holes
  D.holes=rsHoleList(R);
  const act=D.holes.filter(h=>!h.skip);
  D.Ro=R.holeDOuter/2; D.Ri=R.holeDInner/2;
  D.Rh=(R.head!=="none")?Math.max(R.headD/2,D.Ro+0.2):D.Ro;
  D.nut=RS_NUTS[R.nutTrap]||null;
  const nutR=D.nut?(D.nut.F+0.3)/Math.sqrt(3):0;
  const holeClear=Math.max(D.Ro,D.Ri,D.Rh,nutR);
  // base footprint (Y)
  const rowC=act.length?(Math.min(...act.map(h=>h.y))+Math.max(...act.map(h=>h.y)))/2:0;
  const cy=(R.baseFollow?R.postY:rowC)+R.baseShiftY;
  let y0=cy-R.baseL/2, y1=cy+R.baseL/2;
  if(act.length){
    const m=holeClear+1.5, hy0=Math.min(...act.map(h=>h.y))-m, hy1=Math.max(...act.map(h=>h.y))+m;
    if(hy0<y0-1e-6||hy1>y1+1e-6) info(`Base lengthened to ${(Math.max(y1,hy1)-Math.min(y0,hy0)).toFixed(1)} mm so every rail hole has wall around it.`);
    y0=Math.min(y0,hy0); y1=Math.max(y1,hy1);
  }
  for(const n of (R.notches||[])){ y0=Math.min(y0,n.y-n.w/2-1); y1=Math.max(y1,n.y+n.w/2+1); }
  let xo=-(D.slotW/2+R.outerT), xi=D.slotW/2+R.innerT;
  // post footprint + overhang handling
  const fw=D.noRiser?R.pinD:D.rw, fd=D.noRiser?R.pinD:D.rd;
  const fx0=R.postX-fw/2, fx1=R.postX+fw/2, fy0=R.postY-fd/2, fy1=R.postY+fd/2;
  const over=Math.max(xo-fx0,fx1-xi,y0-fy0,fy1-y1);
  D.overhang=over>0.01?over:0; D.trim=false; D.grew=false;
  if(D.overhang){
    if(R.overhang==="grow"){ xo=Math.min(xo,fx0); xi=Math.max(xi,fx1); y0=Math.min(y0,fy0); y1=Math.max(y1,fy1); D.grew=true; }
    else if(R.overhang==="trim"){ D.trim=true; if(D.noRiser) warn("Trim only applies to the riser -- with no riser the pin itself overhangs the base."); }
    else warn(`Post overhangs the base by ${D.overhang.toFixed(1)} mm -- it will need support in the slicer (or switch overhang to Grow base).`);
  }
  D.xo=xo; D.xi=xi; D.y0=y0; D.y1=y1;
  D.outerTe=-D.slotW/2-xo; D.innerTe=xi-D.slotW/2;
  D.endR=R.endStyle==="square"?0:Math.min(R.endStyle==="rounded"?2.5:1.5,(xi-xo)/2-0.05,(y1-y0)/2-0.05);
  D.endK=R.endStyle==="rounded"?6:1;
  // riser top transition
  const edge=R.riserTopEdge;
  D.fillet=(edge==="fillet"&&!D.noRiser)?Math.max(0,Math.min(1.0,(Math.min(D.rw,D.rd)/2-D.pinR)-0.2,R.pinH*0.4)):0;
  let ch=edge==="ch05"?0.5:edge==="ch1"?1.0:0;
  if(!D.noRiser&&ch>0){
    ch=Math.min(ch,D.riserH*0.5,Math.max(0,(Math.min(D.rw,D.rd)/2-D.pinR)*0.9));
    if(R.riserShape==="rsquare") ch=Math.min(ch,Math.max(0,Math.min(D.rw,D.rd)*0.25-0.05));
  } else ch=0;
  D.chamfer=ch;
  // checks
  const lines=t=>t/noz;
  if(lines(D.outerTe)<2) bad(`Outer wall is only ${D.outerTe.toFixed(1)} mm (${lines(D.outerTe).toFixed(1)} nozzle lines) -- raise it to at least ${(2*noz).toFixed(1)} mm.`);
  if(lines(D.innerTe)<2) bad(`Inner wall is only ${D.innerTe.toFixed(1)} mm -- raise it to at least ${(2*noz).toFixed(1)} mm.`);
  if(lines(R.capT)<2) bad(`Cap above the rail is only ${R.capT.toFixed(1)} mm -- raise it to at least ${(2*noz).toFixed(1)} mm.`);
  if(D.innerDepth<D.slotDepth-0.05) warn("Inner leg is shorter than the outer one -- its bottom starts in mid-air, so it will print with an overhang/support.");
  if(act.length){
    const maxR=Math.max(D.Ro,D.Ri);
    if(R.slotDepth-R.holeZ<maxR+0.8) bad("Rail hole breaks out of the bottom of the wall -- move it up (smaller 'below rail top') or deepen the slot.");
    else if(D.innerDepth-R.holeZ<D.Ri+0.8) bad("Rail hole breaks out of the shortened inner leg -- lengthen the inner leg or move the hole up.");
    if(R.holeZ<maxR+0.3) warn("Rail hole reaches above the rail's top edge -- check 'hole centre below rail top' against your rail.");
    const ys=act.map(h=>h.y).sort((a,b)=>a-b);
    let gap=1e9; for(let i=1;i<ys.length;i++) gap=Math.min(gap,ys[i]-ys[i-1]);
    D.minGap=gap;
    if(gap<2*holeClear+0.4) bad(`Rail holes overlap -- ${gap.toFixed(2)} mm apart for ${(2*holeClear).toFixed(1)} mm holes/seats. Increase the pitch or skip a hole.`);
    if(R.head!=="none"&&R.headDepth>=D.outerTe-0.8) bad("Head seat goes (nearly) through the outer wall -- make it shallower or thicken the wall.");
    if(R.head!=="none"&&R.headD<=R.holeDOuter) warn("Head seat diameter is not bigger than the clearance hole, so it does nothing.");
    if(D.nut&&D.innerTe<D.nut.T+1.2) bad(`Inner wall is too thin for a ${R.nutTrap.toUpperCase().replace("25","2.5")} nut trap -- needs at least ${(D.nut.T+1.2).toFixed(1)} mm.`);
    if(!R.holeThru&&D.innerTe-R.holeBlind<1) bad("Blind inner hole is too short -- thicken the inner wall or reduce the blind wall.");
    if(R.holeDInner>R.holeDOuter) warn("Inner (thread) hole is bigger than the outer clearance hole -- usually it's the other way round.");
  }
  // clip / groove
  if(R.clip==="hole"){
    const zc=D.bodyZ-R.clipFromTop;
    if(zc-R.clipD/2<D.riserTop+0.4&&!D.noRiser) warn("Body-clip hole runs down into the riser -- raise the pin height or move the hole up.");
    if(zc+R.clipD/2>D.pinTop-0.1&&D.tipH>0) warn("Body-clip hole runs into the tip -- move it further down from the top.");
    if((R.pinD-R.clipD)/2<2*noz) warn("Clip hole leaves thin walls in the pin -- use a smaller hole or a thicker pin.");
    if(R.clipD>=R.pinD) bad("Clip hole is as wide as the pin -- it would cut the pin in two.");
  } else if(R.clip==="groove"){
    if(D.pinR-R.grooveDepth<noz) bad("Groove is deeper than the pin can take -- reduce groove depth.");
  }
  if(D.tipR>=D.pinR-0.01&&R.tipStyle==="chamfer"&&D.tipH>0) info("Tip end diameter equals the pin -- chamfer has no effect.");
  if(R.pinD/noz<2) bad(`Pin is thinner than two ${noz} mm nozzle lines.`);
  return D;
}

/* ---------- build ---------- */
function buildRailSaddleCore(R){
  const D=rsDerive(R);
  const Nhole=28, Npin=48, Nris=64;
  const {xo,xi,y0,y1,slotW,slotDepth,innerDepth,capT}=D;
  // base block with the rail slot (and optional shorter inner leg)
  const outline=rsRRectPts((xo+xi)/2,(y0+y1)/2,xi-xo,y1-y0,D.endR,D.endK);
  let body=rsLoftZ([{z:-slotDepth,pts:outline},{z:capT,pts:outline}]);
  body=rsSubtract(body,rsBox(-slotW/2,slotW/2,y0-2,y1+2,-slotDepth-2,0));
  if(innerDepth<slotDepth-0.05) body=rsSubtract(body,rsBox(0,xi+2,y0-2,y1+2,-slotDepth-2,-innerDepth));
  for(const n of (R.notches||[])){
    if(n.w<=0.05||n.h<=0.05) continue;
    const h=Math.min(n.h,slotDepth);
    body=rsSubtract(body,rsBox(0,xi+2,n.y-n.w/2,n.y+n.w/2,-slotDepth-2,-slotDepth+h));
  }
  // rail holes: one stepped cutter per hole (head seat -> clearance -> thread)
  const zh=-R.holeZ;
  const act=D.holes.filter(h=>!h.skip);
  if(act.length){
    const prof=[];
    if(R.head==="counterbore"){ prof.push([xo-2,D.Rh],[xo+R.headDepth,D.Rh],[xo+R.headDepth,D.Ro]); }
    else if(R.head==="countersink"){ prof.push([xo-2,D.Rh],[xo,D.Rh],[xo+R.headDepth,D.Ro*0.98],[xo+R.headDepth,D.Ro]); }
    else prof.push([xo-2,D.Ro]);
    prof.push([0,D.Ro],[0,D.Ri]);
    prof.push([R.holeThru?xi+2:xi-R.holeBlind,D.Ri]);
    const unit=rsProfileSolid(prof,Nhole,Math.PI/Nhole);
    let cut=[];
    for(const h of act) for(const q of rsAlongX(unit,h.y,zh)) cut.push(q);
    if(D.minGap>2*Math.max(D.Ro,D.Ri,D.Rh)+0.02||act.length===1) body=rsSubtract(body,cut);
    else for(const h of act) body=rsSubtract(body,rsAlongX(unit,h.y,zh));
    if(D.nut){
      const T=D.nut.T+0.2, F=D.nut.F+0.3;
      const hex=rsProfileSolid([[xi-T,F/Math.sqrt(3)],[xi+2,F/Math.sqrt(3)]],6,Math.PI/2);
      let nc=[]; for(const h of act) for(const q of rsAlongX(hex,h.y,zh)) nc.push(q);
      body=rsSubtract(body,nc);
    }
  }
  // post = riser + pin + tip. A round riser is one revolved profile together with the
  // pin (no boolean needed between them); square risers are unioned with the pin.
  const emb=(D.overhang&&!D.trim&&!D.grew)?0:0.4;
  const pr=D.pinR, z0=D.noRiser?capT:D.riserTop;
  const pinProf=[];                       // (z, r) from the pin's root upward
  if(D.fillet>0){
    const f=D.fillet; pinProf.push([z0,pr+f]);
    // concave quarter-circle: tangent to the riser top at r=pr+f, tangent to the pin side at z=z0+f
    for(let i=1;i<=6;i++){ const a=(Math.PI/2)*i/6; pinProf.push([z0+f-f*Math.cos(a),pr+f-f*Math.sin(a)]); }
  } else pinProf.push([z0,pr]);
  if(R.clip==="groove"){
    const zc=D.bodyZ-R.clipFromTop, gw=R.grooveW, gd=R.grooveDepth;
    const g0=Math.max(z0+D.fillet+0.2,zc-gw/2), g1=Math.min(D.pinTop-0.1,zc+gw/2);
    if(g1-g0>0.2){ pinProf.push([g0,pr]); for(let i=1;i<6;i++){ const u=i/6; pinProf.push([g0+(g1-g0)*u,pr-gd*Math.sin(Math.PI*u)]); } pinProf.push([g1,pr]); }
  }
  pinProf.push([D.pinTop,pr]);
  if(R.tipStyle==="chamfer"&&D.tipH>0) pinProf.push([D.pinTop+D.tipH,Math.max(0.2,D.tipR)]);
  else if(R.tipStyle==="dome"&&D.tipH>0){
    const amax=Math.acos(Math.min(0.99,0.25/pr));
    for(let i=1;i<=8;i++){ const a=amax*i/8; pinProf.push([D.pinTop+D.tipH*Math.sin(a),pr*Math.cos(a)]); }
  }
  const mono=pp=>{ const c=[pp[0]]; for(let i=1;i<pp.length;i++) if(pp[i][0]>=c[c.length-1][0]-1e-9) c.push(pp[i]); return c; };
  const at=(polys)=>rsMapPolys(polys,p=>[p[0]+D.px,p[1]+D.py,p[2]]);
  let post;
  if(!D.noRiser&&R.riserShape==="round"){
    const Rr=D.rw/2, c=D.chamfer, prof=[[capT-emb,Rr]];
    if(c>0) prof.push([D.riserTop-c,Rr],[D.riserTop,Rr-c]); else prof.push([D.riserTop,Rr]);
    post=at(rsProfileSolid(mono(prof.concat(pinProf)),Nris,0));
  } else {
    const pin=at(rsProfileSolid(mono([[z0-0.4,pinProf[0][1]]].concat(pinProf)),Npin,0));
    if(D.noRiser) post=pin;
    else{
      const ring=(w,d)=>rsRRectPts(D.px,D.py,w,d,R.riserShape==="rsquare"?Math.min(w,d)*0.25:0,6);
      const c=D.chamfer, rings=[{z:capT-emb,pts:ring(D.rw,D.rd)}];
      if(c>0){ rings.push({z:D.riserTop-c,pts:ring(D.rw,D.rd)}); rings.push({z:D.riserTop,pts:ring(D.rw-2*c,D.rd-2*c)}); }
      else rings.push({z:D.riserTop,pts:ring(D.rw,D.rd)});
      post=rsUnion(rsLoftZ(rings),pin);
    }
  }
  if(D.trim) post=rsIntersect(post,rsBox(xo,xi,y0,y1,-slotDepth-5,D.bodyZ+5));
  body=rsUnion(body,post);
  // body-clip hole
  if(R.clip==="hole"&&R.clipD>0.2&&R.clipD<R.pinD){
    const len=Math.max(D.rw||0,R.pinD)+6, zc=D.bodyZ-R.clipFromTop;
    const cyl=rsProfileSolid([[-len/2,R.clipD/2],[len/2,R.clipD/2]],20,0);
    let hole;
    if(R.clipDir==="across") hole=rsAlongX(cyl,D.py,zc).map(q=>({v:q.v.map(v=>[v[0]+D.px,v[1],v[2]]),p:null}));
    else{
      const ang=(R.clipDir==="custom"?R.clipAngle:0)*Math.PI/180, ca=Math.cos(ang), sa=Math.sin(ang);
      hole=rsAlongY(cyl,0,zc).map(q=>({v:q.v.map(v=>[ca*v[0]-sa*v[1]+D.px,sa*v[0]+ca*v[1]+D.py,v[2]]),p:null}));
    }
    hole=rsPolys(hole.map(q=>q.v));
    body=rsSubtract(body,hole);
  }
  return {D,polys:body};
}


/* ============================================================
   RAIL SADDLE -- layout + caches (v0.5)
   The CSG part is cached on the inputs that shape it. Layout-only
   settings (side, export layout, copies, gap, L/R mode) only move
   copies of the cached triangles, so changing them never re-runs
   the booleans. In Independent mode each side has its own entry,
   so editing one side rebuilds only that side.
   ============================================================ */
const RS_LAYOUT_KEYS=["side","exportMode","count","gap","linkMode","other"];
const rsPartCache=new Map();
function rsPart(R){
  const k={}; for(const key in R) if(!RS_LAYOUT_KEYS.includes(key)) k[key]=R[key];
  const key=JSON.stringify(k);
  let hit=rsPartCache.get(key);
  if(hit){ rsPartCache.delete(key); rsPartCache.set(key,hit); return hit; }
  const {D,polys}=buildRailSaddleCore(R);
  hit={D,tri:rsTriangulate(polys)};
  rsPartCache.set(key,hit);
  while(rsPartCache.size>6) rsPartCache.delete(rsPartCache.keys().next().value);
  return hit;
}
/* public entry: returns render/export-ready triangles + info for the plan view */
function buildRailSaddle(R){
  const {D,tri}=rsPart(R);
  const mir=R.side==="right"?-1:1;
  const copies=R.exportMode==="pair"?2:R.exportMode==="custom"?Math.max(1,Math.min(6,Math.round(R.count))):1;
  // Independent L/R values: the second part of a pair is built from the other side's placement
  let D2=D, tri2=tri, issues=D.issues;
  if(R.exportMode==="pair"&&R.linkMode==="independent"&&R.other){
    const o=R.other, R2=Object.assign({},R,{postY:o.postY,postX:o.postX,bodyZ:o.bodyZ,baseFollow:o.baseFollow,baseShiftY:o.baseShiftY});
    const b2=rsPart(R2); D2=b2.D; tri2=b2.tri;
    const other=R.side==="right"?"Left":"Right";
    issues=D.issues.concat(D2.issues.map(i=>({cls:i.cls,msg:`${other} part: ${i.msg}`})));
  }
  const W=Math.max(D.xi-D.xo,D2.xi-D2.xo);
  const pitch=W+Math.max(1,R.gap);
  const out=new Float32Array(tri2!==tri?tri.length+tri2.length:tri.length*copies);
  const ghost=[];
  let o=0;
  for(let c=0;c<copies;c++){
    const second=R.exportMode==="pair"&&c===1;
    const m=second?-mir:mir, Dc=second?D2:D, T=second?tri2:tri;
    // centre each part on its own footprint, bottom on the build plate
    const cx=(Dc.xo+Dc.xi)/2, cy=(Dc.y0+Dc.y1)/2, dz=Dc.slotDepth;
    const off=(c-(copies-1)/2)*pitch;
    for(let i=0;i<T.length;i+=9){
      for(const k of (m<0?[0,2,1]:[0,1,2])){
        const b=i+k*3;
        out[o++]=m*(T[b]-cx)+off; out[o++]=T[b+1]-cy; out[o++]=T[b+2]+dz;
      }
    }
    // rail ghost for the preview (only the part inside the slot, plus a little run-out)
    const rt=R.railT/2;
    const g=boxBounds(m*(0-cx)-rt+off,m*(0-cx)+rt+off,Dc.y0-cy-12,Dc.y1-cy+12,0,dz);
    for(const v of g) ghost.push(v);
  }
  const cx=(D.xo+D.xi)/2, cy=(D.y0+D.y1)/2;
  return {pos:out, ghost:new Float32Array(ghost), leanDeg:0, length:D.bodyZ, degenerate:false, rs:D, rs2:D2, issues, copies, mirror:mir, center:[cx,cy]};
}
let rsCache={key:null,asm:null};
function buildRailSaddleCached(R){
  const key=JSON.stringify(R);
  if(rsCache.key!==key){ rsCache={key,asm:buildRailSaddle(R)}; }
  return rsCache.asm;
}

/* ============================================================
   APP IDENTITY
   ============================================================ */
const BM_APP_NAME="Body Mount Generator";
const BM_APP_VERSION="0.5.0";
const BM_STL_HEADER="body-mount-generator binary STL";

/* ============================================================
   CONTROL SCHEMA -- every control in the app, in panel order.
   From this one table come the panel, defaults, presets' base,
   readP(), the link, the JSON file and its checks, the tag,
   the tooltips and the coverage tests.
     units: mm · deg · pct · count
     min/max   = slider range (soft: typed values may go past it)
     hardMin/hardMax = where values are clamped
   ============================================================ */
const POST_TYPES=["post","lowprofile","magnetic","velcro","adjustable","side"];
const PIN_TYPES=["post","adjustable","side"];
const ALL_TYPES=POST_TYPES.concat(["brace","railsaddle"]);
const N=(id,label,unit,min,max,hardMin,hardMax,step,def,tip,o)=>Object.assign({id,label,type:"num",unit,min,max,hardMin,hardMax,step,def,tip},o||{});
const B=(id,label,unit,hardMin,hardMax,step,def,tip,o)=>Object.assign({id,label,type:"box",unit,hardMin,hardMax,step,def,tip},o||{});
const PR=(id,label,min,max,hardMin,hardMax,def,tip,o)=>Object.assign({id,label,type:"prec",unit:"mm",min,max,hardMin,hardMax,step:0.1,def,tip},o||{});
const S=(id,label,opts,def,tip,o)=>Object.assign({id,label,type:"sel",opts,def,tip},o||{});
const C=(id,label,def,tip,o)=>Object.assign({id,label,type:"chk",def,tip},o||{});
const T=(id,label,def,tip,o)=>Object.assign({id,label,type:"text",def,tip},o||{});
const isPost=c=>POST_TYPES.includes(c.mountType);

const CONTROL_SCHEMA=[
 {fs:"fsMount",legend:"Mount type & body position",tip:"Which mount to build, and where the body attaches relative to the chassis screw.",types:ALL_TYPES,rows:[
  S("mountType","Mount style",[["post","Traditional body-post"],["lowprofile","Low-profile"],["magnetic","Magnetic"],["velcro","Hook-and-loop"],["adjustable","Adjustable (slotted)"],["side","Side mount (rail-face)"],["brace","Chassis tie-brace (2-point)"],["railsaddle","Frame-rail saddle (bolts through rail)"]],"post",
    "Frame-rail saddle drops over the top of a frame rail and bolts through it. The tie-brace ties two chassis points together. The others screw to one chassis point and hold the body on a post or pad.",{wide:true}),
  N("offX","Body X offset","mm",-60,60,-200,200,0.5,0,"Left/right offset of the body attachment point from the chassis screw, in mm. Positive = toward the right side of the vehicle (as viewed from behind). The post/shaft leans to reach this point -- a big offset means a steep lean.",{show:isPost}),
  N("offY","Body Y offset","mm",-60,60,-200,200,0.5,0,"Fore/aft offset of the body attachment point from the chassis screw, in mm. Positive = toward the front.",{show:c=>isPost(c)&&c.mountType!=="adjustable"}),
  N("offZ","Body Z height","mm",2,120,1,250,0.5,25,"Height of the body attachment point above the chassis screw, in mm -- this is the mount's overall post/riser height. Keep it above the boss height below, or the shaft collapses to nothing.",{show:isPost}),
  {type:"mirror",id:"mirrorX",label:"Mirror X (flip side)",tip:"Flips Body X offset to the other side, for the matching mount on the other side of the truck.",show:isPost},
  N("tiltX","Body tilt X (roll)","deg",-45,45,-60,60,1,0,"Tilts the pad's mounting surface side-to-side, independent of which way the shaft leans -- use this to match an angled body panel.",{adv:true,show:isPost}),
  N("tiltY","Body tilt Y (pitch)","deg",-45,45,-60,60,1,0,"Tilts the pad front to back, separately from the shaft's lean. Use it to match a body panel that slopes fore and aft.",{adv:true,show:isPost}),
  N("padYaw","Pad yaw","deg",-180,180,-180,180,5,0,"Rotates the pad's own features (clip groove, hole, lip) around its own mounting-surface normal. Cosmetic/functional alignment only -- doesn't move the pad's position.",{adv:true,show:isPost}),
  C("rockSlide","Rock-sliding profile",false,"Rounds every exposed edge, softens the boss-to-shaft and shaft-to-pad transitions, and shortens standoff height slightly -- so if the chassis scrapes a rock, the mount deflects/slides instead of catching. Most useful on low-profile and side mounts, which sit closest to the terrain.",{show:isPost}),
 ]},
 {fs:"fsBrace",legend:"Tie-brace span",tip:"A straight bar with two bolts at each end, tying two chassis points together.",adv:true,types:["brace"],rows:[
  N("braceLength","End-to-end length","mm",20,250,10,500,1,60,"Distance between the two bolted ends of the brace, e.g. spanning between your two rear body-mount screw points. Each end gets its own 2-bolt pad (set spacing below)."),
  {type:"hint",text:"A straight reinforced bar with a 2-bolt pad at each end (4 bolts total) -- ties two chassis mounting points together instead of leaving a mount to hang unsupported. Bolt hole/boss sizing and per-end spacing come from Chassis interface below."},
 ]},
 {fs:"fsChassis",legend:"Chassis interface",tip:"How the mount fastens to the chassis: the screw hole, the round boss around it, and an optional second screw point.",adv:true,types:POST_TYPES.concat(["brace"]),rows:[
  B("holeD","Screw clearance hole","mm",0.5,20,0.1,3.4,"Clearance hole diameter for the chassis screw. Common sizes: self-tap #2 ~2.2mm, M2.5 ~2.9mm, M3 ~3.4mm, M4 ~4.5mm."),
  S("attach","Attach style",[["through","Through-hole"],["countersink","Countersunk"]],"through","Through-hole: a plain hole for a pan or button head. Countersunk: a cone so a flat-head screw sits flush."),
  N("bossD","Boss diameter","mm",4,30,3,60,0.5,10,"Outside diameter of the round base the chassis screw passes through. Wider spreads the load and resists snapping at the base."),
  N("bossH","Boss height","mm",1,15,0.8,40,0.25,3,"Thickness of that base. It is the plastic the screw clamps."),
  C("flange","Two-point flange",false,"Splits the single boss into two screw points joined by a web, for a mount that can't twist on the chassis. Good for magnetic and low-profile mounts that take sideways load.",{show:c=>c.mountType!=="adjustable"&&c.mountType!=="brace"}),
  N("flangeSpacing","Flange spacing","mm",6,80,4,200,1,16,"Centre-to-centre distance between the two screw points (for a tie-brace, the two bolts at each end). Match your chassis holes.",{show:c=>c.mountType!=="adjustable",enable:c=>c.mountType==="brace"||!!c.flange,labelFor:c=>c.mountType==="brace"?"Per-end bolt spacing":"Flange spacing"}),
 ]},
 {fs:"fsShaft",legend:"Shaft / riser",tip:"The post between the chassis boss and the body.",adv:true,types:POST_TYPES,rows:[
  N("shaftD","Shaft diameter","mm",2,16,1,30,0.1,5,"Diameter of the post between the base and the pad or pin. On a body post this is the pin through the body's hole."),
  C("shaftTaper","Taper shaft",false,"Narrows the shaft from Shaft diameter at the base to Tip diameter at the top. It finds the body hole more easily but is slightly weaker."),
  N("shaftTipD","Tip diameter","mm",2,16,1,30,0.1,4.4,"Shaft diameter at the top when Taper shaft is on.",{enable:c=>!!c.shaftTaper}),
  N("baseFillet","Base fillet","mm",0,6,0,10,0.1,1.2,"A radius blending the shaft into the chassis boss -- the single biggest lever against snapping a post off at its base."),
 ]},
 {fs:"fsPin",legend:"Body-clip pin",tip:"The top of a body post: the groove a body clip snaps into, and the tip shape.",adv:true,types:PIN_TYPES,rows:[
  C("groove","Retention groove",true,"A necked-in ring near the tip that a standard R-shaped body clip hooks into, same as a molded commercial body post."),
  N("grooveDepth","Groove depth","mm",0.2,1.5,0.05,3,0.05,0.7,"How far the clip groove cuts into the pin, per side. 0.5–0.8 holds a standard body clip; deeper weakens the pin.",{enable:c=>!!c.groove}),
  N("grooveWidth","Groove width","mm",0.8,3,0.3,6,0.1,1.6,"Height of the groove along the pin. Make it a little wider than your clip wire.",{enable:c=>!!c.groove}),
  N("grooveFromTop","Groove from tip","mm",1,10,0.5,30,0.5,3,"From the very top of the pin down to the groove. Set it so the clip sits just above the body shell.",{enable:c=>!!c.groove}),
  S("tipStyle","Tip style",[["chamfer","Chamfer"],["dome","Dome"],["flat","Flat"]],"chamfer","Chamfer and dome guide the pin into the body hole. Flat is the simplest to print."),
 ]},
 {fs:"fsLowProfile",legend:"Low-profile pad",tip:"A short, wide pad the body sits on, for bodies that sit low on the chassis.",adv:true,types:["lowprofile"],rows:[
  N("padD","Pad diameter","mm",6,50,4,100,0.5,16,"Diameter of the pad the body sits on."),
  N("padThickness","Pad thickness","mm",1,12,0.6,30,0.25,3,"Thickness of that pad."),
  N("padHoleD","Pad hole (0 = none)","mm",0,8,0,20,0.1,0,"Optional small through-hole for a body clip or self-tap screw straight through the pad, instead of relying on tape/glue."),
 ]},
 {fs:"fsMagnetic",legend:"Magnet pocket",tip:"A pocket for a disc magnet, so the body pulls off without clips.",adv:true,types:["magnetic"],rows:[
  {type:"magnetPreset",id:"magnetPreset",label:"Magnet size",tip:"Common disc-magnet sizes (diameter × thickness). Pick Custom to type your own.",
   opts:[["5x2","5 × 2 mm — micro (1/24)"],["6x2","6 × 2 mm"],["8x3","8 × 3 mm"],["10x3","10 × 3 mm — common 1/10"],["12x3","12 × 3 mm"],["15x3","15 × 3 mm"],["custom","Custom"]]},
  B("magnetD","Diameter","mm",1,60,0.5,10,"Measure your magnet. The pocket adds the clearance below.",{enable:c=>c._magnetCustom}),
  B("magnetT","Thickness","mm",0.5,20,0.5,3,"Sets the pocket depth.",{enable:c=>c._magnetCustom}),
  S("pocketStyle","Pocket style",[["recessed","Recessed pocket"],["flush","Flush surface"]],"recessed","Recessed: the magnet sits in a pocket with a rim. Flush: a flat face to glue a magnet to, the lowest option."),
  N("pocketClearance","Pocket clearance","mm",0,0.5,0,1,0.05,0.15,"Extra room around the magnet so it presses in without cracking the pocket. 0.1–0.2 for most printers."),
  N("floorT","Floor thickness","mm",0.3,4,0.2,10,0.1,1,"Plastic left between the magnet and the outside face. Thinner holds the magnet's pull closer to full strength but is more fragile -- 2-3 perimeter lines is the usual sweet spot."),
 ]},
 {fs:"fsHookLoop",legend:"Hook-and-loop platform",tip:"A flat platform with a lip that holds a hook-and-loop patch in place.",adv:true,types:["velcro"],rows:[
  N("vPadD","Platform diameter","mm",10,60,6,120,0.5,22,"Size it to your hook-and-loop patch."),
  N("vLipT","Lip thickness","mm",0.8,3,0.3,8,0.1,1.6,"Wall thickness of the lip around the platform."),
  N("vLipH","Lip height","mm",0,3,0,10,0.1,1.2,"A raised rim around the platform that locates the hook-and-loop patch so it can't creep sideways under vibration. Set to 0 for a plain flat pad."),
 ]},
 {fs:"fsAdjustable",legend:"Adjustable slot",tip:"A slotted plate so the mount can slide after printing.",adv:true,types:["adjustable"],rows:[
  N("plateW","Plate width","mm",12,80,8,200,1,30,"Length of the slotted plate, along the slot."),
  N("plateL","Plate length","mm",6,40,4,100,1,12,"Width of the plate, across the slot."),
  N("plateT","Plate thickness","mm",1.5,10,1,30,0.25,3,"Thickness of the slotted plate."),
  N("slotLen","Slot travel length","mm",4,70,2,190,1,16,"How far the mount can slide. Limited to the plate width minus 6 mm."),
  N("slotWid","Slot width","mm",1.5,8,1,20,0.1,3.6,"Match your bolt's clearance hole: M3 ≈ 3.4."),
  {type:"hint",text:"One bolt through the slot, loosen to slide fore/aft, retighten. Body X offset is where the post currently sits -- keep it within ± half the travel length."},
 ]},
 /* ---- rail saddle ---- */
 {fs:"fsRsPlace",legend:"Rail saddle · placement",rs:true,types:["railsaddle"],tip:"Everything is measured from the frame rail: along the rail from one chosen rail hole (the anchor), across the rail from its centreline, and up from the rail's top edge. Measure those three on the truck and the post lands right under the body hole. Type any value to 0.01 mm, or drag the slider.",rows:[
  {type:"link",id:"rsLinkMode",def:"mirror"},
  {type:"step",id:"rsStep",label:"Slider step",def:"0.1",opts:["1","0.5","0.1","0.05","0.01"],ui:true,tip:"How far the placement sliders and arrow keys move per step. Typed values always keep 0.01 mm precision whatever the step."},
  PR("rsPostY","Post along rail (from anchor hole)",-60,60,-500,500,2.5,"Distance along the rail from the anchor hole's centre to the post centre. + = toward the front of the truck, - = toward the rear."),
  PR("rsPostX","Post across rail (+ inboard)",-20,20,-100,100,0,"0 = the post sits directly over the rail. + moves it inboard (toward the chassis centre), - moves it outboard."),
  PR("rsBodyZ","Body-hole height above rail top",0,160,0,300,26,"Top of the pin, measured up from the rail's top edge. In 'Total' height mode this sets the riser height for you. Can't go below 0."),
  C("rsBaseFollow","Base follows post",true,"On: the base block re-centres under the post as you move it (the rail holes stay fixed to the rail, and the base grows to keep them covered). Off: the base stays centred on the hole row and only the post moves."),
  PR("rsBaseShiftY","Base shift along rail",-30,30,-300,300,1.3,"Slides the base block along the rail relative to the post (or the hole row, if 'Base follows post' is off). Same direction as 'Post along rail'. Rail holes never move.",{adv:true}),
  S("rsSide","Side",[["left","Left rail"],["right","Right rail (mirrored)"]],"left","Mirror mode: which side is modelled; right is the mirror image of left. Independent mode: which side's values the controls above are editing.",{layout:true}),
  {type:"lr"},
  {type:"actions"},
  {type:"hint",id:"rsFitHint",text:"Fitting: pick a frame hole as the anchor, measure from it to the body hole along the rail, then how far inboard/outboard the body hole is, then rail top to where the pin should end. Enter measurements walks you through it."},
  {type:"other"},
 ]},
 {fs:"fsRsStack",legend:"Post stack",rs:true,types:["railsaddle"],tip:"The post is built bottom-up from separate sections -- riser, pin, tip -- each with its own height and diameter.",rows:[
  S("rsHeightMode","Height mode",[["total","Total (riser auto)"],["perSection","Per-section"]],"total","Total: set the body-hole height and the riser absorbs the difference. Per-section: set every height yourself; the total is calculated."),
  S("rsRiserShape","Riser shape",[["round","Round"],["square","Square"],["rsquare","Rounded square"]],"round","Round is the strongest for its size and prints cleanly. Square and rounded square give flat faces, useful against a body panel."),
  N("rsRiserD","Riser diameter / width","mm",4,30,2,60,0.1,11.8,"Diameter of a round riser, or its width across the rail for square shapes."),
  N("rsRiserD2","Riser depth (along rail)","mm",4,30,2,60,0.1,11.8,"Riser size along the rail, for square shapes. Its width across the rail is set above.",{show:c=>c.rsRiserShape!=="round"}),
  N("rsRiserH","Riser height","mm",0,120,0,250,0.1,15.1,"From the top of the base cap to the top of the riser. 0 = the pin sits straight on the base. In Total mode it is worked out from the body-hole height.",{enable:c=>c.rsHeightMode==="perSection"}),
  S("rsRiserTopEdge","Riser → pin transition",[["step","Square step"],["ch05","Chamfer 0.5"],["ch1","Chamfer 1.0"],["fillet","Fillet at pin root"]],"ch05","A chamfer or fillet removes the sharp inside corner where posts usually break. A square step gives the body a flat shoulder.",{adv:true}),
  N("rsPinD","Pin diameter","mm",2,12,1,20,0.1,5.8,"Match to the body hole -- usually 0.3-0.5 mm under the hole size."),
  N("rsPinClr","Pin fit clearance","mm",0,0.5,0,1,0.01,0,"Takes this much off the pin diameter so it still slides into the body hole when a material prints a little fat (ABS, ASA, PC). 0 = pin prints at the diameter above.",{adv:true}),
  N("rsPinH","Pin height (straight part)","mm",1,40,0.5,100,0.1,6.1,"The straight part of the pin, between the riser and the tip. It must pass through the body shell with room for the clip."),
  S("rsTipStyle","Tip style",[["chamfer","Chamfer"],["dome","Dome"],["flat","Flat"]],"chamfer","Chamfer and dome guide the pin into the body hole. Flat is plain.",{adv:true}),
  N("rsTipH","Tip height","mm",0,8,0,20,0.1,1.8,"Height of the chamfer or dome on top of the pin.",{adv:true,show:c=>c.rsTipStyle!=="flat"}),
  N("rsTipD","Tip end diameter","mm",0.5,12,0.2,20,0.1,1.5,"Diameter at the very end of a chamfered tip.",{adv:true,show:c=>c.rsTipStyle==="chamfer"}),
  S("rsClip","Body-clip retention",[["hole","Cross hole"],["groove","Groove"],["none","None"]],"hole","Cross hole: a hole through the pin for the clip's wire. Groove: a ring the clip snaps into. None: the body is held another way."),
  N("rsClipD","Clip hole diameter","mm",0.6,3.5,0.3,6,0.1,1.4,"Body clips are usually 1.0-1.3 mm wire.",{show:c=>c.rsClip==="hole"}),
  N("rsClipFromTop","Clip hole / groove down from top","mm",1,25,0.5,60,0.1,4,"Distance from the very top of the post to the centre of the clip hole or groove.",{show:c=>c.rsClip!=="none"}),
  S("rsClipDir","Clip hole direction",[["along","Along the rail"],["across","Across the rail"],["custom","Custom angle"]],"along","Which way the cross hole runs, so you can reach the clip with the body on.",{adv:true,show:c=>c.rsClip==="hole"}),
  N("rsClipAngle","Clip hole angle","deg",-90,90,-90,90,5,0,"Turns the cross hole around the pin, from along the rail (0°).",{adv:true,show:c=>c.rsClip==="hole"&&c.rsClipDir==="custom"}),
  N("rsGrooveDepth","Groove depth","mm",0.2,1.5,0.05,3,0.05,0.6,"How far the groove cuts into the pin, per side.",{adv:true,show:c=>c.rsClip==="groove"}),
  N("rsGrooveW","Groove width","mm",0.8,3,0.3,6,0.1,1.6,"Height of the groove along the pin, a little wider than the clip wire.",{adv:true,show:c=>c.rsClip==="groove"}),
  {type:"read",id:"rsStackRead"},
 ]},
 {fs:"fsRsBase",legend:"Base & rail slot",rs:true,types:["railsaddle"],tip:"The base is an upside-down U that drops over the rail's top edge. The slot is the cut-out the rail sits in; the two walls either side carry the bolts.",rows:[
  N("rsBaseL","Base length (along rail)","mm",6,80,3,200,0.5,14,"Grows automatically if the rail holes need more room."),
  B("rsRailT","Rail thickness","mm",0.5,20,0.05,3,"Measure the frame rail with calipers."),
  N("rsSlotClr","Slot clearance (total)","mm",0,1,0,2,0.05,0.5,"Slot width = rail thickness + this. 0.3-0.5 is a slip fit for most printers."),
  C("rsSlotManual","Set slot width by hand",false,"Type the slot width directly instead of rail thickness + clearance.",{adv:true}),
  B("rsSlotW","Slot width","mm",0.5,30,0.05,3.5,"Width of the slot the rail sits in.",{adv:true,enable:c=>!!c.rsSlotManual}),
  {type:"read",id:"rsSlotRead"},
  N("rsSlotDepth","Slot depth (down the rail)","mm",3,30,1,60,0.1,8.4,"How far the base hangs down the sides of the rail."),
  N("rsCapT","Cap above rail","mm",1.2,15,0.8,40,0.1,3,"Thickness of the bridge over the top of the rail. The riser stands on it.",{adv:true}),
  N("rsOuterT","Outer wall (screw-head side)","mm",1.2,12,0.8,30,0.1,2,"Wall on the outside of the rail, under the screw heads."),
  N("rsInnerT","Inner wall (thread side)","mm",1.2,20,0.8,40,0.1,7.5,"Wall on the inside of the rail, where the screws thread in. Thicker gives the screws more to bite."),
  N("rsInnerDepth","Inner leg depth","mm",3,30,1,60,0.1,8.4,"Make the inner leg shorter than the slot to clear links or servo mounts. Can't be deeper than the slot.",{adv:true}),
  S("rsEndStyle","Base corner style",[["square","Square"],["chamfer","Chamfered"],["rounded","Rounded"]],"square","Shape of the base's corners, seen from above.",{adv:true}),
  S("rsOverhang","If the post overhangs the base",[["grow","Grow base"],["trim","Trim riser flat"],["allow","Allow overhang"]],"grow","Grow: the base widens and lengthens to sit under the whole riser (strongest). Trim: the riser is cut flat where it passes the base edge. Allow: it hangs over (needs support)."),
  S("rsNotches","Clearance notches",[["0","None"],["1","1"],["2","2"],["3","3"]],"0","Rectangular cut-outs in the inner wall to clear bolt heads or brackets already on the rail. Position is from the anchor hole, height is up from the base bottom.",{adv:true}),
  {type:"triple",n:1,adv:true,show:c=>+c.rsNotches>=1},{type:"triple",n:2,adv:true,show:c=>+c.rsNotches>=2},{type:"triple",n:3,adv:true,show:c=>+c.rsNotches>=3},
 ]},
 {fs:"fsRsHoles",legend:"Frame-rail holes",rs:true,types:["railsaddle"],tip:"Bolts go sideways through the outer wall, the rail, and into the inner wall. Line these up with the holes already in your frame rail.",rows:[
  S("rsHoleMode","Hole layout",[["even","Even row"],["list","Custom list"]],"even","Even row: a number of holes at one pitch. Custom list: type each position, for an uneven hole pattern."),
  N("rsHoleN","Number of holes","count",0,12,0,16,1,3,"How many rail bolts go through the saddle. 0 = none (glued or clamped).",{show:c=>c.rsHoleMode!=="list"}),
  B("rsHolePitch","Hole pitch","mm",0.1,100,0.05,3.8,"Centre-to-centre spacing along the rail. Set it to your rail's hole spacing.",{show:c=>c.rsHoleMode!=="list"}),
  T("rsHoleList","Hole positions (mm)","0, 3.8, 7.6","Comma-separated positions along the rail, for uneven hole patterns. The anchor hole becomes 0.",{show:c=>c.rsHoleMode==="list",numList:true}),
  T("rsHoleSkip","Skip holes #","","e.g. 2 or 1,4 -- leaves those holes out but keeps the spacing.",{adv:true}),
  N("rsAnchor","Anchor hole #","count",1,8,1,16,1,1,"Which rail hole is the zero point for 'Post along rail'.",{show:c=>rsHoleCount(c)>0,dynMax:c=>Math.max(1,rsHoleCount(c))}),
  N("rsHoleZ","Hole centre below rail top","mm",1,25,0.5,60,0.1,5.5,"Measure on the rail: from its top edge down to the centre of its holes."),
  B("rsHoleDOuter","Outer (clearance) hole Ø","mm",0.5,20,0.05,3,"M2.5 ≈ 2.9, M3 ≈ 3.4."),
  B("rsHoleDInner","Inner (thread) hole Ø","mm",0.5,20,0.05,2.5,"Self-tapping M3 into PETG ≈ 2.5-2.7."),
  C("rsHoleThru","Inner hole goes through",true,"On: the thread hole goes right through the inner wall. Off: it stops short, leaving the wall set below.",{adv:true}),
  N("rsHoleBlind","Blind wall left","mm",0.6,3,0.3,10,0.1,1,"Plastic left at the end of a blind thread hole.",{adv:true,show:c=>!c.rsHoleThru}),
  S("rsHead","Outer head seat",[["none","None"],["counterbore","Counterbore"],["countersink","Countersink"]],"none","Counterbore: a flat pocket so a cap head sits below the surface. Countersink: a cone for a flat-head screw.",{adv:true}),
  B("rsHeadD","Head seat Ø","mm",0.5,30,0.1,5.5,"Screw head diameter plus about 0.3.",{adv:true,show:c=>c.rsHead!=="none"}),
  B("rsHeadDepth","Head seat depth","mm",0.1,20,0.1,1,"How deep the seat goes into the outer wall.",{adv:true,show:c=>c.rsHead!=="none"}),
  S("rsNutTrap","Inner nut trap",[["none","None"],["m2","M2 hex"],["m25","M2.5 hex"],["m3","M3 hex"]],"none","A hex pocket in the inner wall that holds a nut, instead of threading the screw into plastic.",{adv:true}),
 ]},
 {fs:"fsRsOut",legend:"Rail saddle · output",rs:true,types:["railsaddle"],tip:"How the part is laid out in the exported STL. Nothing here changes the part's shape.",rows:[
  S("rsExport","Export",[["single","Single part"],["pair","Left + right pair"],["custom","Several copies"]],"single","A single part, a mirrored left + right pair on one plate, or several identical copies.",{layout:true}),
  N("rsCount","Copies","count",1,6,1,6,1,2,"How many identical copies go on the plate.",{layout:true,show:c=>c.rsExport==="custom"}),
  N("rsGap","Gap between parts","mm",3,30,1,100,1,8,"Space between the parts on the plate.",{layout:true,show:c=>c.rsExport!=="single"}),
  {type:"hint",text:"Prints as shown -- slot opening down on the bed. The cap bridges the slot and the holes print sideways, so no supports at default sizes."},
 ]},
 {fs:"fsMaterial",legend:"Material & printing",tip:"Feeds the mass estimate and the wall checks. It doesn't change the part's shape.",types:ALL_TYPES,rows:[
  S("material","Filament",[["PLA","PLA"],["PETG","PETG"],["ABS","ABS"],["ASA","ASA"],["NYLON","Nylon"],["PC","Polycarbonate"],["TPU","TPU (flexible)"]],"PETG","Sets the density for the mass estimate and the minimum wall the checks ask for. The note below says what each filament is good for.",{noTag:true}),
  {type:"matnote"},
  S("nozzle","Nozzle diameter",[["0.4","0.4 mm"],["0.6","0.6 mm"],["0.8","0.8 mm"],["1.0","1.0 mm"]],"0.4","Walls are sized in whole extrusion lines. The readout flags any wall thinner than your nozzle can lay down cleanly.",{noTag:true}),
  N("infill","Infill","pct",10,100,0,100,5,30,"Feeds the mass estimate only -- doesn't change the exported geometry (the STL is the solid outer shape either way; infill is chosen in your slicer). Body mounts are small, load-bearing parts -- 25-40% with 3+ perimeters is a reasonable default, higher for magnetic/bash-duty mounts.",{adv:true,noTag:true}),
 ]},
 {fs:"fsConv",legend:"Unit converter",tip:"Type in either box to convert millimetres and inches. Nothing here changes the part.",adv:true,types:ALL_TYPES,rows:[{type:"conv"}]},
];
const RS_NOTCH_DEF=[[8,4,4],[-4,3,4],[12,3,4]];
const RS_PLACE_KEYS=["rsPostY","rsPostX","rsBodyZ","rsBaseShiftY"];
const RS_OTHER={rsPostY:"rsOPostY",rsPostX:"rsOPostX",rsBodyZ:"rsOBodyZ",rsBaseShiftY:"rsOBaseShiftY",rsBaseFollow:"rsOBaseFollow"};
/* controls saved with a build but never set by presets, and never part of the mount tag */
const BM_UI_DEFAULTS={rsStep:"0.1",rsLocks:"",bmSaveJson:true,bmSaveAs:"files"};

/* every saved control, flattened: id -> { row, fs } (includes the generated notch, link and other-side controls) */
const CTL={};
(function indexSchema(){
  for(const fsd of CONTROL_SCHEMA){
    for(const r of fsd.rows){
      if(r.type==="triple"){
        ["Y","W","H"].forEach((s,i)=>{ const id=`rsNotch${r.n}${s}`;
          CTL[id]={fs:fsd,row:Object.assign({id,type:"box",unit:"mm",step:0.5,def:RS_NOTCH_DEF[r.n-1][i],
            hardMin:s==="Y"?-200:0,hardMax:s==="Y"?200:s==="W"?100:60,label:`Notch ${r.n} ${s==="Y"?"at":s==="W"?"wide":"high"}`},{triple:r})}; });
        continue;
      }
      if(r.type==="link"){ CTL.rsLinkMode={fs:fsd,row:{id:"rsLinkMode",type:"hidden",def:"mirror"}}; continue; }
      if(r.type==="other"){
        for(const k of RS_PLACE_KEYS){ const p=CTL[k].row; CTL[RS_OTHER[k]]={fs:fsd,row:Object.assign({},p,{id:RS_OTHER[k],type:"otherNum",label:p.label+" (other side)"})}; }
        CTL.rsOBaseFollow={fs:fsd,row:{id:"rsOBaseFollow",type:"otherChk",def:true}};
        continue;
      }
      if(r.id&&["num","box","prec","sel","chk","text"].includes(r.type)) CTL[r.id]={fs:fsd,row:r};
    }
  }
})();
const NUM_TYPES=new Set(["num","box","prec","otherNum"]);
const BM_DEFAULTS=(()=>{ const o={}; for(const id in CTL) o[id]=CTL[id].row.def; return o; })();
const BM_KEYS=Object.keys(CTL).concat(Object.keys(BM_UI_DEFAULTS),["_mode"]);

/* ---- config helpers (pure) ----
   A "config" is { id: value } for every saved control. Values may be strings (v0.1-v0.4 links) or
   typed (v0.5 files); every reader goes through the same +, !! and string rules v0.4 used. */
function rsHoleCount(c){
  if(c.rsHoleMode==="list") return String(c.rsHoleList==null?"":c.rsHoleList).split(/[,;\s]+/).filter(s=>s!==""&&isFinite(+s)).length;
  return Math.round(+c.rsHoleN);
}
const cfgBool=v=>v===true||v==="true";
/* derived values the UI keeps in step before every build (v0.4's rsSyncUI did this on the page) */
function normalizeConfig(c){
  const o=Object.assign({},c);
  if(o.mountType==="railsaddle"){
    const tipH=o.rsTipStyle==="flat"?0:+o.rsTipH;
    if(o.rsHeightMode==="total"){ const r=+o.rsBodyZ-(+o.rsCapT)-(+o.rsPinH)-tipH; o.rsRiserH=Math.round(Math.max(0,Math.min(CTL.rsRiserH.row.hardMax,r))*100)/100; }
    else o.rsBodyZ=Math.round((+o.rsCapT+(+o.rsRiserH)+(+o.rsPinH)+tipH)*100)/100;
  }
  const cnt=Math.max(1,rsHoleCount(o));
  if(+o.rsAnchor>cnt) o.rsAnchor=cnt;
  return o;
}
/* config -> build parameters: exactly v0.4's readP() + readRS(), read from a plain object */
function paramsFromConfig(cfg){
  const n=id=>+cfg[id], s=id=>cfg[id], c=id=>cfgBool(cfg[id]);
  const nozzle=+cfg.nozzle;
  const rs={
    postY:n("rsPostY"), postX:n("rsPostX"), bodyZ:n("rsBodyZ"), baseFollow:c("rsBaseFollow"), baseShiftY:n("rsBaseShiftY"), side:s("rsSide"),
    heightMode:s("rsHeightMode"), riserShape:s("rsRiserShape"), riserD:n("rsRiserD"), riserD2:n("rsRiserD2"), riserH:n("rsRiserH"), riserTopEdge:s("rsRiserTopEdge"),
    pinD:Math.max(0.5,n("rsPinD")-(n("rsPinClr")||0)), pinH:n("rsPinH"), tipStyle:s("rsTipStyle"), tipH:n("rsTipH"), tipD:n("rsTipD"),
    clip:s("rsClip"), clipD:n("rsClipD"), clipFromTop:n("rsClipFromTop"), clipDir:s("rsClipDir"), clipAngle:n("rsClipAngle"), grooveDepth:n("rsGrooveDepth"), grooveW:n("rsGrooveW"),
    baseL:n("rsBaseL"), railT:Math.max(0.5,n("rsRailT")||0), slotClr:n("rsSlotClr"), slotManual:c("rsSlotManual"), slotW:Math.max(0.5,n("rsSlotW")||0), slotDepth:n("rsSlotDepth"), capT:n("rsCapT"),
    outerT:n("rsOuterT"), innerT:n("rsInnerT"), innerDepth:n("rsInnerDepth"), endStyle:s("rsEndStyle"),
    notches:[1,2,3].slice(0,+s("rsNotches")).map(i=>({y:n(`rsNotch${i}Y`)||0,w:Math.max(0,n(`rsNotch${i}W`)||0),h:Math.max(0,n(`rsNotch${i}H`)||0)})),
    overhang:s("rsOverhang"),
    holeMode:s("rsHoleMode"), holeN:n("rsHoleN"), holePitch:Math.max(0.1,n("rsHolePitch")||0), holeList:String(s("rsHoleList")==null?"":s("rsHoleList")), holeSkip:String(s("rsHoleSkip")==null?"":s("rsHoleSkip")), anchor:n("rsAnchor"), holeZ:n("rsHoleZ"),
    holeDOuter:Math.max(0.5,n("rsHoleDOuter")||0), holeDInner:Math.max(0.5,n("rsHoleDInner")||0), holeThru:c("rsHoleThru"), holeBlind:n("rsHoleBlind"),
    head:s("rsHead"), headD:Math.max(0.5,n("rsHeadD")||0), headDepth:Math.max(0.1,n("rsHeadDepth")||0), nutTrap:s("rsNutTrap"),
    exportMode:s("rsExport"), count:n("rsCount"), gap:n("rsGap"), nozzle,
    linkMode:s("rsLinkMode")==="independent"?"independent":"mirror",
    other:{postY:n("rsOPostY"), postX:n("rsOPostX"), bodyZ:n("rsOBodyZ"), baseFollow:c("rsOBaseFollow"), baseShiftY:n("rsOBaseShiftY")},
  };
  return {
    mountType:s("mountType"),
    offX:n("offX"), offY:n("offY"), offZ:n("offZ"),
    tiltX:n("tiltX"), tiltY:n("tiltY"), padYaw:n("padYaw"),
    rockSlide:c("rockSlide"),
    holeD:n("holeD"), attach:s("attach"),
    bossD:n("bossD"), bossH:n("bossH"),
    flange:c("flange"), flangeSpacing:n("flangeSpacing"),
    shaftD:n("shaftD"), shaftTaper:c("shaftTaper"), shaftTipD:n("shaftTipD"),
    baseFillet:n("baseFillet"),
    groove:c("groove"), grooveDepth:n("grooveDepth"), grooveWidth:n("grooveWidth"),
    grooveFromTop:n("grooveFromTop"), tipStyle:s("tipStyle"),
    padD:n("padD"), padThickness:n("padThickness"), padHoleD:n("padHoleD"),
    magnetD:n("magnetD"), magnetT:n("magnetT"), pocketStyle:s("pocketStyle"),
    pocketClearance:n("pocketClearance"), floorT:n("floorT"),
    vPadD:n("vPadD"), vLipT:n("vLipT"), vLipH:n("vLipH"),
    plateW:n("plateW"), plateL:n("plateL"), plateT:n("plateT"),
    slotLen:n("slotLen"), slotWid:n("slotWid"),
    braceLength:n("braceLength"),
    material:s("material"), nozzle, infill:n("infill"),
    rs,
  };
}
/* one call from a config to a mesh (used by the tests; the page goes through the same functions) */
function buildFromConfig(cfg){ return buildAssembly(paramsFromConfig(normalizeConfig(cfg))); }

/* typed copy of a config: numbers as numbers, ticks as booleans -- what the JSON file and the link hold */
function typedConfig(c){
  const o={};
  for(const id of BM_KEYS){
    if(!(id in c)) continue;
    const r=CTL[id]&&CTL[id].row, v=c[id];
    if(r&&NUM_TYPES.has(r.type)) o[id]=+v;
    else if(r&&(r.type==="chk"||r.type==="otherChk")) o[id]=cfgBool(v);
    else if(id==="bmSaveJson") o[id]=cfgBool(v);
    else o[id]=v==null?"":String(v);
  }
  return o;
}

/* ---- mount tag: "M" + 6 hex over the keys that shape the part for this mount style ---- */
function rowShown(r,c){ return !r.show||!!r.show(c); }
function tagState(cfg){
  const c=typedConfig(normalizeConfig(cfg)), t={mountType:c.mountType};
  for(const fsd of CONTROL_SCHEMA){
    if(!fsd.types.includes(c.mountType)) continue;
    for(const r of fsd.rows){
      if(r.type==="triple"){ if(rowShown(r,c)) for(const s of ["Y","W","H"]) t[`rsNotch${r.n}${s}`]=c[`rsNotch${r.n}${s}`]; continue; }
      if(!r.id||!CTL[r.id]||r.layout||r.noTag||r.ui||r.id==="mountType"||r.id==="rsLinkMode") continue;
      if(!rowShown(r,c)) continue;
      t[r.id]=c[r.id];
    }
  }
  if(c.mountType==="railsaddle"&&c.rsExport==="pair"&&c.rsLinkMode==="independent"){
    t.rsLinkMode="independent";
    for(const k of RS_PLACE_KEYS) t[RS_OTHER[k]]=c[RS_OTHER[k]];
    t.rsOBaseFollow=c.rsOBaseFollow;
  }
  return t;
}
function mountTagOf(cfg){ return "M"+fnv1a(canonicalJSON(tagState(cfg))).slice(0,6); }

/* ---- file names: v0.4's tokens with the mount tag in front ---- */
function fileStem(cfg,asm){
  const c=normalizeConfig(cfg), P=paramsFromConfig(c), tag=mountTagOf(cfg);
  if(P.mountType==="railsaddle"){
    const R=P.rs, side=R.exportMode==="pair"?"LRpair":R.side;
    const bodyZ=asm&&asm.rs?asm.rs.bodyZ:(R.heightMode==="total"?R.bodyZ:+c.rsBodyZ);
    return `${tag}_railsaddle_${side}_y${R.postY}_x${R.postX}_z${bodyZ.toFixed(1)}_${P.material}`;
  }
  return `${tag}_bodymount_${P.mountType}_${P.material}_x${P.offX}_y${P.offY}_z${P.offZ}`;
}

/* ---- design files ----
   rssd-design envelope (the Rock Slider + Skid Designer's file format), kind "bodymount". */
function designEnvelope(cfg,when){
  return { format:"rssd-design", formatVersion:1, kind:"bodymount", app:BM_APP_NAME, appVersion:BM_APP_VERSION,
    exported:(when||new Date()).toISOString().replace(/\.\d+Z$/,"Z"), mountTag:mountTagOf(cfg), design:typedConfig(cfg) };
}
function designFileText(cfg,when){ return JSON.stringify(designEnvelope(cfg,when),null,2)+"\n"; }
const looksLikeBodyMount=o=>!!o&&typeof o==="object"&&"mountType" in o&&Object.keys(o).some(k=>/^(rs[A-Z]|off[XYZ]|boss|shaft|braceLength)/.test(k));
const KIND_NAMES={skid:"skid",slider:"slider",bumper:"bumper",accessory:"accessory",set:"whole-set"};
function b64decodeUtf8(s){ const bin=atob(s); try{ return decodeURIComponent(escape(bin)); }catch(e){ return bin; } }
/* text -> { raw (a config-like object), env } or { err } */
function parseDesign(text){
  let t=String(text==null?"":text);
  if(t.length>5*1024*1024) return {err:"That doesn't look like a design file."};
  t=t.replace(/^﻿/,"").trim();
  const m=t.match(/#cfg=([A-Za-z0-9+/=%_-]+)/);
  if(m){ try{ const o=JSON.parse(b64decodeUtf8(decodeURIComponent(m[1]))); if(looksLikeBodyMount(o)) return {raw:o,env:null,legacy:true}; }catch(e){} return {err:"That link isn't a body mount design."}; }
  let o; try{ o=JSON.parse(t); }catch(e){ return {err:"That doesn't look like a design file."}; }
  if(!o||typeof o!=="object"||Array.isArray(o)) return {err:"That doesn't look like a design file."};
  if(o.format==="rssd-mounts") return {err:"That's a mounts file, not a design."};
  if(o.format!==undefined&&o.format!=="rssd-design") return {err:"That doesn't look like a design file."};
  if(o.format==="rssd-design"){
    if(+o.formatVersion>1) return {err:"Saved by a newer file format. Update this app to open it."};
    if(o.kind==="bodymount"){ if(!o.design||typeof o.design!=="object") return {err:"The file has no body mount in it."}; return {raw:o.design,env:o}; }
    if(o.kind==="set"&&o.design&&o.design.bodymount&&typeof o.design.bodymount==="object") return {raw:o.design.bodymount,env:o};
    const k=KIND_NAMES[o.kind]||o.kind||"different";
    return {err:`That's a ${k} design from the Rock Slider + Skid Designer. Open it there.`};
  }
  if(looksLikeBodyMount(o)) return {raw:o,env:null,legacy:true};
  return {err:"That doesn't look like a design file."};
}
/* raw object -> a complete, checked config (defaults for anything missing) + notes for anything changed */
function validateDesign(raw,base){
  const out=Object.assign({},BM_DEFAULTS,BM_UI_DEFAULTS,{_mode:"advanced"},base||{}), notes=[];
  for(const id of BM_KEYS){
    if(!(id in raw)) continue;
    const v=raw[id], ent=CTL[id], r=ent&&ent.row;
    if(id==="_mode"){ out._mode=v==="basic"?"basic":"advanced"; continue; }
    if(id==="bmSaveJson"){ out.bmSaveJson=cfgBool(v); continue; }
    if(id==="bmSaveAs"){ out.bmSaveAs=v==="zip"?"zip":"files"; continue; }
    if(id==="rsStep"){ out.rsStep=["1","0.5","0.1","0.05","0.01"].includes(String(v))?String(v):"0.1"; continue; }
    if(id==="rsLocks"){ out.rsLocks=String(v||"").split(",").filter(k=>RS_PLACE_KEYS.includes(k)).join(","); continue; }
    if(!r) continue;
    if(NUM_TYPES.has(r.type)){
      const x=+v;
      if(v===""||v===null||!Number.isFinite(x)){ notes.push(`${r.label}: "${v}" isn't a number, so the default ${r.def} was used.`); out[id]=r.def; continue; }
      if(x<r.hardMin||x>r.hardMax){ const cl=Math.min(r.hardMax,Math.max(r.hardMin,x)); notes.push(`${r.label}: ${x} is outside ${r.hardMin} to ${r.hardMax}, so it was set to ${cl}.`); out[id]=cl; continue; }
      out[id]=v; // kept as given, so a v0.4 link builds exactly as it did
    } else if(r.type==="sel"){
      const ok=r.opts.some(([k])=>k===String(v));
      if(!ok){ notes.push(`${r.label}: "${v}" isn't an option, so ${r.def} was used.`); out[id]=r.def; } else out[id]=String(v);
    } else if(r.type==="chk"||r.type==="otherChk") out[id]=cfgBool(v);
    else if(r.type==="hidden") out[id]=v==="independent"?"independent":"mirror";
    else out[id]=v==null?"":String(v);
  }
  return {cfg:out,notes};
}

/* ============================================================
   PRESETS -- four rail saddles measured from real parts, and the
   rear chassis tie-brace. Each loads over whatever is set now.
   ============================================================ */
const MAGNET_PRESETS={"5x2":[5,2],"6x2":[6,2],"8x3":[8,3],"10x3":[10,3],"12x3":[12,3],"15x3":[15,3]};
function RS_PRESET_BASE(){ const o={}; for(const id in CTL) if(CTL[id].fs.rs) o[id]=CTL[id].row.def; return o; }
const PRESETS=[
  {name:"Rail Saddle — Short Centred", desc:"14 mm saddle over the rail, 3 bolts at 3.8 mm pitch, Ø11.8 riser and Ø5.8 pin centred over the rail, 1.4 mm clip hole. The base grows under the riser.",
   set:{mountType:"railsaddle",material:"PETG",...RS_PRESET_BASE()}},
  {name:"Rail Saddle — Long 5-Hole", desc:"26 mm saddle, 5 bolts at 3.83 mm pitch, the post at the rear of the base and 2.75 mm inboard.",
   set:{mountType:"railsaddle",material:"PETG",...RS_PRESET_BASE(),rsHoleN:5,rsHolePitch:3.83,rsBaseL:26,rsPostX:2.75,rsBaseShiftY:7.1}},
  {name:"Rail Saddle — Slim Inner Leg", desc:"The short centred saddle with a 3.6 mm inner wall, for tight space inside the frame.",
   set:{mountType:"railsaddle",material:"PETG",...RS_PRESET_BASE(),rsInnerT:3.6}},
  {name:"Rail Saddle — L/R Pair", desc:"The short centred saddle as a mirrored left + right pair on one plate.",
   set:{mountType:"railsaddle",material:"PETG",...RS_PRESET_BASE(),rsExport:"pair"}},
  {name:"Rear Chassis Tie-Brace", desc:"A straight 4-bolt brace spanning two chassis mounting points -- ties them together instead of leaving each mount to hang unsupported off a single point.",
   set:{mountType:"brace",material:"NYLON",
     holeD:2.6,attach:"through",bossD:9,bossH:4,flangeSpacing:14,braceLength:65}},
];
/* the fresh page: defaults, then the first preset */
function freshConfig(){ return Object.assign({},BM_DEFAULTS,BM_UI_DEFAULTS,{_mode:"advanced"},PRESETS[0].set); }

/* exact-ish solid volume via divergence theorem (sum over triangles);
   overlapping joins get double-counted in the overlap region, which is
   an acceptable over-estimate for an "approx" mass readout */
function signedVolume(pos){
  let v=0;
  for(let i=0;i<pos.length;i+=9){
    const ax=pos[i],ay=pos[i+1],az=pos[i+2],bx=pos[i+3],by=pos[i+4],bz=pos[i+5],cx=pos[i+6],cy=pos[i+7],cz=pos[i+8];
    v+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx))/6;
  }
  return Math.abs(v);
}
function bboxOf(pos){
  let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
  for(let i=0;i<pos.length;i+=3) for(let k=0;k<3;k++){ mn[k]=Math.min(mn[k],pos[i+k]); mx[k]=Math.max(mx[k],pos[i+k]); }
  return {mn,mx};
}
/* ============================================================
   STL EXPORT (binary)
   ============================================================ */
function buildSTLBuffer(pos){
  const tri=pos.length/9, buf=new ArrayBuffer(84+tri*50), dv=new DataView(buf);
  new Uint8Array(buf,0,80).set(new TextEncoder().encode("body-mount-generator binary STL".padEnd(80).slice(0,80)));
  dv.setUint32(80,tri,true);
  let o=84;
  for(let i=0;i<tri;i++){
    const b=i*9;
    const ax=pos[b],ay=pos[b+1],az=pos[b+2],bx=pos[b+3],by=pos[b+4],bz=pos[b+5],cx=pos[b+6],cy=pos[b+7],cz=pos[b+8];
    const ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    const Ln=Math.hypot(nx,ny,nz)||1; nx/=Ln; ny/=Ln; nz/=Ln;
    dv.setFloat32(o,nx,true);dv.setFloat32(o+4,ny,true);dv.setFloat32(o+8,nz,true);
    dv.setFloat32(o+12,ax,true);dv.setFloat32(o+16,ay,true);dv.setFloat32(o+20,az,true);
    dv.setFloat32(o+24,bx,true);dv.setFloat32(o+28,by,true);dv.setFloat32(o+32,bz,true);
    dv.setFloat32(o+36,cx,true);dv.setFloat32(o+40,cy,true);dv.setFloat32(o+44,cz,true);
    dv.setUint16(o+48,0,true); o+=50;
  }
  return buf;
}
/* ============================================================
   MATERIAL DATA
   ============================================================ */
const MATERIALS={
  PLA:  {label:"PLA",   density:1.24, wallMul:1.0,  note:"Easiest to print and dimensionally stable, but the most brittle here -- fine for show trucks and light bashing, risky right next to the wheels on a hard hit."},
  PETG: {label:"PETG",  density:1.27, wallMul:1.0,  note:"Tougher than PLA with strong layer adhesion and little warp. The solid all-round default for body mounts."},
  ABS:  {label:"ABS",   density:1.04, wallMul:1.15, note:"Impact-tough and easy to sand/glue, but shrinks as it cools -- print enclosed with a brim or corners will lift."},
  ASA:  {label:"ASA",   density:1.07, wallMul:1.15, note:"ABS's UV-stable cousin -- the best pick for mounts that live outdoors/in the sun for the long haul."},
  NYLON:{label:"Nylon", density:1.14, wallMul:1.25, note:"Very tough and abrasion-resistant, shrugs off repeated flex -- great for bash-duty posts. Hygroscopic: dry the filament first."},
  PC:   {label:"Polycarbonate", density:1.20, wallMul:1.3, note:"The strongest and most heat-resistant option here, but wants a hot enclosure and bed -- overkill unless you're hitting these hard."},
  TPU:  {label:"TPU (flexible)", density:1.21, wallMul:1.4, note:"Shock-absorbing and effectively unbreakable, but flexes under load -- great for hook-and-loop pads and gaskets, avoid on load-bearing posts."},
};
