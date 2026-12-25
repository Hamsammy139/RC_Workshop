/* ============================================================================
   src/standoff/standoff-ui.js, v0.10.0: the Standoff tab. The UI code of the standalone HamSammy's Standoff Designer
   (RC-standoff-generator/standoff-designer.html, frozen in oracles/standoff_designer_frozen-2026-11-29.html), from its
   VIEWPORT section to its end, verbatim but for the fold-in edits marked "v0.10.0": the shared viewport, the set's link,
   the tab's tag on the file names, Reset with Undo, Basic / Advanced on the tab's pane, and boot() inside the shell
   (src/shell/foldkit.js). Its geometry is standoff-core.js (verbatim). Inside StandoffApp ($ adds "so-").
   ========================================================================== */
const K = foldKit({ key: "standoff", pre: "so", letter: "O", $, design: () => designState(), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
/* ============================================================
   VIEWPORT, v0.10.0 (fold-in): the shared viewport replaces the standalone's own Three.js view
   ============================================================ */
function setMesh(pos,zCenter){ void zCenter; K.show([{pos,color:0x2E9BD6,part:"standoff"}]); }

/* ============================================================
   PRINT POSITION, v0.36.0 (Standoff_Prints_On_Its_Side_Spec.md): a long part is exported lying on its side
   ============================================================ */
// Auto: longer than 40 mm and at least 5 times its narrowest width. Built here, not in standoff-core.js: that file is the
// frozen standalone's, and the bumper's crossing bars are made from it.
const SIDE_LEN=40, SIDE_RATIO=5, SIDE_WALL=1.6;
const SIDE_SHAPES={round:1,square:1,hex:1,rect:1,dflat:1};
const narrowest=P=>P.shape==="rect"?Math.min(P.rectW,P.rectD):2*outerMinRadius({...P,outerChamferMode:"off"});
// what to build so it can lie down, or null. A plain round part gets a flat: up to 0.146 x its diameter (the sides then
// start at 45 deg), never leaving less than 1.6 mm of wall, and never narrower than a third of the diameter.
function sideShape(P){
  if(P.shape!=="round") return SIDE_SHAPES[P.shape]?P:null;
  if(P.odProfileMode!=="constant") return null;
  const D=P.outerSize, room=P.hasBore?computeWallStock(P)-SIDE_WALL:Infinity, d=Math.min(0.1464*D,room);
  return d>=0.0286*D?{...P,shape:"dflat",flatCount:1,flatDepth:d}:null;
}
// { side, Q: the shape to build, why: "" | "asked" (long, but set to Standing) | "thin" (no room for a flat) | "shape", flat: its width }
function printPose(P){
  const long=P.length>SIDE_LEN&&P.length>=SIDE_RATIO*narrowest(P), want=P.printPose==="side"||(P.printPose!=="stand"&&long);
  if(!want) return {side:false,Q:P,why:long?"asked":"",flat:0};
  const Q=sideShape(P);
  if(!Q) return {side:false,Q:P,why:SIDE_SHAPES[P.shape]&&P.odProfileMode==="constant"?"thin":"shape",flat:0};
  return {side:true,Q,why:"",flat:Q!==P?2*Math.sqrt(Q.flatDepth*(P.outerSize-Q.flatDepth)):0};
}
// a turn, not a mirror: the length along X, the bottom end at the left, the flat face on z = 0
function layDown(p,wide){
  const o=new Float32Array(p.length); let m=Infinity;
  for(let i=0;i<p.length;i+=3){
    o[i]=p[i+2]; o[i+1]=wide?p[i]:p[i+1]; o[i+2]=wide?p[i+1]:-p[i];
    if(o[i+2]<m) m=o[i+2];
  }
  for(let i=2;i<o.length;i+=3){ o[i]-=m; if(o[i]<1e-4) o[i]=0; }
  return o;
}
function buildPrint(P){
  const pose=printPose(P);
  if(!pose.side) return {...buildMesh(P),...pose};
  const Q=pose.Q, one=layDown(buildMesh({...Q,exportMode:"single"}).pos,Q.shape==="rect"&&Q.rectW>Q.rectD);
  const n=P.exportMode==="array"?Math.max(1,P.qty):1;
  let y0=Infinity,y1=-Infinity;
  for(let i=1;i<one.length;i+=3){ y0=Math.min(y0,one[i]); y1=Math.max(y1,one[i]); }
  // copies: side by side, a new row when the block is about square; Custom columns = how many side by side
  const cx=P.length+P.gutter, cy=y1-y0+P.gutter;
  const cols=P.gridColsMode==="custom"?Math.min(n,P.gridCols):Math.min(n,Math.ceil(Math.sqrt(n*cx/cy)));
  const pos=new Float32Array(one.length*n);
  for(let k=0;k<n;k++) for(let i=0,a=k*one.length;i<one.length;i+=3){
    pos[a+i]=one[i]+Math.floor(k/cols)*cx; pos[a+i+1]=one[i+1]+(k%cols)*cy; pos[a+i+2]=one[i+2];
  }
  return {pos,partCount:n,footprint:Math.max(P.length,cols*cy-P.gutter),...pose};
}

/* ---- plan view: top-down cross-section trace with radial ruler ticks,
   same convention as the sibling Insert Designer app. Traces the actual
   bottom (Z=0) face boundary -- the true print-bed footprint -- which
   also happens to be the most meaningful "plan view" for a part whose
   OD can now vary along its length (stepped/tapered/chamfered). ---- */
function drawRuler(x,k,M,rMax,labels){
  if(!(rMax>0)) return;
  const NICE=[1,2,5,10,20,25,50,100,200,500,1000];
  let step=NICE[NICE.length-1];
  for(const s of NICE){ if(rMax/s<=8){ step=s; break; } }
  const minor=step/5;
  x.save();
  x.lineWidth=1; x.font="9px system-ui,sans-serif"; x.textBaseline="middle";
  x.strokeStyle="#3A4C57";
  x.beginPath(); x.moveTo(M,M); x.lineTo(M+rMax*k,M); x.stroke();
  for(let r=minor;r<=rMax+1e-6;r+=minor){
    const isMajor=Math.abs(Math.round(r/step)*step-r)<1e-6;
    const len=isMajor?5:3, px=M+r*k, py=M;
    x.strokeStyle=isMajor?"#7A929E":"#3A4C57";
    x.beginPath(); x.moveTo(px,py-len); x.lineTo(px,py+len); x.stroke();
    if(isMajor){ x.fillStyle="#7A929E"; x.fillText(Math.round(r)+"",px,py+9); }
  }
  x.font="10px system-ui,sans-serif";
  for(const[r,label] of labels){
    if(!(r>0&&r<=rMax+0.01)) continue;
    const px=M+r*k, py=M;
    x.strokeStyle="#E9A13B";
    x.beginPath(); x.moveTo(px,py-8); x.lineTo(px,py+8); x.stroke();
    x.fillStyle="#E9A13B"; x.fillText(label,px+3,py-11);
  }
  x.restore();
}
function drawPlan(P){
  const c=$("planc"), x=c.getContext("2d"), S=c.width;
  x.clearRect(0,0,S,S);
  const segs=partSegs(P);
  const oProf=outerZProfile(P);
  const outerXY=buildThetaRing(outerRadiusTheta,oProf[0][1],0,P,segs);
  const rMax=outerMaxRadius(P), k=(S/2-10)/rMax, M=S/2;
  const X=p=>M+p[0]*k, Y=p=>M-p[1]*k;
  const sizeLabelTxt = P.shape==="rect" ? `${P.rectW}×${P.rectD}` : "⌀"+P.outerSize;
  const labels=[[outerMinRadius(P),sizeLabelTxt]];
  let boreDrawR=0, boreDrawKind="main";
  if(P.hasBore){
    const prof=boreProfileWithChamfer(P);
    boreDrawR=prof[0][1]; boreDrawKind=prof[0][2];
    labels.push([P.mainR,"⌀"+(2*P.mainR).toFixed(2)]);
  }
  drawRuler(x,k,M,rMax,labels);
  x.strokeStyle="#35A7E0"; x.lineWidth=1.3;
  x.beginPath();
  outerXY.forEach((p,i)=>{ i?x.lineTo(X(p),Y(p)):x.moveTo(X(p),Y(p)); });
  x.closePath(); x.stroke();
  if(boreDrawR>0.01){
    const boreXY=buildThetaRing(boreRadiusTheta,boreDrawR,0,P,segs,boreDrawKind);
    x.strokeStyle="#7A929E"; x.lineWidth=1;
    x.beginPath();
    boreXY.forEach((p,i)=>{ i?x.lineTo(X(p),Y(p)):x.moveTo(X(p),Y(p)); });
    x.closePath(); x.stroke();
  }
  // counterbore, drawn as a lighter dashed ring if active at the bottom face
  // -- traced with the actual recess shape (round or hex) rather than
  // always a circle, so a hex nut pocket previews correctly.
  const cbActive=P.hasBore&&(P.cbMode==="bottom"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  if(cbActive){
    const cbXY=buildThetaRing(boreRadiusTheta,P.cbR,0,P,segs,"cb");
    x.setLineDash([3,3]); x.strokeStyle="#E9A13B"; x.lineWidth=1;
    x.beginPath();
    cbXY.forEach((p,i)=>{ i?x.lineTo(X(p),Y(p)):x.moveTo(X(p),Y(p)); });
    x.closePath(); x.stroke();
    x.setLineDash([]);
  }
}

/* ============================================================
   STL EXPORT (binary)
   ============================================================ */
function exportSTL(pos,name){ return K.download(K.stl(pos,name),name,"model/stl"); } // v0.10.0: the shared STL writer

/* ============================================================
   STATE
   ============================================================ */
function readP(){
  const interiorMode=$("interiorMode").value; // "standoff" | "washer" | "solid"
  const hasBore=interiorMode!=="solid";
  const preset=$("borePreset").value;
  const clearance=+$("clearR").value;
  let boreD;
  if(interiorMode==="standoff") boreD = preset==="custom" ? clampNum(+$("boreCustom").value,0.05,1000) : (+preset+clearance);
  else if(interiorMode==="washer") boreD = clampNum(+$("washerBore").value,0.05,1000);
  else boreD = 0;
  const shape=$("shape").value;
  return {
    interiorMode, hasBore,
    boreD, mainR: hasBore ? boreD/2 : 0,
    boreShape: hasBore ? $("boreShape").value : "round",
    boreFlatDepth: clampNum(+$("boreFlatDepthR").value,0.02,1000),
    through: hasBore ? $("through").checked : true, blindDepth:+$("blindDepthR").value,
    cbMode: hasBore ? $("cbMode").value : "off", cbR:clampNum(+$("cbDia").value,0,2000)/2, cbDepth:+$("cbDepthR").value,
    cbShape: hasBore ? $("cbShape").value : "round",
    boreChamferMode: hasBore ? $("boreChamferMode").value : "off",
    boreChamferSize: clampNum(+$("boreChamferSizeR").value,0.02,1000),

    shape, outerSize:clampNum(+$("outerSize").value,0.1,1000),
    rectW:clampNum(+$("rectW").value,0.1,1000), rectD:clampNum(+$("rectD").value,0.1,1000),
    filletOn:$("filletOn").checked, filletR:+$("filletR").value,

    fluteCount:Math.round(clampNum(+$("fluteCountR").value,3,24)),
    fluteDepth:clampNum(+$("fluteDepthR").value,0.02,1000),
    flatCount: +$("flatCount").value===2?2:1,
    flatDepth:clampNum(+$("flatDepthR").value,0.02,1000),
    knurlCount:Math.round(clampNum(+$("knurlCountR").value,20,90)),
    knurlDepth:clampNum(+$("knurlDepthR").value,0.01,1000),

    odProfileMode: shape==="round" ? $("odProfileMode").value : "constant",
    odStepD1:clampNum(+$("odStepD1").value,0.1,1000),
    odStepL1:clampNum(+$("odStepL1R").value,0.1,1000),
    odStepD2:clampNum(+$("odStepD2").value,0.1,1000),
    odTaperD0:clampNum(+$("odTaperD0").value,0.1,1000),
    odTaperD1:clampNum(+$("odTaperD1").value,0.1,1000),

    outerChamferMode: $("outerChamferMode").value,
    outerChamferSize: clampNum(+$("outerChamferSizeR").value,0.01,1000),

    length:clampNum(+$("lenL").value,0.5,1000), printPose:$("printPose").value, // v0.36.0
    exportMode:$("exportMode").value, qty:+$("qtyR").value, gutter:+$("gutterR").value,
    gridColsMode:$("gridColsMode").value, gridCols:+$("gridColsR").value
  };
}


const SHAPE_LABEL={round:"round",square:"square",hex:"hex",rect:"rectangular",fluted:"fluted round",dflat:"D-flat round",knurled:"knurled round"};

/* ---- hex counterbore/recess: default its across-flats size to the
   standard hex-nut size for the selected bolt/screw diameter, e.g. M3 ->
   the standard M3 hex nut's 5.5mm across-flats, matching the requirement
   that a nut dropped into the pocket actually fits -- while still leaving
   the field a plain manual entry the user can override to anything (a
   nonstandard/aftermarket nut, etc.). Table is standard DIN934/ISO4032
   hex nut across-flats by nominal screw diameter; values between/beyond
   table entries (a custom bore diameter, or a washer/spacer bore -- which
   have no "nominal screw size" of their own) are interpolated/extrapolated
   from it as a reasonable estimate, since there's no lookup table for an
   arbitrary hole diameter. ---- */
const NUT_AF_TABLE=[[2,4],[2.5,5],[3,5.5],[3.5,6],[4,7],[5,8],[6,10],[8,13],[10,17],[12,19],[14,22],[16,24]];
function nutAcrossFlats(d){
  if(!(d>0)) return 6;
  const t=NUT_AF_TABLE;
  if(d<=t[0][0]) return t[0][1];
  if(d>=t[t.length-1][0]) return Math.round(d*1.8*2)/2;
  for(let i=0;i<t.length-1;i++){
    const [d0,a0]=t[i],[d1,a1]=t[i+1];
    if(d>=d0&&d<=d1){ const f=(d-d0)/(d1-d0); return Math.round((a0+(a1-a0)*f)*2)/2; }
  }
  return 6;
}
// "selected bolt/screw diameter" -- the NOMINAL screw size (e.g. 3 for M3),
// not the clearance-inflated bore diameter, since that's what a nut is
// actually sized against. Washer/spacer mode has no screw callout, so its
// plain bore diameter is used as the best available stand-in.
function selectedScrewDia(){
  const mode=$("interiorMode").value;
  if(mode==="standoff"){
    const preset=$("borePreset").value;
    return preset==="custom" ? (+$("boreCustom").value||0) : +preset;
  }
  if(mode==="washer") return +$("washerBore").value||0;
  return 0;
}
// Tracks the hex recess-size auto-suggestion so it can keep following the
// selected bolt/screw's matched nut size until the user manually overrides
// it -- detected by comparing the field's CURRENT value against the last
// value *we* suggested, rather than a separate "was this edited" event
// listener, since update() itself re-runs on every keystroke of #cbDia
// (it's in WATCH_IDS) and a flag set by a second listener on the same
// event can end up racing that first update() call depending on listener
// registration order. Comparing values instead is immune to that: if the
// field still holds exactly what we last wrote there, nothing else has
// touched it since, so it's still "following"; if it holds anything else,
// the user (or a restored save-link) changed it and it's left alone.
// null/null start so a page load that restores a saved hex cbDia from the
// URL hash is never clobbered by a "just switched to hex" auto-fill on its
// very first update() -- only a genuine shape change made by the user
// after that (lastCbShape holding a real prior value) touches the field.
let lastSuggestedCbDia=null, lastCbShape=null;

let lastPos=null, lastPartCount=1, lastFootprint=0, lastPose=null; // v0.36.0: + lastPose (printPose() of the part shown)
function update(){
  // ---- hex counterbore/recess size: auto-follow the matched nut size
  // until the user manually edits the field, or the shape isn't Hex (which
  // resets tracking so switching back to Hex later re-seeds a fresh
  // suggestion). Runs before readP() so the geometry this update() builds
  // already reflects the freshly-suggested size. ----
  const rawCbShape=$("cbShape").value;
  if(lastCbShape!==null){
    if(rawCbShape==="hex"){
      const curVal=+$("cbDia").value;
      const justSwitchedIn=lastCbShape!=="hex";
      const stillFollowing=justSwitchedIn||lastSuggestedCbDia===null||Math.abs(curVal-lastSuggestedCbDia)<1e-9;
      if(stillFollowing){
        const suggested=nutAcrossFlats(selectedScrewDia());
        if(curVal!==suggested) $("cbDia").value=suggested;
        lastSuggestedCbDia=suggested;
      }
    } else {
      lastSuggestedCbDia=null;
    }
  }
  lastCbShape=rawCbShape;

  const P=readP(); refreshSkidWidth(P); // v0.36.1

  // ---- interior type row visibility ----
  $("stdoffBoreWrap").style.display=P.interiorMode==="standoff"?"":"none";
  $("washerBoreWrap").style.display=P.interiorMode==="washer"?"":"none";
  $("hasBoreWrap").style.display=P.hasBore?"":"none";
  $("cbFieldset").style.display=P.hasBore?"":"none";

  // ---- bore preset row visibility (standoff mode only) ----
  const isCustomBore=P.interiorMode==="standoff"&&$("borePreset").value==="custom";
  $("rowBoreCustom").style.display=isCustomBore?"":"none";
  $("rowClearance").style.display=(P.interiorMode==="standoff"&&!isCustomBore)?"":"none";
  $("clearV").textContent=(+$("clearR").value).toFixed(2);

  // ---- through / blind (only meaningful when there's a bore at all) ----
  $("rowBlindDepth").style.display=(P.hasBore&&!P.through)?"":"none";
  $("blindDepthR").disabled=P.through;
  const blindMax=Math.max(1,P.length-0.5);
  if(+$("blindDepthR").max!==blindMax) $("blindDepthR").max=blindMax;
  $("blindDepthV").textContent=(+$("blindDepthR").value).toFixed(1);

  // ---- bore shape ----
  $("boreShapeWrap").style.display=P.hasBore?"":"none";
  const boreShapeIsDflat=P.hasBore&&P.boreShape==="dflat";
  $("rowBoreFlatDepth").style.display=boreShapeIsDflat?"":"none";
  if(P.hasBore){ const maxFlat=Math.max(0.05,P.mainR*0.85); if(+$("boreFlatDepthR").max!==maxFlat) $("boreFlatDepthR").max=maxFlat; }
  $("boreFlatDepthV").textContent=(+$("boreFlatDepthR").value).toFixed(2);

  // ---- counterbore (hidden entirely when there's no bore to counterbore) ----
  const cbOff=P.cbMode==="off";
  $("cbDia").disabled=cbOff;
  $("cbShape").disabled=cbOff;
  $("cbDepthR").disabled=cbOff;
  $("cbDepthV").textContent=P.cbDepth.toFixed(1);
  $("cbSizeLabel").childNodes[0].textContent = P.cbShape==="hex" ? "Recess size (across-flats) " : "Counterbore diameter ";
  // Counterbore/recess size (round diameter or hex across-flats) can't
  // exceed the standoff's outer diameter -- clamp the input's max to the
  // tightest point of the actual outer profile (handles rect/stepped/
  // tapered/chamfered outer shapes too, not just the nominal size).
  { const maxCB=Math.max(0.2,2*outerMinRadius(P));
    if(+$("cbDia").max!==maxCB) $("cbDia").max=maxCB; }
  // "top" / "both" only make sense on a through bore -- a blind hole has no
  // far-end opening to counterbore. Fall back to bottom-only when blind.
  const topOpt=$("cbMode").querySelector('option[value="top"]');
  const bothOpt=$("cbMode").querySelector('option[value="both"]');
  topOpt.disabled=!P.through; bothOpt.disabled=!P.through;
  if(P.hasBore&&!P.through&&(P.cbMode==="top"||P.cbMode==="both")){ $("cbMode").value="bottom"; return update(); }

  // ---- bore entry chamfer: disable ends that already have an active
  // counterbore (they'd conflict at the same mouth), and top/both still
  // need a through bore, same rule as counterbore itself. ----
  const cbBottomOn=P.hasBore&&(P.cbMode==="bottom"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  const cbTopOn=P.hasBore&&P.through&&(P.cbMode==="top"||P.cbMode==="both")&&P.cbDepth>0&&P.cbR>P.mainR;
  const bcBottomOpt=$("boreChamferMode").querySelector('option[value="bottom"]');
  const bcTopOpt=$("boreChamferMode").querySelector('option[value="top"]');
  const bcBothOpt=$("boreChamferMode").querySelector('option[value="both"]');
  bcBottomOpt.disabled=cbBottomOn;
  bcTopOpt.disabled=!P.through||cbTopOn;
  bcBothOpt.disabled=cbBottomOn||!P.through||cbTopOn;
  if(P.hasBore){
    const bcVal=$("boreChamferMode").value;
    const invalid=(bcVal==="bottom"&&cbBottomOn)||(bcVal==="top"&&(!P.through||cbTopOn))||(bcVal==="both"&&(cbBottomOn||!P.through||cbTopOn));
    if(invalid){ $("boreChamferMode").value="off"; return update(); }
  }
  const boreChamferOff=!P.hasBore||P.boreChamferMode==="off";
  $("rowBoreChamferSize").style.display=P.hasBore?"":"none";
  $("boreChamferSizeR").disabled=boreChamferOff;
  $("boreChamferSizeV").textContent=(+$("boreChamferSizeR").value).toFixed(1);
  if(P.hasBore){ const maxBC=Math.max(0.1,Math.min(5,P.length*0.4)); if(+$("boreChamferSizeR").max!==maxBC) $("boreChamferSizeR").max=maxBC; }

  // ---- outside profile: shape-specific control visibility ----
  const isRect=P.shape==="rect";
  $("rowOuterSize").style.display=isRect?"none":"";
  $("rectWrap").style.display=isRect?"":"none";
  $("sizeLabel").childNodes[0].textContent = (P.shape==="square"||P.shape==="hex") ? "Across-flats size " : "Outer diameter";
  const isSquare=P.shape==="square";
  $("rowFilletOn").style.display=isSquare?"":"none";
  $("rowFilletR").style.display=isSquare?"":"none";
  $("filletR").disabled=!(isSquare&&P.filletOn);
  $("filletV").textContent=(+$("filletR").value).toFixed(1);
  if(+$("filletR").max!==undefined){ const maxFillet=Math.max(0.2,P.outerSize/2-0.2); $("filletR").max=maxFillet; }

  $("fluteWrap").style.display=P.shape==="fluted"?"":"none";
  $("fluteCountV").textContent=P.fluteCount;
  $("fluteDepthV").textContent=(+$("fluteDepthR").value).toFixed(1);
  if(P.shape==="fluted"){ const maxFD=Math.max(0.1,P.outerSize/2*0.85); if(+$("fluteDepthR").max!==maxFD) $("fluteDepthR").max=maxFD; }

  $("dflatWrap").style.display=P.shape==="dflat"?"":"none";
  $("flatDepthV").textContent=(+$("flatDepthR").value).toFixed(1);
  if(P.shape==="dflat"){ const maxFlD=Math.max(0.1,P.outerSize/2*0.85); if(+$("flatDepthR").max!==maxFlD) $("flatDepthR").max=maxFlD; }

  $("knurlWrap").style.display=P.shape==="knurled"?"":"none";
  $("knurlCountV").textContent=P.knurlCount;
  $("knurlDepthV").textContent=(+$("knurlDepthR").value).toFixed(2);
  if(P.shape==="knurled"){ const maxKD=Math.max(0.05,P.outerSize/2*0.3); if(+$("knurlDepthR").max!==maxKD) $("knurlDepthR").max=maxKD; }

  // ---- OD along length (round-shape-only; mutually exclusive with the
  // rim chamfer, so switching to stepped/tapered forces chamfer off) ----
  const odRoundOnly=P.shape==="round";
  $("odProfileWrap").style.display=odRoundOnly?"":"none";
  const odMode=odRoundOnly?P.odProfileMode:"constant";
  $("odProfileMode").disabled=!odRoundOnly;
  $("rowStep1").style.display=odMode==="stepped"?"":"none";
  $("rowStep1L").style.display=odMode==="stepped"?"":"none";
  $("rowStep2").style.display=odMode==="stepped"?"":"none";
  $("rowTaper0").style.display=odMode==="tapered"?"":"none";
  $("rowTaper1").style.display=odMode==="tapered"?"":"none";
  const odStepL1Max=Math.max(0.5,P.length-0.5);
  if(+$("odStepL1R").max!==odStepL1Max) $("odStepL1R").max=odStepL1Max;
  $("odStepL1V").textContent=(+$("odStepL1R").value).toFixed(1);
  if(odMode!=="constant"&&$("outerChamferMode").value!=="off"){ $("outerChamferMode").value="off"; }

  // ---- outer rim chamfer (constant OD profile only) ----
  const chamferAvailable=odMode==="constant";
  $("outerChamferMode").disabled=!chamferAvailable;
  Array.from($("outerChamferMode").options).forEach(o=>{ if(o.value!=="off") o.disabled=!chamferAvailable; });
  const outerChamferOff=P.outerChamferMode==="off"||!chamferAvailable;
  $("rowOuterChamferSize").style.display=chamferAvailable?"":"none";
  $("outerChamferSizeR").disabled=outerChamferOff;
  $("outerChamferSizeV").textContent=(+$("outerChamferSizeR").value).toFixed(1);
  { const refR=isRect?rectRref(P):P.outerSize/2; const maxOC=Math.max(0.1,Math.min(10,refR*0.6,P.length*0.45)); if(+$("outerChamferSizeR").max!==maxOC) $("outerChamferSizeR").max=maxOC; }

  // ---- multi-copy export ----
  const isArray=P.exportMode==="array";
  $("qtyR").disabled=!isArray; $("gutterR").disabled=!isArray;
  $("gridColsMode").disabled=!isArray;
  $("qtyV").textContent=P.qty; $("gutterV").textContent=P.gutter.toFixed(1);
  const customCols=isArray&&P.gridColsMode==="custom";
  $("rowGridColsN").style.display=customCols?"":"none";
  $("gridColsR").disabled=!customCols;
  $("gridColsV").textContent=P.gridCols;

  // ---- HUD ----
  const modeTag=P.interiorMode==="washer"?" · washer":P.interiorMode==="solid"?" · solid":"";
  $("hudpat").textContent=SHAPE_LABEL[P.shape]+modeTag+(isArray&&P.qty>1?` × ${P.qty}`:"");

  // ---- sanity check before building geometry -- computeWallStock now
  // folds in shape/chamfer/step/taper/bore-shape effects, so this is a
  // strictly more accurate pre-build gate than the old boreD-vs-outerSize
  // comparison, and it's what actually prevents a self-intersecting mesh
  // from ever reaching the exporter. ----
  if(!(P.length>0.5)){
    $("note").className="bad"; $("note").textContent="Length must be positive."; return;
  }
  const wallStock0=computeWallStock(P);
  if(wallStock0<=0.05){
    $("note").className="bad";
    $("note").textContent=P.hasBore
      ? `The bore/counterbore/chamfer leaves no material between it and the outside profile at some point along the part. Shrink the bore/chamfer or grow the outer size.`
      : `Outer size is too small (or the chamfer/flute/flat/knurl depth too large) to leave any material. Grow the outer size or shrink the depth.`;
    return;
  }

  const {pos,partCount,footprint,side,Q,why,flat}=buildPrint(P), turned=!!lastPose&&lastPose.side!==side; // v0.36.0: lying down when it is long
  lastPose={side,Q,why,flat};
  lastPos=pos; lastPartCount=partCount; lastFootprint=footprint;
  // Guarded: the 3D viewport depends on the Three.js CDN script loading
  // successfully (see initGL's own try/catch). If it didn't -- offline,
  // ad-blocked, CDN hiccup -- the spec grid, note, and STL export below
  // must all keep working from `pos` regardless; only the live preview
  // is lost.
  try{ setMesh(pos,P.length/2); }catch(e){ /* no 3D viewport available */ }
  if(turned&&K.booted()) K.refit(); // v0.36.0
  try{ drawPlan(Q); }catch(e){ /* plan canvas unavailable */ }

  const wallStock=Q===P?wallStock0:computeWallStock(Q); // v0.36.0: with the flat a round part lies on
  const oneVol=analyticVolume(Q);
  const volCm3=oneVol/1000*partCount; // oneVol is mm³ -> cm³

  const odLabel = P.shape==="round"&&P.odProfileMode==="stepped" ? `${P.odStepD1.toFixed(1)}→${P.odStepD2.toFixed(1)}`
                 : P.shape==="round"&&P.odProfileMode==="tapered" ? `${P.odTaperD0.toFixed(1)}→${P.odTaperD1.toFixed(1)}`
                 : P.shape==="rect" ? `${P.rectW.toFixed(1)}×${P.rectD.toFixed(1)}`
                 : P.outerSize.toFixed(2);
  $("mOD").innerHTML=odLabel+'<span class="u">mm</span>';
  $("mBore").innerHTML=(P.hasBore?P.boreD.toFixed(2):"—")+'<span class="u">mm</span>';
  $("mLen").innerHTML=P.length.toFixed(1)+'<span class="u">mm</span>';
  $("mWall").innerHTML=wallStock.toFixed(2)+'<span class="u">mm</span>';
  $("mVol").innerHTML=volCm3.toFixed(volCm3<10?2:1)+'<span class="u">cm³</span>';
  $("mParts").textContent=partCount;
  $("mTri").textContent=(pos.length/9).toLocaleString();

  // Thin-wall flags are generic (no nozzle input to size them against):
  // <=0 is an outright break-through, under 0.8mm is unreliable to print on
  // any common nozzle, under 1.6mm is thin enough to flag but printable.
  $("mWall").parentElement.className="m"+(wallStock<=0?" bad":wallStock<0.8?" bad":wallStock<1.6?" warn":"");

  const shapeLabel=SHAPE_LABEL[P.shape];
  let n="", cls="";
  if(P.hasBore&&wallStock<=0){
    cls="bad";
    n=`The bore/counterbore/chamfer is as wide or wider than the outside profile allows, there's no material left between them. Shrink the bore/chamfer or grow the outer size.`;
  } else if(wallStock<=0){
    cls="bad";
    n=`Outer size is too small to leave any material. Grow the outer size.`;
  } else if(wallStock<0.8){
    cls="bad";
    n=`${P.hasBore?"Wall stock":"Thickness"} (${wallStock.toFixed(2)}mm) is too thin to print reliably on most nozzles. Grow the outer size${P.hasBore?" or shrink the bore":""}.`;
  } else if(wallStock<1.6){
    cls="warn";
    n=`${P.hasBore?"Wall stock is thin":"This part is thin"} (${wallStock.toFixed(2)}mm). It will print, but a rigid part this thin may crack under load, consider growing the outer size.`;
  } else if(P.length>250){
    cls="warn";
    n=`Length (${P.length}mm) exceeds a typical single-plate print-bed diagonal (~250mm), you may need to print it diagonally or cut it in your slicer. Not a blocking issue.`;
  } else {
    // v0.31.0 (Unslop D1); v0.36.0: + how it lies on the bed
    const pose=side?["on its side"].concat(flat?[`${flat.toFixed(1)} mm flat`]:[]):[];
    n=dockNote([shapeLabel,...(P.hasBore?[`Ø${P.boreD.toFixed(2)} bore`,`${wallStock.toFixed(2)} mm wall`]:["solid"]),partCount>1?`${partCount} copies`:"one part",...pose]);
    const lead=P.length>SIDE_LEN&&P.length>=SIDE_RATIO*narrowest(P)?"Long and thin, but this":"This";
    if(why==="shape") n+=` ${lead} shape has no flat side, so it prints standing. Hex or square will lie down.`;
    else if(why==="thin") n+=` ${lead} part has no room for a flat to lie on (its wall would drop under 1.6 mm), so it prints standing. Hex or square will lie down.`;
  }
  $("note").className=cls; $("note").textContent=n;
}

const WATCH_IDS=["interiorMode","borePreset","clearR","boreCustom","washerBore","through","blindDepthR","cbMode","cbDia","cbDepthR","cbShape",
  "boreShape","boreFlatDepthR","boreChamferMode","boreChamferSizeR",
  "shape","outerSize","rectW","rectD","filletOn","filletR",
  "fluteCountR","fluteDepthR","flatCount","flatDepthR","knurlCountR","knurlDepthR",
  "odProfileMode","odStepD1","odStepL1R","odStepD2","odTaperD0","odTaperD1",
  "outerChamferMode","outerChamferSizeR",
  "lenL","printPose","exportMode","qtyR","gutterR","gridColsMode","gridColsR"];
WATCH_IDS.forEach(id=>{
  $(id).addEventListener("input",update);
  $(id).addEventListener("change",update);
});

/* Every free-entry (type=number) dimension field snaps its own displayed
   text back into [min,max] once the user commits the edit (blur or
   Enter -- the 'change' event, not every keystroke, so typing/clearing a
   field mid-edit isn't fought). readP()'s clampNum already keeps the live
   geometry/metrics correct even before that commit; this just keeps the
   field itself from being able to sit at an invalid value indefinitely. */
const CLAMP_FIELDS=[["outerSize",0.1,1000,2],["lenL",0.5,1000,1],
  ["boreCustom",0.05,1000,2],["washerBore",0.05,1000,2],["cbDia",0,2000,2],
  ["odStepD1",0.1,1000,2],["odStepD2",0.1,1000,2],["odTaperD0",0.1,1000,2],["odTaperD1",0.1,1000,2],
  ["rectW",0.1,1000,2],["rectD",0.1,1000,2]];
CLAMP_FIELDS.forEach(([id,min,max,decimals])=>{
  $(id).addEventListener("change",()=>{
    const el=$(id);
    const v=clampNum(parseFloat(el.value),min,max);
    const vs=v.toFixed(decimals);
    if(el.value!==vs) el.value=vs;
  });
});

// v0.10.0: the standalone's file name (typeTag_shape_size x length_bore_xN), behind the tab's tag
function fileStem(P){
  const typeTag=P.interiorMode==="standoff"?"standoff":P.interiorMode==="washer"?"washer":"shim";
  const shapeTag=P.shape;
  const qtyTag=(P.exportMode==="array"&&P.qty>1)?`_x${P.qty}`:"";
  const boreTag=P.hasBore?`_bore${P.boreD.toFixed(2).replace(/\.?0+$/,"")}${P.boreShape!=="round"?"-"+P.boreShape:""}`:"";
  const sizeTag=P.shape==="rect"?`${P.rectW}x${P.rectD}`:`${P.outerSize}`;
  return `${typeTag}_${shapeTag}_${sizeTag}x${P.length}${boreTag}${qtyTag}${printPose(P).side?"_side":""}.stl`; // v0.36.0: + _side
}
$("dl").addEventListener("click",()=>{ if(!lastPos)return; exportSTL(lastPos,K.name(fileStem(readP()))); });

function doReset(){ K.undoable("Reset the standoff to the fresh page's (M3, round Ø8 × 20).",()=>{
  const d={interiorMode:"standoff",borePreset:"3",clearR:0.35,boreCustom:3.35,washerBore:8,blindDepthR:10,
           cbMode:"off",cbDia:6,cbDepthR:2,cbShape:"round",
           boreShape:"round",boreFlatDepthR:0.5,boreChamferMode:"off",boreChamferSizeR:0.4,
           shape:"round",outerSize:8,rectW:12,rectD:8,filletR:1.2,
           fluteCountR:8,fluteDepthR:0.6,flatCount:"1",flatDepthR:1.5,knurlCountR:40,knurlDepthR:0.25,
           odProfileMode:"constant",odStepD1:10,odStepL1R:8,odStepD2:6,odTaperD0:10,odTaperD1:6,
           outerChamferMode:"off",outerChamferSizeR:0.6,
           lenL:20,printPose:"auto",exportMode:"single",qtyR:4,gutterR:3,gridColsMode:"auto",gridColsR:4};
  $("blindDepthR").max=1000; // v0.36.1: as in applyConfig()
  for(const k in d) $(k).value=d[k];
  $("through").checked=true; $("filletOn").checked=false;
  lastSuggestedCbDia=null; lastCbShape="round";
  }); update(); K.refit(); K.persist();
}
$("reset").addEventListener("click",doReset);

/* v0.36.1 (Flatbed_Body_Defaults_and_Standoff_Spec.md B2): Length from the Skid tab's Width (rail to rail, inside). A one-time copy */
function skidWidth(){ try{ const w=+SkidApp.getState().widY; return w>0?w:null; }catch(_){ return null; } }
function refreshSkidWidth(P){
  const w=skidWidth(), b=$("useSkidW");
  b.textContent=`Use the Skid tab's width${w?` (${+w.toFixed(2)})`:""}`; b.disabled=!w||Math.abs(w-P.length)<1e-9;
}
$("useSkidW").addEventListener("click",()=>{
  const w=skidWidth(); if(!w) return;
  K.undoable(`Length from the Skid tab's width: ${$("lenL").value} → ${w} mm.`,()=>{ $("lenL").value=w; });
  update(); K.refit(); K.persist();
});

/* ---- Basic / Advanced mode: an in-memory toggle only (no localStorage --
   this file may be previewed inline in a sandboxed viewer that doesn't
   reliably support browser storage). Basic hides the counterbore, blind-
   bore depth, corner fillet, bore shape/chamfer, OD-profile/rim-chamfer
   and array-grid-column controls and leans on the plain bore/shape/length/
   quantity flow instead. Nothing about the geometry changes; it's purely
   a display filter. ---- */
let basicMode=false;
function setMode(basic){
  basicMode=basic;
  K.setMode(!basic); // v0.10.0: the tab's own pane, not the page
}
$("modeBasicBtn").addEventListener("click",()=>{setMode(true); K.persist();});
$("modeAdvBtn").addEventListener("click",()=>{setMode(false); K.persist();});

/* ---- save/share a build as a URL hash (no backend, no storage -- just a
   base64 JSON blob of every control's raw value, debounced into the
   address bar via replaceState so it doesn't spam browser history). ---- */
const PERSIST_IDS=["interiorMode","borePreset","clearR","boreCustom","washerBore","through","blindDepthR","cbMode","cbDia","cbDepthR","cbShape",
  "boreShape","boreFlatDepthR","boreChamferMode","boreChamferSizeR",
  "shape","outerSize","rectW","rectD","filletOn","filletR",
  "fluteCountR","fluteDepthR","flatCount","flatDepthR","knurlCountR","knurlDepthR",
  "odProfileMode","odStepD1","odStepL1R","odStepD2","odTaperD0","odTaperD1",
  "outerChamferMode","outerChamferSizeR",
  "lenL","printPose","exportMode","qtyR","gutterR","gridColsMode","gridColsR"];
const PERSIST_CHECKBOXES=new Set(["through","filletOn"]);
function serializeConfig(){
  const o={};
  for(const id of PERSIST_IDS){ const el=$(id); o[id]=PERSIST_CHECKBOXES.has(id)?el.checked:el.value; }
  if(o.printPose==="auto") delete o.printPose; // v0.36.0: Auto isn't written, so older designs keep their tags
  o._mode=basicMode?"basic":"advanced";
  return o;
}
function applyConfig(o){
  $("printPose").value=["stand","side"].includes(o.printPose)?o.printPose:"auto"; // v0.36.0: a design without it is Auto
  $("blindDepthR").max=1000; // v0.36.1: update() sets it from the length; the last part's shorter limit would clamp a deeper bore
  for(const id of PERSIST_IDS){
    if(!(id in o)||id==="printPose") continue;
    const el=$(id);
    if(PERSIST_CHECKBOXES.has(id)) el.checked=!!o[id]; else el.value=o[id];
  }
  setMode(o._mode==="basic");
}
// v0.10.0: the set's link keeps these settings (Shell); the tooltips and the guide are the shell's

/* ---- v0.10.0: boot inside the shell ---- */
const looksLikeStandoff=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&("interiorMode" in o||"lenL" in o)&&("shape" in o||"borePreset" in o);
const looksLike=looksLikeStandoff;
function getState(){ return serializeConfig(); }
function designState(){ const o=serializeConfig(); delete o._mode; return o; }
function applyState(o){
  if(!looksLikeStandoff(o)) return false;
  applyConfig(o); lastSuggestedCbDia=null; lastCbShape=null;
  if(K.booted()){ K.quiet(); update(); K.refit(); K.persist(); }
  return true;
}
function files(namesOnly){ if(!lastPos) return []; const nm=K.name(fileStem(readP())); return [{name:nm,data:namesOnly?null:K.stl(lastPos,nm),part:"standoff",kind:"part"}]; }
function bomLines(){
  if(!lastPos) return []; const P=readP(), f=files(true)[0];
  return [`  Standoff ${K.tag()}: ${SHAPE_LABEL[P.shape]} ${P.interiorMode}${P.hasBore?`, Ø${P.boreD.toFixed(2)} bore`:""}, ${P.length} long${lastPartCount>1?` × ${lastPartCount}`:""}`,
    `      ${f.name}  (print it ${printPose(P).side?"on its side":"standing on its end"}, as exported)`];
}
function exportFile(kind){ if(!lastPos) return null; const f=files(false)[0]; if(kind==="zip") return K.zip(files(false),bomLines(),"Standoff"); return K.download(f.data,f.name,"model/stl"); }
// v0.10.0: for the tests (the same P built here and in the frozen standalone)
function testBuild(P){ return buildMesh(P).pos; }
function onSide(){ return !!(lastPose&&lastPose.side); } // v0.36.0: for the 3D dimensions
function boot(state){
  K.wire();
  if(!(state&&looksLikeStandoff(state))) setMode(false); else applyConfig(state);
  WATCH_IDS.forEach(id=>{ $(id).addEventListener("input",K.persist); $(id).addEventListener("change",K.persist); });
  update(); K.boot(); K.after();
}
